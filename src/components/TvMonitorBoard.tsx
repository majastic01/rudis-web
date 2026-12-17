'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { DoorOpen, LayoutGrid, QrCode, Radio } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { CLOSE_TIME, isWorkingDay, timeToMinutes } from '@/lib/time';
import { Room } from '@/types/rudis';

interface TvAvailability {
  isFull: boolean;
  isClosed: boolean;
  availableText: string;
  isImmediate: boolean;
  conditionBadge: string | null;
}

export function TvMonitorBoard({ tvKey }: { tvKey: string }) {
  const { rooms, publicSlots, currentTime, currentDay, todayDate, isReady } = useRudis();

  const [qrState, setQrState] = useState<{
    dataUrl: string;
    date: string;
    weekday: string;
  }>({
    dataUrl: '',
    date: '',
    weekday: '',
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    const loadQr = async () => {
      try {
        const res = await fetch(`/api/tv/qr?k=${encodeURIComponent(tvKey)}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          ok?: boolean;
          walkinPath?: string;
          date?: string;
          weekday?: string;
        };
        if (!res.ok || !data.ok || !data.walkinPath) return;

        const fullUrl = `${window.location.origin}${data.walkinPath}`;
        const dataUrl = await QRCode.toDataURL(fullUrl, {
          width: 520,
          margin: 2,
          color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        if (active) {
          setQrState({
            dataUrl,
            date: data.date || todayDate,
            weekday: data.weekday || currentDay,
          });
        }
      } catch {
        // Ignore transient TV QR refresh errors
      }
    };

    void loadQr();
    return () => {
      active = false;
    };
  }, [tvKey, todayDate, currentDay]);

  const workingDay = isWorkingDay(currentDay);
  const nowMin = timeToMinutes(currentTime);
  const openMin = timeToMinutes('08:00');
  const closeMin = timeToMinutes(CLOSE_TIME);
  const isOpenNow = workingDay && nowMin >= openMin && nowMin < closeMin;

  const getAvailability = (room: Room): TvAvailability => {
    const activeSlots = publicSlots
      .filter((s) => s.roomId === room.id)
      .map((s) => ({ start: s.startTime, end: s.endTime }))
      .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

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
        availableText: 'FULL',
        isImmediate: false,
        conditionBadge,
      };
    }

    if (!workingDay || nowMin >= closeMin) {
      return {
        isFull: true,
        isClosed: true,
        availableText: 'TUTUP',
        isImmediate: false,
        conditionBadge,
      };
    }

    let cursor = Math.max(nowMin, openMin);
    for (const slot of activeSlots) {
      const sStart = timeToMinutes(slot.start);
      const sEnd = timeToMinutes(slot.end);
      if (cursor >= sStart && cursor < sEnd) {
        cursor = sEnd;
      }
    }

    if (cursor >= closeMin) {
      return {
        isFull: true,
        isClosed: false,
        availableText: 'FULL',
        isImmediate: false,
        conditionBadge,
      };
    }

    const isAvailableNow = cursor === nowMin && nowMin >= openMin;
    const availableAt = `${String(Math.floor(cursor / 60)).padStart(2, '0')}:${String(
      cursor % 60
    ).padStart(2, '0')}`;

    return {
      isFull: false,
      isClosed: false,
      availableText: isAvailableNow ? 'Tersedia' : `${availableAt}*`,
      isImmediate: isAvailableNow,
      conditionBadge,
    };
  };

  const getPillClass = (avail: TvAvailability) => {
    if (avail.isClosed) return 'bg-slate-100 text-slate-600 ring-slate-300';
    if (avail.isFull) return 'bg-rose-50 text-rose-700 ring-rose-500/30 font-mono';
    if (avail.isImmediate) return 'bg-emerald-50 text-emerald-700 ring-emerald-500/35';
    return 'bg-[#EDF7FF] text-[#0270D6] ring-[#058EFF]/30 font-mono';
  };

  const floor8Rooms = rooms
    .filter((r) => r.floor === 8)
    .sort((a, b) => a.roomNumber - b.roomNumber);
  const floor7Rooms = rooms
    .filter((r) => r.floor === 7)
    .sort((a, b) => a.roomNumber - b.roomNumber);

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-[#F4F8FC] text-slate-900 select-none">
      {/* Top Accent Bar */}
      <div className="h-1.5 w-full rudis-accent-bar shrink-0" />

      {/* TV Header */}
      <header className="shrink-0 border-b border-slate-200/80 bg-white px-6 lg:px-10 py-4">
        <div className="mx-auto max-w-[1680px] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#058EFF] to-[#026AD4] text-white shadow-md">
              <DoorOpen className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-slate-900">
                Papan Ketersediaan Ruang Diskusi (RUDIS)
              </h1>
              <p className="text-xs lg:text-sm text-slate-500">
                Perpustakaan Lantai 9 • Ruang Diskusi Lantai 8 &amp; Lantai 7 (08:00–17:00 WIB)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs lg:text-sm font-bold ring-1 ring-inset ${
                isOpenNow
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/25'
                  : 'bg-rose-50 text-rose-700 ring-rose-600/25'
              }`}
            >
              <Radio className="h-4 w-4 animate-pulse" />
              <span>{isOpenNow ? 'LIVE • BUKA' : 'PERPUSTAKAAN TUTUP'}</span>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {currentDay}, {todayDate}
              </p>
              <p className="font-mono text-2xl lg:text-3xl font-bold leading-none text-[#004494]">
                {currentTime} <span className="text-sm font-semibold text-slate-500">WIB</span>
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main TV Split Content: 12-Room Table + Daily Walk-in QR */}
      <main className="flex-1 min-h-0 p-5 lg:p-8">
        <div className="mx-auto max-w-[1680px] h-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT 9 COLS: CLEAN 12-ROOM SCHEDULE TABLE */}
          <section className="lg:col-span-9 rudis-card p-5 lg:p-7 flex flex-col justify-between gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-600/15">
                  <LayoutGrid className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg lg:text-xl font-bold text-slate-900">
                    Jadwal Real-Time 12 Ruang Diskusi
                  </h2>
                  <p className="text-xs lg:text-sm text-slate-500">
                    Jam bertanda <strong>(*)</strong> menandakan ruangan mulai tersedia pada jam
                    tersebut
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs lg:text-sm font-semibold">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-emerald-700 ring-1 ring-emerald-600/25">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Tersedia Sekarang
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF7FF] px-3.5 py-1 text-[#0270D6] ring-1 ring-[#058EFF]/25">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#058EFF]" />
                  Tersedia di Jam*
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-1 text-rose-700 ring-1 ring-rose-600/20">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  FULL
                </span>
              </div>
            </div>

            {!isReady ? (
              <div className="flex-1 flex items-center justify-center text-base text-slate-500">
                Memuat jadwal real-time RUDIS...
              </div>
            ) : (
              <div className="flex-1 overflow-x-auto rounded-2xl border border-slate-200/90 bg-white flex flex-col justify-center">
                <table className="w-full h-full border-collapse text-center">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/95">
                      <th className="w-28 px-4 py-4 text-left text-sm font-bold text-slate-600">
                        Lantai
                      </th>
                      {[1, 2, 3, 4, 5, 6].map((num) => (
                        <th
                          key={num}
                          className="border-l border-slate-200/70 px-3 py-4 text-sm lg:text-base font-bold text-slate-800"
                        >
                          Ruang {num}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {[
                      { label: 'Lantai 8', floorRooms: floor8Rooms },
                      { label: 'Lantai 7', floorRooms: floor7Rooms },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="bg-slate-50/60 px-4 py-6 text-left align-middle">
                          <p className="text-base lg:text-lg font-bold text-slate-900">
                            {row.label}
                          </p>
                          <p className="text-xs text-slate-500">Kode {row.label.slice(-1)}.1–.6</p>
                        </td>
                        {row.floorRooms.map((room) => {
                          const avail = getAvailability(room);
                          const isMaint = room.status === 'maintenance';
                          const isSofa = room.furnitureType.toLowerCase().includes('sofa');

                          return (
                            <td
                              key={room.id}
                              className="relative border-l border-slate-200/70 p-3 lg:p-4 align-middle"
                            >
                              {isMaint ? (
                                <div className="relative flex min-h-[120px] items-center justify-center rounded-xl bg-slate-100/80 p-3">
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none select-none flex flex-col items-center gap-2 blur-[3px] opacity-35"
                                  >
                                    <span className="rounded-md bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                                      {isSofa ? 'Sofa' : 'Standar'}
                                    </span>
                                    <span className="rounded-xl bg-slate-200 px-4 py-2 text-sm font-bold text-slate-500">
                                      —
                                    </span>
                                  </div>
                                  <span className="absolute inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs lg:text-sm font-bold text-amber-800 ring-1 ring-amber-600/30 shadow-xs">
                                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                                    Maintenance
                                  </span>
                                </div>
                              ) : (
                                <div className="flex flex-col items-center justify-center gap-2 py-2">
                                  {avail.conditionBadge && (
                                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-600/20">
                                      {avail.conditionBadge}
                                    </span>
                                  )}
                                  <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                                    {isSofa ? 'Sofa' : 'Standar'}
                                  </span>
                                  <span
                                    className={`inline-flex min-w-[116px] items-center justify-center rounded-xl px-4 py-2.5 text-base lg:text-lg font-bold ring-1 ring-inset ${getPillClass(
                                      avail
                                    )}`}
                                  >
                                    {avail.availableText}
                                  </span>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <p className="text-center text-xs lg:text-sm text-slate-500">
              Minimal 3 anggota • Durasi maks. 2 jam • Wajib isi <strong>SIUP</strong> &amp; titip
              kartu jaminan (KTM/KTP/SIM) di Resepsionis Lt. 9
            </p>
          </section>

          {/* RIGHT 3 COLS: DAILY ROTATING WALK-IN QR CODE */}
          <aside className="lg:col-span-3 rudis-card p-6 flex flex-col items-center justify-between text-center bg-gradient-to-b from-white via-white to-[#EDF7FF]/70 border-blue-200/80">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF7FF] px-3.5 py-1 text-xs font-bold text-[#004494] ring-1 ring-blue-600/15">
                <QrCode className="h-4 w-4" />
                Walk-in Meja Lt. 9
              </span>
              <h2 className="text-xl lg:text-2xl font-bold text-slate-900">
                Scan QR Walk-in
              </h2>
              <p className="text-xs lg:text-sm text-slate-600">
                Booking Langsung &amp; Perpanjangan Tanpa Login Outlook
              </p>
            </div>

            <div className="my-4 rounded-3xl border-2 border-[#058EFF]/25 bg-white p-4 shadow-md">
              {qrState.dataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrState.dataUrl}
                  alt="QR Code Walk-in Hari Ini"
                  className="h-56 w-56 lg:h-64 lg:w-64"
                />
              ) : (
                <div className="flex h-56 w-56 lg:h-64 lg:w-64 items-center justify-center text-xs text-slate-400">
                  Memuat QR Harian...
                </div>
              )}
            </div>

            <div className="w-full space-y-2">
              <div className="rounded-xl bg-[#004494] px-4 py-2.5 text-white">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-100">
                  Berlaku Hari Ini
                </p>
                <p className="font-mono text-sm font-bold">
                  {qrState.weekday || currentDay}, {qrState.date || todayDate}
                </p>
              </div>
              <p className="text-[11px] lg:text-xs text-slate-500 leading-relaxed">
                Kode konfirmasi Walk-in memiliki batas peringatan <strong>30 detik</strong>. QR
                diperbarui otomatis setiap <strong>00:00 WIB</strong>.
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
