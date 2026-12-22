import { WeekdayName } from '@/types/rudis';

export const OPEN_TIME = '08:00';
export const CLOSE_TIME = '17:00';

export const WEEKDAYS: WeekdayName[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];

const JAKARTA_TZ = 'Asia/Jakarta';

const WEEKDAY_EN_TO_ID: Record<string, WeekdayName> = {
  Monday: 'Senin',
  Tuesday: 'Selasa',
  Wednesday: 'Rabu',
  Thursday: 'Kamis',
  Friday: 'Jumat',
  Saturday: 'Sabtu',
  Sunday: 'Minggu',
};

export interface JakartaClock {
  date: string;       // YYYY-MM-DD
  time: string;       // HH:MM
  weekday: WeekdayName;
  isOverridden: boolean;
}

/**
 * Mengambil waktu nyata zona Asia/Jakarta (WIB).
 * Hanya jika NEXT_PUBLIC_WIB_CLOCK_OVERRIDE diset (format "HH:MM" atau "YYYY-MM-DD HH:MM")
 * di .env.local untuk pengujian di luar jam kerja, waktu tersebut dipakai menggantikan jam nyata.
 */
export function getJakartaClock(now = new Date()): JakartaClock {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'long',
  }).formatToParts(now);

  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const rawHour = lookup.hour === '24' ? '00' : lookup.hour || '00';
  let date = `${lookup.year}-${lookup.month}-${lookup.day}`;
  let time = `${rawHour}:${lookup.minute || '00'}`;
  let weekday: WeekdayName = WEEKDAY_EN_TO_ID[lookup.weekday] || 'Senin';
  let isOverridden = false;

  const override = process.env.NEXT_PUBLIC_WIB_CLOCK_OVERRIDE?.trim();
  if (override) {
    const match = override.match(/^(?:(\d{4}-\d{2}-\d{2})\s+)?(\d{2}:\d{2})$/);
    if (match) {
      if (match[1]) {
        date = match[1];
        const parsedDay = new Intl.DateTimeFormat('en-US', {
          timeZone: JAKARTA_TZ,
          weekday: 'long',
        }).format(new Date(`${match[1]}T12:00:00+07:00`));
        weekday = WEEKDAY_EN_TO_ID[parsedDay] || weekday;
      }
      time = match[2];
      isOverridden = true;
    }
  }

  return { date, time, weekday, isOverridden };
}

export function isWorkingDay(day: WeekdayName): boolean {
  return day !== 'Sabtu' && day !== 'Minggu';
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(timeStr: string, deltaMinutes: number): string {
  return minutesToTime(timeToMinutes(timeStr) + deltaMinutes);
}

export function formatDurationLabel(totalMinutes: number): string {
  const safe = Math.max(0, totalMinutes);
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours > 0 && mins > 0) return `${hours} jam ${mins} menit`;
  if (hours > 0) return `${hours} jam`;
  return `${mins} menit`;
}

