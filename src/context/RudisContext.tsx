'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { Booking, Room, RoomStatus, StaffSession, StudentSession } from '@/types/rudis';
import { INITIAL_BOOKINGS, INITIAL_ROOMS, TODAY_DATE } from '@/data/mockData';
import { CLOSE_TIME, OPEN_TIME, timeToMinutes } from '@/lib/time';

interface CreateBookingInput {
  roomId: string;
  startTime: string;
  endTime: string;
  name: string;
  phone: string;
  memberCount: number;
  purpose: string;
  isWalkIn?: boolean;
  walkInNim?: string;
}

interface ExtendBookingInput {
  bookingId: string;
  newEndTime: string;
  newRepNim: string;
  newRepName: string;
  newRepPhone: string;
  memberCount: number;
}

interface ActionResult {
  ok: boolean;
  message: string;
  booking?: Booking;
}

interface RudisContextValue {
  rooms: Room[];
  bookings: Booking[];
  simTime: string;
  setSimTime: (time: string) => void;
  student: StudentSession | null;
  loginStudent: (session: StudentSession) => void;
  logoutStudent: () => void;
  staff: StaffSession | null;
  loginStaff: (session: StaffSession) => void;
  logoutStaff: () => void;
  createBooking: (input: CreateBookingInput) => ActionResult;
  requestExtend: (input: ExtendBookingInput) => ActionResult;
  confirmKeyHandover: (bookingId: string) => void;
  confirmExtendHandover: (bookingId: string) => void;
  completeBooking: (bookingId: string) => void;
  cancelBooking: (bookingId: string, reason?: string) => void;
  updateRoomCondition: (roomId: string, status: RoomStatus, conditionNote: string) => void;
  resetMockData: () => void;
  isReady: boolean;
}

const RudisContext = createContext<RudisContextValue | undefined>(undefined);

const STORAGE_KEY = 'rudis-mockup-state-v1';

