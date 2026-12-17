import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyDailyWalkinToken } from '@/lib/authSession';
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

interface WalkInExtendBody {
  token?: string;
  bookingCode?: string;
  initialNim?: string;
  newRepNim?: string;
  newRepName?: string;
  newRepStudyProgram?: string;
  newRepEmail?: string;
  newRepPhone?: string;
  memberCount?: number;
  purpose?: string;
  guaranteeCard?: string;
  newEndTime?: string;
  consentAccepted?: boolean;
}

const NIM_REGEX = /^\d{5,15}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const GENERAL_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_SUBMITS_PER_IP = 8;
const submitAttempts = new Map<string, number[]>();

function isRateLimited(req: Request): boolean {
  const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'local';
  const ip = forwarded.split(',')[0].trim() || 'local';
  const now = Date.now();
  const list = (submitAttempts.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  if (list.length >= MAX_SUBMITS_PER_IP) {
    submitAttempts.set(ip, list);
    return true;
  }
  list.push(now);
  submitAttempts.set(ip, list);
  return false;
}

export async function POST(req: Request) {
  try {
    if (isRateLimited(req)) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Terlalu banyak pengajuan perpanjangan Walk-in dari perangkat ini. Tunggu beberapa menit.',
        },
        { status: 429 }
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

    const body = (await req.json()) as WalkInExtendBody;
    if (!verifyDailyWalkinToken(body.token, clock.date)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Link QR Walk-in sudah kedaluwarsa atau tidak valid. Silakan scan langsung QR Code hari ini di Perpustakaan Lt. 9.',
        },
        { status: 403 }
      );
    }

    if (!body.consentAccepted) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Anda wajib menyetujui ketentuan privasi peminjaman RUDIS sebelum mengirim formulir.',
        },
        { status: 400 }
      );
    }

    const bookingCode = (body.bookingCode || '').trim().toUpperCase();
    const initialNim = (body.initialNim || '').replace(/\D/g, '').trim();
    const newRepNim = (body.newRepNim || '').replace(/\D/g, '').trim();
    const newRepName = (body.newRepName || '').trim();
    const newRepStudyProgram = (body.newRepStudyProgram || '').trim();
    const newRepEmail = (body.newRepEmail || '').trim().toLowerCase();
    const newRepPhone = (body.newRepPhone || '').trim();
    const purpose = (body.purpose || '').trim();
    const guaranteeCard = (body.guaranteeCard || '').trim().toUpperCase();
    const newEndTime = (body.newEndTime || '').trim();
    const memberCount = Number(body.memberCount);

    if (!bookingCode || !NIM_REGEX.test(initialNim)) {
      return NextResponse.json(
        { ok: false, message: 'Kode Booking dan NIM Peminjam Awal wajib diisi.' },
        { status: 400 }
      );
    }
    if (!NIM_REGEX.test(newRepNim)) {
      return NextResponse.json(
        { ok: false, message: 'NIM perwakilan baru wajib berupa angka yang valid.' },
        { status: 400 }
      );
    }
    if (newRepNim === initialNim) {
      return NextResponse.json(
        {
          ok: false,
          message: 'NIM perwakilan baru wajib berbeda dari NIM peminjam sesi awal.',
        },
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

    const { data: bookingRow, error: bookErr } = await supabase
      .from('bookings')
      .select('*')
      .eq('booking_code', bookingCode)
      .eq('booking_date', clock.date)
      .maybeSingle();

    if (bookErr || !bookingRow || bookingRow.status !== 'active') {
      return NextResponse.json(
        { ok: false, message: 'Sesi Walk-in tidak ditemukan atau belum berstatus aktif.' },
        { status: 404 }
      );
    }

    if (!bookingRow.is_walk_in) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Peminjaman ini dibuat melalui jalur Login OTP reguler. Silakan perpanjang melalui menu Perpanjang (Extend) dengan login akun kampus.',
        },
        { status: 400 }
      );
    }

    const [{ data: initialStudent }, { data: existingExts }] = await Promise.all([
      supabase.from('students').select('nim').eq('id', bookingRow.student_id).maybeSingle(),
      supabase.from('booking_extensions').select('id, status').eq('booking_id', bookingRow.id),
    ]);

    if (!initialStudent || initialStudent.nim !== initialNim) {
      return NextResponse.json(
        { ok: false, message: 'Kombinasi Kode Booking dan NIM Peminjam Awal tidak cocok.' },
        { status: 403 }
      );
    }

    if ((existingExts || []).some((e) => e.status === 'approved' || e.status === 'pending')) {
      return NextResponse.json(
        { ok: false, message: 'Maksimal perpanjangan hanya 1 kali per peminjaman.' },
        { status: 409 }
      );
    }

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
          )}–${conflictSlot.end_time.slice(0, 5)} WIB.`,
        },
        { status: 409 }
      );
    }

    const repAvailability = await checkRepNimAvailability(supabase, newRepNim);
    if (!repAvailability.ok) {
      return NextResponse.json(
        {
          ok: false,
          message: repAvailability.message || 'NIM perwakilan baru sedang aktif meminjam ruangan lain.',
        },
        { status: 409 }
      );
    }

    const newStudentId = await upsertExtendedRepStudent(supabase, repAvailability.studentId, {
      nim: newRepNim,
      name: newRepName,
      studyProgram: newRepStudyProgram,
      contactEmail: newRepEmail,
      phone: newRepPhone,
    });

    const encPurpose = encryptPii(purpose);
    const encContactEmail = encryptPii(newRepEmail);
    // Peringatan visual 30 detik khusus Walk-in (tanpa auto-cancel, manual oleh petugas Lt. 9)
    const confirmationDeadlineAt = new Date(Date.now() + 30 * 1000).toISOString();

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
      return NextResponse.json(
        {
          ok: false,
          message:
            insExtErr?.code === '23505'
              ? 'Peminjaman ini sudah memiliki pengajuan perpanjangan atau perwakilan baru masih punya antrean aktif.'
              : 'Gagal menyimpan pengajuan perpanjangan Walk-in.',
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
      action: 'walkin_extend_requested',
      notes: `Perpanjangan Walk-in QR RUDIS ${bookingRow.room_id} (${initialEndTime}–${newEndTime}) diajukan atas perwakilan baru ${newRepName} (NIM ${newRepNim}).`,
    });

    await broadcastRudisUpdate('walkin_extend_requested');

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
      message: `Perpanjangan Walk-in ${bookingRow.booking_code} (${initialEndTime}–${newEndTime}) terbit! Tunjukkan kode ini & tukar KTM di Lt. 9 dalam 30 detik.`,
      booking: hydrated,
    });
  } catch (err) {
    console.error('POST /api/walkin/extend unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat mengajukan perpanjangan Walk-in.' },
      { status: 500 }
    );
  }
}
