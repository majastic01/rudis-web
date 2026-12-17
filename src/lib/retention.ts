import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';

const RETENTION_DAYS = 7;
const PURGE_COOLDOWN_MS = 60 * 60 * 1000; // Jalankan maksimal 1x per jam
let lastPurgeAtMs = 0;

function subtractDaysFromYmd(ymd: string, days: number): string {
  const base = new Date(`${ymd}T12:00:00+07:00`);
  base.setUTCDate(base.getUTCDate() - days);
  return base.toISOString().slice(0, 10);
}

/**
 * Pembersihan otomatis data operasional lewat 7 hari (UU PDP Data Minimization):
 * - Transaksi final (completed + sheet_synced_at terisi, atau cancelled) > 7 hari dihapus.
 * - Kode OTP & audit log > 7 hari dihapus.
 * - Profil sementara students tanpa transaksi aktif/riwayat 7 hari terakhir ikut dihapus.
 */
export async function purgeExpiredRudisData(
  supabase: SupabaseClient<Database>,
  currentWibDate: string
): Promise<void> {
  const nowMs = Date.now();
  if (nowMs - lastPurgeAtMs < PURGE_COOLDOWN_MS) return;
  lastPurgeAtMs = nowMs;

  try {
    const cutoffDate = subtractDaysFromYmd(currentWibDate, RETENTION_DAYS);
    const cutoffIso = new Date(nowMs - RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();

    await Promise.all([
      supabase
        .from('bookings')
        .delete()
        .lt('booking_date', cutoffDate)
        .eq('status', 'cancelled'),
      supabase
        .from('bookings')
        .delete()
        .lt('booking_date', cutoffDate)
        .eq('status', 'completed')
        .not('sheet_synced_at', 'is', null),
      supabase.from('student_otp_codes').delete().lt('created_at', cutoffIso),
      supabase.from('audit_logs').delete().lt('created_at', cutoffIso),
    ]);

    // Hapus profil students yang sudah tidak memiliki sesi aktif atau riwayat 7 hari terakhir
    const [
      { data: oldStudents },
      { data: activeBookingStudents },
      { data: activeExtStudents },
    ] = await Promise.all([
      supabase.from('students').select('id').lt('updated_at', cutoffIso),
      supabase.from('bookings').select('student_id'),
      supabase.from('booking_extensions').select('new_student_id'),
    ]);

    if (!oldStudents || oldStudents.length === 0) return;

    const referencedIds = new Set<string>();
    for (const row of activeBookingStudents || []) referencedIds.add(row.student_id);
    for (const row of activeExtStudents || []) referencedIds.add(row.new_student_id);

    const deletableIds = oldStudents
      .map((s) => s.id)
      .filter((id) => !referencedIds.has(id));

    if (deletableIds.length > 0) {
      await supabase.from('students').delete().in('id', deletableIds);
    }
  } catch (err) {
    console.error('7-day auto-purge warning:', err);
  }
}