export function RudisProvider({ children }: { children: React.ReactNode }) {
  const [rooms, setRooms] = useState<Room[]>(INITIAL_ROOMS);
  const [bookings, setBookings] = useState<Booking[]>(INITIAL_BOOKINGS);
  const [simTime, setSimTime] = useState<string>('10:30');
  const [student, setStudent] = useState<StudentSession | null>(null);
  const [staff, setStaff] = useState<StaffSession | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.rooms) setRooms(parsed.rooms);
          if (parsed.bookings) setBookings(parsed.bookings);
          if (parsed.simTime) setSimTime(parsed.simTime);
          if (parsed.student !== undefined) setStudent(parsed.student);
          if (parsed.staff !== undefined) setStaff(parsed.staff);
        }
      } catch {
        // Ignore storage errors in mockup
      }
      setIsReady(true);
    });
  }, []);

  useEffect(() => {
    if (!isReady) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ rooms, bookings, simTime, student, staff })
      );
    } catch {
      // Ignore storage errors
    }
  }, [rooms, bookings, simTime, student, staff, isReady]);

  const loginStudent = (session: StudentSession) => setStudent(session);
  const logoutStudent = () => setStudent(null);
  const loginStaff = (session: StaffSession) => setStaff(session);
  const logoutStaff = () => setStaff(null);

  const hasTimeOverlap = (
    roomId: string,
    startTime: string,
    endTime: string,
    ignoreBookingId?: string
  ) => {
    const reqStart = timeToMinutes(startTime);
    const reqEnd = timeToMinutes(endTime);

    return bookings.some((b) => {
      if (b.id === ignoreBookingId) return false;
      if (b.roomId !== roomId) return false;
      if (b.status === 'cancelled' || b.status === 'completed') return false;
      const bStart = timeToMinutes(b.startTime);
      const bEnd = timeToMinutes(b.pendingExtendEndTime || b.endTime);
      return reqStart < bEnd && reqEnd > bStart;
    });
  };

  const createBooking = (input: CreateBookingInput): ActionResult => {
    const nim = input.isWalkIn ? (input.walkInNim || '').trim() : student?.nim || '';
    const email = input.isWalkIn
      ? `${nim}@student.universitaspertamina.ac.id`
      : student?.email || '';

    if (!nim) {
      return { ok: false, message: 'Silakan login dengan email mahasiswa terlebih dahulu.' };
    }

    const room = rooms.find((r) => r.id === input.roomId);
    if (!room || room.status === 'maintenance') {
      return { ok: false, message: 'Ruangan tidak tersedia atau sedang dalam perbaikan.' };
    }

    if (input.memberCount < 3) {
      return { ok: false, message: 'Jumlah anggota minimal 3 orang (termasuk perwakilan).' };
    }

    const startMin = timeToMinutes(input.startTime);
    const endMin = timeToMinutes(input.endTime);
    const openMin = timeToMinutes(OPEN_TIME);
    const closeMin = timeToMinutes(CLOSE_TIME);

    if (startMin < openMin || endMin > closeMin || endMin <= startMin) {
      return {
        ok: false,
        message: 'Jam peminjaman harus di antara 08:00 – 17:00 WIB dan jam selesai > jam mulai.',
      };
    }

    if (endMin - startMin > 120) {
      return { ok: false, message: 'Durasi peminjaman maksimal 2 jam per sesi.' };
    }

    if (timeToMinutes(simTime) < openMin) {
      return { ok: false, message: 'Booking hanya dapat dilakukan setelah perpus buka pukul 08:00.' };
    }

    // Batas 1 NIM maksimal 1x menjadi perwakilan per hari (kecuali yang dibatalkan)
    const alreadyBookedToday = bookings.some(
      (b) =>
        b.status !== 'cancelled' &&
        (b.representativeNim === nim || b.extendedByNim === nim || b.pendingExtendNim === nim)
    );
    if (alreadyBookedToday) {
      return {
        ok: false,
        message: `NIM ${nim} sudah tercatat menjadi perwakilan hari ini. Gunakan identitas perwakilan berbeda.`,
      };
    }

    if (hasTimeOverlap(input.roomId, input.startTime, input.endTime)) {
      return {
        ok: false,
        message: `Slot ${input.startTime}–${input.endTime} di RUDIS ${input.roomId} sudah terisi.`,
      };
    }

    const nextNum = 101 + bookings.length;
    const code = `RDS-${nextNum}`;
    const newBooking: Booking = {
      id: `bk-${Date.now()}`,
      bookingCode: code,
      roomId: input.roomId,
      date: TODAY_DATE,
      startTime: input.startTime,
      endTime: input.endTime,
      representativeNim: nim,
      representativeName: input.name.trim(),
      representativeEmail: email,
      phone: input.phone.trim(),
      memberCount: input.memberCount,
      purpose: input.purpose.trim(),
      status: input.isWalkIn ? 'active' : 'waiting_confirmation',
      isWalkIn: input.isWalkIn,
      extendCount: 0,
      ktmHeldByName: input.name.trim(),
      ktmHeldByNim: nim,
      createdAt: simTime,
      keyGivenAt: input.isWalkIn ? simTime : undefined,
    };

    setBookings((prev) => [newBooking, ...prev]);
    return {
      ok: true,
      message: input.isWalkIn
        ? `Peminjaman walk-in ${code} berhasil dicatat & kunci diserahkan.`
        : `Booking ${code} berhasil dibuat! Silakan konfirmasi di Resepsionis Lt. 9.`,
      booking: newBooking,
    };
  };

  const requestExtend = (input: ExtendBookingInput): ActionResult => {
    const target = bookings.find((b) => b.id === input.bookingId);
    if (!target || target.status !== 'active') {
      return { ok: false, message: 'Peminjaman tidak ditemukan atau belum berstatus sedang dipakai.' };
    }

    if (target.extendCount >= 1) {
      return { ok: false, message: 'Maksimal perpanjangan hanya 1 kali per peminjaman.' };
    }

    if (input.memberCount < 3) {
      return { ok: false, message: 'Jumlah anggota minimal 3 orang.' };
    }

    // Cek syarat sudah > 1 jam di dalam ruangan
    const elapsedMinutes = timeToMinutes(simTime) - timeToMinutes(target.startTime);
    if (elapsedMinutes <= 60) {
      return {
        ok: false,
        message: `Baru berjalan ${Math.max(0, elapsedMinutes)} menit. Perpanjangan hanya bisa diajukan setelah > 1 jam (> 60 menit).`,
      };
    }

    // Perwakilan harus berbeda
    if (input.newRepNim === target.representativeNim) {
      return {
        ok: false,
        message: 'Perpanjangan wajib menggunakan identitas perwakilan (NIM) yang berbeda dari peminjaman awal.',
      };
    }

    const repUsedToday = bookings.some(
      (b) =>
        b.status !== 'cancelled' &&
        (b.representativeNim === input.newRepNim ||
          b.extendedByNim === input.newRepNim ||
          b.pendingExtendNim === input.newRepNim)
    );
    if (repUsedToday) {
      return {
        ok: false,
        message: `NIM ${input.newRepNim} sudah menjadi perwakilan hari ini. Gunakan mahasiswa lain.`,
      };
    }

    const oldEndMin = timeToMinutes(target.endTime);
    const newEndMin = timeToMinutes(input.newEndTime);
    const closeMin = timeToMinutes(CLOSE_TIME);

    if (newEndMin <= oldEndMin || newEndMin > closeMin) {
      return { ok: false, message: 'Jam perpanjangan harus lebih besar dari jam selesai awal dan maksimal pukul 17:00.' };
    }

    if (newEndMin - oldEndMin > 120) {
      return { ok: false, message: 'Durasi perpanjangan maksimal 2 jam.' };
    }

    if (hasTimeOverlap(target.roomId, target.endTime, input.newEndTime, target.id)) {
      return {
        ok: false,
        message: `Maaf, slot ${target.endTime}–${input.newEndTime} di RUDIS ${target.roomId} sudah di-booking orang lain.`,
      };
    }

    const updated: Booking = {
      ...target,
      status: 'waiting_extend',
      pendingExtendEndTime: input.newEndTime,
      pendingExtendNim: input.newRepNim,
      pendingExtendName: input.newRepName,
      pendingExtendPhone: input.newRepPhone,
      pendingExtendMemberCount: input.memberCount,
    };

    setBookings((prev) => prev.map((b) => (b.id === target.id ? updated : b)));
    return {
      ok: true,
      message: `Pengajuan perpanjangan ${target.bookingCode} berhasil! Segera isi ulang Data Mahasiswa & tukar KTM di Lt. 9.`,
      booking: updated,
    };
  };

  const confirmKeyHandover = (bookingId: string) => {
    setBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? { ...b, status: 'active', keyGivenAt: simTime }
          : b
      )
    );
  };

  const confirmExtendHandover = (bookingId: string) => {
    setBookings((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId || b.status !== 'waiting_extend') return b;
        return {
          ...b,
          status: 'active',
          endTime: b.pendingExtendEndTime || b.endTime,
          extendCount: 1,
          extendedByNim: b.pendingExtendNim,
          extendedByName: b.pendingExtendName,
          extendedByPhone: b.pendingExtendPhone,
          ktmHeldByName: b.pendingExtendName || b.ktmHeldByName,
          ktmHeldByNim: b.pendingExtendNim || b.ktmHeldByNim,
          pendingExtendEndTime: undefined,
          pendingExtendNim: undefined,
          pendingExtendName: undefined,
          pendingExtendPhone: undefined,
          pendingExtendMemberCount: undefined,
        };
      })
    );
  };

  const completeBooking = (bookingId: string) => {
    setBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? { ...b, status: 'completed', returnedAt: simTime }
          : b
      )
    );
  };

  const cancelBooking = (bookingId: string, reason = 'Dihanguskan oleh petugas (No-Show)') => {
    setBookings((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId) return b;
        if (b.status === 'waiting_extend') {
          return {
            ...b,
            status: 'active',
            pendingExtendEndTime: undefined,
            pendingExtendNim: undefined,
            pendingExtendName: undefined,
            pendingExtendPhone: undefined,
            pendingExtendMemberCount: undefined,
          };
        }
        return { ...b, status: 'cancelled', cancelReason: reason };
      })
    );
  };

  const updateRoomCondition = (roomId: string, status: RoomStatus, conditionNote: string) => {
    setRooms((prev) =>
      prev.map((r) => (r.id === roomId ? { ...r, status, conditionNote } : r))
    );
  };

  const resetMockData = () => {
    setRooms(INITIAL_ROOMS);
    setBookings(INITIAL_BOOKINGS);
    setSimTime('10:30');
    setStudent(null);
    setStaff(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  return (
    <RudisContext.Provider
      value={{
        rooms,
        bookings,
        simTime,
        setSimTime,
        student,
        loginStudent,
        logoutStudent,
        staff,
        loginStaff,
        logoutStaff,
        createBooking,
        requestExtend,
        confirmKeyHandover,
        confirmExtendHandover,
        completeBooking,
        cancelBooking,
        updateRoomCondition,
        resetMockData,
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
