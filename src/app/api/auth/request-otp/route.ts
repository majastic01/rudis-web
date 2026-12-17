import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { hashOtpCode } from '@/lib/authSession';
import { sendStudentOtpEmail } from '@/lib/mailer';

const EMAIL_REGEX = /^([0-9]+)@student\.universitaspertamina\.ac\.id$/i;
const COOLDOWN_SECONDS = 60;
const OTP_TTL_MINUTES = 5;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string };
    const email = (body.email || '').trim().toLowerCase();
    const match = email.match(EMAIL_REGEX);

    if (!match) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Email wajib menggunakan format nim@student.universitaspertamina.ac.id (NIM angka).',
        },
        { status: 400 }
      );
    }

    const nim = match[1];
    const supabase = getSupabaseAdmin();

    // Cek cooldown pengiriman OTP 60 detik
    const { data: latestOtp, error: latestErr } = await supabase
      .from('student_otp_codes')
      .select('id, created_at')
      .eq('email', email)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestErr) {
      console.error('Supabase OTP lookup error:', latestErr);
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
            message: `Tunggu ${waitSec} detik sebelum meminta kode OTP baru.`,
          },
          { status: 429 }
        );
      }
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashOtpCode(email, otpCode);
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

    // Nonaktifkan OTP lama yang belum terpakai untuk email ini
    await supabase
      .from('student_otp_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('email', email)
      .is('used_at', null);

    const { data: inserted, error: insertErr } = await supabase
      .from('student_otp_codes')
      .insert({
        email,
        nim,
        otp_hash: otpHash,
        expires_at: expiresAt,
      })
      .select('id')
      .single();

    if (insertErr || !inserted) {
      console.error('Supabase OTP insert error:', insertErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal menyimpan kode OTP ke database.' },
        { status: 500 }
      );
    }

    try {
      await sendStudentOtpEmail(email, otpCode);
    } catch (mailErr) {
      // Hapus record OTP agar pengguna tidak terkena cooldown 60 detik ketika SMTP gagal
      await supabase.from('student_otp_codes').delete().eq('id', inserted.id);

      const errMsg = mailErr instanceof Error ? mailErr.message : String(mailErr);
      console.error('SMTP send error:', errMsg);

      const isGoogleBadCredentials =
        /BadCredentials|gsmtp|535-5\.7\.8|5\.7\.8/i.test(errMsg);
      const isOutlookAuthBlocked =
        /SmtpClientAuthentication|5\.7\.139|outlook\.com/i.test(errMsg);

      let userMessage = `Gagal mengirim email OTP: ${errMsg}`;
      if (isGoogleBadCredentials) {
        userMessage =
          'Autentikasi SMTP Gmail ditolak (535 BadCredentials): periksa SMTP_USER dan pastikan SMTP_PASS memakai 16 karakter Google App Password (bukan password login Google biasa).';
      } else if (isOutlookAuthBlocked) {
        userMessage =
          'Server Outlook menolak autentikasi SMTP (kemungkinan SMTP AUTH diblokir kebijakan Microsoft 365 kampus atau butuh App Password).';
      }

      return NextResponse.json(
        {
          ok: false,
          message: userMessage,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      email,
      expiresInSeconds: OTP_TTL_MINUTES * 60,
      cooldownSeconds: COOLDOWN_SECONDS,
      message: 'Kode OTP 6 digit telah dikirim ke Outlook Anda.',
    });
  } catch (err) {
    console.error('request-otp unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan pada server saat memproses permintaan OTP.' },
      { status: 500 }
    );
  }
}
