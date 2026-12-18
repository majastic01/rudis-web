import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStudentFromCookie } from '@/lib/authSession';
import { hydrateSingleBooking } from '@/lib/rudisData';

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code: rawCode } = await context.params;
    const bookingCode = decodeURIComponent(rawCode || '').trim().toUpperCase();

    if (!bookingCode) {
      return NextResponse.json(
        { ok: false, message: 'Kode booking tidak valid.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const [{ data: bookingRow, error }, session] = await Promise.all([
      supabase.from('bookings').select('*').eq('booking_code', bookingCode).maybeSingle(),
      getStudentFromCookie(),
    ]);

    if (error) {
      console.error('GET /api/bookings/[code] error:', error);
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa tiket booking di database.' },
        { status: 500 }
      );
    }

    if (!bookingRow) {
      return NextResponse.json(
        { ok: false, message: `Tiket ${bookingCode} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const hydrated = await hydrateSingleBooking(supabase, bookingRow, Boolean(session?.nim));
    if (!hydrated) {
      return NextResponse.json(
        { ok: false, message: `Data tiket ${bookingCode} tidak lengkap.` },
        { status: 404 }
      );
    }

    // Lindungi kontak pribadi (WA & Email) agar hanya tampil ke pemilik sesi booking
    const isOwner =
      Boolean(session?.nim) &&
      (session?.nim === hydrated.representativeNim ||
        session?.nim === hydrated.extendedByNim ||
        session?.nim === hydrated.pendingExtendNim);

    if (!isOwner) {
      hydrated.phone = '';
      hydrated.representativeEmail = '';
      hydrated.extendedByEmail = undefined;
      hydrated.extendedByPhone = undefined;
      hydrated.pendingExtendEmail = undefined;
      hydrated.pendingExtendPhone = undefined;
    }

    const res = NextResponse.json({
      ok: true,
      booking: hydrated,
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (err) {
    console.error('GET /api/bookings/[code] unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat memuat tiket.' },
      { status: 500 }
    );
  }
}
