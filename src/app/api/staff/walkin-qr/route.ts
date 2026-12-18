import { NextResponse } from 'next/server';
import {
  generateDailyWalkinToken,
  generateTvDisplayKey,
  getStaffFromCookie,
} from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';

export async function GET() {
  try {
    const staff = await getStaffFromCookie();
    if (!staff?.staffId) {
      return NextResponse.json(
        { ok: false, message: 'Akses ditolak. Silakan login staff terlebih dahulu.' },
        { status: 401 }
      );
    }

    const clock = getJakartaClock();
    const token = generateDailyWalkinToken(clock.date);
    const tvKey = generateTvDisplayKey();

    const res = NextResponse.json({
      ok: true,
      date: clock.date,
      weekday: clock.weekday,
      time: clock.time,
      token,
      path: `/w/${token}`,
      tvPath: `/m/${tvKey}`,
      publicPath: '/',
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (err) {
    console.error('GET /api/staff/walkin-qr error:', err);
    return NextResponse.json(
      { ok: false, message: 'Gagal menghasilkan tautan QR Walk-in & Monitor TV hari ini.' },
      { status: 500 }
    );
  }
}
