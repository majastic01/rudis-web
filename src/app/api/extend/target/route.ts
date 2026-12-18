import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStudentFromCookie } from '@/lib/authSession';
import { getJakartaClock, timeToMinutes } from '@/lib/time';
import { evaluateExtendWindow, findNextBlockingSlot } from '@/lib/extendRules';

export async function GET() {
  try {
    const clock = getJakartaClock();
    const session = await getStudentFromCookie();

    if (!session?.nim) {
      return NextResponse.json({
        ok: true,
        requiresAuth: true,
        clock,
        target: null,
      });
    }

    const supabase = getSupabaseAdmin();
    const { data: studentRow } = await supabase
      .from('students')
      .select('id')
      .eq('nim', session.nim)
      .maybeSingle();

    if (!studentRow?.id) {
      return NextResponse.json({
        ok: true,
        requiresAuth: false,
        clock,
        target: null,
      });
    }

    // Cari peminjaman milik akun yang sedang login (aktif / menunggu konfirmasi / menunggu extend)
    const { data: ownBooking, error: bookErr } = await supabase
      .from('bookings')
      .select('id, booking_code, room_id, start_time, end_time, status, is_walk_in')
      .eq('student_id', studentRow.id)
      .eq('booking_date', clock.date)
      .in('status', ['active', 'waiting_confirmation', 'waiting_extend'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (bookErr) {
      console.error('GET /api/extend/target error:', bookErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal memeriksa sesi aktif di database.' },
        { status: 500 }
      );
    }

    if (!ownBooking) {
      const { data: carryoverBooking } = await supabase
        .from('bookings')
        .select('booking_code, room_id, booking_date, start_time, end_time, status')
        .eq('student_id', studentRow.id)
        .lt('booking_date', clock.date)
        .in('status', ['active', 'waiting_confirmation', 'waiting_extend'])
        .order('booking_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      const emptyRes = NextResponse.json({
        ok: true,
        requiresAuth: false,
        clock,
        target: null,
        expiredCarryover: carryoverBooking
          ? {
              bookingCode: carryoverBooking.booking_code,
              roomId: carryoverBooking.room_id,
              date: carryoverBooking.booking_date,
              startTime: carryoverBooking.start_time.slice(0, 5),
              endTime: carryoverBooking.end_time.slice(0, 5),
              status: carryoverBooking.status,
            }
          : null,
      });
      emptyRes.headers.set('Cache-Control', 'no-store');
      return emptyRes;
    }

    const { data: extRows } = await supabase
      .from('booking_extensions')
      .select('id, status')
      .eq('booking_id', ownBooking.id);

    const hasApprovedExtend = (extRows || []).some((e) => e.status === 'approved');
    const hasPendingExtend = (extRows || []).some((e) => e.status === 'pending');

    const startTime = ownBooking.start_time.slice(0, 5);
    const endTime = ownBooking.end_time.slice(0, 5);
    const nowMin = timeToMinutes(clock.time);

    const nextBlockingSlot = await findNextBlockingSlot(
      supabase,
      ownBooking.room_id,
      ownBooking.id,
      clock.date,
      endTime
    );

    const evaluation = evaluateExtendWindow(startTime, endTime, nowMin, nextBlockingSlot);

    const res = NextResponse.json({
      ok: true,
      requiresAuth: false,
      clock,
      expiredCarryover: null,
      target: {
        bookingId: ownBooking.id,
        bookingCode: ownBooking.booking_code,
        roomId: ownBooking.room_id,
        status: ownBooking.status,
        isWalkIn: ownBooking.is_walk_in,
        startTime,
        endTime,
        extendCount: hasApprovedExtend ? 1 : 0,
        hasPendingExtend,
        nextBlockingSlot,
        ...evaluation,
      },
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (err) {
    console.error('GET /api/extend/target unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat memuat sesi perpanjangan.' },
      { status: 500 }
    );
  }
}
