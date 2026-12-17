import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  getStudentFromCookie,
  hashExtendAuthOtpCode,
  timingSafeEqualHex,
} from '@/lib/authSession';
import {
  CLOSE_TIME,
  getJakartaClock,
  isWorkingDay,
  OPEN_TIME,
  timeToMinutes,
} from '@/lib/time';
import { hydrateSingleBooking } from '@/lib/rudisData';
import { encryptPii } from '@/lib/piiCrypto';
import { broadcastRudisUpdate } from '@/lib/realtimeBroadcast';
import {
  checkRepNimAvailability,
  evaluateExtendWindow,
  findNextBlockingSlot,
  upsertExtendedRepStudent,
} from '@/lib/extendRules';
import { GUARANTEE_CARDS } from '@/types/rudis';

interface ExtendBody {
  bookingId?: string;
  newRepNim?: string;
  otpCode?: string;
  newEndTime?: string;
  newRepName?: string;
  newRepStudyProgram?: string;
  newRepEmail?: string;
  newRepPhone?: string;
  memberCount?: number;
  purpose?: string;
  guaranteeCard?: string;
}

const NIM_REGEX = /^\d{5,15}$/;
const OTP_REGEX = /^\d{6}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const GENERAL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_OTP_ATTEMPTS = 5;

