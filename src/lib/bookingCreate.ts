import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  CLOSE_TIME,
  getJakartaClock,
  isWorkingDay,
  OPEN_TIME,
  timeToMinutes,
} from '@/lib/time';
import { generateBookingCode, hydrateSingleBooking } from '@/lib/rudisData';
import { encryptPii } from '@/lib/piiCrypto';
import { broadcastRudisUpdate } from '@/lib/realtimeBroadcast';
import { GUARANTEE_CARDS } from '@/types/rudis';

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

  // 4. Cek kunci tertahan dari hari sebelumnya & bentrok jadwal di room_time_slots hari ini
  const [{ data: heldCarryover }, { data: existingSlots }] = await Promise.all([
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
      .select('start_time, end_time')
      .eq('room_id', roomId)
      .eq('slot_date', clock.date)
      .eq('is_active', true),
  ]);

  if (heldCarryover) {
    return NextResponse.json(
      {
        ok: false,
        message: `RUDIS ${roomId} sementara belum dapat dipinjam karena kunci sesi tanggal ${heldCarryover.booking_date} (${heldCarryover.booking_code}) belum dikembalikan ke Resepsionis Lt. 9.`,
      },
      { status: 409 }
    );
  }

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

  // 5. Insert booking + room_time_slots (anti double-booking level PostgreSQL GIST)
  let bookingCode = generateBookingCode(roomId, clock.date);
  // Batas peringatan: 30 detik untuk Walk-in QR meja Lt. 9, 10 menit untuk booking reguler
  const confirmationDeadlineAt = new Date(
    Date.now() + (input.isWalkIn ? 30 * 1000 : 10 * 60 * 1000)
  ).toISOString();

  let insertedBooking = null;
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
    const isOverlap = slotErr.code === '23P01' || slotErr.message?.includes('no_overlapping_slots');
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

  await supabase.from('audit_logs').insert({
    booking_id: insertedBooking.id,
    action: input.isWalkIn ? 'walkin_qr_requested' : 'booking_created',
    notes: `${input.isWalkIn ? 'Walk-in QR' : 'Booking'} RUDIS ${roomId} (${startTime}–${endTime}) diajukan oleh ${name} (${nim}).`,
  });

  await broadcastRudisUpdate(input.isWalkIn ? 'walkin_created' : 'booking_created');

  const hydrated = await hydrateSingleBooking(supabase, insertedBooking, true);
  if (!hydrated) {
    return NextResponse.json(
      { ok: false, message: 'Booking terbuat, tetapi gagal memuat detail tiket.' },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: input.isWalkIn
      ? `Kode Walk-in ${insertedBooking.booking_code} terbit! Segera tunjukkan ke petugas Lt. 9 dalam 30 detik beserta KTM fisik & cek SIUP.`
      : `Booking ${insertedBooking.booking_code} berhasil dibuat! Segera konfirmasi ke Resepsionis Lt. 9 dalam 10 menit.`,
    booking: hydrated,
  });
}
