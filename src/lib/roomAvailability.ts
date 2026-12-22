import { getSlotLockTime, isSlotTentative } from '@/lib/bookingShift';
import { CLOSE_TIME, minutesToTime, OPEN_TIME, timeToMinutes } from '@/lib/time';
import { BookingStatus, PublicRoomSlot, Room } from '@/types/rudis';

export interface OccupiedTimelineSlot {
  start: string;
  end: string;
  status: BookingStatus;
  isWalkIn: boolean;
  isTentative: boolean;
  lockTime: string;
}

export interface RoomAvailabilitySummary {
  isFull: boolean;
  isClosed: boolean;
  isHeldCarryover: boolean;
  heldFromDate: string | null;
  availableText: string;
  subLabel: string | null;
  isImmediate: boolean;
  conditionBadge: string | null;
  occupiedSlots: OccupiedTimelineSlot[];
  nextUpcomingSlot: OccupiedTimelineSlot | null;
  freeWindowsToday: { start: string; end: string }[];
}

const IMMEDIATE_LOCK_WINDOW_MINUTES = 15;

export function evaluateRoomAvailability(
  room: Room,
  publicSlots: PublicRoomSlot[],
  workingDay: boolean,
  currentTime: string,
  todayDate: string
): RoomAvailabilitySummary {
  const openMin = timeToMinutes(OPEN_TIME);
  const closeMin = timeToMinutes(CLOSE_TIME);
  const nowMin = timeToMinutes(currentTime);

  const heldCarryoverSlot = publicSlots.find(
    (s) =>
      s.roomId === room.id &&
      s.slotDate < todayDate &&
      (s.bookingStatus === 'active' || s.bookingStatus === 'waiting_extend')
  );

  const todaySlots: OccupiedTimelineSlot[] = publicSlots
    .filter((s) => s.roomId === room.id && s.slotDate === todayDate)
    .map((s) => {
      const isWalkIn = Boolean(s.isWalkIn);
      return {
        start: s.startTime,
        end: s.endTime,
        status: s.bookingStatus,
        isWalkIn,
        isTentative: isSlotTentative(
          {
            startTime: s.startTime,
            slotType: s.slotType,
            bookingStatus: s.bookingStatus,
            isWalkIn,
          },
          nowMin
        ),
        lockTime: getSlotLockTime(s.startTime),
      };
    })
    .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

  // Hitung celah waktu yang masih kosong & dapat dibooking hari ini (>= 5 menit)
  const freeWindowsToday: { start: string; end: string }[] = [];
  if (workingDay && nowMin < closeMin && room.status !== 'maintenance' && !heldCarryoverSlot) {
    let winCursor = Math.max(nowMin, openMin);
    for (const slot of todaySlots) {
      const sStart = timeToMinutes(slot.start);
      const sEnd = timeToMinutes(slot.end);
      if (sStart > winCursor && sStart - winCursor >= 5) {
        freeWindowsToday.push({
          start: minutesToTime(winCursor),
          end: minutesToTime(Math.min(closeMin, sStart)),
        });
      }
      if (sEnd > winCursor) {
        winCursor = sEnd;
      }
    }
    if (closeMin - winCursor >= 5) {
      freeWindowsToday.push({
        start: minutesToTime(winCursor),
        end: CLOSE_TIME,
      });
    }
  }

  let conditionBadge: string | null = null;
  if (room.status === 'maintenance') {
    conditionBadge = 'Maintenance';
  } else if (room.acStatus === 'issue' || room.acStatus === 'broken') {
    conditionBadge = 'AC Perbaikan';
  } else if (room.acStatus === 'none') {
    conditionBadge = 'Non-AC';
  }

  if (room.status === 'maintenance') {
    return {
      isFull: true,
      isClosed: false,
      isHeldCarryover: false,
      heldFromDate: null,
      availableText: 'FULL',
      subLabel: null,
      isImmediate: false,
      conditionBadge,
      occupiedSlots: todaySlots,
      nextUpcomingSlot: null,
      freeWindowsToday: [],
    };
  }

  if (!workingDay || nowMin >= closeMin) {
    return {
      isFull: true,
      isClosed: true,
      isHeldCarryover: Boolean(heldCarryoverSlot),
      heldFromDate: heldCarryoverSlot?.slotDate || null,
      availableText: 'TUTUP',
      subLabel: heldCarryoverSlot ? 'Kunci Kemarin' : null,
      isImmediate: false,
      conditionBadge,
      occupiedSlots: todaySlots,
      nextUpcomingSlot: null,
      freeWindowsToday: [],
    };
  }

  if (heldCarryoverSlot) {
    return {
      isFull: true,
      isClosed: false,
      isHeldCarryover: true,
      heldFromDate: heldCarryoverSlot.slotDate,
      availableText: 'Tertahan',
      subLabel: 'Kunci Kemarin',
      isImmediate: false,
      conditionBadge,
      occupiedSlots: todaySlots,
      nextUpcomingSlot: null,
      freeWindowsToday: [],
    };
  }

  const initialCursor = Math.max(nowMin, openMin);
  let cursor = initialCursor;

  for (const slot of todaySlots) {
    const sStart = timeToMinutes(slot.start);
    const sEnd = timeToMinutes(slot.end);
    const isKeyAlreadyTaken = slot.status === 'active' || slot.status === 'waiting_extend';

    if (cursor === initialCursor) {
      // Kunci langsung bila sesi sudah aktif (termasuk ambil kunci lebih cepat),
      // sedang berlangsung, atau jadwal mulai <= 15 menit lagi.
      if (cursor < sEnd && (isKeyAlreadyTaken || sStart <= cursor + IMMEDIATE_LOCK_WINDOW_MINUTES)) {
        cursor = sEnd;
      }
    } else if (cursor < sEnd && sStart < cursor + 5) {
      // Gabungkan slot berikutnya jika jeda kosongnya kurang dari durasi minimal (5 menit)
      cursor = sEnd;
    }
  }

  const nextUpcomingSlot =
    todaySlots.find((s) => timeToMinutes(s.start) > cursor && timeToMinutes(s.end) > cursor) ||
    null;

  if (cursor >= closeMin) {
    return {
      isFull: true,
      isClosed: false,
      isHeldCarryover: false,
      heldFromDate: null,
      availableText: 'FULL',
      subLabel: null,
      isImmediate: false,
      conditionBadge,
      occupiedSlots: todaySlots,
      nextUpcomingSlot: null,
      freeWindowsToday,
    };
  }

  const isAvailableNow = cursor === nowMin && nowMin >= openMin;
  const availableAt = minutesToTime(cursor);

  return {
    isFull: false,
    isClosed: false,
    isHeldCarryover: false,
    heldFromDate: null,
    availableText: isAvailableNow ? 'Tersedia' : `${availableAt}*`,
    subLabel:
      isAvailableNow && nextUpcomingSlot
        ? nextUpcomingSlot.isTentative
          ? `Tentatif ${nextUpcomingSlot.start}`
          : `S.d. ${nextUpcomingSlot.start}`
        : null,
    isImmediate: isAvailableNow,
    conditionBadge,
    occupiedSlots: todaySlots,
    nextUpcomingSlot,
    freeWindowsToday,
  };
}
