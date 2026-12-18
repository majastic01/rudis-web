import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyDailyWalkinToken } from '@/lib/authSession';
import { getJakartaClock, timeToMinutes } from '@/lib/time';
import { evaluateExtendWindow, findNextBlockingSlot } from '@/lib/extendRules';

interface LookupBody {
  token?: string;
  bookingCode?: string;
  initialNim?: string;
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_LOOKUPS_PER_IP = 20;
const lookupAttempts = new Map<string, number[]>();

function isRateLimited(req: Request): boolean {
  const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'local';
  const ip = forwarded.split(',')[0].trim() || 'local';
  const now = Date.now();
  const list = (lookupAttempts.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  if (list.length >= MAX_LOOKUPS_PER_IP) {
    lookupAttempts.set(ip, list);
    return true;
  }
  list.push(now);
  lookupAttempts.set(ip, list);
  return false;
}

export async function POST(req: Request) {
  try {
    if (isRateLimited(req)) {
      return NextResponse.json(
        { ok: false, message: 'Terlalu banyak percobaan pencarian tiket. Coba lagi beberapa menit lagi.' },
        { status: 429 }
      );
    }

    const body = (await req.json()) as LookupBody;
    const clock = getJakartaClock();

    if (!verifyDailyWalkinToken(body.token, clock.date)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Link QR Walk-in sudah kedaluwarsa atau tidak valid. Silakan scan langsung QR Code terbaru di Perpustakaan Lt. 9.',
        },
        { status: 403 }
      );
    }

    const bookingCode = (body.bookingCode || '').trim().toUpperCase();
    const initialNim = (body.initialNim || '').replace(/\D/g, '').trim();

    if (!bookingCode || !/^\d{5,15}$/.test(initialNim)) {
      return NextResponse.json(
        { ok: false, message: 'Masukkan Kode Booking dan NIM peminjam sesi awal dengan benar.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: bookingRow, error: bookErr } = await supabase
      .from('bookings')
      .select('id, booking_code, room_id, student_id, booking_date, start_time, end_time, status, is_walk_in')
      .eq('booking_code', bookingCode)
      .maybeSingle();

    if (bookErr) {
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa data sesi di database.' },
        { status: 500 }
      );
    }

    if (!bookingRow) {
      return NextResponse.json(
        { ok: false, message: `Kode Booking ${bookingCode} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const { data: initialStudent } = await supabase
      .from('students')
      .select('nim')
      .eq('id', bookingRow.student_id)
      .maybeSingle();

    if (!initialStudent || initialStudent.nim !== initialNim) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Kombinasi Kode Booking dan NIM Peminjam Awal tidak cocok.',
        },
        { status: 403 }
      );
    }

    // Konsistensi non-hybrid: hanya peminjaman yang diawali Walk-in yang diperpanjang via Walk-in
    if (!bookingRow.is_walk_in) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Peminjaman ini terdaftar melalui jalur Login OTP reguler. Sesuai aturan konsistensi, perpanjangan harus diajukan lewat halaman Perpanjang (Extend) dengan login akun kampus.',
        },
        { status: 400 }
      );
    }

    if (bookingRow.status === 'completed' || bookingRow.status === 'cancelled') {
      return NextResponse.json(
        { ok: false, message: `Sesi ${bookingCode} sudah berakhir atau dibatalkan.` },
        { status: 400 }
      );
    }

    if (bookingRow.booking_date !== clock.date) {
      return NextResponse.json(
        {
          ok: false,
          message: `Sesi Walk-in ${bookingCode} tercatat pada tanggal ${bookingRow.booking_date} (bukan hari ini) dan tidak dapat diperpanjang. Harap segera kembalikan kunci & KTM di Resepsionis Lt. 9.`,
        },
        { status: 400 }
      );
    }

    const { data: extRows } = await supabase
      .from('booking_extensions')
      .select('id, status')
      .eq('booking_id', bookingRow.id);

    const hasApprovedExtend = (extRows || []).some((e) => e.status === 'approved');
    const hasPendingExtend = (extRows || []).some((e) => e.status === 'pending');

    const startTime = bookingRow.start_time.slice(0, 5);
    const endTime = bookingRow.end_time.slice(0, 5);
    const nowMin = timeToMinutes(clock.time);

    const nextBlockingSlot = await findNextBlockingSlot(
      supabase,
      bookingRow.room_id,
      bookingRow.id,
      clock.date,
      endTime
    );
    const evaluation = evaluateExtendWindow(startTime, endTime, nowMin, nextBlockingSlot);

    return NextResponse.json({
      ok: true,
      target: {
        bookingId: bookingRow.id,
        bookingCode: bookingRow.booking_code,
        roomId: bookingRow.room_id,
        status: bookingRow.status,
        startTime,
        endTime,
        extendCount: hasApprovedExtend ? 1 : 0,
        hasPendingExtend,
        nextBlockingSlot,
        ...evaluation,
      },
    });
  } catch (err) {
    console.error('POST /api/walkin/extend/lookup error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat memeriksa sesi Walk-in.' },
      { status: 500 }
    );
  }
}
