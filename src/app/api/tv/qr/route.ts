import { NextResponse } from 'next/server';
import { generateDailyWalkinToken, verifyTvDisplayKey } from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const key = url.searchParams.get('k') || '';

    if (!verifyTvDisplayKey(key)) {
      return NextResponse.json({ ok: false, message: 'Not found' }, { status: 404 });
    }

    const clock = getJakartaClock();
    const token = generateDailyWalkinToken(clock.date);

    const res = NextResponse.json({
      ok: true,
      date: clock.date,
      weekday: clock.weekday,
      time: clock.time,
      walkinPath: `/w/${token}`,
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (err) {
    console.error('GET /api/tv/qr error:', err);
    return NextResponse.json(
      { ok: false, message: 'Gagal memuat QR harian untuk layar TV.' },
      { status: 500 }
    );
  }
}
