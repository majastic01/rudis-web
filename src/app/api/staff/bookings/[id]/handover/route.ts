import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { getStaffFromCookie } from '@/lib/authSession';
import { appendCirculationRow, isGoogleSheetsConfigured } from '@/lib/googleSheets';
import { CLOSE_TIME, getJakartaClock, minutesToTime, timeToMinutes } from '@/lib/time';
import { hydrateSingleBooking } from '@/lib/rudisData';
import { decryptPii } from '@/lib/piiCrypto';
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

    let sheetSynced = false;
    let sheetWarning: string | undefined;

    if (booking.status === 'waiting_confirmation') {
      const { data: student } = await supabase
        .from('students')
        .select('*')
        .eq('id', booking.student_id)
        .maybeSingle();

      if (!student) {
        return NextResponse.json(
          { ok: false, message: 'Data mahasiswa peminjam tidak ditemukan.' },
          { status: 404 }
        );
      }

      // Untuk Walk-in QR, jam mulai resmi dicatat tepat saat kunci diserahkan oleh petugas Lt. 9
      let effectiveStartTime = booking.start_time.slice(0, 5);
      let effectiveEndTime = booking.end_time.slice(0, 5);

      if (booking.is_walk_in) {
        const clock = getJakartaClock();
        const closeMin = timeToMinutes(CLOSE_TIME);
        const nowMin = timeToMinutes(clock.time);
        const oldStartMin = timeToMinutes(effectiveStartTime);
        const oldEndMin = timeToMinutes(effectiveEndTime);
        const requestedDuration = Math.max(5, Math.min(120, oldEndMin - oldStartMin));

        if (nowMin > oldStartMin && nowMin < closeMin - 5) {
          const { data: futureSlots } = await supabase
            .from('room_time_slots')
            .select('booking_id, start_time')
            .eq('room_id', booking.room_id)
            .eq('slot_date', booking.booking_date)
            .eq('is_active', true);

          const nextSlotMin = (futureSlots || [])
            .filter((s) => s.booking_id !== booking.id)
            .map((s) => timeToMinutes(s.start_time.slice(0, 5)))
            .filter((sStart) => sStart > oldStartMin)
            .sort((a, b) => a - b)[0];

          const capEndMin = nextSlotMin ? Math.min(closeMin, nextSlotMin) : closeMin;
          if (nowMin <= capEndMin - 5) {
            const nextStartMin = nowMin;
            const nextEndMin = Math.min(capEndMin, nextStartMin + requestedDuration);
            effectiveStartTime = minutesToTime(nextStartMin);
            effectiveEndTime = minutesToTime(nextEndMin);

            await supabase
              .from('room_time_slots')
              .update({
                start_time: effectiveStartTime,
                end_time: effectiveEndTime,
              })
              .eq('booking_id', booking.id)
              .eq('slot_type', 'initial')
              .eq('is_active', true);
          }
        }
      }

      const { error: custodyErr } = await supabase.from('ktm_custodies').insert({
        booking_id: booking.id,
        student_id: booking.student_id,
        custody_type: 'initial',
        data_mahasiswa_verified: true,
        ktm_verified: true,
        is_currently_held: true,
        received_by: staff.staffId,
      });

      if (custodyErr) {
        console.error('Insert ktm_custodies error:', custodyErr);
        return NextResponse.json(
          { ok: false, message: 'Gagal mencatat titipan kartu jaminan.' },
          { status: 500 }
        );
      }

      const { error: updErr } = await supabase
        .from('bookings')
        .update({
          status: 'active',
          confirmation_deadline_at: null,
          start_time: effectiveStartTime,
          end_time: effectiveEndTime,
        })
        .eq('id', booking.id);

      if (updErr) {
        return NextResponse.json(
          { ok: false, message: 'Gagal memperbarui status peminjaman menjadi aktif.' },
          { status: 500 }
        );
      }

      const studentName = decryptPii(student.full_name);
      const studentPhone = decryptPii(student.phone);
      const studentContactEmail =
        decryptPii(booking.contact_email || student.contact_email) || student.email;
      const bookingPurpose = decryptPii(booking.purpose);

      await supabase.from('audit_logs').insert({
        booking_id: booking.id,
        staff_id: staff.staffId,
        action: 'key_handed_over',
        notes: `Kunci RUDIS ${booking.room_id} (${effectiveStartTime}–${effectiveEndTime}) diserahkan kepada ${studentName} (${student.nim}).`,
      });

      if (isGoogleSheetsConfigured() && !booking.sheet_synced_at) {
        try {
          await appendCirculationRow({
            nim: student.nim,
            name: studentName,
            studyProgram: student.study_program,
            email: studentContactEmail,
            phone: studentPhone,
            purpose: bookingPurpose,
            memberCount: booking.member_count,
            startTime: effectiveStartTime,
            endTime: effectiveEndTime,
            roomId: booking.room_id,
            guaranteeCard: booking.guarantee_card,
          });
          await supabase
            .from('bookings')
            .update({ sheet_synced_at: new Date().toISOString() })
            .eq('id', booking.id);
          sheetSynced = true;
        } catch (sheetErr) {
          sheetWarning =
            sheetErr instanceof Error
              ? sheetErr.message
              : 'Gagal menulis ke Google Sheets (data tetap tersimpan di Supabase).';
          console.error('Google Sheets append warning (handover):', sheetWarning);
        }
      }
    } else if (booking.status === 'waiting_extend') {
      const { data: pendingExt, error: extErr } = await supabase
        .from('booking_extensions')
        .select('*')
        .eq('booking_id', booking.id)
        .eq('status', 'pending')
        .maybeSingle();

      if (extErr || !pendingExt) {
        return NextResponse.json(
          { ok: false, message: 'Pengajuan perpanjangan pending tidak ditemukan.' },
          { status: 404 }
        );
      }

      const { data: newStudent } = await supabase
        .from('students')
        .select('*')
        .eq('id', pendingExt.new_student_id)
        .maybeSingle();

      if (!newStudent) {
        return NextResponse.json(
          { ok: false, message: 'Data perwakilan perpanjangan tidak ditemukan.' },
          { status: 404 }
        );
      }

      const nowIso = new Date().toISOString();

      await supabase
        .from('ktm_custodies')
        .update({ is_currently_held: false, returned_at: nowIso })
        .eq('booking_id', booking.id)
        .eq('is_currently_held', true);

      await supabase.from('ktm_custodies').insert({
        booking_id: booking.id,
        student_id: pendingExt.new_student_id,
        custody_type: 'extension_swap',
        data_mahasiswa_verified: true,
        ktm_verified: true,
        is_currently_held: true,
        received_by: staff.staffId,
      });

      await supabase
        .from('booking_extensions')
        .update({
          status: 'approved',
          reviewed_by: staff.staffId,
          reviewed_at: nowIso,
          confirmation_deadline_at: null,
        })
        .eq('id', pendingExt.id);

      await supabase
        .from('bookings')
        .update({
          status: 'active',
          confirmation_deadline_at: null,
        })
        .eq('id', booking.id);

      const newStudentName = decryptPii(newStudent.full_name);
      const newStudentPhone = decryptPii(newStudent.phone);
      const newStudentContactEmail =
        decryptPii(pendingExt.contact_email || newStudent.contact_email) || newStudent.email;
      const extPurpose = decryptPii(pendingExt.purpose);

      await supabase.from('audit_logs').insert({
        booking_id: booking.id,
        staff_id: staff.staffId,
        action: 'extend_approved',
        notes: `Perpanjangan RUDIS ${booking.room_id} disetujui & kartu jaminan ditukar ke ${newStudentName} (${newStudent.nim}).`,
      });

      if (isGoogleSheetsConfigured() && !pendingExt.sheet_synced_at) {
        try {
          await appendCirculationRow({
            nim: newStudent.nim,
            name: newStudentName,
            studyProgram: newStudent.study_program,
            email: newStudentContactEmail,
            phone: newStudentPhone,
            purpose: extPurpose,
            memberCount: pendingExt.member_count,
            startTime: pendingExt.start_time.slice(0, 5),
            endTime: pendingExt.end_time.slice(0, 5),
            roomId: booking.room_id,
            guaranteeCard: pendingExt.guarantee_card,
          });
          await supabase
            .from('booking_extensions')
            .update({ sheet_synced_at: new Date().toISOString() })
            .eq('id', pendingExt.id);
          sheetSynced = true;
        } catch (sheetErr) {
          sheetWarning =
            sheetErr instanceof Error
              ? sheetErr.message
              : 'Gagal menulis perpanjangan ke Google Sheets.';
          console.error('Google Sheets append warning (extend):', sheetWarning);
        }
      }
    } else {
      return NextResponse.json(
        {
          ok: false,
          message: `Status booking ${booking.booking_code} saat ini (${booking.status}) tidak dalam antrean konfirmasi.`,
        },
        { status: 400 }
      );
    }

    const { data: updatedRow } = await supabase
      .from('bookings')
      .select('*')
      .eq('id', booking.id)
      .single();

    await broadcastRudisUpdate('key_handover');

    const hydrated = updatedRow
      ? await hydrateSingleBooking(supabase, updatedRow, true)
      : null;

    return NextResponse.json({
      ok: true,
      sheetSynced,
      sheetWarning,
      message:
        booking.status === 'waiting_extend'
          ? `Perpanjangan ${booking.booking_code} dikonfirmasi!`
          : `Kunci RUDIS ${booking.room_id} (${booking.booking_code}) diserahkan!`,
      booking: hydrated,
    });
  } catch (err) {
    console.error('POST /api/staff/bookings/[id]/handover error:', err);
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan server saat konfirmasi kunci.' },
      { status: 500 }
    );
  }
}
