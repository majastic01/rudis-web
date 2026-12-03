'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Armchair,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { RoomTimeline } from '@/components/RoomTimeline';
import { HeroParticles } from '@/components/HeroParticles';
import { timeToMinutes } from '@/lib/time';
import { Room } from '@/types/rudis';

export default function HomePage() {
  const { rooms, bookings, simTime, student, staff, isReady } = useRudis();
  const [floorFilter, setFloorFilter] = useState<'all' | 7 | 8>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  if (!isReady) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-gray-500">
        Memuat ketersediaan RUDIS...
      </div>
    );
  }

  const simMin = timeToMinutes(simTime);

  const getRoomCurrentState = (room: Room) => {
    if (room.status === 'maintenance') {
      return {
        label: 'Maintenance',
        tone: 'slate' as const,
        detail: room.conditionNote,
        isFreeNow: false,
      };
    }

    const activeNow = bookings.find((b) => {
      if (b.roomId !== room.id) return false;
      if (b.status !== 'active' && b.status !== 'waiting_extend') return false;
      const start = timeToMinutes(b.startTime);
      const end = timeToMinutes(b.pendingExtendEndTime || b.endTime);
      return simMin >= start && simMin < end;
    });

    if (activeNow) {
      const endDisplay = activeNow.pendingExtendEndTime || activeNow.endTime;
      return {
        label:
          activeNow.status === 'waiting_extend'
            ? `Dipakai • Extend s/d ${endDisplay}`
            : `Dipakai s/d ${endDisplay}`,
        tone: 'rose' as const,
        detail: `Slot aktif ${activeNow.startTime}–${endDisplay}`,
        isFreeNow: false,
      };
    }

    const waitingNow = bookings.find((b) => {
      if (b.roomId !== room.id || b.status !== 'waiting_confirmation') return false;
      const start = timeToMinutes(b.startTime);
      const end = timeToMinutes(b.endTime);
      return simMin >= start && simMin < end;
    });

    if (waitingNow) {
      return {
        label: `Menunggu Kunci (${waitingNow.startTime}–${waitingNow.endTime})`,
        tone: 'amber' as const,
        detail: `Dibooking jam ${waitingNow.startTime}–${waitingNow.endTime}`,
        isFreeNow: false,
      };
    }

    const nextBooking = bookings
      .filter(
        (b) =>
          b.roomId === room.id &&
          (b.status === 'waiting_confirmation' || b.status === 'active') &&
          timeToMinutes(b.startTime) > simMin
      )
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))[0];

    return {
      label: 'Kosong Sekarang',
      tone: 'emerald' as const,
      detail: nextBooking
        ? `Kosong sampai ${nextBooking.startTime} WIB`
        : 'Tersedia hingga tutup 17:00 WIB',
      isFreeNow: true,
    };
  };

  const roomWithStates = rooms.map((r) => ({
    room: r,
    state: getRoomCurrentState(r),
  }));

  const stats = {
    available: roomWithStates.filter((item) => item.state.isFreeNow).length,
    inUse: roomWithStates.filter((item) => item.state.tone === 'rose').length,
    waitingKey: roomWithStates.filter((item) => item.state.tone === 'amber').length,
    maintenance: roomWithStates.filter((item) => item.state.tone === 'slate').length,
  };

  const filteredRooms = roomWithStates.filter(({ room, state }) => {
    if (floorFilter !== 'all' && room.floor !== floorFilter) return false;
    if (onlyAvailable && !state.isFreeNow) return false;
    return true;
  });

  const myBooking = student
    ? bookings.find(
        (b) =>
          b.status !== 'cancelled' &&
          (b.representativeNim === student.nim ||
            b.extendedByNim === student.nim ||
            b.pendingExtendNim === student.nim)
      )
    : undefined;

  return (
    <div>
      {/* HERO SECTION (GoWeb2 Style with Interactive Particles) */}
      <section className="relative flex items-center py-14 md:py-20 overflow-hidden bg-[#F8F9FA] border-b border-gray-200">
        <HeroParticles />

        <div className="container mx-auto max-w-7xl px-4 md:px-6 relative z-10 pointer-events-none">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6 animate-fade-in-up pointer-events-auto">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 border border-indigo-200 px-4 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Real-Time Room Monitor • Jam Layanan 08:00–17:00 WIB</span>
              </div>

              <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 leading-tight tracking-tight">
                PINJAM{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600">
                  RUANG DISKUSI
                </span>{' '}
                TANPA ANTRE DI RESEPSIONIS
              </h1>

              <p className="text-base md:text-lg text-gray-600 max-w-xl leading-relaxed font-medium">
                Cek ketersediaan 10 ruangan RUDIS di Lantai 7 & 8 secara real-time, dapatkan kode
                booking via email kampus, lalu konfirmasi & titip KTM di Resepsionis Lantai 9.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <Link
                  href="/booking"
                  className="group inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition-all hover:-translate-y-0.5"
                >
                  <CalendarClock className="h-4 w-4" />
                  <span>Booking / Perpanjang Sekarang</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </Link>

                <Link
                  href={staff ? '/staff' : '/staff/login'}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-white border-2 border-gray-300 hover:border-gray-900 px-6 py-3.5 text-sm font-semibold text-gray-800 transition-all hover:-translate-y-0.5 shadow-xs"
                >
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  <span>Portal Karyawan Perpus</span>
                </Link>
              </div>
            </div>

            {/* Right Summary Card (Floating Glassy White) */}
            <div className="lg:col-span-5 pointer-events-auto animate-fade-in-up">
              <div className="rounded-2xl border border-gray-200 bg-white/95 backdrop-blur-md p-6 shadow-xl space-y-5">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                      Status Ruangan Saat Ini
                    </p>
                    <p className="text-sm font-bold text-gray-900 mt-0.5">
                      Update Jam <span className="font-mono text-blue-600">{simTime} WIB</span>
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                    {stats.available} / 10 Kosong
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 p-3.5">
                    <p className="text-xs text-gray-600">Kosong Sekarang</p>
                    <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                      {stats.available}
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-50/70 border border-rose-100 p-3.5">
                    <p className="text-xs text-gray-600">Sedang Dipakai</p>
                    <p className="mt-1 text-2xl font-extrabold text-rose-600">{stats.inUse}</p>
                  </div>
                  <div className="rounded-xl bg-amber-50/70 border border-amber-100 p-3.5">
                    <p className="text-xs text-gray-600">Menunggu Kunci</p>
                    <p className="mt-1 text-2xl font-extrabold text-amber-600">
                      {stats.waitingKey}
                    </p>
                  </div>
                  <div className="rounded-xl bg-gray-100 border border-gray-200 p-3.5">
                    <p className="text-xs text-gray-600">Maintenance</p>
                    <p className="mt-1 text-2xl font-extrabold text-gray-700">
                      {stats.maintenance}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-gray-50 p-3.5 text-xs text-gray-600 space-y-1.5 border border-gray-100">
                  <p className="font-bold text-gray-800 flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 text-indigo-600" />
                    Ketentuan Utama RUDIS:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3 text-indigo-500" /> Min. 3 anggota
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3 text-indigo-500" /> Maks. 2 jam/sesi
                    </span>
                    <span className="flex items-center gap-1">
                      <KeyRound className="h-3 w-3 text-indigo-500" /> Extend &gt; 1 jam
                    </span>
                    <span className="flex items-center gap-1">
                      <Lock className="h-3 w-3 text-indigo-500" /> Privasi identitas
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CATALOG SECTION (GoWeb2 LayananSection Card Style) */}
      <section className="bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 md:px-6 space-y-8">
          {/* Active Student Ticket Banner */}
          {myBooking && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-6 py-4 shadow-xs">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-0.5 font-mono text-xs font-bold text-white">
                    {myBooking.bookingCode}
                  </span>
                  <span className="text-sm font-bold text-gray-900">
                    Tiket Aktif Anda • RUDIS {myBooking.roomId} ({myBooking.startTime}–
                    {myBooking.pendingExtendEndTime || myBooking.endTime})
                  </span>
                </div>
                <p className="text-xs text-gray-600">
                  Status:{' '}
                  <strong className="text-indigo-900">
                    {myBooking.status === 'waiting_confirmation'
                      ? 'Menunggu Konfirmasi Data Mahasiswa & KTM di Lt. 9'
                      : myBooking.status === 'active'
                      ? 'Sedang Dipakai'
                      : myBooking.status === 'waiting_extend'
                      ? 'Menunggu Konfirmasi Perpanjangan & Tukar KTM di Lt. 9'
                      : 'Selesai'}
                  </strong>
                </p>
              </div>
              <Link
                href={`/ticket/${myBooking.bookingCode}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition self-start sm:self-auto"
              >
                <span>Buka Tiket & Checklist Lt. 9</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          {/* Section Title */}
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-3xl font-extrabold text-gray-900">
              Daftar 10 Ruang Diskusi (RUDIS)
            </h2>
            <p className="text-sm md:text-base text-gray-600">
              Pilih ruangan berdasarkan lantai, fasilitas meja/kursi, dan ketersediaan slot jam
              hari ini.
            </p>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-gray-200 bg-[#F8F9FA] p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'all', label: 'Semua Ruangan (10)' },
                { key: 7, label: 'Lantai 7 (7.1–7.5)' },
                { key: 8, label: 'Lantai 8 (8.1–8.5)' },
              ].map((tab) => (
                <button
                  key={String(tab.key)}
                  type="button"
                  onClick={() => setFloorFilter(tab.key as 'all' | 7 | 8)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    floorFilter === tab.key
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-sm'
                      : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
              />
              Hanya ruangan kosong sekarang
            </label>
          </div>

          {/* Room Cards Grid (GoWeb2 Card Elevation & Hover Lift) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredRooms.map(({ room, state }) => {
              const badgeColors = {
                emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                rose: 'bg-rose-50 text-rose-700 border-rose-200',
                amber: 'bg-amber-50 text-amber-800 border-amber-200',
                slate: 'bg-gray-100 text-gray-600 border-gray-300',
              }[state.tone];

              const hasAcIssue = room.conditionNote.toLowerCase().includes('ac');

              return (
                <article
                  key={room.id}
                  className="flex flex-col justify-between bg-white p-6 border border-gray-200 rounded-xl shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-lg flex items-center justify-center font-mono font-extrabold text-base shrink-0">
                          {room.id}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-lg font-bold text-gray-900">{room.name}</h3>
                            <span className="text-xs font-medium text-gray-500">
                              • Lantai {room.floor}
                            </span>
                          </div>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-600">
                            <Armchair className="h-3.5 w-3.5 text-indigo-500" />
                            <span>
                              {room.furnitureType} ({room.capacity} org)
                            </span>
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold shrink-0 ${badgeColors}`}
                      >
                        {state.tone === 'emerald' && <CheckCircle2 className="h-3 w-3" />}
                        {state.tone === 'slate' && <Wrench className="h-3 w-3" />}
                        {state.label}
                      </span>
                    </div>

                    {/* Condition Note */}
                    <div
                      className={`flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-xs ${
                        room.status === 'maintenance' || hasAcIssue
                          ? 'bg-amber-50 text-amber-900 border border-amber-200'
                          : 'bg-gray-50 text-gray-600 border border-gray-100'
                      }`}
                    >
                      {room.status === 'maintenance' || hasAcIssue ? (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      ) : (
                        <Info className="h-4 w-4 shrink-0 text-indigo-500 mt-0.5" />
                      )}
                      <div>
                        <span className="font-semibold">Kondisi: </span>
                        {room.conditionNote}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {room.facilities.map((fac) => (
                            <span
                              key={fac}
                              className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-gray-600 border border-gray-200"
                            >
                              {fac}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <RoomTimeline roomId={room.id} bookings={bookings} simTime={simTime} />
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
                    <p className="text-xs text-gray-500">{state.detail}</p>
                    {room.status === 'maintenance' ? (
                      <span className="rounded-full bg-gray-100 px-4 py-1.5 text-xs font-semibold text-gray-400 cursor-not-allowed">
                        Tidak Tersedia
                      </span>
                    ) : (
                      <Link
                        href={`/booking?room=${room.id}`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all hover:scale-105"
                      >
                        <span>Booking Ruangan</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