export function diffYmdDays(earlierYmd: string, laterYmd: string): number {
  const parseUtc = (ymd: string) => {
    const [y, m, d] = ymd.split('-').map(Number);
    if (!y || !m || !d) return NaN;
    return Date.UTC(y, m - 1, d);
  };
  const a = parseUtc(earlierYmd);
  const b = parseUtc(laterYmd);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function formatShortDateId(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${d} ${months[m - 1] || m}`;
}

export function formatOverstayLabel(overstayMinutes: number): string {
  const safe = Math.max(0, Math.round(overstayMinutes));
  const days = Math.floor(safe / 1440);
  const hours = Math.floor((safe % 1440) / 60);
  const mins = safe % 60;
  if (days > 0) {
    return hours > 0 ? `${days}h ${hours}j ${mins}m` : `${days}h ${mins}m`;
  }
  if (hours > 0) {
    return mins > 0 ? `${hours}j ${mins}m` : `${hours}j`;
  }
  return `${mins}m`;
}

export interface BookingClockMetrics {
  isFromPastDay: boolean;
  isFromFutureDay: boolean;
  elapsedMin: number;
  remainingMin: number;
  overstayMin: number;
  isOverstay: boolean;
}

export function getBookingClockMetrics(
  bookingDate: string,
  startTime: string,
  endTime: string,
  todayDate: string,
  currentTime: string
): BookingClockMetrics {
  const dayDiff = diffYmdDays(bookingDate, todayDate);
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  const nowRelativeMin = timeToMinutes(currentTime) + dayDiff * 1440;

  const elapsedMin = Math.max(0, nowRelativeMin - startMin);
  const signedRemaining = endMin - nowRelativeMin;
  const remainingMin = Math.max(0, signedRemaining);
  const overstayMin = Math.max(0, -signedRemaining);

  return {
    isFromPastDay: dayDiff > 0,
    isFromFutureDay: dayDiff < 0,
    elapsedMin,
    remainingMin,
    overstayMin,
    isOverstay: overstayMin > 0,
  };
}

/**
 * Hitung sisa waktu konfirmasi (atau keterlambatan) dari timestamp ISO / HH:MM.
 * Return: { remainingMinutes, remainingSeconds, isOverdue, countdownLabel, label }
 */
export function getDeadlineStatus(
  currentTime: string,
  deadline: string | undefined,
  slaMinutes: 10 | 5 | 0.5,
  nowMs = Date.now(),
  bookingDate?: string,
  todayDate?: string
) {
  const slaSeconds = Math.round(slaMinutes * 60);
  const slaShort = slaMinutes === 0.5 ? '30d' : `${slaMinutes}m`;

  if (!deadline) {
    const mm = String(Math.floor(slaSeconds / 60)).padStart(2, '0');
    const ss = String(slaSeconds % 60).padStart(2, '0');
    return {
      remainingMinutes: Math.floor(slaSeconds / 60),
      remainingSeconds: slaSeconds,
      isOverdue: false,
      countdownLabel: `${mm}:${ss}`,
      label: `${mm}:${ss} tersisa (${slaShort})`,
    };
  }

  // Format ISO timestamp dari PostgreSQL (timestamptz)
  if (deadline.includes('T') || deadline.includes('-')) {
    const targetMs = new Date(deadline).getTime();
    if (!Number.isNaN(targetMs)) {
      const diffSeconds = Math.floor((targetMs - nowMs) / 1000);
      if (diffSeconds < 0) {
        const absSecs = Math.abs(diffSeconds);
        const lateMins = Math.max(1, Math.ceil(absSecs / 60));
        if (slaMinutes === 0.5 && absSecs < 60) {
          return {
            remainingMinutes: -1,
            remainingSeconds: diffSeconds,
            isOverdue: true,
            countdownLabel: `Lewat ${absSecs}d`,
            label: `Lewat ${absSecs}d (Batas 30d)`,
          };
        }
        const lateLabel = formatOverstayLabel(lateMins);
        return {
          remainingMinutes: -lateMins,
          remainingSeconds: diffSeconds,
          isOverdue: true,
          countdownLabel: `Lewat ${lateLabel}`,
          label: `Lewat ${lateLabel} (Batas ${slaShort})`,
        };
      }
      const mm = String(Math.floor(diffSeconds / 60)).padStart(2, '0');
      const ss = String(diffSeconds % 60).padStart(2, '0');
      return {
        remainingMinutes: Math.floor(diffSeconds / 60),
        remainingSeconds: diffSeconds,
        isOverdue: false,
        countdownLabel: `${mm}:${ss}`,
        label: `${mm}:${ss} tersisa (${slaShort})`,
      };
    }
  }

  // Fallback format "HH:MM"
  const dayDiff =
    bookingDate && todayDate ? diffYmdDays(bookingDate, todayDate) : 0;
  const diff = timeToMinutes(deadline) - (timeToMinutes(currentTime) + dayDiff * 1440);
  if (diff < 0) {
    const late = Math.abs(diff);
    return {
      remainingMinutes: diff,
      remainingSeconds: diff * 60,
      isOverdue: true,
      countdownLabel: `Lewat ${formatOverstayLabel(late)}`,
      label: `Lewat ${formatOverstayLabel(late)} (Batas ${slaShort})`,
    };
  }
  const mm = String(diff).padStart(2, '0');
  return {
    remainingMinutes: diff,
    remainingSeconds: diff * 60,
    isOverdue: false,
    countdownLabel: `${mm}:00`,
    label: `${mm}:00 tersisa (${slaMinutes}m)`,
  };
}
