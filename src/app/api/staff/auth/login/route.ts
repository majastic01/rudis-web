import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  signStaffSession,
  STAFF_COOKIE_NAME,
  verifyStaffPassword,
} from '@/lib/authSession';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000; // 15 menit
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'local';
}

function normalizeStaffIdentifier(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return '';
  return cleaned.includes('@') ? cleaned : `${cleaned}@rudis.perpus`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      identifier?: string;
      email?: string;
      password?: string;
    };

    const email = normalizeStaffIdentifier(body.identifier || body.email || '');
    const password = body.password || '';

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, message: 'ID/Username pegawai dan kata sandi wajib diisi.' },
        { status: 400 }
      );
    }

    const rateKey = `${getClientIp(req)}:${email}`;
    const now = Date.now();
    const record = failedAttempts.get(rateKey);
    if (record && record.resetAt > now && record.count >= MAX_FAILED_ATTEMPTS) {
      const waitMin = Math.max(1, Math.ceil((record.resetAt - now) / 60000));
      return NextResponse.json(
        {
          ok: false,
          message: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitMin} menit.`,
        },
        { status: 429 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: staffRow, error } = await supabase
      .from('staff_users')
      .select('id, email, full_name, role, password_hash, is_active')
      .eq('email', email)
      .maybeSingle();

    if (error) {
      console.error('Staff login lookup error:', error);
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa akun staff di database.' },
        { status: 500 }
      );
    }

    const isPasswordValid =
      Boolean(staffRow?.is_active) &&
      Boolean(staffRow?.password_hash) &&
      verifyStaffPassword(password, staffRow!.password_hash);

    if (!staffRow || !isPasswordValid) {
      const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
      failedAttempts.set(rateKey, {
        count: nextCount,
        resetAt: record && record.resetAt > now ? record.resetAt : now + LOCK_WINDOW_MS,
      });

      if (!staffRow) {
        return NextResponse.json(
          { ok: false, message: 'ID pegawai atau kata sandi tidak sesuai.' },
          { status: 401 }
        );
      }
      if (!staffRow.is_active) {
        return NextResponse.json(
          { ok: false, message: 'Akun staff ini telah dinonaktifkan.' },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { ok: false, message: 'ID pegawai atau kata sandi tidak sesuai.' },
        { status: 401 }
      );
    }

    failedAttempts.delete(rateKey);

    const { token, maxAge } = signStaffSession({
      staffId: staffRow.id,
      email: staffRow.email,
      name: staffRow.full_name,
      role: staffRow.role,
    });

    const roleLabel =
      staffRow.role === 'manager' ? 'Admin / Manajer RUDIS' : 'Staff Sirkulasi • Lt. 9';

    const response = NextResponse.json({
      ok: true,
      message: `Selamat datang, ${staffRow.full_name}.`,
      staff: {
        id: staffRow.id,
        name: staffRow.full_name,
        role: roleLabel,
        roleCode: staffRow.role,
        email: staffRow.email,
        initials: makeInitials(staffRow.full_name),
      },
    });

    response.cookies.set(STAFF_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge,
    });

    return response;
  } catch (err) {
    console.error('POST /api/staff/auth/login error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat login staff.' },
      { status: 500 }
    );
  }
}
