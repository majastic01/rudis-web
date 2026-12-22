import {
  CLOSE_TIME,
  diffYmdDays,
  formatOverstayLabel,
  getDeadlineStatus,
  minutesToTime,
  timeToMinutes,
} from '@/lib/time';
import { Booking, BookingStatus } from '@/types/rudis';

export const TENTATIVE_LOCK_LEAD_MINUTES = 30;
export const LOGIN_CONFIRM_SLA_MINUTES = 5;
export const WALKIN_CONFIRM_SLA_MINUTES = 0.5;
export const EXTEND_CONFIRM_SLA_MINUTES = 5;
export const MIN_BOOKING_DURATION_MINUTES = 5;

export interface ShiftableSlotCandidate {
  slotId: string;
  bookingId?: string;
  startTime: string; // "HH:MM"
  endTime: string;   // "HH:MM"
  slotType: 'initial' | 'extension';
  bookingStatus: BookingStatus;
  isWalkIn: boolean;
}

export interface ShiftedBookingPlanItem {
  slotId: string;
  bookingId?: string;
  oldStartTime: string;
  oldEndTime: string;
  newStartTime: string;
  newEndTime: string;
  wasTrimmed: boolean;
}

export interface CancelledBookingPlanItem {
  slotId: string;
  bookingId?: string;
  oldStartTime: string;
  oldEndTime: string;
  reason: string;
}

export interface WalkInShiftCascadePlan {
  ok: boolean;
  conflictSlot?: ShiftableSlotCandidate;
  conflictReason?: string;
  maxAllowedEndTime?: string;
  shifts: ShiftedBookingPlanItem[];
  cancellations: CancelledBookingPlanItem[];
}

export function jakartaDateTimeToIso(
  ymd: string,
  hhmm: string,
  addMinutes = 0
): string {
  const baseMs = new Date(`${ymd}T${hhmm.slice(0, 5)}:00+07:00`).getTime();
  return new Date(baseMs + addMinutes * 60_000).toISOString();
}

/**
 * Hitung batas waktu konfirmasi booking reguler (login):
 * 5 menit setelah jam mulai booking (atau minimal +5 menit dari waktu pengajuan bila langsung masuk).
 */
export function computeLoginConfirmDeadlineIso(
  bookingDate: string,
  startTime: string,
  referenceNowMs = Date.now()
): string {
  const startPlus5Ms =
    new Date(`${bookingDate}T${startTime.slice(0, 5)}:00+07:00`).getTime() +
    LOGIN_CONFIRM_SLA_MINUTES * 60_000;
  return new Date(Math.max(referenceNowMs + LOGIN_CONFIRM_SLA_MINUTES * 60_000, startPlus5Ms)).toISOString();
}

/**
 * Booking login reguler berstatus waiting_confirmation masih bersifat TENTATIF
 * selama waktu mulainya > 30 menit dari sekarang (`nowMin`).
 * Walk-in, active, waiting_extend, atau <= 30 menit sebelum jam mulai selalu TERKUNCI.
 */
export function isSlotTentative(
  slot: Pick<ShiftableSlotCandidate, 'startTime' | 'slotType' | 'bookingStatus' | 'isWalkIn'>,
  nowMin: number
): boolean {
  if (slot.bookingStatus !== 'waiting_confirmation') return false;
  if (slot.isWalkIn) return false;
  if (slot.slotType !== 'initial') return false;
  return timeToMinutes(slot.startTime) - nowMin > TENTATIVE_LOCK_LEAD_MINUTES;
}

export function getSlotLockTime(startTime: string): string {
  return minutesToTime(timeToMinutes(startTime) - TENTATIVE_LOCK_LEAD_MINUTES);
}

/**
 * Merencanakan penggeseran berantai (domino cascade) saat Walk-in masuk pada [walkInStartMin, walkInEndMin).
 * - Jika menabrak slot terkunci (active, waiting_extend, Walk-in lain, atau <= 30 menit lagi) -> Ditolak.
 * - Jika hanya menabrak booking tentatif (> 30 menit lagi) -> Booking tersebut digeser maju mempertahankan durasi.
 * - Jika mendorong booking berikutnya lagi -> ikut digeser selama muat sebelum slot terkunci / jam tutup 17:00.
 * - Jika menyentuh 17:00 WIB -> dipotong s.d. 17:00 (jika sisa < 5 menit atau >= 17:00 -> dibatalkan).
 */
