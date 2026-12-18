import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStaffFromCookie } from '@/lib/authSession';
import { broadcastRudisUpdate } from '@/lib/realtimeBroadcast';

export async function POST(
  req: Request,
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
    const body = (await req.json().catch(() => ({}))) as { reason?: string };
    const reason = (body.reason || 'Dihanguskan manual oleh petugas (No-Show)').trim();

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

    const nowIso = new Date().toISOString();

    if (booking.status === 'waiting_extend') {
      await Promise.all([
        supabase
          .from('booking_extensions')
          .update({
            status: 'rejected',
            reviewed_by: staff.staffId,
            reviewed_at: nowIso,
            confirmation_deadline_at: null,
          })
          .eq('booking_id', booking.id)
          .eq('status', 'pending'),
        supabase
          .from('room_time_slots')
          .update({ is_active: false })
          .eq('booking_id', booking.id)
          .eq('slot_type', 'extension')
          .eq('is_active', true),
        supabase
          .from('bookings')
          .update({ status: 'active', confirmation_deadline_at: null })
          .eq('id', booking.id),
      ]);

      await supabase.from('audit_logs').insert({
        booking_id: booking.id,
        staff_id: staff.staffId,
        action: 'extend_rejected',
        notes: `Pengajuan perpanjangan ${booking.booking_code} ditolak/dibatalkan petugas.`,
      });

      await broadcastRudisUpdate('extend_rejected');

      return NextResponse.json({
        ok: true,
        message: `Pengajuan perpanjangan ${booking.booking_code} dibatalkan; sesi awal tetap aktif.`,
      });
    }

    if (booking.status === 'completed' || booking.status === 'cancelled') {
      return NextResponse.json(
        { ok: false, message: `Booking ${booking.booking_code} sudah berstatus final.` },
        { status: 400 }
      );
    }

    await Promise.all([
      supabase
        .from('bookings')
        .update({
          status: 'cancelled',
          cancel_reason: reason,
          confirmation_deadline_at: null,
        })
        .eq('id', booking.id),
      supabase
        .from('room_time_slots')
        .update({ is_active: false })
        .eq('booking_id', booking.id)
        .eq('is_active', true),
      supabase
        .from('ktm_custodies')
        .update({ is_currently_held: false, returned_at: nowIso })
        .eq('booking_id', booking.id)
        .eq('is_currently_held', true),
    ]);

    await supabase.from('audit_logs').insert({
      booking_id: booking.id,
      staff_id: staff.staffId,
      action: 'booking_cancelled',
      notes: `${booking.booking_code} dibatalkan/hangus: ${reason}`,
    });

    await broadcastRudisUpdate('booking_cancelled');

    return NextResponse.json({
      ok: true,
      message: `Booking ${booking.booking_code} dihanguskan. Ruangan & NIM otomatis tersedia kembali.`,
    });
  } catch (err) {
    console.error('POST /api/staff/bookings/[id]/cancel error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat membatalkan booking.' },
      { status: 500 }
    );
  }
}
