-- ============================================================================
-- RUDIS Perpustakaan Universitas Pertamina — Normalized 3NF Schema (PostgreSQL)
-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> Run
-- Catatan: Bagian DROP di awal membersihkan tabel versi draft sebelumnya
--          sebelum membuat struktur 3NF yang sudah dinormalisasi.
-- ============================================================================

-- 0. Bersihkan skema versi sebelumnya (aman selama data masih tahap setup awal)
drop view if exists public.public_room_schedules;
drop table if exists
  public.audit_logs,
  public.ktm_custodies,
  public.room_time_slots,
  public.booking_extensions,
  public.bookings,
  public.student_otp_codes,
  public.staff_users,
  public.room_facilities,
  public.facilities,
  public.students,
  public.rooms
cascade;

-- 1. Extensions
create extension if not exists pgcrypto;
create extension if not exists btree_gist;

-- 2. Trigger helper untuk updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- TABEL 1: rooms (Master 12 Ruang Diskusi Lt. 7 & Lt. 8 — Ruang 1-6)
-- ============================================================================
create table public.rooms (
  id text primary key,
  floor smallint not null check (floor in (7, 8)),
  name text not null,
  furniture_type text not null,
  condition_note text not null default 'Kondisi baik.',
  status text not null default 'active' check (status in ('active', 'maintenance')),
  updated_at timestamptz not null default now()
);

create trigger trg_rooms_updated_at
before update on public.rooms
for each row execute function public.set_updated_at();

-- ============================================================================
-- TABEL 2 & 3: facilities & room_facilities (Normalisasi Fasilitas 1NF)
-- ============================================================================
create table public.facilities (
  id serial primary key,
  code text not null unique,
  name text not null
);

create table public.room_facilities (
  room_id text not null references public.rooms(id) on delete cascade on update cascade,
  facility_id int not null references public.facilities(id) on delete cascade,
  condition_status text not null default 'good' check (condition_status in ('good', 'issue', 'broken')),
  note text,
  primary key (room_id, facility_id)
);