export function planWalkInShiftCascade(
  todaySlots: ShiftableSlotCandidate[],
  walkInStartMin: number,
  walkInEndMin: number,
  nowMin: number,
  closeTime = CLOSE_TIME
): WalkInShiftCascadePlan {
  const closeMin = timeToMinutes(closeTime);
  const sorted = [...todaySlots].sort(
    (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
  );

  const lockedSlots: ShiftableSlotCandidate[] = [];
  const tentativeSlots: ShiftableSlotCandidate[] = [];

  for (const s of sorted) {
    if (isSlotTentative(s, nowMin)) {
      tentativeSlots.push(s);
    } else {
      lockedSlots.push(s);
    }
  }

  // 1. Cek bentrok langsung dengan slot yang SUDAH terkunci / aktif / sesama Walk-in
  const directLockedConflict = lockedSlots.find((s) => {
    const sStart = timeToMinutes(s.startTime);
    const sEnd = timeToMinutes(s.endTime);
    return walkInStartMin < sEnd && walkInEndMin > sStart;
  });

  if (directLockedConflict) {
    const cStart = timeToMinutes(directLockedConflict.startTime);
    const lockAt = getSlotLockTime(directLockedConflict.startTime);
    const isTaken =
      directLockedConflict.bookingStatus === 'active' ||
      directLockedConflict.bookingStatus === 'waiting_extend';
    const maxAllowedEndTime =
      cStart > walkInStartMin + MIN_BOOKING_DURATION_MINUTES
        ? directLockedConflict.startTime
        : undefined;

    return {
      ok: false,
      conflictSlot: directLockedConflict,
      maxAllowedEndTime,
      conflictReason: isTaken
        ? `Ruangan sedang dipakai pada pukul ${directLockedConflict.startTime}–${directLockedConflict.endTime} WIB.`
        : directLockedConflict.isWalkIn
        ? `Slot ${directLockedConflict.startTime}–${directLockedConflict.endTime} WIB sudah ditempati antrean Walk-in lain.`
        : `Booking pukul ${directLockedConflict.startTime}–${directLockedConflict.endTime} WIB sudah terkunci (batas H-30 menit sejak ${lockAt} WIB) sehingga tidak dapat digeser.${
            maxAllowedEndTime
              ? ` Walk-in maksimal hingga ${maxAllowedEndTime} WIB.`
              : ''
          }`,
      shifts: [],
      cancellations: [],
    };
  }

  // 2. Dorong booking tentatif yang tertabrak secara berantai
  const shifts: ShiftedBookingPlanItem[] = [];
  const cancellations: CancelledBookingPlanItem[] = [];
  let frontier = walkInEndMin;

  for (const t of tentativeSlots) {
    const tStart = timeToMinutes(t.startTime);
    const tEnd = timeToMinutes(t.endTime);

    // Slot tentatif di belakang yang tidak tertabrak frontier aman (tidak perlu digeser)
    if (tStart >= frontier) {
      continue;
    }

    // Batas keras: jam tutup 17:00 atau slot terkunci pertama setelah frontier (jika ada)
    const nextLockedAfterFrontier = lockedSlots.find(
      (l) => timeToMinutes(l.endTime) > frontier && timeToMinutes(l.startTime) >= walkInEndMin
    );
    const hardCap = nextLockedAfterFrontier
      ? Math.min(closeMin, timeToMinutes(nextLockedAfterFrontier.startTime))
      : closeMin;

    const originalDuration = Math.max(MIN_BOOKING_DURATION_MINUTES, tEnd - tStart);
    const newStart = frontier;

    if (newStart >= hardCap || hardCap - newStart < MIN_BOOKING_DURATION_MINUTES) {
      const hitWallLabel =
        nextLockedAfterFrontier && timeToMinutes(nextLockedAfterFrontier.startTime) < closeMin
          ? `slot terkunci pukul ${nextLockedAfterFrontier.startTime} WIB`
          : `batas jam tutup perpustakaan (${closeTime} WIB)`;
      cancellations.push({
        slotId: t.slotId,
        bookingId: t.bookingId,
        oldStartTime: t.startTime,
        oldEndTime: t.endTime,
        reason: `Jadwal booking (${t.startTime}–${t.endTime} WIB) tergeser pemakaian Walk-in hingga melewati ${hitWallLabel}.`,
      });
      continue;
    }

    const newEnd = Math.min(hardCap, newStart + originalDuration);
    const wasTrimmed = newEnd - newStart < originalDuration;

    shifts.push({
      slotId: t.slotId,
      bookingId: t.bookingId,
      oldStartTime: t.startTime,
      oldEndTime: t.endTime,
      newStartTime: minutesToTime(newStart),
      newEndTime: minutesToTime(newEnd),
      wasTrimmed,
    });

    frontier = newEnd;
  }

  return {
    ok: true,
    shifts,
    cancellations,
  };
}

export type QueueConfirmStage =
  | 'tentative'
  | 'locked_prestart'
  | 'countdown'
  | 'overdue';

export interface QueueDisplayState {
  stage: QueueConfirmStage;
  slaMinutes: 5 | 0.5;
  slaShort: '30d' | '5m';
  isTentative: boolean;
  isOverdue: boolean;
  lockTime: string;
  deadlineTimeHhMm: string;
  minutesUntilStart: number;
  countdownText: string;
  badgeLabel: string;
}

/**
 * Format timestamp ISO ke HH:MM WIB (Asia/Jakarta).
 */
export function formatIsoTimeWib(isoString?: string): string | null {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  if (!lookup.hour || !lookup.minute) return null;
  return `${lookup.hour === '24' ? '00' : lookup.hour}:${lookup.minute}`;
}

/**
 * Mengevaluasi tahap tampilan antrean konfirmasi (TicketView & Queue Staff):
 * - 'tentative': Booking login > 30 menit sebelum jam mulai (bisa digeser Walk-in).
 * - 'locked_prestart': Booking login <= 30 menit sebelum jam mulai tapi belum masuk jam mulai.
 * - 'countdown': Memasuki jendela konfirmasi aktif (5m login / 5m extend / 30d Walk-in).
 * - 'overdue': Melewati confirmationDeadlineAt.
 */
export function getQueueDisplayState(
  booking: Pick<
    Booking,
    'status' | 'isWalkIn' | 'date' | 'startTime' | 'confirmationDeadlineAt'
  >,
  todayDate: string,
  currentTime: string,
  nowMs = Date.now()
): QueueDisplayState {
  const isExtend = booking.status === 'waiting_extend';
  const slaMinutes: 5 | 0.5 = booking.isWalkIn
    ? WALKIN_CONFIRM_SLA_MINUTES
    : isExtend
    ? EXTEND_CONFIRM_SLA_MINUTES
    : LOGIN_CONFIRM_SLA_MINUTES;
  const slaShort: '30d' | '5m' = slaMinutes === 0.5 ? '30d' : '5m';

  const clockBaseMs = todayDate
    ? new Date(`${todayDate}T${currentTime.slice(0, 5)}:00+07:00`).getTime()
    : NaN;
  const effectiveNowMs =
    !Number.isNaN(clockBaseMs) && Math.abs(nowMs - clockBaseMs) > 120_000
      ? clockBaseMs
      : nowMs;

  const deadline = getDeadlineStatus(
    currentTime,
    booking.confirmationDeadlineAt,
    slaMinutes,
    effectiveNowMs,
    booking.date,
    todayDate
  );

  const lockTime = getSlotLockTime(booking.startTime);
  const startMin = timeToMinutes(booking.startTime);
  const fallbackDeadlineHhMm = minutesToTime(startMin + Math.round(slaMinutes));
  const deadlineTimeHhMm =
    formatIsoTimeWib(booking.confirmationDeadlineAt) || fallbackDeadlineHhMm;

  const dayDiff =
    booking.date && todayDate ? diffYmdDays(booking.date, todayDate) : 0;
  const nowRelMin = timeToMinutes(currentTime) + dayDiff * 1440;
  const minutesUntilStart = startMin - nowRelMin;

  if (deadline.isOverdue) {
    return {
      stage: 'overdue',
      slaMinutes,
      slaShort,
      isTentative: false,
      isOverdue: true,
      lockTime,
      deadlineTimeHhMm,
      minutesUntilStart,
      countdownText: deadline.countdownLabel,
      badgeLabel: deadline.label,
    };
  }

  // Walk-in & Extend langsung berada di tahap countdown (tidak ada fase tentatif H-30m)
  if (!booking.isWalkIn && !isExtend && booking.status === 'waiting_confirmation') {
    if (minutesUntilStart > TENTATIVE_LOCK_LEAD_MINUTES) {
      return {
        stage: 'tentative',
        slaMinutes,
        slaShort,
        isTentative: true,
        isOverdue: false,
        lockTime,
        deadlineTimeHhMm,
        minutesUntilStart,
        countdownText: `Kunci ${lockTime}`,
        badgeLabel: `Tentatif • Kunci ${lockTime}`,
      };
    }

    if (minutesUntilStart > 0) {
      const waitLabel =
        minutesUntilStart >= 60
          ? formatOverstayLabel(minutesUntilStart)
          : `${minutesUntilStart}m`;
      return {
        stage: 'locked_prestart',
        slaMinutes,
        slaShort,
        isTentative: false,
        isOverdue: false,
        lockTime,
        deadlineTimeHhMm,
        minutesUntilStart,
        countdownText: `${booking.startTime}`,
        badgeLabel: `Terkunci • Mulai ${waitLabel} (${deadlineTimeHhMm})`,
      };
    }
  }

  return {
    stage: 'countdown',
    slaMinutes,
    slaShort,
    isTentative: false,
    isOverdue: false,
    lockTime,
    deadlineTimeHhMm,
    minutesUntilStart,
    countdownText: deadline.countdownLabel,
    badgeLabel: deadline.label,
  };
}
