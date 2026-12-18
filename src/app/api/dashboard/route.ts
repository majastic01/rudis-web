import { after, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStudentFromCookie } from '@/lib/authSession';
import { getJakartaClock } from '@/lib/time';
import {
  fetchPublicRoomSlotsFromDb,
  fetchRoomsFromDb,
  hydrateSingleBooking,
} from '@/lib/rudisData';
import { purgeExpiredRudisData } from '@/lib/retention';
import { decryptPii } from '@/lib/piiCrypto';

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export async function GET() {
  try {
    const clock = getJakartaClock();
    const supabase = getSupabaseAdmin();
    after(() => purgeExpiredRudisData(supabase, clock.date));

    const [rooms, publicSlots, session] = await Promise.all([
      fetchRoomsFromDb(supabase),
      fetchPublicRoomSlotsFromDb(supabase, clock.date),
      getStudentFromCookie(),
    ]);

    let myBooking = null;
    let student = null;

    if (session?.nim) {
      const { data: studentRow } = await supabase
        .from('students')
        .select('id, nim, email, full_name, study_program, phone, contact_email')
        .eq('nim', session.nim)
        .maybeSingle();

      const resolvedName = decryptPii(studentRow?.full_name) || session.name;
      student = {
        nim: studentRow?.nim || session.nim,
        email: studentRow?.email || session.email,
        contactEmail: decryptPii(studentRow?.contact_email) || undefined,
        name: resolvedName,
        studyProgram: studentRow?.study_program || session.studyProgram || undefined,
        phone: decryptPii(studentRow?.phone) || undefined,
        initials: makeInitials(resolvedName),
      };

      if (studentRow) {
        // 1. Cek peminjaman aktif/menunggu milik mahasiswa ini (atau perpanjangan pending)
        const { data: activeRow } = await supabase
          .from('bookings')
          .select('*')
          .eq('student_id', studentRow.id)
          .in('status', ['waiting_confirmation', 'active', 'waiting_extend'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (activeRow) {
          myBooking = await hydrateSingleBooking(supabase, activeRow, true);
        } else {
          // 2. Cek apakah NIM ini terdaftar sebagai perwakilan baru pada perpanjangan pending atau approved (selama sesi masih aktif)
          const { data: extRows } = await supabase
            .from('booking_extensions')
            .select('booking_id, status')
            .eq('new_student_id', studentRow.id)
            .in('status', ['pending', 'approved'])
            .order('created_at', { ascending: false })
            .limit(3);

          const candidateIds = (extRows || []).map((e) => e.booking_id);
          let matchedExtBooking = null;
          if (candidateIds.length > 0) {
            const { data: activeExtBookings } = await supabase
              .from('bookings')
              .select('*')
              .in('id', candidateIds)
              .in('status', ['active', 'waiting_extend'])
              .order('created_at', { ascending: false })
              .limit(1);
            matchedExtBooking = activeExtBookings?.[0] ?? null;
          }

          if (matchedExtBooking) {
            myBooking = await hydrateSingleBooking(supabase, matchedExtBooking, true);
          } else {
            // 3. Fallback: booking terbaru hari ini yang tidak dibatalkan (misal status completed)
            const { data: todayDone } = await supabase
              .from('bookings')
              .select('*')
              .eq('student_id', studentRow.id)
              .eq('booking_date', clock.date)
              .neq('status', 'cancelled')
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

            if (todayDone) {
              myBooking = await hydrateSingleBooking(supabase, todayDone, true);
            }
          }
        }
      }
    }

    const res = NextResponse.json({
      ok: true,
      clock,
      rooms,
      publicSlots,
      myBooking,
      student,
    });
    res.headers.set('Cache-Control', 'no-store');
    return res;
  } catch (err) {
    console.error('GET /api/dashboard error:', err);
    return NextResponse.json(
      { ok: false, message: 'Gagal memuat data dashboard RUDIS dari server.' },
      { status: 500 }
    );
  }
}
