'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AcStatus,
  Booking,
  PublicRoomSlot,
  Room,
  RoomStatus,
  StaffSession,
  StudentSession,
  WeekdayName,
} from '@/types/rudis';
import {
  CLOSE_TIME,
  getJakartaClock,
  isWorkingDay,
  JakartaClock,
  OPEN_TIME,
  timeToMinutes,
} from '@/lib/time';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { RUDIS_REALTIME_CHANNEL, RUDIS_REALTIME_EVENT } from '@/lib/realtimeBroadcast';

interface CreateBookingInput {
  roomId: string;
  startTime: string;
  endTime: string;
  name: string;
  studyProgram: string;
  email: string;
  phone: string;
  memberCount: number;
  purpose: string;
  guaranteeCard: string;
  isWalkIn?: boolean;
  walkInNim?: string;
  walkInToken?: string;
  consentAccepted?: boolean;
}

interface ExtendBookingInput {
  bookingId: string;
  newRepNim: string;
  otpCode: string;
  newEndTime: string;
  newRepName: string;
  newRepStudyProgram: string;
  newRepEmail: string;
  newRepPhone: string;
  memberCount: number;
  purpose: string;
  guaranteeCard: string;
}

export interface RoomUpdateInput {
  status: RoomStatus;
  furnitureType: string;
  acStatus: AcStatus;
  facilities: string[];
  conditionNote: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  booking?: Booking;
  sheetSynced?: boolean;
  sheetWarning?: string;
}

interface PendingOtp {
  email: string;
  expiresAt: number;
  rememberMe: boolean;
}

interface RudisContextValue {
  rooms: Room[];
  publicSlots: PublicRoomSlot[];
  myBooking: Booking | null;
  bookings: Booking[];
  staffBookings: Booking[];
  todayDate: string;
  currentTime: string;
  currentDay: WeekdayName;
  student: StudentSession | null;
  pendingOtp: PendingOtp | null;
  requestStudentOtp: (
    email: string,
    rememberMe?: boolean
  ) => Promise<ActionResult & { cooldownSeconds?: number; expiresInSeconds?: number }>;
  verifyStudentOtp: (code: string, rememberMeOverride?: boolean) => Promise<ActionResult>;
  clearPendingOtp: () => void;
  logoutStudent: () => Promise<void>;
  staff: StaffSession | null;
  staffLoaded: boolean;
  refreshStaffSession: () => Promise<void>;
  loginStaff: (identifier: string, password: string) => Promise<ActionResult>;
  logoutStaff: () => Promise<void>;
  refreshDashboard: () => Promise<void>;
  refreshStaffBookings: (date?: string) => Promise<void>;
  createBooking: (input: CreateBookingInput) => Promise<ActionResult>;
  getBookingByCode: (code: string) => Promise<Booking | null>;
  requestExtend: (input: ExtendBookingInput) => Promise<ActionResult>;
  confirmKeyHandover: (bookingId: string) => Promise<ActionResult>;
  confirmExtendHandover: (bookingId: string) => Promise<ActionResult>;
  completeBooking: (bookingId: string) => Promise<ActionResult>;
  cancelBooking: (bookingId: string, reason?: string) => Promise<ActionResult>;
  updateRoomDetails: (roomId: string, input: RoomUpdateInput) => Promise<ActionResult>;
  isReady: boolean;
}

const RudisContext = createContext<RudisContextValue | undefined>(undefined);

const STORAGE_KEY = 'rudis-client-state-v2';

function isWithinRealtimeWindow(clock: JakartaClock): boolean {
  if (!isWorkingDay(clock.weekday)) return false;
  const nowMin = timeToMinutes(clock.time);
  const openBufferMin = timeToMinutes(OPEN_TIME) - 5; // 07:55
  const closeBufferMin = timeToMinutes(CLOSE_TIME) + 5; // 17:05
  return nowMin >= openBufferMin && nowMin <= closeBufferMin;
}

