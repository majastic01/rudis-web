import { after, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  CLOSE_TIME,
  getJakartaClock,
  isWorkingDay,
  OPEN_TIME,
  timeToMinutes,
} from '@/lib/time';
import {
  computeLoginConfirmDeadlineIso,
  getSlotLockTime,
  planWalkInShiftCascade,
  ShiftableSlotCandidate,
  WalkInShiftCascadePlan,
} from '@/lib/bookingShift';
import { generateBookingCode, hydrateSingleBooking } from '@/lib/rudisData';
import { decryptPii, encryptPii } from '@/lib/piiCrypto';
import { broadcastRudisUpdate } from '@/lib/realtimeBroadcast';
import { sendBookingShiftedEmail } from '@/lib/mailer';
import { GUARANTEE_CARDS } from '@/types/rudis';
import type { Database } from '@/types/supabase';

export interface BookingCreateInput {
  nim: string;
  campusEmail: string;
  roomId: string;
  startTime: string;
  endTime: string;
  name: string;
  studyProgram: string;
  contactEmail: string;
  phone: string;
  memberCount: number;
  purpose: string;
  guaranteeCard: string;
  isWalkIn: boolean;
}

const NIM_REGEX = /^\d{5,15}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const GENERAL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createRoomBooking(input: BookingCreateInput): Promise<NextResponse> {
  const clock = getJakartaClock();
  if (!isWorkingDay(clock.weekday)) {
    return NextResponse.json(
      {
        ok: false,
        message: `Hari ${clock.weekday} perpustakaan tutup. Peminjaman RUDIS hanya beroperasi Senin–Jumat, 08:00–17:00 WIB.`,
      },
      { status: 400 }
    );
  }

  const openMin = timeToMinutes(OPEN_TIME);
  const closeMin = timeToMinutes(CLOSE_TIME);
  const nowMin = timeToMinutes(clock.time);

  if (nowMin < openMin || nowMin >= closeMin) {
    return NextResponse.json(
      {
        ok: false,
        message: `Saat ini pukul ${clock.time} WIB (di luar jam operasional). Layanan hanya dibuka pukul 08:00–17:00 WIB.`,
      },
      { status: 400 }
    );
  }

  const nim = input.nim.trim();
  const roomId = input.roomId.trim();
  const startTime = input.isWalkIn ? clock.time : input.startTime.trim();
  const endTime = input.endTime.trim();
  const name = input.name.trim();
  const studyProgram = input.studyProgram.trim();
  const contactEmail = input.contactEmail.trim().toLowerCase();
  const phone = input.phone.trim();
  const purpose = input.purpose.trim();
  const guaranteeCard = input.guaranteeCard.trim().toUpperCase();
  const memberCount = Number(input.memberCount);

  if (!NIM_REGEX.test(nim)) {
    return NextResponse.json(
      { ok: false, message: 'NIM wajib diisi dengan angka yang valid (5–15 digit).' },
      { status: 400 }
    );
  }
  if (!roomId) {
    return NextResponse.json({ ok: false, message: 'Ruangan wajib dipilih.' }, { status: 400 });
  }
  if (name.length < 2) {
    return NextResponse.json(
      { ok: false, message: 'Nama lengkap penanggung jawab wajib diisi.' },
      { status: 400 }
    );
  }
  if (!studyProgram) {
    return NextResponse.json(
      { ok: false, message: 'Program Studi wajib dipilih.' },
      { status: 400 }
    );
  }
  if (!GENERAL_EMAIL_REGEX.test(contactEmail)) {
    return NextResponse.json(
      { ok: false, message: 'Email Aktif wajib diisi dengan format email yang valid.' },
      { status: 400 }
    );
  }
  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 9 || phoneDigits.length > 16) {
    return NextResponse.json(
      { ok: false, message: 'Kontak WA penanggung jawab tidak valid (minimal 9 digit angka).' },
      { status: 400 }
    );
  }
  if (purpose.length < 3) {
    return NextResponse.json(
      { ok: false, message: 'Keperluan kegiatan wajib diisi.' },
      { status: 400 }
    );
  }
  if (!Number.isInteger(memberCount) || memberCount < 3) {
    return NextResponse.json(
      { ok: false, message: 'Jumlah anggota minimal 3 orang (termasuk perwakilan).' },
      { status: 400 }
    );
  }
  if (!GUARANTEE_CARDS.includes(guaranteeCard as (typeof GUARANTEE_CARDS)[number])) {
    return NextResponse.json(
      { ok: false, message: 'Kartu jaminan wajib dipilih (KTM, KTP, atau SIM).' },
      { status: 400 }
    );
  }
  if (!TIME_HHMM_REGEX.test(startTime) || !TIME_HHMM_REGEX.test(endTime)) {
    return NextResponse.json(
      { ok: false, message: 'Format jam mulai dan jam selesai harus HH:MM.' },
      { status: 400 }
    );
  }

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);

  if (startMin < openMin || endMin > closeMin || endMin <= startMin) {
    return NextResponse.json(
      {
        ok: false,
        message: 'Jam peminjaman harus antara 08:00–17:00 WIB dan jam selesai > jam mulai.',
      },
      { status: 400 }
    );
  }
  if (!input.isWalkIn && startMin < nowMin - 5) {
    return NextResponse.json(
      {
        ok: false,
        message: `Jam mulai tidak boleh lebih awal dari waktu saat ini (${clock.time} WIB).`,
      },
      { status: 400 }
    );
  }
  if (endMin - startMin < 5) {
    return NextResponse.json(
      { ok: false, message: 'Durasi peminjaman minimal 5 menit.' },
      { status: 400 }
    );
  }
  if (endMin - startMin > 120) {
    return NextResponse.json(
      { ok: false, message: 'Durasi peminjaman maksimal 2 jam (120 menit).' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  // 1. Cek status ruangan
  const { data: roomRow, error: roomErr } = await supabase
    .from('rooms')
    .select('id, status')
    .eq('id', roomId)
    .maybeSingle();

  if (roomErr || !roomRow) {
    return NextResponse.json(
      { ok: false, message: 'Ruang diskusi tidak ditemukan.' },
      { status: 404 }
    );
  }
  if (roomRow.status === 'maintenance') {
    return NextResponse.json(
      { ok: false, message: `RUDIS ${roomId} sedang dalam status maintenance.` },
      { status: 400 }
    );
  }

  // 2. Ambil atau perbarui profil mahasiswa (terenkripsi AES-256-GCM)
  const { data: existingStudent, error: studentErr } = await supabase
    .from('students')
    .select('id')
    .eq('nim', nim)
    .maybeSingle();

  if (studentErr) {
    return NextResponse.json(
      { ok: false, message: 'Gagal memeriksa profil mahasiswa.' },
      { status: 500 }
    );
  }

  const encName = encryptPii(name);
  const encPhone = encryptPii(phone);
  const encContactEmail = encryptPii(contactEmail);
  const encPurpose = encryptPii(purpose);

  let studentId = existingStudent?.id;
  if (studentId) {
    const { error: updErr } = await supabase
      .from('students')
      .update({
        full_name: encName,
        study_program: studyProgram,
        phone: encPhone,
        contact_email: encContactEmail,
      })
      .eq('id', studentId);

    if (updErr) {
      return NextResponse.json(
        { ok: false, message: 'Gagal memperbarui data profil mahasiswa.' },
        { status: 500 }
      );
    }
  } else {
    const { data: createdStudent, error: insStudentErr } = await supabase
      .from('students')
      .insert({
        nim,
        email: input.campusEmail,
        full_name: encName,
        study_program: studyProgram,
        phone: encPhone,
        contact_email: encContactEmail,
      })
      .select('id')
      .single();

    if (insStudentErr || !createdStudent) {
      return NextResponse.json(
        { ok: false, message: 'Gagal menyimpan data mahasiswa ke database.' },
        { status: 500 }
      );
    }
    studentId = createdStudent.id;
  }

  // 3. Validasi 1 NIM maksimal 1 peminjaman aktif/menunggu
  const [{ data: busyBooking }, { data: busyExtend }] = await Promise.all([
    supabase
      .from('bookings')
      .select('id, booking_code')
      .eq('student_id', studentId)
      .in('status', ['waiting_confirmation', 'active', 'waiting_extend'])
      .limit(1)
      .maybeSingle(),
    supabase
      .from('booking_extensions')
      .select('id')
      .eq('new_student_id', studentId)
      .eq('status', 'pending')
      .limit(1)
      .maybeSingle(),
  ]);

  if (busyBooking) {
    return NextResponse.json(
      {
        ok: false,
        message: `NIM ${nim} masih memiliki peminjaman aktif/menunggu (${busyBooking.booking_code}). Selesaikan atau batalkan sesi sebelumnya terlebih dahulu.`,
      },
      { status: 409 }
    );
  }
  if (busyExtend) {
    return NextResponse.json(
      {
        ok: false,
        message: `NIM ${nim} sedang terdaftar sebagai perwakilan perpanjangan yang menunggu konfirmasi.`,
      },
      { status: 409 }
    );
  }

  // 4. Cek kunci tertahan dari hari sebelumnya & jadwal di room_time_slots hari ini
  const [{ data: heldCarryover }, { data: existingSlots, error: existingSlotsErr }] =
    await Promise.all([
      supabase
        .from('bookings')
        .select('booking_code, booking_date')
        .eq('room_id', roomId)
        .lt('booking_date', clock.date)
        .in('status', ['active', 'waiting_extend'])
        .limit(1)
        .maybeSingle(),
      supabase
        .from('room_time_slots')
        .select(
          'id, booking_id, start_time, end_time, slot_type, bookings!inner(status, is_walk_in)'
        )
        .eq('room_id', roomId)
        .eq('slot_date', clock.date)
        .eq('is_active', true),
    ]);

  if (existingSlotsErr) {
    console.error('Check existing slots error:', existingSlotsErr);
    return NextResponse.json(
      { ok: false, message: 'Gagal memeriksa ketersediaan slot di database.' },
      { status: 500 }
    );
  }

  if (heldCarryover) {
    return NextResponse.json(
      {
        ok: false,
        message: `RUDIS ${roomId} sementara belum dapat dipinjam karena kunci sesi tanggal ${heldCarryover.booking_date} (${heldCarryover.booking_code}) belum dikembalikan ke Sirkulasi Lt. 9.`,
      },
      { status: 409 }
    );
  }

  let shiftPlan: WalkInShiftCascadePlan = { ok: true, shifts: [], cancellations: [] };

  if (input.isWalkIn) {
    const candidates: ShiftableSlotCandidate[] = (existingSlots || []).map((s) => {
      const joined = s.bookings as unknown as
        | { status: ShiftableSlotCandidate['bookingStatus']; is_walk_in?: boolean }
        | { status: ShiftableSlotCandidate['bookingStatus']; is_walk_in?: boolean }[]
        | null;
      const meta = Array.isArray(joined) ? joined[0] : joined;
      return {
        slotId: s.id,
        bookingId: s.booking_id,
        startTime: s.start_time.slice(0, 5),
        endTime: s.end_time.slice(0, 5),
        slotType: s.slot_type,
        bookingStatus: meta?.status || 'waiting_confirmation',
        isWalkIn: Boolean(meta?.is_walk_in),
      };
    });

    shiftPlan = planWalkInShiftCascade(candidates, startMin, endMin, nowMin, CLOSE_TIME);
    if (!shiftPlan.ok) {
      return NextResponse.json(
        {
          ok: false,
          message:
            shiftPlan.conflictReason ||
            `Slot ${startTime}–${endTime} WIB di RUDIS ${roomId} sudah terkunci dan tidak dapat digeser.`,
        },
        { status: 409 }
      );
    }
  } else {
    // Booking reguler (login) tidak boleh menggeser booking lain
    const hasConflict = (existingSlots || []).some((s) => {
      const sStart = timeToMinutes(s.start_time.slice(0, 5));
      const sEnd = timeToMinutes(s.end_time.slice(0, 5));
      return startMin < sEnd && endMin > sStart;
    });

    if (hasConflict) {
      return NextResponse.json(
        {
          ok: false,
          message: `Slot ${startTime}–${endTime} WIB di RUDIS ${roomId} sudah terisi. Silakan pilih jam atau ruangan lain.`,
        },
        { status: 409 }
      );
    }
  }

  // 5. Insert booking + room_time_slots (+ pergeseran otomatis Walk-in bila diperlukan)
  let bookingCode = generateBookingCode(roomId, clock.date);
  const referenceNowMs = clock.isOverridden
    ? new Date(`${clock.date}T${clock.time}:00+07:00`).getTime()
    : Date.now();
  // Batas peringatan: 30 detik untuk Walk-in QR meja Lt. 9, 5 menit sejak jam mulai untuk booking login
  const confirmationDeadlineAt = input.isWalkIn
    ? new Date(referenceNowMs + 30 * 1000).toISOString()
    : computeLoginConfirmDeadlineIso(clock.date, startTime, referenceNowMs);

  const needsWalkInShift =
    input.isWalkIn && (shiftPlan.shifts.length > 0 || shiftPlan.cancellations.length > 0);

  let insertedBooking: Database['public']['Tables']['bookings']['Row'] | null = null;

  if (needsWalkInShift) {
    const rpcShifts = shiftPlan.shifts.map((s) => ({
      bookingId: s.bookingId,
      slotId: s.slotId,
      newStart: s.newStartTime,
      newEnd: s.newEndTime,
      newDeadline: computeLoginConfirmDeadlineIso(clock.date, s.newStartTime, referenceNowMs),
    }));
    const rpcCancellations = shiftPlan.cancellations.map((c) => ({
      bookingId: c.bookingId,
      slotId: c.slotId,
      reason: c.reason,
    }));

    let rpcNotFound = false;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: rpcRow, error: rpcErr } = await supabase.rpc('apply_walkin_shift_and_insert', {
        p_booking_code: bookingCode,
        p_room_id: roomId,
        p_student_id: studentId,
        p_booking_date: clock.date,
        p_start_time: startTime,
        p_end_time: endTime,
        p_member_count: memberCount,
        p_purpose: encPurpose,
        p_contact_email: encContactEmail,
        p_guarantee_card: guaranteeCard,
        p_deadline: confirmationDeadlineAt,
        p_shifts: rpcShifts,
        p_cancellations: rpcCancellations,
      });

      if (!rpcErr && rpcRow) {
        insertedBooking = rpcRow;
        break;
      }

      if (rpcErr?.code === 'PGRST202' || rpcErr?.code === '42883') {
        rpcNotFound = true;
        break;
      }

      if (rpcErr?.code === '23P01') {
        return NextResponse.json(
          {
            ok: false,
            message: `Jadwal RUDIS ${roomId} baru saja berubah secara bersamaan. Silakan muat ulang dan coba lagi.`,
          },
          { status: 409 }
        );
      }

      if (rpcErr?.code === '23505') {
        if (rpcErr.message?.includes('uq_bookings_active_student')) {
          return NextResponse.json(
            {
              ok: false,
              message: `NIM ${nim} masih memiliki peminjaman aktif/menunggu.`,
            },
            { status: 409 }
          );
        }
        bookingCode = generateBookingCode(roomId, clock.date);
        continue;
      }

      console.error('RPC apply_walkin_shift_and_insert error:', rpcErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal menyimpan peminjaman Walk-in & menggeser jadwal.' },
        { status: 500 }
      );
    }

    // Fallback aman bila fungsi SQL migrate_booking_shift_rule.sql belum dijalankan di Supabase
    if (rpcNotFound && !insertedBooking) {
      for (const c of rpcCancellations) {
        if (c.slotId) {
          await supabase.from('room_time_slots').update({ is_active: false }).eq('id', c.slotId);
        }
        if (c.bookingId) {
          await supabase
            .from('bookings')
            .update({
              status: 'cancelled',
              cancel_reason: c.reason,
              confirmation_deadline_at: null,
            })
            .eq('id', c.bookingId)
            .eq('status', 'waiting_confirmation');
        }
      }

      for (const s of rpcShifts) {
        if (s.slotId) {
          await supabase.from('room_time_slots').update({ is_active: false }).eq('id', s.slotId);
        }
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        const { data: inserted, error: insertErr } = await supabase
          .from('bookings')
          .insert({
            booking_code: bookingCode,
            room_id: roomId,
            student_id: studentId,
            booking_date: clock.date,
            start_time: startTime,
            end_time: endTime,
            member_count: memberCount,
            purpose: encPurpose,
            contact_email: encContactEmail,
            guarantee_card: guaranteeCard as 'KTM' | 'KTP' | 'SIM',
            status: 'waiting_confirmation',
            is_walk_in: true,
            confirmation_deadline_at: confirmationDeadlineAt,
          })
          .select('*')
          .single();

        if (!insertErr && inserted) {
          insertedBooking = inserted;
          break;
        }
        if (insertErr?.code === '23505') {
          if (insertErr.message?.includes('uq_bookings_active_student')) {
            return NextResponse.json(
              { ok: false, message: `NIM ${nim} masih memiliki peminjaman aktif/menunggu.` },
              { status: 409 }
            );
          }
          bookingCode = generateBookingCode(roomId, clock.date);
          continue;
        }
        console.error('Fallback Walk-in insert error:', insertErr);
        return NextResponse.json(
          { ok: false, message: 'Gagal membuat booking Walk-in di database.' },
          { status: 500 }
        );
      }

      if (insertedBooking) {
        await supabase.from('room_time_slots').insert({
          room_id: roomId,
          booking_id: insertedBooking.id,
          slot_date: clock.date,
          start_time: startTime,
          end_time: endTime,
          slot_type: 'initial',
          is_active: true,
        });
      }

      for (const s of rpcShifts) {
        if (s.bookingId) {
          await supabase
            .from('bookings')
            .update({
              start_time: s.newStart,
              end_time: s.newEnd,
              confirmation_deadline_at: s.newDeadline,
            })
            .eq('id', s.bookingId)
            .eq('status', 'waiting_confirmation');
        }
        if (s.slotId) {
          await supabase
            .from('room_time_slots')
            .update({
              start_time: s.newStart,
              end_time: s.newEnd,
              is_active: true,
            })
            .eq('id', s.slotId);
        }
      }
    }
  } else {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: inserted, error: insertErr } = await supabase
        .from('bookings')
        .insert({
          booking_code: bookingCode,
          room_id: roomId,
          student_id: studentId,
          booking_date: clock.date,
          start_time: startTime,
          end_time: endTime,
          member_count: memberCount,
          purpose: encPurpose,
          contact_email: encContactEmail,
          guarantee_card: guaranteeCard as 'KTM' | 'KTP' | 'SIM',
          status: 'waiting_confirmation',
          is_walk_in: input.isWalkIn,
          confirmation_deadline_at: confirmationDeadlineAt,
        })
        .select('*')
        .single();

      if (!insertErr && inserted) {
        insertedBooking = inserted;
        break;
      }

      if (insertErr?.code === '23505') {
        if (insertErr.message?.includes('uq_bookings_active_student')) {
          return NextResponse.json(
            {
              ok: false,
              message: `NIM ${nim} masih memiliki peminjaman aktif/menunggu.`,
            },
            { status: 409 }
          );
        }
        bookingCode = generateBookingCode(roomId, clock.date);
        continue;
      }

      console.error('Insert booking error:', insertErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal membuat booking di database.' },
        { status: 500 }
      );
    }

    if (!insertedBooking) {
      return NextResponse.json(
        { ok: false, message: 'Gagal menerbitkan kode booking unik. Silakan coba lagi.' },
        { status: 500 }
      );
    }

    const { error: slotErr } = await supabase.from('room_time_slots').insert({
      room_id: roomId,
      booking_id: insertedBooking.id,
      slot_date: clock.date,
      start_time: startTime,
      end_time: endTime,
      slot_type: 'initial',
      is_active: true,
    });

    if (slotErr) {
      await supabase.from('bookings').delete().eq('id', insertedBooking.id);
      const isOverlap =
        slotErr.code === '23P01' || slotErr.message?.includes('no_overlapping_slots');
      return NextResponse.json(
        {
          ok: false,
          message: isOverlap
            ? `Slot ${startTime}–${endTime} di RUDIS ${roomId} baru saja dibooking kelompok lain.`
            : 'Gagal mengunci jadwal ruangan.',
        },
        { status: isOverlap ? 409 : 500 }
      );
    }
  }

  if (!insertedBooking) {
    return NextResponse.json(
      { ok: false, message: 'Gagal menerbitkan kode booking unik. Silakan coba lagi.' },
      { status: 500 }
    );
  }

  // Catat audit & kirim email notifikasi non-blocking bagi pemesan yang bergeser / terbatalkan
  const affectedIds = [
    ...shiftPlan.shifts.map((s) => s.bookingId),
    ...shiftPlan.cancellations.map((c) => c.bookingId),
  ].filter((id): id is string => Boolean(id));

  if (affectedIds.length > 0) {
    const { data: affectedRows } = await supabase
      .from('bookings')
      .select('id, booking_code, student_id, contact_email')
      .in('id', affectedIds);

    const studentIds = Array.from(new Set((affectedRows || []).map((r) => r.student_id)));
    const { data: studentProfiles } =
      studentIds.length > 0
        ? await supabase
            .from('students')
            .select('id, email, full_name, contact_email')
            .in('id', studentIds)
        : { data: [] };

    const bookingMetaMap = new Map((affectedRows || []).map((r) => [r.id, r]));
    const studentProfileMap = new Map((studentProfiles || []).map((s) => [s.id, s]));

    const auditEntries: Array<{ booking_id: string; action: string; notes: string }> = [
      {
        booking_id: insertedBooking.id,
        action: 'walkin_qr_requested',
        notes: `Walk-in QR RUDIS ${roomId} (${startTime}–${endTime}) diajukan oleh ${name} (${nim}), menggeser ${shiftPlan.shifts.length} booking & membatalkan ${shiftPlan.cancellations.length} booking melewati batas tutup.`,
      },
    ];

    const emailJobs: Array<() => Promise<void>> = [];

    for (const sh of shiftPlan.shifts) {
      if (!sh.bookingId) continue;
      const bMeta = bookingMetaMap.get(sh.bookingId);
      const stMeta = bMeta ? studentProfileMap.get(bMeta.student_id) : undefined;

      auditEntries.push({
        booking_id: sh.bookingId,
        action: 'booking_shifted_by_walkin',
        notes: `Jadwal ${bMeta?.booking_code || sh.bookingId} digeser otomatis dari ${sh.oldStartTime}–${sh.oldEndTime} menjadi ${sh.newStartTime}–${sh.newEndTime} WIB karena Walk-in ${insertedBooking.booking_code} sebelum T-30m.`,
      });

      if (bMeta && stMeta) {
        const repName = decryptPii(stMeta.full_name) || 'Mahasiswa Universitas Pertamina';
        const activeEmail = decryptPii(bMeta.contact_email || stMeta.contact_email);
        const recipients = [stMeta.email, activeEmail].filter(Boolean);
        emailJobs.push(async () => {
          try {
            await sendBookingShiftedEmail({
              recipientEmails: recipients,
              recipientName: repName,
              bookingCode: bMeta.booking_code,
              roomId,
              bookingDate: clock.date,
              oldStartTime: sh.oldStartTime,
              oldEndTime: sh.oldEndTime,
              newStartTime: sh.newStartTime,
              newEndTime: sh.newEndTime,
              action: sh.wasTrimmed ? 'trimmed' : 'shifted',
            });
          } catch (mailErr) {
            console.warn(
              'Shift notification email skipped:',
              mailErr instanceof Error ? mailErr.message : mailErr
            );
          }
        });
      }
    }

    for (const cx of shiftPlan.cancellations) {
      if (!cx.bookingId) continue;
      const bMeta = bookingMetaMap.get(cx.bookingId);
      const stMeta = bMeta ? studentProfileMap.get(bMeta.student_id) : undefined;

      auditEntries.push({
        booking_id: cx.bookingId,
        action: 'booking_cancelled_by_walkin_shift',
        notes: `${bMeta?.booking_code || cx.bookingId} (${cx.oldStartTime}–${cx.oldEndTime}) dibatalkan otomatis karena tergeser Walk-in ${insertedBooking.booking_code} melewati batas jam operasional.`,
      });

      if (bMeta && stMeta) {
        const repName = decryptPii(stMeta.full_name) || 'Mahasiswa Universitas Pertamina';
        const activeEmail = decryptPii(bMeta.contact_email || stMeta.contact_email);
        const recipients = [stMeta.email, activeEmail].filter(Boolean);
        emailJobs.push(async () => {
          try {
            await sendBookingShiftedEmail({
              recipientEmails: recipients,
              recipientName: repName,
              bookingCode: bMeta.booking_code,
              roomId,
              bookingDate: clock.date,
              oldStartTime: cx.oldStartTime,
              oldEndTime: cx.oldEndTime,
              action: 'cancelled',
              cancelReason: cx.reason,
            });
          } catch (mailErr) {
            console.warn(
              'Cancel shift email skipped:',
              mailErr instanceof Error ? mailErr.message : mailErr
            );
          }
        });
      }
    }

    await supabase.from('audit_logs').insert(auditEntries);

    if (emailJobs.length > 0) {
      const dispatchEmails = async () => {
        await Promise.all(emailJobs.map((job) => job()));
      };
      try {
        after(dispatchEmails);
      } catch {
        void dispatchEmails();
      }
    }
  } else {
    await supabase.from('audit_logs').insert({
      booking_id: insertedBooking.id,
      action: input.isWalkIn ? 'walkin_qr_requested' : 'booking_created',
      notes: `${input.isWalkIn ? 'Walk-in QR' : 'Booking'} RUDIS ${roomId} (${startTime}–${endTime}) diajukan oleh ${name} (${nim}).`,
    });
  }

  await broadcastRudisUpdate(input.isWalkIn ? 'walkin_created' : 'booking_created');

  const hydrated = await hydrateSingleBooking(supabase, insertedBooking, true);
  if (!hydrated) {
    return NextResponse.json(
      { ok: false, message: 'Booking terbuat, tetapi gagal memuat detail tiket.' },
      { status: 500 }
    );
  }

  const shiftSummaryParts: string[] = [];
  if (shiftPlan.shifts.length > 0) {
    shiftSummaryParts.push(`${shiftPlan.shifts.length} booking tentatif digeser otomatis`);
  }
  if (shiftPlan.cancellations.length > 0) {
    shiftSummaryParts.push(`${shiftPlan.cancellations.length} booking melewati batas tutup & di-reset`);
  }
  const shiftNote = shiftSummaryParts.length > 0 ? ` (${shiftSummaryParts.join(', ')}).` : '';
  const lockHint = !input.isWalkIn ? getSlotLockTime(startTime) : '';

  return NextResponse.json({
    ok: true,
    message: input.isWalkIn
      ? `Kode Walk-in ${insertedBooking.booking_code} terbit! Segera tunjukkan ke petugas Lt. 9 dalam 30 detik beserta KTM fisik & cek SIUP.${shiftNote}`
      : `Booking ${insertedBooking.booking_code} berhasil dibuat! Jadwal baru terkunci H-30 menit (${lockHint} WIB); konfirmasi ke Sirkulasi Lt. 9 maks. 5 menit setelah jam mulai (${startTime} WIB).`,
    booking: hydrated,
  });
}
