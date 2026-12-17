import { NextResponse } from 'next/server';
import { verifyDailyWalkinToken } from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get('t') || '';
    const clock = getJakartaClock();
    const valid = verifyDailyWalkinToken(token, clock.date);

    return NextResponse.json({
      ok: true,
      valid,
      date: clock.date,
      weekday: clock.weekday,
      time: clock.time,
    });
  } catch (err) {
    console.error('GET /api/walkin/verify error:', err);
    return NextResponse.json(
      { ok: false, valid: false, message: 'Gagal memverifikasi tautan QR Walk-in.' },
      { status: 500 }
    );
  }
}
