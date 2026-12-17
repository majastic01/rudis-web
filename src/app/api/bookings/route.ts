import { NextResponse } from 'next/server';
import { getStudentFromCookie } from '@/lib/authSession';
import { createRoomBooking } from '@/lib/bookingCreate';

interface CreateBookingBody {
  roomId?: string;
  startTime?: string;
  endTime?: string;
  name?: string;
  studyProgram?: string;
  email?: string;
  phone?: string;
  memberCount?: number;
  purpose?: string;
  guaranteeCard?: string;
}

export async function POST(req: Request) {
  try {
    const session = await getStudentFromCookie();
    if (!session?.nim) {
      return NextResponse.json(
        { ok: false, message: 'Silakan login OTP email kampus terlebih dahulu.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as CreateBookingBody;

    return await createRoomBooking({
      nim: session.nim,
      campusEmail: session.email,
      roomId: body.roomId || '',
      startTime: body.startTime || '',
      endTime: body.endTime || '',
      name: body.name || '',
      studyProgram: body.studyProgram || '',
      contactEmail: body.email || '',
      phone: body.phone || '',
      memberCount: Number(body.memberCount),
      purpose: body.purpose || '',
      guaranteeCard: body.guaranteeCard || '',
      isWalkIn: false,
    });
  } catch (err) {
    console.error('POST /api/bookings unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat membuat booking.' },
      { status: 500 }
    );
  }
}
