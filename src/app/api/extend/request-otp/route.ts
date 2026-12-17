import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStudentFromCookie, hashExtendAuthOtpCode } from '@/lib/authSession';
import { sendExtendAuthOtpEmail } from '@/lib/mailer';
import { CLOSE_TIME, getJakartaClock, isWorkingDay, OPEN_TIME, timeToMinutes } from '@/lib/time';
import {
  checkRepNimAvailability,
  evaluateExtendWindow,
  findNextBlockingSlot,
} from '@/lib/extendRules';

interface RequestExtendOtpBody {
  bookingId?: string;
  newRepNim?: string;
}

const NIM_REGEX = /^\d{5,15}$/;
const COOLDOWN_SECONDS = 60;
const OTP_TTL_MINUTES = 5;

export async function POST(req: Request) {
  try {
    const session = await getStudentFromCookie();
    if (!session?.nim) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Login sebagai peminjam sesi awal terlebih dahulu.',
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

    const body = (await req.json()) as RequestExtendOtpBody;
    const bookingId = (body.bookingId || '').trim();
    const newRepNim = (body.newRepNim || '').trim();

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
          message: 'NIM perwakilan baru harus berbeda dari NIM peminjam sesi awal.',
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const [{ data: sessionStudent }, { data: bookingRow }] = await Promise.all([
      supabase.from('students').select('id').eq('nim', session.nim).maybeSingle(),
      supabase
        .from('bookings')
        .select('id, room_id, student_id, booking_date, start_time, end_time, status, is_walk_in')
        .eq('id', bookingId)
        .maybeSingle(),
    ]);

    if (!bookingRow || bookingRow.booking_date !== clock.date || bookingRow.status !== 'active') {
      return NextResponse.json(
        { ok: false, message: 'Sesi peminjaman aktif tidak ditemukan untuk hari ini.' },
        { status: 404 }
      );
    }

    if (!sessionStudent?.id || bookingRow.student_id !== sessionStudent.id) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Hanya akun peminjam sesi awal yang sedang aktif menggunakan ruangan ini yang dapat mengajukan Surat Kuasa perpanjangan.',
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

    const startTime = bookingRow.start_time.slice(0, 5);
    const endTime = bookingRow.end_time.slice(0, 5);
    const nextBlocking = await findNextBlockingSlot(
      supabase,
      bookingRow.room_id,
      bookingRow.id,
      clock.date,
      endTime
    );
    const evaluation = evaluateExtendWindow(startTime, endTime, nowMin, nextBlocking);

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
          message: `RUDIS ${bookingRow.room_id} sudah dibooking pada pukul ${nextBlocking.startTime}–${nextBlocking.endTime} WIB oleh kelompok lain.`,
        },
        { status: 409 }
      );
    }
    if (!evaluation.canExtendByDuration) {
      return NextResponse.json(
        {
          ok: false,
          message: `Baru berjalan ${evaluation.elapsedMinutes} menit. Perpanjangan baru dapat diajukan setelah pemakaian > 1 jam.`,
        },
        { status: 400 }
      );
    }

    const repCheck = await checkRepNimAvailability(supabase, newRepNim);
    if (!repCheck.ok) {
      return NextResponse.json(
        { ok: false, message: repCheck.message || 'NIM perwakilan baru sedang meminjam ruangan lain.' },
        { status: 409 }
      );
    }

    const repCampusEmail = `${newRepNim}@student.universitaspertamina.ac.id`;

    const { data: latestOtp, error: latestErr } = await supabase
      .from('student_otp_codes')
      .select('id, created_at')
      .eq('email', repCampusEmail)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestErr) {
      console.error('Extend OTP lookup error:', latestErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa riwayat OTP di database.' },
        { status: 500 }
      );
    }

    if (latestOtp?.created_at) {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(latestOtp.created_at).getTime()) / 1000
      );
      if (elapsedSec < COOLDOWN_SECONDS) {
        const waitSec = COOLDOWN_SECONDS - elapsedSec;
        return NextResponse.json(
          {
            ok: false,
            cooldownSeconds: waitSec,
            message: `Tunggu ${waitSec} detik sebelum mengirim ulang Kode Kuasa ke NIM ${newRepNim}.`,
          },
          { status: 429 }
        );
      }
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashExtendAuthOtpCode(bookingRow.id, newRepNim, otpCode);
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

    await supabase
      .from('student_otp_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('email', repCampusEmail)
      .is('used_at', null);

    const { data: inserted, error: insertErr } = await supabase
      .from('student_otp_codes')
      .insert({
        email: repCampusEmail,
        nim: newRepNim,
        otp_hash: otpHash,
        expires_at: expiresAt,
      })
      .select('id')
      .single();

    if (insertErr || !inserted) {
      console.error('Extend OTP insert error:', insertErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal membuat Kode Surat Kuasa OTP.' },
        { status: 500 }
      );
    }

    try {
      await sendExtendAuthOtpEmail({
        recipientEmail: repCampusEmail,
        otpCode,
        roomId: bookingRow.room_id,
        requesterNim: session.nim,
        currentStartTime: startTime,
        currentEndTime: endTime,
      });
    } catch (mailErr) {
      await supabase.from('student_otp_codes').delete().eq('id', inserted.id);
      const errMsg = mailErr instanceof Error ? mailErr.message : String(mailErr);
      console.error('Extend OTP SMTP send error:', errMsg);
      return NextResponse.json(
        { ok: false, message: `Gagal mengirim email Surat Kuasa ke ${repCampusEmail}: ${errMsg}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      recipientEmail: repCampusEmail,
      expiresInSeconds: OTP_TTL_MINUTES * 60,
      cooldownSeconds: COOLDOWN_SECONDS,
      message: `Kode OTP Surat Kuasa 6 digit telah dikirim ke Outlook ${repCampusEmail}.`,
    });
  } catch (err) {
    console.error('POST /api/extend/request-otp unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat mengirim OTP Surat Kuasa.' },
      { status: 500 }
    );
  }
}
