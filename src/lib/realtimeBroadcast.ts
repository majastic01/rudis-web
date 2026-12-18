import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export const RUDIS_REALTIME_CHANNEL = 'rudis-board';
export const RUDIS_REALTIME_EVENT = 'schedule_changed';

/**
 * Mengirim sinyal broadcast kosong (tanpa data pribadi apa pun) ke browser aktif
 * agar Dashboard & Portal Staff langsung me-refresh data secara real-time.
 */
export async function broadcastRudisUpdate(reason: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const channel = supabase.channel(RUDIS_REALTIME_CHANNEL);
    await channel.httpSend(RUDIS_REALTIME_EVENT, {
      reason,
      ts: Date.now(),
    });
    await supabase.removeChannel(channel);
  } catch (err) {
    console.warn('Realtime broadcast skipped:', err instanceof Error ? err.message : err);
  }
}