export function RudisProvider({ children }: { children: React.ReactNode }) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [publicSlots, setPublicSlots] = useState<PublicRoomSlot[]>([]);
  const [myBooking, setMyBooking] = useState<Booking | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [staffBookings, setStaffBookings] = useState<Booking[]>([]);
  const [clock, setClock] = useState<JakartaClock>(() => getJakartaClock());
  const [student, setStudent] = useState<StudentSession | null>(null);
  const [pendingOtp, setPendingOtp] = useState<PendingOtp | null>(null);
  const [staff, setStaff] = useState<StaffSession | null>(null);
  const [staffLoaded, setStaffLoaded] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const staffRef = useRef<StaffSession | null>(null);
  useEffect(() => {
    staffRef.current = staff;
  }, [staff]);

  const refreshDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        clock?: JakartaClock;
        rooms?: Room[];
        publicSlots?: PublicRoomSlot[];
        myBooking?: Booking | null;
        student?: StudentSession | null;
      };
      if (data.clock) setClock(data.clock);
      if (Array.isArray(data.rooms)) setRooms(data.rooms);
      if (Array.isArray(data.publicSlots)) setPublicSlots(data.publicSlots);
      if ('student' in data) setStudent(data.student ?? null);
      const mine = data.myBooking ?? null;
      setMyBooking(mine);
      setBookings(mine ? [mine] : []);
    } catch {
      // Ignore transient dashboard refresh errors
    }
  }, []);

  const refreshStaffSession = useCallback(async () => {
    try {
      const res = await fetch('/api/staff/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { staff?: StaffSession | null };
        setStaff(data.staff ?? null);
      }
    } catch {
      // Ignore transient staff session lookup errors
    } finally {
      setStaffLoaded(true);
    }
  }, []);

  const refreshStaffBookings = useCallback(async (targetDate?: string) => {
    try {
      const query = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
      const res = await fetch(`/api/staff/bookings${query}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        clock?: JakartaClock;
        rooms?: Room[];
        bookings?: Booking[];
      };
      if (data.clock) setClock(data.clock);
      if (Array.isArray(data.rooms)) setRooms(data.rooms);
      if (Array.isArray(data.bookings)) setStaffBookings(data.bookings);
    } catch {
      // Ignore transient staff refresh errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        localStorage.removeItem('rudis-figma-prototype-v3');
        localStorage.removeItem('rudis-client-state-v1');
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (
            parsed.pendingOtp &&
            typeof parsed.pendingOtp.email === 'string' &&
            typeof parsed.pendingOtp.expiresAt === 'number' &&
            parsed.pendingOtp.expiresAt > Date.now()
          ) {
            setPendingOtp({
              email: parsed.pendingOtp.email,
              expiresAt: parsed.pendingOtp.expiresAt,
              rememberMe: Boolean(parsed.pendingOtp.rememberMe),
            });
          }
        }
      } catch {
        // Ignore storage errors
      }

      try {
        const dashRes = await fetch('/api/dashboard', { cache: 'no-store' });

        if (!cancelled && dashRes.ok) {
          const dashData = (await dashRes.json()) as {
            clock?: JakartaClock;
            rooms?: Room[];
            publicSlots?: PublicRoomSlot[];
            myBooking?: Booking | null;
            student?: StudentSession | null;
          };
          if (dashData.clock) setClock(dashData.clock);
          if (Array.isArray(dashData.rooms)) setRooms(dashData.rooms);
          if (Array.isArray(dashData.publicSlots)) setPublicSlots(dashData.publicSlots);
          if ('student' in dashData) setStudent(dashData.student ?? null);
          const mine = dashData.myBooking ?? null;
          setMyBooking(mine);
          setBookings(mine ? [mine] : []);
        }
      } catch {
        // Ignore network errors on hydration
      } finally {
        if (!cancelled) {
          setIsReady(true);
        }
      }
    };

    void init();

    let lastDate = getJakartaClock().date;
    // Update jam lokal setiap 15 detik (0 request ke server; refresh saat ganti hari WIB)
    const clockInterval = setInterval(() => {
      const nextClock = getJakartaClock();
      setClock(nextClock);
      if (nextClock.date !== lastDate) {
        lastDate = nextClock.date;
        void refreshDashboard();
        if (staffRef.current) {
          void refreshStaffBookings();
        }
      }
    }, 15_000);

    return () => {
      cancelled = true;
      clearInterval(clockInterval);
    };
  }, [refreshDashboard, refreshStaffBookings]);

  // Supabase Realtime Broadcast + Smart Sleep:
  // Aktif hanya saat jam operasional (Senin–Jumat 07:55–17:05 WIB) dan tab browser sedang terlihat.
  useEffect(() => {
    if (!isReady) return;
    const browserClient = getSupabaseBrowser();
    if (!browserClient) return;

    let activeChannel: ReturnType<typeof browserClient.channel> | null = null;
    let hasConnectedOnce = false;

    const disconnect = () => {
      if (activeChannel) {
        void browserClient.removeChannel(activeChannel);
        activeChannel = null;
      }
    };

    const connectIfAwake = () => {
      const currentClock = getJakartaClock();
      const visible = typeof document === 'undefined' || !document.hidden;

      if (!visible || !isWithinRealtimeWindow(currentClock)) {
        disconnect();
        return;
      }

      if (activeChannel) return;

      // Jika baru bangun dari mode tidur (mis. pukul 07:55), tarik data terbaru sekali
      if (hasConnectedOnce) {
        void refreshDashboard();
        if (staffRef.current) {
          void refreshStaffBookings();
        }
      }
      hasConnectedOnce = true;

      activeChannel = browserClient
        .channel(RUDIS_REALTIME_CHANNEL)
        .on('broadcast', { event: RUDIS_REALTIME_EVENT }, () => {
          void refreshDashboard();
          if (staffRef.current) {
            void refreshStaffBookings();
          }
        })
        .subscribe();
    };

    connectIfAwake();

    const handleVisibilityOrFocus = () => {
      const visible = typeof document === 'undefined' || !document.hidden;
      if (visible) {
        const currentClock = getJakartaClock();
        setClock(currentClock);
        if (isWithinRealtimeWindow(currentClock)) {
          void refreshDashboard();
          if (staffRef.current) {
            void refreshStaffBookings();
          }
        }
      }
      connectIfAwake();
    };

    const sleepCheckInterval = setInterval(connectIfAwake, 60_000);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(sleepCheckInterval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      disconnect();
    };
  }, [isReady, refreshDashboard, refreshStaffBookings]);

  useEffect(() => {
    if (!isReady) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ pendingOtp }));
    } catch {
      // Ignore storage errors
    }
  }, [pendingOtp, isReady]);

  const requestStudentOtp = async (
    rawEmail: string,
    rememberMe = false
  ): Promise<ActionResult & { cooldownSeconds?: number; expiresInSeconds?: number }> => {
    const trimmed = rawEmail.trim().toLowerCase();
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        email?: string;
        expiresInSeconds?: number;
        cooldownSeconds?: number;
      };

      if (!res.ok || !data.ok) {
        return {
          ok: false,
          message: data.message || 'Gagal mengirim kode OTP ke Outlook.',
          cooldownSeconds: data.cooldownSeconds,
        };
      }

      const expiresIn = data.expiresInSeconds ?? 300;
      setPendingOtp({
        email: data.email || trimmed,
        expiresAt: Date.now() + expiresIn * 1000,
        rememberMe,
      });

      return {
        ok: true,
        message: data.message || 'Kode OTP 6 digit telah dikirim ke Outlook Anda.',
        expiresInSeconds: expiresIn,
        cooldownSeconds: data.cooldownSeconds ?? 60,
      };
    } catch {
      return {
        ok: false,
        message: 'Gagal terhubung ke server saat meminta kode OTP.',
      };
    }
  };

  const verifyStudentOtp = async (
    codeInput: string,
    rememberMeOverride?: boolean
  ): Promise<ActionResult> => {
    if (!pendingOtp) {
      return { ok: false, message: 'Sesi OTP tidak ditemukan. Silakan masukkan email kembali.' };
    }

    const rememberMe =
      typeof rememberMeOverride === 'boolean' ? rememberMeOverride : pendingOtp.rememberMe;

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingOtp.email,
          code: codeInput.trim(),
          rememberMe,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        student?: StudentSession;
      };

      if (!res.ok || !data.ok || !data.student) {
        return {
          ok: false,
          message: data.message || 'Verifikasi OTP gagal.',
        };
      }

      setStudent(data.student);
      setPendingOtp(null);
      await refreshDashboard();
      return { ok: true, message: data.message || 'Verifikasi berhasil!' };
    } catch {
      return {
        ok: false,
        message: 'Gagal terhubung ke server saat memverifikasi OTP.',
      };
    }
  };

  const clearPendingOtp = () => setPendingOtp(null);

  const logoutStudent = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    setStudent(null);
    setMyBooking(null);
    setBookings([]);
    await refreshDashboard();
  };

  const loginStaff = async (identifier: string, password: string): Promise<ActionResult> => {
    try {
      const res = await fetch('/api/staff/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        staff?: StaffSession;
      };

      if (!res.ok || !data.ok || !data.staff) {
        return {
          ok: false,
          message: data.message || 'Login staff gagal.',
        };
      }

      setStaff(data.staff);
      setStaffLoaded(true);
      await refreshStaffBookings();
      return {
        ok: true,
        message: data.message || 'Berhasil masuk Portal Staff.',
      };
    } catch {
      return {
        ok: false,
        message: 'Gagal terhubung ke server saat login staff.',
      };
    }
  };

  const logoutStaff = async () => {
    try {
      await fetch('/api/staff/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    setStaff(null);
    setStaffBookings([]);
  };

  const createBooking = async (input: CreateBookingInput): Promise<ActionResult> => {
    const isWalkIn = Boolean(input.isWalkIn);
    const endpoint = isWalkIn ? '/api/walkin' : '/api/bookings';
    const payload = isWalkIn
      ? {
          token: input.walkInToken,
          nim: input.walkInNim,
          roomId: input.roomId,
          endTime: input.endTime,
          name: input.name,
          studyProgram: input.studyProgram,
          email: input.email,
          phone: input.phone,
          memberCount: input.memberCount,
          purpose: input.purpose,
          guaranteeCard: input.guaranteeCard,
          consentAccepted: Boolean(input.consentAccepted),
        }
      : input;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        booking?: Booking;
      };

      if (!res.ok || !data.ok || !data.booking) {
        return {
          ok: false,
          message: data.message || 'Gagal menyimpan peminjaman ke database.',
        };
      }

      setMyBooking(data.booking);
      setBookings([data.booking]);
      await refreshDashboard();

      return {
        ok: true,
        message: data.message || `Kode booking ${data.booking.bookingCode} diterbitkan!`,
        booking: data.booking,
      };
    } catch {
      return {
        ok: false,
        message: 'Gagal terhubung ke server saat menyimpan peminjaman.',
      };
    }
  };

  const getBookingByCode = useCallback(async (code: string): Promise<Booking | null> => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return null;
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(cleanCode)}`, {
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { ok?: boolean; booking?: Booking };
      return data.ok && data.booking ? data.booking : null;
    } catch {
      return null;
    }
  }, []);

  const requestExtend = async (input: ExtendBookingInput): Promise<ActionResult> => {
    try {
      const res = await fetch('/api/bookings/extend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as ActionResult;
      if (!res.ok || !data.ok || !data.booking) {
        return {
          ok: false,
          message: data.message || 'Gagal mengajukan perpanjangan durasi.',
        };
      }

      setMyBooking(data.booking);
      setBookings([data.booking]);
      await refreshDashboard();

      return data;
    } catch {
      return {
        ok: false,
        message: 'Gagal terhubung ke server saat mengajukan perpanjangan.',
      };
    }
  };

  const performHandover = async (bookingId: string): Promise<ActionResult> => {
    try {
      const res = await fetch(`/api/staff/bookings/${encodeURIComponent(bookingId)}/handover`, {
        method: 'POST',
      });
      const data = (await res.json()) as ActionResult;
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.message || 'Gagal mengonfirmasi serah terima kunci.' };
      }
      await Promise.all([refreshStaffBookings(), refreshDashboard()]);
      return data;
    } catch {
      return { ok: false, message: 'Gagal terhubung ke server saat konfirmasi kunci.' };
    }
  };

  const confirmKeyHandover = (bookingId: string) => performHandover(bookingId);
  const confirmExtendHandover = (bookingId: string) => performHandover(bookingId);

  const completeBooking = async (bookingId: string): Promise<ActionResult> => {
    try {
      const res = await fetch(`/api/staff/bookings/${encodeURIComponent(bookingId)}/complete`, {
        method: 'POST',
      });
      const data = (await res.json()) as ActionResult;
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.message || 'Gagal menyelesaikan peminjaman.' };
      }
      await Promise.all([refreshStaffBookings(), refreshDashboard()]);
      return data;
    } catch {
      return { ok: false, message: 'Gagal terhubung ke server saat menyelesaikan peminjaman.' };
    }
  };

  const cancelBooking = async (
    bookingId: string,
    reason = 'Dihanguskan manual oleh petugas (No-Show)'
  ): Promise<ActionResult> => {
    try {
      const res = await fetch(`/api/staff/bookings/${encodeURIComponent(bookingId)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const data = (await res.json()) as ActionResult;
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.message || 'Gagal membatalkan booking.' };
      }
      await Promise.all([refreshStaffBookings(), refreshDashboard()]);
      return data;
    } catch {
      return { ok: false, message: 'Gagal terhubung ke server saat membatalkan booking.' };
    }
  };

  const updateRoomDetails = async (
    roomId: string,
    input: RoomUpdateInput
  ): Promise<ActionResult> => {
    try {
      const res = await fetch(`/api/staff/rooms/${encodeURIComponent(roomId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = (await res.json()) as ActionResult;
      if (!res.ok || !data.ok) {
        return { ok: false, message: data.message || 'Gagal memperbarui kondisi ruangan.' };
      }
      await Promise.all([refreshStaffBookings(), refreshDashboard()]);
      return data;
    } catch {
      return { ok: false, message: 'Gagal terhubung ke server saat menyimpan kondisi ruangan.' };
    }
  };

  return (
    <RudisContext.Provider
      value={{
        rooms,
        publicSlots,
        myBooking,
        bookings,
        staffBookings,
        todayDate: clock.date,
        currentTime: clock.time,
        currentDay: clock.weekday,
        student,
        pendingOtp,
        requestStudentOtp,
        verifyStudentOtp,
        clearPendingOtp,
        logoutStudent,
        staff,
        staffLoaded,
        refreshStaffSession,
        loginStaff,
        logoutStaff,
        refreshDashboard,
        refreshStaffBookings,
        createBooking,
        getBookingByCode,
        requestExtend,
        confirmKeyHandover,
        confirmExtendHandover,
        completeBooking,
        cancelBooking,
        updateRoomDetails,
        isReady,
      }}
    >
      {children}
    </RudisContext.Provider>
  );
}

export function useRudis() {
  const ctx = useContext(RudisContext);
  if (!ctx) throw new Error('useRudis must be used within RudisProvider');
  return ctx;
}