export async function POST(req: Request) {
  try {
    const session = await getStudentFromCookie();
    if (!session?.nim) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Silakan login sebagai peminjam sesi awal terlebih dahulu.',
        },
        { status: 401 }
      );
    }

    const clock = getJakartaClock();
    if (!isWorkingDay(clock.weekday)) {
      return NextResponse.json(
        {
          ok: false,
          message: `Hari ${clock.weekday} perpustakaan tutup. Layanan RUDIS beroperasi Senin–Jumat, 08:00–17:00 WIB.`,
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
          message: `Saat ini pukul ${clock.time} WIB (di luar jam operasional 08:00–17:00 WIB).`,
        },
        { status: 400 }
      );
    }

    const body = (await req.json()) as ExtendBody;
    const bookingId = (body.bookingId || '').trim();
    const newRepNim = (body.newRepNim || '').trim();
    const otpCode = (body.otpCode || '').trim();
    const newEndTime = (body.newEndTime || '').trim();
    const newRepName = (body.newRepName || '').trim();
    const newRepStudyProgram = (body.newRepStudyProgram || '').trim();
    const newRepEmail = (body.newRepEmail || '').trim().toLowerCase();
    const newRepPhone = (body.newRepPhone || '').trim();
    const purpose = (body.purpose || '').trim();
    const guaranteeCard = (body.guaranteeCard || '').trim().toUpperCase();
    const memberCount = Number(body.memberCount);

    if (!bookingId) {
      return NextResponse.json(
        { ok: false, message: 'Sesi peminjaman aktif tidak ditemukan.' },
        { status: 400 }
      );
    }
    if (!NIM_REGEX.test(newRepNim)) {
      return NextResponse.json(
        { ok: false, message: 'NIM perwakilan baru wajib berupa angka yang valid.' },
        { status: 400 }
      );
    }
    if (newRepNim === session.nim) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Perwakilan baru wajib menggunakan NIM yang berbeda dari peminjam sesi awal.',
        },
        { status: 400 }
      );
    }
    if (!OTP_REGEX.test(otpCode)) {
      return NextResponse.json(
        { ok: false, message: 'Kode OTP Surat Kuasa wajib berupa 6 digit angka.' },
        { status: 400 }
      );
    }
    if (!TIME_HHMM_REGEX.test(newEndTime)) {
      return NextResponse.json(
        { ok: false, message: 'Format jam selesai perpanjangan harus HH:MM.' },
        { status: 400 }
      );
    }
    if (newRepName.length < 2) {
      return NextResponse.json(
        { ok: false, message: 'Nama lengkap perwakilan baru wajib diisi.' },
        { status: 400 }
      );
    }
    if (!newRepStudyProgram) {
      return NextResponse.json(
        { ok: false, message: 'Program Studi perwakilan baru wajib dipilih.' },
        { status: 400 }
      );
    }
    if (!GENERAL_EMAIL_REGEX.test(newRepEmail)) {
      return NextResponse.json(
        { ok: false, message: 'Email Aktif perwakilan baru wajib valid.' },
        { status: 400 }
      );
    }
    if (newRepPhone.replace(/\D/g, '').length < 9) {
      return NextResponse.json(
        { ok: false, message: 'Kontak WA penanggung jawab baru minimal 9 digit angka.' },
        { status: 400 }
      );
    }
    if (purpose.length < 3) {
      return NextResponse.json(
        { ok: false, message: 'Keperluan kegiatan perpanjangan wajib diisi.' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(memberCount) || memberCount < 3) {
      return NextResponse.json(
        { ok: false, message: 'Jumlah anggota minimal 3 orang.' },
        { status: 400 }
      );
    }
    if (!GUARANTEE_CARDS.includes(guaranteeCard as (typeof GUARANTEE_CARDS)[number])) {
      return NextResponse.json(
        { ok: false, message: 'Kartu jaminan wajib dipilih (KTM, KTP, atau SIM).' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // 1. Cek sesi aktif milik peminjam awal (akun yang login)
    const [{ data: initialStudent }, { data: bookingRow, error: bookErr }] = await Promise.all([
      supabase.from('students').select('id, nim').eq('nim', session.nim).maybeSingle(),
      supabase.from('bookings').select('*').eq('id', bookingId).maybeSingle(),
    ]);

    if (bookErr || !bookingRow || bookingRow.booking_date !== clock.date || bookingRow.status !== 'active') {
      return NextResponse.json(
        { ok: false, message: 'Sesi peminjaman tidak ditemukan atau tidak berstatus aktif.' },
        { status: 404 }
      );
    }

    if (!initialStudent?.id || bookingRow.student_id !== initialStudent.id) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Hanya akun peminjam sesi awal yang sedang memakai ruangan ini yang berhak mengajukan perpanjangan.',
        },
        { status: 403 }
      );
    }

    if (bookingRow.is_walk_in) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Peminjaman ini dibuat melalui jalur Walk-in QR. Perpanjangan wajib dilakukan konsisten melalui tab Perpanjangan Walk-in dengan scan QR hari ini di meja resepsionis Lt. 9.',
        },
        { status: 400 }
      );
    }

    // 2. Pastikan maksimal 1x perpanjangan & belum ada perpanjangan pending/approved
    const { data: existingExts } = await supabase
      .from('booking_extensions')
      .select('id, status')
      .eq('booking_id', bookingRow.id);

    if ((existingExts || []).some((e) => e.status === 'approved' || e.status === 'pending')) {
      return NextResponse.json(
        { ok: false, message: 'Maksimal perpanjangan hanya 1 kali per peminjaman.' },
        { status: 409 }
      );
    }

    // 3. Evaluasi jendela waktu perpanjangan (durasi berjalan > 1 jam & celah booking berikutnya)
    const startTime = bookingRow.start_time.slice(0, 5);
    const initialEndTime = bookingRow.end_time.slice(0, 5);
    const initialEndMin = timeToMinutes(initialEndTime);
    const newEndMin = timeToMinutes(newEndTime);

    const nextBlocking = await findNextBlockingSlot(
      supabase,
      bookingRow.room_id,
      bookingRow.id,
      clock.date,
      initialEndTime
    );
    const evaluation = evaluateExtendWindow(startTime, initialEndTime, nowMin, nextBlocking);

    if (evaluation.isAtClosing) {
      return NextResponse.json(
        { ok: false, message: 'Sesi berakhir tepat pada jam tutup perpustakaan (17:00 WIB).' },
        { status: 400 }
      );
    }
    if (evaluation.isBlockedByNextBooking && nextBlocking) {
      return NextResponse.json(
        {
          ok: false,
          message: `RUDIS ${bookingRow.room_id} sudah dibooking pada pukul ${nextBlocking.startTime}–${nextBlocking.endTime} WIB sehingga tidak dapat diperpanjang.`,
        },
        { status: 409 }
      );
    }
    if (!evaluation.canExtendByDuration) {
      return NextResponse.json(
        {
          ok: false,
          message: `Baru berjalan ${evaluation.elapsedMinutes} menit. Perpanjangan diajukan setelah pemakaian mencapai > 1 jam.`,
        },
        { status: 400 }
      );
    }
    if (newEndMin < initialEndMin + 5 || newEndMin > closeMin) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Jam selesai perpanjangan minimal +5 menit setelah sesi awal dan maksimal pukul 17:00 WIB.',
        },
        { status: 400 }
      );
    }
    if (newEndMin - initialEndMin > 120) {
      return NextResponse.json(
        { ok: false, message: 'Tambahan durasi perpanjangan maksimal 2 jam (120 menit).' },
        { status: 400 }
      );
    }

    // 4. Cek bentrok jadwal di room_time_slots sebelum memvalidasi OTP (agar OTP tidak hangus jika slot terisi)
    const { data: existingSlots } = await supabase
      .from('room_time_slots')
      .select('booking_id, start_time, end_time')
      .eq('room_id', bookingRow.room_id)
      .eq('slot_date', clock.date)
      .eq('is_active', true);

    const conflictSlot = (existingSlots || []).find((s) => {
      if (s.booking_id === bookingRow.id) return false;
      const sStart = timeToMinutes(s.start_time.slice(0, 5));
      const sEnd = timeToMinutes(s.end_time.slice(0, 5));
      return initialEndMin < sEnd && newEndMin > sStart;
    });

    if (conflictSlot) {
      return NextResponse.json(
        {
          ok: false,
          message: `RUDIS ${bookingRow.room_id} sudah dibooking pada pukul ${conflictSlot.start_time.slice(
            0,
            5
          )}–${conflictSlot.end_time.slice(
            0,
            5
          )} WIB. Batas maksimal selesai perpanjangan saat ini: ${evaluation.maxExtendEndTime} WIB.`,
        },
        { status: 409 }
      );
    }

    // 5. Pastikan NIM perwakilan baru tidak sedang memiliki peminjaman/antrean aktif di ruangan lain
    const repAvailability = await checkRepNimAvailability(supabase, newRepNim);
    if (!repAvailability.ok) {
      return NextResponse.json(
        { ok: false, message: repAvailability.message || 'NIM perwakilan baru sedang aktif meminjam ruangan lain.' },
        { status: 409 }
      );
    }

    // 6. Verifikasi Kode OTP Surat Kuasa milik perwakilan baru (domain-separated dari OTP login)
    const repCampusEmail = `${newRepNim}@student.universitaspertamina.ac.id`;
    const { data: otpRecord, error: otpLookupErr } = await supabase
      .from('student_otp_codes')
      .select('id, otp_hash, attempts, expires_at')
      .eq('email', repCampusEmail)
      .is('used_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (otpLookupErr) {
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa Kode OTP Surat Kuasa di database.' },
        { status: 500 }
      );
    }
    if (!otpRecord) {
      return NextResponse.json(
        {
          ok: false,
          message: `Belum ada Kode OTP Surat Kuasa aktif untuk NIM ${newRepNim}. Klik "Kirim OTP Kuasa" terlebih dahulu.`,
        },
        { status: 400 }
      );
    }
    if (new Date(otpRecord.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, message: 'Kode OTP Surat Kuasa sudah kedaluwarsa. Minta kode baru.' },
        { status: 400 }
      );
    }
    if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        { ok: false, message: 'Terlalu banyak percobaan OTP salah. Minta Kode Surat Kuasa baru.' },
        { status: 429 }
      );
    }

    const expectedHash = hashExtendAuthOtpCode(bookingRow.id, newRepNim, otpCode);
    const isOtpValid = timingSafeEqualHex(otpRecord.otp_hash, expectedHash);
    if (!isOtpValid) {
      const nextAttempts = otpRecord.attempts + 1;
      await supabase
        .from('student_otp_codes')
        .update({ attempts: nextAttempts })
        .eq('id', otpRecord.id);

      const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
      return NextResponse.json(
        {
          ok: false,
          message:
            remaining > 0
              ? `Kode OTP Surat Kuasa salah. Sisa percobaan: ${remaining} kali.`
              : 'Kode OTP salah terlalu banyak. Silakan minta Kode Surat Kuasa baru.',
        },
        { status: 401 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data: consumedOtp, error: consumeErr } = await supabase
      .from('student_otp_codes')
      .update({ used_at: nowIso })
      .eq('id', otpRecord.id)
      .is('used_at', null)
      .select('id')
      .maybeSingle();

    if (consumeErr || !consumedOtp) {
      return NextResponse.json(
        { ok: false, message: 'Kode OTP Surat Kuasa sudah digunakan. Silakan minta kode baru.' },
        { status: 400 }
      );
    }

    // 7. Upsert profil perwakilan baru (atas akun & NIM Mahasiswa B, PII terenkripsi AES-256-GCM)
    const newStudentId = await upsertExtendedRepStudent(
      supabase,
      repAvailability.studentId,
      {
        nim: newRepNim,
        name: newRepName,
        studyProgram: newRepStudyProgram,
        contactEmail: newRepEmail,
        phone: newRepPhone,
      }
    );

    const encPurpose = encryptPii(purpose);
    const encContactEmail = encryptPii(newRepEmail);
    const confirmationDeadlineAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    await supabase
      .from('booking_extensions')
      .delete()
      .eq('booking_id', bookingRow.id)
      .eq('status', 'rejected');

    const { data: insertedExt, error: insExtErr } = await supabase
      .from('booking_extensions')
      .insert({
        booking_id: bookingRow.id,
        new_student_id: newStudentId,
        extend_date: clock.date,
        start_time: initialEndTime,
        end_time: newEndTime,
        member_count: memberCount,
        purpose: encPurpose,
        contact_email: encContactEmail,
        guarantee_card: guaranteeCard as 'KTM' | 'KTP' | 'SIM',
        status: 'pending',
        confirmation_deadline_at: confirmationDeadlineAt,
      })
      .select('*')
      .single();

    if (insExtErr || !insertedExt) {
      console.error('Insert booking_extensions error:', insExtErr);
      return NextResponse.json(
        {
          ok: false,
          message:
            insExtErr?.code === '23505'
              ? 'Peminjaman ini sudah memiliki pengajuan perpanjangan atau perwakilan baru masih punya antrean aktif.'
              : 'Gagal menyimpan pengajuan perpanjangan.',
        },
        { status: insExtErr?.code === '23505' ? 409 : 500 }
      );
    }

    const { error: slotErr } = await supabase.from('room_time_slots').insert({
      room_id: bookingRow.room_id,
      booking_id: bookingRow.id,
      extension_id: insertedExt.id,
      slot_date: clock.date,
      start_time: initialEndTime,
      end_time: newEndTime,
      slot_type: 'extension',
      is_active: true,
    });

    if (slotErr) {
      await supabase.from('booking_extensions').delete().eq('id', insertedExt.id);
      return NextResponse.json(
        {
          ok: false,
          message: `Slot ${initialEndTime}–${newEndTime} baru saja diambil kelompok lain.`,
        },
        { status: 409 }
      );
    }

    await supabase
      .from('bookings')
      .update({
        status: 'waiting_extend',
        confirmation_deadline_at: confirmationDeadlineAt,
      })
      .eq('id', bookingRow.id);

    await supabase.from('audit_logs').insert({
      booking_id: bookingRow.id,
      action: 'extend_requested',
      notes: `Perpanjangan RUDIS ${bookingRow.room_id} (${initialEndTime}–${newEndTime}) diajukan dengan Surat Kuasa OTP atas perwakilan baru ${newRepName} (NIM ${newRepNim}).`,
    });

    await broadcastRudisUpdate('extend_requested');

    const { data: updatedBookingRow } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingRow.id)
      .single();

    const hydrated = updatedBookingRow
      ? await hydrateSingleBooking(supabase, updatedBookingRow, true)
      : null;

    return NextResponse.json({
      ok: true,
      message: `Perpanjangan RUDIS ${bookingRow.room_id} (${initialEndTime}–${newEndTime}) berhasil diajukan atas nama ${newRepName} (${newRepNim})! Harap segera tukar kartu jaminan di Lt. 9 dalam 5 menit.`,
      booking: hydrated,
    });
  } catch (err) {
    console.error('POST /api/bookings/extend unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat mengajukan perpanjangan.' },
      { status: 500 }
    );
  }
}