-- ============================================================================
-- TABEL 4: students (Master Identitas Mahasiswa — cegah duplikasi NIM/Telp)
-- ============================================================================
create table public.students (
  id uuid primary key default gen_random_uuid(),
  nim text not null unique,
  email text not null unique,
  full_name text not null,
  study_program text not null default '',
  phone text not null,
  contact_email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_students_updated_at
before update on public.students
for each row execute function public.set_updated_at();

-- ============================================================================
-- TABEL 5: staff_users (Akun Karyawan Perpustakaan)
-- ============================================================================
create table public.staff_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  role text not null default 'staff' check (role in ('staff', 'manager')),
  password_hash text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- TABEL 6: bookings (Inti Peminjaman Awal — ramping & fokus)
-- ============================================================================
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  booking_code text not null unique,
  room_id text not null references public.rooms(id) on update cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  booking_date date not null default ((now() at time zone 'Asia/Jakarta')::date)
    check (extract(isodow from booking_date) between 1 and 5),
  start_time time not null check (start_time >= time '08:00' and start_time < time '17:00'),
  end_time time not null check (
    end_time > start_time
    and end_time <= time '17:00'
    and (end_time - start_time) <= interval '2 hours'
  ),
  member_count smallint not null check (member_count >= 3),
  purpose text not null,
  contact_email text not null default '',
  guarantee_card text not null default 'KTM' check (guarantee_card in ('KTM', 'KTP', 'SIM')),
  status text not null default 'waiting_confirmation'
    check (status in ('waiting_confirmation', 'active', 'waiting_extend', 'completed', 'cancelled')),
  is_walk_in boolean not null default false,
  confirmation_deadline_at timestamptz,
  sheet_synced_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1 mahasiswa hanya boleh memiliki 1 peminjaman aktif/menunggu dalam satu waktu.
-- Setelah status menjadi 'completed' atau 'cancelled', NIM dapat dipakai meminjam lagi di hari yang sama.
create unique index uq_bookings_active_student
  on public.bookings (student_id)
  where (status in ('waiting_confirmation', 'active', 'waiting_extend'));

create index idx_bookings_date_room
  on public.bookings (booking_date, room_id, status);

create trigger trg_bookings_updated_at
before update on public.bookings
for each row execute function public.set_updated_at();

-- ============================================================================
-- TABEL 7: booking_extensions (Normalisasi Perpanjangan — maks 1x per booking)
-- ============================================================================
create table public.booking_extensions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  new_student_id uuid not null references public.students(id) on delete restrict,
  extend_date date not null default ((now() at time zone 'Asia/Jakarta')::date)
    check (extract(isodow from extend_date) between 1 and 5),
  start_time time not null check (start_time >= time '08:00' and start_time < time '17:00'),
  end_time time not null check (
    end_time > start_time
    and end_time <= time '17:00'
    and (end_time - start_time) <= interval '2 hours'
  ),
  member_count smallint not null check (member_count >= 3),
  purpose text not null,
  contact_email text not null default '',
  guarantee_card text not null default 'KTM' check (guarantee_card in ('KTM', 'KTP', 'SIM')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  confirmation_deadline_at timestamptz,
  sheet_synced_at timestamptz,
  reviewed_by uuid references public.staff_users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 1 mahasiswa hanya boleh memiliki 1 pengajuan perpanjangan pending dalam satu waktu;
-- setelah peminjaman selesai/ditolak, NIM kembali dapat digunakan.
create unique index uq_extensions_pending_student
  on public.booking_extensions (new_student_id)
  where (status = 'pending');

-- ============================================================================
-- TABEL 8: room_time_slots (Single Source of Truth Jadwal & Anti Double-Booking)
-- ============================================================================
create table public.room_time_slots (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on update cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  extension_id uuid references public.booking_extensions(id) on delete cascade,
  slot_date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  slot_type text not null check (slot_type in ('initial', 'extension')),
  is_active boolean not null default true,

  constraint no_overlapping_slots exclude using gist (
    room_id with =,
    slot_date with =,
    tsrange((slot_date + start_time), (slot_date + end_time), '[)') with &&
  ) where (is_active = true)
);

create index idx_room_time_slots_lookup
  on public.room_time_slots (slot_date, room_id, is_active);

-- ============================================================================
-- TABEL 9: ktm_custodies (Riwayat Titip & Tukar KTM Fisik di Resepsionis Lt. 9)
-- ============================================================================
create table public.ktm_custodies (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete restrict,
  custody_type text not null check (custody_type in ('initial', 'extension_swap')),
  data_mahasiswa_verified boolean not null default false,
  ktm_verified boolean not null default false,
  is_currently_held boolean not null default true,
  received_by uuid references public.staff_users(id) on delete set null,
  received_at timestamptz not null default now(),
  returned_at timestamptz
);

create index idx_ktm_custodies_booking
  on public.ktm_custodies (booking_id, is_currently_held);

-- ============================================================================
-- TABEL 10: student_otp_codes (Login OTP @student.universitaspertamina.ac.id)
-- ============================================================================
create table public.student_otp_codes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  nim text not null,
  otp_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_student_otp_email_created
  on public.student_otp_codes (email, created_at desc);

-- ============================================================================
-- TABEL 11: audit_logs (Jejak Aktivitas Petugas Resepsionis)
-- ============================================================================
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings(id) on delete set null,
  staff_id uuid references public.staff_users(id) on delete set null,
  action text not null,
  notes text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- SEED DATA AWAL: 12 Ruangan (7.1-7.6 & 8.1-8.6) & Master Fasilitas
-- ============================================================================
insert into public.rooms (id, floor, name, furniture_type, condition_note, status)
values
  ('7.1', 7, 'RUDIS 7.1', 'Meja bundar, 6 kursi', 'AC normal, siap digunakan.', 'active'),
  ('7.2', 7, 'RUDIS 7.2', 'Sofa & meja panjang', 'AC normal, cocok untuk diskusi kelompok besar.', 'active'),
  ('7.3', 7, 'RUDIS 7.3', 'Meja bundar, 5 kursi', 'Non-AC — ventilasi normal.', 'active'),
  ('7.4', 7, 'RUDIS 7.4', 'Meja panjang, 8 kursi', 'AC normal, TV / HDMI tersedia.', 'active'),
  ('7.5', 7, 'RUDIS 7.5', 'Meja bundar, 6 kursi', 'AC mati (sedang perbaikan teknisi).', 'maintenance'),
  ('7.6', 7, 'RUDIS 7.6', 'Meja panjang, 6 kursi', 'AC normal.', 'active'),
  ('8.1', 8, 'RUDIS 8.1', 'Meja bundar, 6 kursi', 'AC normal.', 'active'),
  ('8.2', 8, 'RUDIS 8.2', 'Sofa & meja panjang', 'AC normal, spidol baru tersedia.', 'active'),
  ('8.3', 8, 'RUDIS 8.3', 'Meja bundar, 5 kursi', 'AC normal.', 'active'),
  ('8.4', 8, 'RUDIS 8.4', 'Kursi kuliah 8 unit', 'AC normal, siap digunakan.', 'active'),
  ('8.5', 8, 'RUDIS 8.5', 'Meja panjang, 6 kursi', 'AC dalam perbaikan — agak hangat.', 'active'),
  ('8.6', 8, 'RUDIS 8.6', 'Sofa & meja rendah', 'AC normal, siap digunakan.', 'active');

insert into public.facilities (code, name)
values
  ('AC', 'Air Conditioner (AC)'),
  ('WHITEBOARD', 'Whiteboard'),
  ('SPIDOL', 'Spidol'),
  ('TV_HDMI', 'TV / HDMI'),
  ('LAMPU', 'Lampu Normal');

insert into public.room_facilities (room_id, facility_id, condition_status)
select r.id, f.id,
  case
    when r.id = '7.5' and f.code = 'AC' then 'broken'
    when r.id = '8.5' and f.code = 'AC' then 'issue'
    else 'good'
  end
from public.rooms r
cross join public.facilities f
where not (r.id = '7.3' and f.code = 'AC');

-- ============================================================================
-- VIEW PUBLIK AMAN (UU PDP): Hanya tampilkan jadwal slot aktif tanpa data pribadi
-- ============================================================================
create or replace view public.public_room_schedules as
select
  rts.id,
  rts.room_id,
  rts.slot_date,
  rts.start_time,
  rts.end_time,
  rts.slot_type,
  b.status as booking_status
from public.room_time_slots rts
join public.bookings b on b.id = rts.booking_id
where rts.is_active = true
  and rts.slot_date = (now() at time zone 'Asia/Jakarta')::date;

grant select on public.public_room_schedules to anon, authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.rooms enable row level security;
alter table public.facilities enable row level security;
alter table public.room_facilities enable row level security;
alter table public.students enable row level security;
alter table public.staff_users enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_extensions enable row level security;
alter table public.room_time_slots enable row level security;
alter table public.ktm_custodies enable row level security;
alter table public.student_otp_codes enable row level security;
alter table public.audit_logs enable row level security;

create policy "Public can read rooms"
  on public.rooms for select to anon, authenticated using (true);

create policy "Public can read facilities"
  on public.facilities for select to anon, authenticated using (true);

create policy "Public can read room_facilities"
  on public.room_facilities for select to anon, authenticated using (true);

-- ============================================================================
-- PERMISSIONS: Pastikan backend (service_role) punya akses penuh pada schema public
-- ============================================================================
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

alter default privileges in schema public
  grant all on tables to service_role;
alter default privileges in schema public
  grant all on sequences to service_role;
