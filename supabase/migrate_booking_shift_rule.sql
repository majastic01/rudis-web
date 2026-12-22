-- ============================================================================
-- Migrasi Non-Destruktif: Aturan Kunci H-30m & Pergeseran Otomatis oleh Walk-in
-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> Run (tanpa drop tabel)
-- ============================================================================

-- 1. Tambah kolom jejak pergeseran jadwal pada tabel public.bookings
alter table public.bookings
  add column if not exists original_start_time time,
  add column if not exists original_end_time time,
  add column if not exists shift_count smallint not null default 0,
  add column if not exists last_shifted_at timestamptz;

-- 2. Fungsi transaksi atomik untuk menggeser slot tentatif (> T-30m) & memasukkan Walk-in baru
--    Menggunakan pg_advisory_xact_lock agar aman terhadap race condition & constraint no_overlapping_slots.
create or replace function public.apply_walkin_shift_and_insert(
  p_booking_code text,
  p_room_id text,
  p_student_id uuid,
  p_booking_date date,
  p_start_time time,
  p_end_time time,
  p_member_count smallint,
  p_purpose text,
  p_contact_email text,
  p_guarantee_card text,
  p_deadline timestamptz,
  p_shifts jsonb default '[]'::jsonb,
  p_cancellations jsonb default '[]'::jsonb
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_affected_slot_ids uuid[] := '{}';
  v_cancel record;
  v_shift record;
  v_inserted public.bookings;
begin
  perform pg_advisory_xact_lock(hashtext(p_room_id || ':' || p_booking_date::text));

  select coalesce(array_agg(sid), '{}')
  into v_affected_slot_ids
  from (
    select ("slotId")::uuid as sid
    from jsonb_to_recordset(coalesce(p_shifts, '[]'::jsonb)) as x("slotId" uuid)
    union all
    select ("slotId")::uuid as sid
    from jsonb_to_recordset(coalesce(p_cancellations, '[]'::jsonb)) as y("slotId" uuid)
  ) all_ids
  where sid is not null;

  -- Pastikan tidak ada slot lain yang masuk secara bersamaan menabrak jendela Walk-in
  if exists (
    select 1
    from public.room_time_slots rts
    where rts.room_id = p_room_id
      and rts.slot_date = p_booking_date
      and rts.is_active = true
      and not (rts.id = any(v_affected_slot_ids))
      and tsrange((rts.slot_date + rts.start_time), (rts.slot_date + rts.end_time), '[)')
          && tsrange((p_booking_date + p_start_time), (p_booking_date + p_end_time), '[)')
  ) then
    raise exception 'Slot baru bertabrakan dengan jadwal terkunci yang baru masuk.' using errcode = '23P01';
  end if;

  -- A. Batalkan booking tentatif yang kehabisan durasi (tergeser melewati batas operasional 17:00)
  for v_cancel in
    select *
    from jsonb_to_recordset(coalesce(p_cancellations, '[]'::jsonb))
      as x("bookingId" uuid, "slotId" uuid, "reason" text)
  loop
    update public.room_time_slots
    set is_active = false
    where id = v_cancel."slotId"
      and is_active = true;

    update public.bookings
    set
      original_start_time = coalesce(original_start_time, start_time),
      original_end_time = coalesce(original_end_time, end_time),
      shift_count = shift_count + 1,
      last_shifted_at = now(),
      status = 'cancelled',
      cancel_reason = v_cancel."reason",
      confirmation_deadline_at = null
    where id = v_cancel."bookingId"
      and status = 'waiting_confirmation';
  end loop;

  -- B. Nonaktifkan sementara slot yang akan digeser agar update cascade bebas bentrok GIST
  for v_shift in
    select *
    from jsonb_to_recordset(coalesce(p_shifts, '[]'::jsonb))
      as x("slotId" uuid)
  loop
    update public.room_time_slots
    set is_active = false
    where id = v_shift."slotId"
      and is_active = true;
  end loop;

  -- C. Insert booking Walk-in baru & kunci slot waktunya
  insert into public.bookings (
    booking_code,
    room_id,
    student_id,
    booking_date,
    start_time,
    end_time,
    member_count,
    purpose,
    contact_email,
    guarantee_card,
    status,
    is_walk_in,
    confirmation_deadline_at
  )
  values (
    p_booking_code,
    p_room_id,
    p_student_id,
    p_booking_date,
    p_start_time,
    p_end_time,
    p_member_count,
    p_purpose,
    p_contact_email,
    p_guarantee_card,
    'waiting_confirmation',
    true,
    p_deadline
  )
  returning * into v_inserted;

  insert into public.room_time_slots (
    room_id,
    booking_id,
    slot_date,
    start_time,
    end_time,
    slot_type,
    is_active
  )
  values (
    p_room_id,
    v_inserted.id,
    p_booking_date,
    p_start_time,
    p_end_time,
    'initial',
    true
  );

  -- D. Perbarui jadwal baru & aktifkan kembali slot booking tentatif yang bergeser
  for v_shift in
    select *
    from jsonb_to_recordset(coalesce(p_shifts, '[]'::jsonb))
      as x("bookingId" uuid, "slotId" uuid, "newStart" time, "newEnd" time, "newDeadline" timestamptz)
  loop
    update public.bookings
    set
      original_start_time = coalesce(original_start_time, start_time),
      original_end_time = coalesce(original_end_time, end_time),
      start_time = v_shift."newStart",
      end_time = v_shift."newEnd",
      confirmation_deadline_at = v_shift."newDeadline",
      shift_count = shift_count + 1,
      last_shifted_at = now()
    where id = v_shift."bookingId"
      and status = 'waiting_confirmation';

    update public.room_time_slots
    set
      start_time = v_shift."newStart",
      end_time = v_shift."newEnd",
      is_active = true
    where id = v_shift."slotId";
  end loop;

  return v_inserted;
end;
$$;

revoke all on function public.apply_walkin_shift_and_insert(
  text, text, uuid, date, time, time, smallint, text, text, text, timestamptz, jsonb, jsonb
) from public, anon, authenticated;

grant execute on function public.apply_walkin_shift_and_insert(
  text, text, uuid, date, time, time, smallint, text, text, text, timestamptz, jsonb, jsonb
) to service_role;
