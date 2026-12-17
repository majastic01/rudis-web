import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { CLOSE_TIME, minutesToTime, timeToMinutes } from '@/lib/time';
import { encryptPii } from '@/lib/piiCrypto';

export interface NextSlotSummary {
  startTime: string;
  endTime: string;
}

export interface ExtendWindowEvaluation {
  initialDurationMin: number;
  elapsedMinutes: number;
  canExtendByDuration: boolean;
  minutesUntilExtendable: number;
  isAtClosing: boolean;
  isBlockedByNextBooking: boolean;
  hardMaxEndMin: number;
  minExtendEndMin: number;
  maxExtendEndMin: number;
  minExtendEndTime: string;
  maxExtendEndTime: string;
  maxExtendDurationMin: number;
}

export function evaluateExtendWindow(
  startTime: string,
  endTime: string,
  nowMin: number,
  nextSlot: NextSlotSummary | null
): ExtendWindowEvaluation {
  const closeMin = timeToMinutes(CLOSE_TIME);
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  const nextStartMin = nextSlot ? timeToMinutes(nextSlot.startTime) : closeMin;

  const hardMaxEndMin = Math.min(closeMin, nextStartMin);
  const isAtClosing = endMin >= closeMin;
  // Celah < 5 menit sebelum booking berikutnya dianggap langsung terbentur jadwal berikutnya
  const isBlockedByNextBooking = Boolean(nextSlot && nextStartMin - endMin < 5);

  const initialDurationMin = Math.max(0, endMin - startMin);
  const elapsedMinutes = Math.max(0, nowMin - startMin);
  const requiredElapsedMin = initialDurationMin <= 60 ? 50 : 61;
  const canExtendByDuration =
    initialDurationMin <= 60 ? elapsedMinutes >= 50 : elapsedMinutes > 60;
  const minutesUntilExtendable = Math.max(0, requiredElapsedMin - elapsedMinutes);

  const minExtendEndMin = Math.min(hardMaxEndMin, endMin + 5);
  const maxExtendEndMin = Math.min(hardMaxEndMin, endMin + 120);
  const maxExtendDurationMin = Math.max(0, maxExtendEndMin - endMin);

  return {
    initialDurationMin,
    elapsedMinutes,
    canExtendByDuration,
    minutesUntilExtendable,
    isAtClosing,
    isBlockedByNextBooking,
    hardMaxEndMin,
    minExtendEndMin,
    maxExtendEndMin,
    minExtendEndTime: minutesToTime(minExtendEndMin),
    maxExtendEndTime: minutesToTime(maxExtendEndMin),
    maxExtendDurationMin,
  };
}

export async function findNextBlockingSlot(
  supabase: SupabaseClient<Database>,
  roomId: string,
  bookingId: string,
  slotDate: string,
  endTime: string
): Promise<NextSlotSummary | null> {
  const { data: slots } = await supabase
    .from('room_time_slots')
    .select('booking_id, start_time, end_time')
    .eq('room_id', roomId)
    .eq('slot_date', slotDate)
    .eq('is_active', true)
    .order('start_time', { ascending: true });

  const endMin = timeToMinutes(endTime.slice(0, 5));
  const blockingSlot = (slots || []).find(
    (s) =>
      s.booking_id !== bookingId &&
      timeToMinutes(s.start_time.slice(0, 5)) < endMin + 120 &&
      timeToMinutes(s.end_time.slice(0, 5)) > endMin
  );

  if (!blockingSlot) return null;
  return {
    startTime: blockingSlot.start_time.slice(0, 5),
    endTime: blockingSlot.end_time.slice(0, 5),
  };
}

export async function checkRepNimAvailability(
  supabase: SupabaseClient<Database>,
  nim: string
): Promise<{ ok: boolean; studentId: string | null; message?: string }> {
  const { data: existingStudent } = await supabase
    .from('students')
    .select('id')
    .eq('nim', nim)
    .maybeSingle();

  if (!existingStudent?.id) {
    return { ok: true, studentId: null };
  }

  const [{ data: busyBooking }, { data: busyExtend }] = await Promise.all([
    supabase
      .from('bookings')
      .select('booking_code, room_id')
      .eq('student_id', existingStudent.id)
      .in('status', ['waiting_confirmation', 'active', 'waiting_extend'])
      .limit(1)
      .maybeSingle(),
    supabase
      .from('booking_extensions')
      .select('id')
      .eq('new_student_id', existingStudent.id)
      .eq('status', 'pending')
      .limit(1)
      .maybeSingle(),
  ]);

  if (busyBooking) {
    return {
      ok: false,
      studentId: existingStudent.id,
      message: `NIM ${nim} sedang aktif/menunggu di RUDIS ${busyBooking.room_id} (${busyBooking.booking_code}). Selesaikan sesi tersebut terlebih dahulu.`,
    };
  }
  if (busyExtend) {
    return {
      ok: false,
      studentId: existingStudent.id,
      message: `NIM ${nim} masih menunggu konfirmasi perpanjangan di antrean.`,
    };
  }

  return { ok: true, studentId: existingStudent.id };
}

export async function upsertExtendedRepStudent(
  supabase: SupabaseClient<Database>,
  existingStudentId: string | null,
  input: {
    nim: string;
    name: string;
    studyProgram: string;
    contactEmail: string;
    phone: string;
  }
): Promise<string> {
  const encName = encryptPii(input.name);
  const encPhone = encryptPii(input.phone);
  const encContactEmail = encryptPii(input.contactEmail);

  if (existingStudentId) {
    const { error: updErr } = await supabase
      .from('students')
      .update({
        full_name: encName,
        study_program: input.studyProgram,
        phone: encPhone,
        contact_email: encContactEmail,
      })
      .eq('id', existingStudentId);

    if (updErr) {
      throw new Error('Gagal memperbarui profil perwakilan baru.');
    }
    return existingStudentId;
  }

  const campusEmail = `${input.nim}@student.universitaspertamina.ac.id`;
  const { data: created, error: insErr } = await supabase
    .from('students')
    .insert({
      nim: input.nim,
      email: campusEmail,
      full_name: encName,
      study_program: input.studyProgram,
      phone: encPhone,
      contact_email: encContactEmail,
    })
    .select('id')
    .single();

  if (insErr || !created) {
    throw new Error('Gagal menyimpan profil perwakilan baru ke database.');
  }
  return created.id;
}
