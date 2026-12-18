import { after, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStaffFromCookie } from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';
import { fetchRoomsFromDb, hydrateBookingsBatch } from '@/lib/rudisData';
import { purgeExpiredRudisData } from '@/lib/retention';

export async function GET(req: Request) {
  try {
    const staff = await getStaffFromCookie();
    if (!staff?.staffId) {
      return NextResponse.json(
        { ok: false, message: 'Sesi staff tidak ditemukan. Silakan login terlebih dahulu.' },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    const clock = getJakartaClock();
    const targetDate = (url.searchParams.get('date') || clock.date).trim();

    const supabase = getSupabaseAdmin();
    after(() => purgeExpiredRudisData(supabase, clock.date));

    const [rooms, { data: activeAndQueueRows, error: aqErr }, { data: historyRows, error: histErr }] =
      await Promise.all([
        fetchRoomsFromDb(supabase),
        supabase
          .from('bookings')
          .select('*')
          .in('status', ['waiting_confirmation', 'active', 'waiting_extend'])
          .order('created_at', { ascending: false }),
        supabase
          .from('bookings')
          .select('*')
          .eq('booking_date', targetDate)
          .order('created_at', { ascending: false }),
      ]);

    if (aqErr || histErr) {
      console.error('GET /api/staff/bookings error:', aqErr || histErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal memuat data peminjaman dari database.' },
        { status: 500 }
      );
    }

    const mergedMap = new Map<string, NonNullable<typeof activeAndQueueRows>[number]>();
    for (const row of activeAndQueueRows || []) {
      mergedMap.set(row.id, row);
    }
    for (const row of historyRows || []) {
      mergedMap.set(row.id, row);
    }

    const bookings = await hydrateBookingsBatch(
      supabase,
      Array.from(mergedMap.values()),
      true
    );

    const res = NextResponse.json({
      ok: true,
      clock,
      historyDate: targetDate,
      rooms,
      bookings,
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (err) {
    console.error('GET /api/staff/bookings unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat memuat portal staff.' },
      { status: 500 }
    );
  }
}
