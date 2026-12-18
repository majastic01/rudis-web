import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStaffFromCookie } from '@/lib/authSession';
import { broadcastRudisUpdate } from '@/lib/realtimeBroadcast';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await getStaffFromCookie();
    if (!staff?.staffId) {
      return NextResponse.json(
        { ok: false, message: 'Akses ditolak. Silakan login staff terlebih dahulu.' },
        { status: 401 }
      );
    }

    const { id: bookingId } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: booking, error: fetchErr } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .maybeSingle();

    if (fetchErr || !booking) {
      return NextResponse.json(
        { ok: false, message: 'Data booking tidak ditemukan.' },
        { status: 404 }
      );
    }

    if (booking.status === 'completed' || booking.status === 'cancelled') {
      return NextResponse.json(
        { ok: false, message: `Peminjaman ${booking.booking_code} sudah selesai/dibatalkan.` },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    const [{ error: updErr }] = await Promise.all([
      supabase
        .from('bookings')
        .update({ status: 'completed', confirmation_deadline_at: null })
        .eq('id', booking.id),
      supabase
        .from('ktm_custodies')
        .update({ is_currently_held: false, returned_at: nowIso })
        .eq('booking_id', booking.id)
        .eq('is_currently_held', true),
      supabase
        .from('room_time_slots')
        .update({ is_active: false })
        .eq('booking_id', booking.id)
        .eq('is_active', true),
    ]);

    if (updErr) {
      console.error('Complete booking error:', updErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal menyelesaikan peminjaman di database.' },
        { status: 500 }
      );
    }

    await supabase.from('audit_logs').insert({
      booking_id: booking.id,
      staff_id: staff.staffId,
      action: 'booking_completed',
      notes: `Kunci RUDIS ${booking.room_id} dikembalikan, kartu jaminan diserahkan, dan NIM di-reset (${booking.booking_code}).`,
    });

    await broadcastRudisUpdate('booking_completed');

    return NextResponse.json({
      ok: true,
      message: `Peminjaman ${booking.booking_code} selesai. Kunci kembali & NIM dapat meminjam lagi.`,
    });
  } catch (err) {
    console.error('POST /api/staff/bookings/[id]/complete error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat menyelesaikan peminjaman.' },
      { status: 500 }
    );
  }
}
