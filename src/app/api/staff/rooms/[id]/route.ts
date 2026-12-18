import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStaffFromCookie } from '@/lib/authSession';
import { broadcastRudisUpdate } from '@/lib/realtimeBroadcast';
import { AcStatus, RoomStatus } from '@/types/rudis';

interface UpdateRoomBody {
  status?: RoomStatus;
  furnitureType?: string;
  acStatus?: AcStatus;
  facilities?: string[];
  conditionNote?: string;
}

const FACILITY_NAME_TO_CODE: Record<string, string> = {
  Whiteboard: 'WHITEBOARD',
  Spidol: 'SPIDOL',
  'TV / HDMI': 'TV_HDMI',
  'Lampu Normal': 'LAMPU',
};

export async function PATCH(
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

    const { id: rawRoomId } = await context.params;
    const roomId = decodeURIComponent(rawRoomId || '').trim();
    const body = (await req.json()) as UpdateRoomBody;

    const status: RoomStatus = body.status === 'maintenance' ? 'maintenance' : 'active';
    const furnitureType = (body.furnitureType || '').trim();
    const conditionNote = (body.conditionNote || '').trim();
    const acStatus: AcStatus = body.acStatus || 'normal';
    const facilities = Array.isArray(body.facilities) ? body.facilities : [];

    if (!furnitureType) {
      return NextResponse.json(
        { ok: false, message: 'Tipe meja & kursi wajib diisi.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: roomRow } = await supabase
      .from('rooms')
      .select('id')
      .eq('id', roomId)
      .maybeSingle();

    if (!roomRow) {
      return NextResponse.json(
        { ok: false, message: `Ruangan ${roomId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const { error: updErr } = await supabase
      .from('rooms')
      .update({
        status,
        furniture_type: furnitureType,
        condition_note: conditionNote || 'Kondisi baik.',
      })
      .eq('id', roomId);

    if (updErr) {
      console.error('PATCH /api/staff/rooms/[id] update room error:', updErr);
      return NextResponse.json(
        { ok: false, message: 'Gagal memperbarui kondisi ruangan.' },
        { status: 500 }
      );
    }

    const { data: facilityRows } = await supabase.from('facilities').select('id, code');
    const idByCode = new Map((facilityRows || []).map((f) => [f.code, f.id]));

    const nextLinks: Array<{
      room_id: string;
      facility_id: number;
      condition_status: 'good' | 'issue' | 'broken';
    }> = [];

    if (acStatus !== 'none') {
      const acId = idByCode.get('AC');
      if (acId) {
        nextLinks.push({
          room_id: roomId,
          facility_id: acId,
          condition_status:
            acStatus === 'broken' ? 'broken' : acStatus === 'issue' ? 'issue' : 'good',
        });
      }
    }

    for (const label of facilities) {
      const code = FACILITY_NAME_TO_CODE[label];
      const facId = code ? idByCode.get(code) : undefined;
      if (facId) {
        nextLinks.push({
          room_id: roomId,
          facility_id: facId,
          condition_status: 'good',
        });
      }
    }

    await supabase.from('room_facilities').delete().eq('room_id', roomId);
    if (nextLinks.length > 0) {
      await supabase.from('room_facilities').insert(nextLinks);
    }

    await supabase.from('audit_logs').insert({
      staff_id: staff.staffId,
      action: 'room_updated',
      notes: `Kondisi RUDIS ${roomId} diperbarui menjadi status=${status}, AC=${acStatus}.`,
    });

    let warning: string | undefined;
    if (status === 'maintenance') {
      const { count } = await supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', roomId)
        .in('status', ['waiting_confirmation', 'active', 'waiting_extend']);
      if (count && count > 0) {
        warning = `Catatan: Masih terdapat ${count} sesi aktif/antrean pada RUDIS ${roomId}. Harap selesaikan atau batalkan secara manual bila ruangan ditutup mendadak.`;
      }
    }

    await broadcastRudisUpdate('room_updated');

    return NextResponse.json({
      ok: true,
      message: warning
        ? `Perubahan kondisi RUDIS ${roomId} berhasil disimpan. ${warning}`
        : `Perubahan kondisi RUDIS ${roomId} berhasil disimpan.`,
    });
  } catch (err) {
    console.error('PATCH /api/staff/rooms/[id] unexpected error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat menyimpan kondisi ruangan.' },
      { status: 500 }
    );
  }
}
