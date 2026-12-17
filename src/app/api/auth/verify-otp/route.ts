import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  hashOtpCode,
  signStudentSession,
  STUDENT_COOKIE_NAME,
  timingSafeEqualHex,
} from '@/lib/authSession';
import { decryptPii, encryptPii } from '@/lib/piiCrypto';

const EMAIL_REGEX = /^([0-9]+)@student\.universitaspertamina\.ac\.id$/i;
const MAX_ATTEMPTS = 5;

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      email?: string;
      code?: string;
      rememberMe?: boolean;
    };
    const email = (body.email || '').trim().toLowerCase();
    const code = (body.code || '').trim();
    const rememberMe = Boolean(body.rememberMe);

    const match = email.match(EMAIL_REGEX);
    if (!match) {
      return NextResponse.json(
        { ok: false, message: 'Format email mahasiswa tidak valid.' },
        { status: 400 }
      );
    }

    if (!/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { ok: false, message: 'Kode OTP wajib berupa 6 digit angka.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: otpRow, error: otpErr } = await supabase
      .from('student_otp_codes')
      .select('id, nim, otp_hash, attempts, expires_at')
      .eq('email', email)
      .is('used_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (otpErr) {
      console.error('Supabase verify lookup error:', otpErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa kode OTP di database.' },
        { status: 500 }
      );
    }

    if (!otpRow) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Kode OTP tidak ditemukan atau sudah digunakan. Silakan minta kode baru.',
        },
        { status: 400 }
      );
    }

    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { ok: false, message: 'Kode OTP sudah kedaluwarsa. Silakan kirim ulang kode baru.' },
        { status: 400 }
      );
    }

    if (otpRow.attempts >= MAX_ATTEMPTS) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Percobaan salah telah mencapai batas maksimal (5 kali). Silakan kirim ulang kode OTP baru.',
        },
        { status: 429 }
      );
    }

    const inputHash = hashOtpCode(email, code);
    const isMatch = timingSafeEqualHex(inputHash, otpRow.otp_hash);

    if (!isMatch) {
      const nextAttempts = otpRow.attempts + 1;
      await supabase
        .from('student_otp_codes')
        .update({ attempts: nextAttempts })
        .eq('id', otpRow.id);

      const remaining = Math.max(0, MAX_ATTEMPTS - nextAttempts);
      return NextResponse.json(
        {
          ok: false,
          message:
            remaining > 0
              ? `Kode OTP tidak sesuai. Sisa percobaan: ${remaining} kali.`
              : 'Kode OTP salah sebanyak 5 kali. Silakan kirim ulang kode OTP baru.',
        },
        { status: 400 }
      );
    }

    // Tandai OTP sudah dipakai
    await supabase
      .from('student_otp_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', otpRow.id);

    // Pastikan profil mahasiswa ada di tabel public.students
    const { data: existingStudent } = await supabase
      .from('students')
      .select('nim, email, full_name, study_program, phone, contact_email')
      .eq('nim', otpRow.nim)
      .maybeSingle();

    let finalName =
      decryptPii(existingStudent?.full_name) || `Mahasiswa ${otpRow.nim}`;
    let finalStudyProgram = existingStudent?.study_program || undefined;
    const finalPhone = decryptPii(existingStudent?.phone) || undefined;
    const finalContactEmail = decryptPii(existingStudent?.contact_email) || undefined;

    if (!existingStudent) {
      const { data: createdStudent, error: createErr } = await supabase
        .from('students')
        .insert({
          nim: otpRow.nim,
          email,
          full_name: encryptPii(finalName),
          study_program: '',
          phone: '',
          contact_email: '',
        })
        .select('full_name, study_program')
        .single();

      if (createErr) {
        console.error('Supabase create student error:', createErr);
      } else if (createdStudent) {
        finalName = decryptPii(createdStudent.full_name) || finalName;
        finalStudyProgram = createdStudent.study_program || undefined;
      }
    }

    const { token, maxAge } = signStudentSession(
      {
        nim: otpRow.nim,
        email,
        name: finalName,
        studyProgram: finalStudyProgram,
      },
      { rememberMe }
    );

    const response = NextResponse.json({
      ok: true,
      message: 'Verifikasi berhasil!',
      student: {
        nim: otpRow.nim,
        email,
        contactEmail: finalContactEmail,
        name: finalName,
        studyProgram: finalStudyProgram,
        phone: finalPhone,
        initials: makeInitials(finalName),
      },
    });

    response.cookies.set(STUDENT_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge,
    });

    return response;
  } catch (err) {
    console.error('verify-otp unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan pada server saat verifikasi OTP.' },
      { status: 500 }
    );
  }
}
