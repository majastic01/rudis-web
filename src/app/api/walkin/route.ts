import { NextResponse } from 'next/server';
import { createRoomBooking } from '@/lib/bookingCreate';
import { verifyDailyWalkinToken } from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';

interface WalkInBody {
  token?: string;
  nim?: string;
  roomId?: string;
  endTime?: string;
  name?: string;
  studyProgram?: string;
  email?: string;
  phone?: string;
  memberCount?: number;
  purpose?: string;
  guaranteeCard?: string;
  consentAccepted?: boolean;
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_IP = 8;
const ipRequests = new Map<string, number[]>();

function isIpRateLimited(req: Request): boolean {
  const forwarded = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || 'local';
  const ip = forwarded.split(',')[0].trim() || 'local';
  const now = Date.now();
  const timestamps = (ipRequests.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  if (timestamps.length >= MAX_REQUESTS_PER_IP) {
    ipRequests.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipRequests.set(ip, timestamps);
  return false;
}

export async function POST(req: Request) {
  try {
    if (isIpRateLimited(req)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Terlalu banyak pengajuan Walk-in dari perangkat/jaringan ini. Tunggu beberapa menit atau konfirmasi ke petugas.',
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as WalkInBody;
    const clock = getJakartaClock();

    if (!verifyDailyWalkinToken(body.token, clock.date)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Link QR Walk-in sudah kedaluwarsa atau tidak valid. Silakan gunakan link baru dengan scan langsung QR Code hari ini di meja resepsionis Perpustakaan Lt. 9.',
        },
        { status: 403 }
      );
    }

    if (!body.consentAccepted) {
      return NextResponse.json(
        {
          ok: false,
          message: 'Anda wajib menyetujui ketentuan privasi peminjaman RUDIS sebelum mengirim formulir.',
        },
        { status: 400 }
      );
    }

    const cleanNim = (body.nim || '').replace(/\D/g, '').trim();
    const campusEmail = cleanNim
      ? `${cleanNim}@student.universitaspertamina.ac.id`
      : '';

    return await createRoomBooking({
      nim: cleanNim,
      campusEmail,
      roomId: body.roomId || '',
      startTime: '', // Di-override otomatis ke waktu server saat ini oleh createRoomBooking
      endTime: body.endTime || '',
      name: body.name || '',
      studyProgram: body.studyProgram || '',
      contactEmail: body.email || '',
      phone: body.phone || '',
      memberCount: Number(body.memberCount),
      purpose: body.purpose || '',
      guaranteeCard: body.guaranteeCard || '',
      isWalkIn: true,
    });
  } catch (err) {
    console.error('POST /api/walkin unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat mengirim pengajuan Walk-in.' },
      { status: 500 }
    );
  }
}
