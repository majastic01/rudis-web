import { NextResponse } from 'next/server';
import { generateDailyWalkinToken } from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get('mode') === 'extend' ? 'extend' : 'booking';
  const room = (url.searchParams.get('room') || '').trim();

  const clock = getJakartaClock();
  const token = generateDailyWalkinToken(clock.date);

  const target = new URL(`/w/${token}`, url.origin);
  if (mode === 'extend') target.searchParams.set('mode', 'extend');
  if (room) target.searchParams.set('room', room);

  const res = NextResponse.redirect(target, 307);
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res;
}
