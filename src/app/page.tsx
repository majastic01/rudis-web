'use client';

import { useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  AlertTriangle,
  Armchair,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  LayoutGrid,
  LogIn,
  QrCode,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { StudentShell } from '@/components/StudentShell';
import { evaluateRoomAvailability, RoomAvailabilitySummary } from '@/lib/roomAvailability';
import { CLOSE_TIME, formatShortDateId, isWorkingDay, OPEN_TIME, timeToMinutes } from '@/lib/time';
import { Room } from '@/types/rudis';

export default function HomePage() {
  const { rooms, publicSlots, myBooking, student, todayDate, currentTime, currentDay, isReady } =
    useRudis();
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);

  if (!isReady) {
    return (
      <StudentShell breadcrumb="Monitor Real-time" mobileTitle="RUDIS">
        <div className="py-16 text-center text-sm text-slate-500">
          Memuat Papan Ruang Kosong RUDIS...
        </div>
      </StudentShell>
    );
  }

  const workingDay = isWorkingDay(currentDay);
  const nowMin = timeToMinutes(currentTime);
  const openMin = timeToMinutes(OPEN_TIME);
  const closeMin = timeToMinutes(CLOSE_TIME);
  const totalOperationalMin = closeMin - openMin;
  const isLibraryOpenNow = workingDay && nowMin >= openMin && nowMin < closeMin;

  const getRoomAvailability = (room: Room): RoomAvailabilitySummary =>
    evaluateRoomAvailability(room, publicSlots, workingDay, currentTime, todayDate);

  const getAvailabilityPillClass = (avail: RoomAvailabilitySummary) => {
    if (avail.isClosed) {
      return 'bg-slate-100 text-slate-600 ring-slate-300/80 font-sans';
    }
    if (avail.isHeldCarryover) {
      return 'bg-rose-50 text-rose-800 ring-rose-600/25 font-sans';
    }
    if (avail.isFull) {
      return 'bg-rose-50 text-rose-700 ring-rose-600/20 font-mono';
    }
    if (avail.isImmediate) {
      return 'bg-emerald-50 text-emerald-700 ring-emerald-600/25 font-sans';
    }
    return 'bg-[#EDF4FA] text-[#004B93] ring-[#0055A5]/25 font-mono';
  };

  const floor8Rooms = rooms
    .filter((r) => r.floor === 8)
    .sort((a, b) => a.roomNumber - b.roomNumber);
  const floor7Rooms = rooms
    .filter((r) => r.floor === 7)
    .sort((a, b) => a.roomNumber - b.roomNumber);

  const selectedAvailability = selectedRoom ? getRoomAvailability(selectedRoom) : null;

  return (
    <StudentShell breadcrumb="Monitor Ketersediaan Real-time" mobileTitle="RUDIS">
      <div className="space-y-6">
        {/* Weekend / Closed Warning */}
        {!isLibraryOpenNow && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200/80 bg-amber-50/90 p-4 text-xs text-amber-900 shadow-2xs">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <div>
              <p className="font-semibold">
                {!workingDay
                  ? `Perpustakaan Tutup (${currentDay})`
                  : `Di Luar Jam Operasional (${currentTime} WIB)`}
              </p>
              <p className="mt-0.5 text-amber-800">
                Layanan peminjaman dan booking RUDIS hanya beroperasi hari kerja{' '}
                <strong>Senin–Jumat, 08:00–17:00 WIB</strong>.
              </p>
            </div>
          </div>
        )}

        {/* Active Student Ticket Banner */}
        {myBooking && myBooking.status !== 'cancelled' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#B3CFE9] bg-[#EDF4FA] px-5 py-4">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#0055A5] px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                  {myBooking.bookingCode}
                </span>
                <span className="text-sm font-semibold text-[#111827]">
                  Tiket Aktif • RUDIS {myBooking.roomId} ({myBooking.startTime}–
                  {myBooking.pendingExtendEndTime || myBooking.endTime} WIB)
                </span>
              </div>
              <p className="text-xs text-[#475569]">
                Status:{' '}
                <strong className="text-[#003264]">
                  {myBooking.status === 'waiting_confirmation'
                    ? myBooking.isWalkIn
                      ? 'Menunggu Konfirmasi di Lt. 9 (Batas 30 detik)'
                      : 'Menunggu Konfirmasi di Lt. 9 (Batas 5 menit sejak mulai)'
                    : myBooking.status === 'waiting_extend'
                    ? 'Menunggu Tukar KTM Perpanjangan di Lt. 9 (Batas 5 menit)'
                    : myBooking.status === 'active'
                    ? 'Sedang Dipakai'
                    : 'Selesai'}
                </strong>
              </p>
            </div>
            <Link
              href={`/ticket/${myBooking.bookingCode}`}
              className="rudis-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold self-start sm:self-auto"
            >
              <span>Buka Tiket</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Hero & Primary CTA: Beda antara Beranda Login vs Beranda Umum Publik */}
        {student ? (
          <section className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 leading-tight">
                Monitor Ruang Kosong RUDIS
              </h1>
              <p className="text-sm leading-6 text-slate-600">
                Pantau jadwal secara real-time{' '}
                <strong className="text-slate-800">12 Ruang Diskusi</strong> di Lantai 8 &amp;
                Lantai 7 (Ruang 1–6). Jam bertanda <strong className="text-slate-800">(*)</strong>{' '}
                menandakan ruangan mulai tersedia pada jam tersebut.
              </p>
            </div>

            <Link
              href="/booking"
              className="rudis-btn-primary inline-flex w-full md:w-auto shrink-0 items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold"
            >
              <CalendarClock className="h-4 w-4" />
              <span>Booking / Perpanjang Sekarang</span>
            </Link>
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 leading-tight">
                  Papan Jadwal Ruang Diskusi (RUDIS)
                </h1>
                <p className="text-xs sm:text-sm leading-6 text-slate-600">
                  Cek ketersediaan real-time{' '}
                  <strong className="text-slate-800">12 Ruang Diskusi</strong> Lantai 8 &amp; Lantai
                  7. Pilih <strong>Portal Login</strong> untuk booking/perpanjang akun kampus atau{' '}
                  <strong>Walk-in</strong> saat sudah berada di meja sirkulasi Lt. 9.
                </p>
              </div>
            </div>

            {/* Portal Aksi Halaman Umum (Login + Walk-in Booking & Perpanjangan) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rudis-card p-4 sm:p-5 flex flex-col sm:flex-row md:flex-col xl:flex-row md:items-stretch xl:items-center justify-between gap-4 min-w-0">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FA] text-[#0055A5] ring-1 ring-inset ring-[#0055A5]/15">
                    <LogIn className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h2 className="text-sm font-bold text-[#111827]">Portal Mahasiswa (Login OTP)</h2>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Booking jam nanti, perpanjangan Surat Kuasa OTP, &amp; akses menu lengkap.
                    </p>
                  </div>
                </div>
                <Link
                  href="/login"
                  className="rudis-btn-primary inline-flex w-full sm:w-auto md:w-full xl:w-auto shrink-0 items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold"
                >
                  <span>Masuk</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="rudis-card p-4 sm:p-5 flex flex-col sm:flex-row md:flex-col xl:flex-row md:items-stretch xl:items-center justify-between gap-4 min-w-0">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#ECF7F2] text-[#007244] ring-1 ring-inset ring-[#008751]/20">
                    <QrCode className="h-5 w-5" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h2 className="text-sm font-bold text-[#111827]">
                      Portal Walk-in Lt. 9 (Tanpa Login)
                    </h2>
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Otomatis menuju tautan harian hari ini (batas peringatan 30 detik).
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto md:w-full xl:w-auto shrink-0">
                  <a
                    href="/api/walkin/enter?mode=booking"
                    className="inline-flex flex-1 xl:flex-initial items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>Walk-in</span>
                  </a>
                  <a
                    href="/api/walkin/enter?mode=extend"
                    className="inline-flex flex-1 xl:flex-initial items-center justify-center gap-1.5 rounded-lg border border-[#C5D0DF] bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-[#EFF3F8] transition-colors"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Perpanjang</span>
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Papan Ruang Kosong (Refined Surface, Hairline Borders, Interactive Cells) */}
        <section className="rudis-card p-4 sm:p-6 space-y-5">
          {/* Card Header + Legends */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FA] text-[#0055A5] ring-1 ring-inset ring-[#0055A5]/15">
                <LayoutGrid className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Papan Ruang Kosong
                </h2>
                <p className="text-xs text-slate-500">
                  Tersedia di jam yang tertera • Klik sel ruangan untuk melihat detail (Update{' '}
                  <span className="font-mono font-semibold text-slate-700">{currentTime} WIB</span>)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/25">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Tersedia
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF4FA] px-3 py-1 text-[11px] font-semibold text-[#004B93] ring-1 ring-inset ring-[#0055A5]/25">
                <span className="h-2 w-2 rounded-full bg-[#0055A5]" />
                Tersedia di Jam*
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                <span className="h-2 w-2 rounded-full bg-rose-500" />
                FULL
              </span>
            </div>
          </div>

          {/* DESKTOP & TABLET VIEW: Refined Matrix Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-[#DCE3EC] bg-white">
            <table className="w-full table-fixed border-collapse text-center">
              <thead>
                <tr className="border-b border-[#DCE3EC] bg-[#EFF3F8]">
                  <th className="w-16 lg:w-24 px-2.5 lg:px-4 py-3 text-left text-[11px] lg:text-xs font-semibold text-slate-500">
                    Lt. / Jam*
                  </th>
                  {[1, 2, 3, 4, 5, 6].map((num) => (
                    <th
                      key={num}
                      className="border-l border-slate-200/60 px-1.5 lg:px-3 py-3 text-[11px] lg:text-xs font-semibold text-slate-800"
                    >
                      Ruang {num}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80">
                {[
                  { label: 'Lt. 8', roomsList: floor8Rooms },
                  { label: 'Lt. 7', roomsList: floor7Rooms },
                ].map((floorGroup) => (
                  <tr key={floorGroup.label}>
                    <td className="bg-[#EFF3F8]/70 px-2.5 lg:px-4 py-4 lg:py-6 text-left align-middle">
                      <p className="text-xs lg:text-sm font-bold text-[#111827]">{floorGroup.label}</p>
                      <p className="text-[10px] lg:text-[11px] text-[#475569]">Jam*</p>
                    </td>
                    {floorGroup.roomsList.map((room) => {
                      const avail = getRoomAvailability(room);
                      const isMaint = room.status === 'maintenance';
                      return (
                        <td
                          key={room.id}
                          className="border-l border-[#DCE3EC]/80 p-1 lg:p-2 align-middle"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedRoom(room)}
                            className={`group relative flex w-full flex-col items-center justify-center gap-1 lg:gap-1.5 rounded-lg p-1.5 lg:p-2.5 transition-colors cursor-pointer ${
                              isMaint
                                ? 'bg-slate-50/80 hover:bg-amber-50/50 hover:ring-1 hover:ring-inset hover:ring-amber-500/30'
                                : 'hover:bg-[#EDF4FA] hover:ring-1 hover:ring-inset hover:ring-[#0055A5]/25'
                            }`}
                          >
                            <div
                              className={`flex w-full flex-col items-center justify-center gap-1 lg:gap-1.5 ${
                                isMaint ? 'blur-[1.8px] opacity-35 select-none' : ''
                              }`}
                            >
                              {!isMaint && avail.conditionBadge && (
                                <span className="rounded-full bg-amber-50 px-1.5 lg:px-2 py-0.5 text-[9px] lg:text-[10px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20 max-w-full truncate">
                                  {avail.conditionBadge}
                                </span>
                              )}
                              <span className="rounded bg-slate-100 px-1.5 lg:px-2 py-0.5 text-[9px] lg:text-[10px] font-medium text-slate-600">
                                {room.shortTag}
                              </span>
                              <span
                                className={`w-full max-w-[96px] lg:max-w-[106px] rounded-lg px-1.5 lg:px-2.5 py-1.5 text-[11px] lg:text-xs font-bold ring-1 ring-inset ${getAvailabilityPillClass(
                                  avail
                                )}`}
                              >
                                {isMaint ? 'Tersedia' : avail.availableText}
                              </span>
                              {!isMaint && avail.subLabel && (
                                <span
                                  className={`text-[10px] font-medium ${
                                    avail.isHeldCarryover ? 'text-rose-700' : 'text-slate-500'
                                  }`}
                                >
                                  {avail.subLabel}
                                </span>
                              )}
                            </div>

                            {isMaint && (
                              <span className="absolute inset-0 flex items-center justify-center px-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/95 px-3 py-1 text-[11px] font-bold text-amber-900 ring-1 ring-inset ring-amber-600/30 shadow-xs backdrop-blur-[2px]">
                                  <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                                  Maintenance
                                </span>
                              </span>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* MOBILE VIEW: Refined 2-Column Interactive Grid */}
          <div className="md:hidden space-y-5">
            {[
              { title: 'Lantai 8 (Ruang 1–6)', roomsList: floor8Rooms },
              { title: 'Lantai 7 (Ruang 1–6)', roomsList: floor7Rooms },
            ].map((floorGroup) => (
              <div key={floorGroup.title} className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800">{floorGroup.title}</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {floorGroup.roomsList.map((room) => {
                    const avail = getRoomAvailability(room);
                    const isMaint = room.status === 'maintenance';
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setSelectedRoom(room)}
                        className="relative flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#DCE3EC] bg-white p-3.5 text-center hover:border-[#7FB0DC] hover:bg-[#EDF4FA]/60 transition-colors cursor-pointer overflow-hidden"
                      >
                        <div
                          className={`flex flex-col items-center justify-center gap-1.5 ${
                            isMaint ? 'blur-[1.8px] opacity-35 select-none' : ''
                          }`}
                        >
                          <span className="text-xs font-bold text-[#111827]">R.{room.id}</span>
                          <span
                            className={`rounded-lg px-3 py-1 text-xs font-bold ring-1 ring-inset ${getAvailabilityPillClass(
                              avail
                            )}`}
                          >
                            {isMaint ? 'Tersedia' : avail.availableText}
                          </span>
                          {!isMaint && avail.subLabel && (
                            <span
                              className={`text-[10px] font-semibold ${
                                avail.isHeldCarryover ? 'text-rose-700' : 'text-[#0055A5]'
                              }`}
                            >
                              {avail.subLabel}
                            </span>
                          )}
                          <span className="text-[11px] font-medium text-slate-500">
                            {avail.conditionBadge || room.shortTag}
                          </span>
                        </div>

                        {isMaint && (
                          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/35 px-2">
                            <span className="text-xs font-bold text-slate-900">R.{room.id}</span>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/95 px-3 py-1 text-[11px] font-bold text-amber-900 ring-1 ring-inset ring-amber-600/30 shadow-xs">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                              Maintenance
                            </span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Room Detail Modal (Portal ke document.body agar seluruh viewport ter-blur penuh) */}
      {selectedRoom &&
        selectedAvailability &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="rudis-animate-fade fixed inset-0 z-[999] flex justify-center overflow-y-auto p-3 sm:p-4 bg-slate-900/45"
            onClick={() => setSelectedRoom(null)}
          >
            <div
              className="rudis-animate-scale-in my-auto flex max-h-[90dvh] w-full max-w-md flex-col rounded-2xl border border-[#DCE3EC] bg-white shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-[3px] w-full shrink-0 rudis-accent-bar" />
              <div className="rudis-hero-gradient flex shrink-0 items-center justify-between gap-3 px-5 sm:px-6 py-3.5 sm:py-4 text-white">
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-blue-100 truncate">
                    Detail Ruang Diskusi • Lantai {selectedRoom.floor}
                  </p>
                  <h3 className="text-base sm:text-lg font-bold truncate">{selectedRoom.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRoom(null)}
                  className="shrink-0 rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/25 cursor-pointer transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ring-1 ring-inset ${
                      selectedRoom.status === 'maintenance'
                        ? 'bg-amber-50 text-amber-800 ring-amber-600/25'
                        : getAvailabilityPillClass(selectedAvailability)
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {selectedRoom.status === 'maintenance'
                      ? 'Maintenance (Tidak Bisa Dipinjam)'
                      : selectedAvailability.isClosed
                      ? 'Perpustakaan Tutup (Buka Senin–Jumat 08:00–17:00 WIB)'
                      : selectedAvailability.isHeldCarryover
                      ? `Kunci Kemarin (${formatShortDateId(selectedAvailability.heldFromDate || '')}) Belum Kembali`
                      : selectedAvailability.isFull
                      ? 'Penuh Hingga 17:00 WIB'
                      : selectedAvailability.isImmediate
                      ? selectedAvailability.subLabel
                        ? `Tersedia Sekarang (${selectedAvailability.subLabel} WIB)`
                        : 'Tersedia Sekarang'
                      : `Tersedia mulai ${selectedAvailability.availableText.replace('*', '')} WIB`}
                  </span>
                  {selectedRoom.status !== 'maintenance' &&
                    selectedAvailability.conditionBadge && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                        {selectedAvailability.conditionBadge}
                      </span>
                    )}
                </div>

              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5">
                <div className="flex items-start gap-2">
                  <Armchair className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-500">Furniture</p>
                    <p className="font-semibold text-slate-900">
                      {selectedRoom.furnitureType}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Users className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-slate-500">Ketentuan Anggota</p>
                    <p className="font-semibold text-slate-900">Minimal 3 Orang</p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="font-semibold text-slate-900">Fasilitas &amp; Catatan Kondisi:</p>
                <p className="text-slate-600">{selectedRoom.conditionNote}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                    AC:{' '}
                    {selectedRoom.acStatus === 'normal'
                      ? 'Normal'
                      : selectedRoom.acStatus === 'none'
                      ? 'Non-AC'
                      : 'Perbaikan / Mati'}
                  </span>
                  {selectedRoom.facilities.map((f) => (
                    <span
                      key={f}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-600"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>

              {/* Privacy-Safe Timeline & Slot List (Hanya di dalam Detail Ruangan) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Clock className="h-3.5 w-3.5 text-blue-600" />
                    <span>Timeline Jadwal Hari Ini (08:00–17:00)</span>
                  </p>
                  <span className="text-[10px] font-medium text-slate-500">Privasi Terjaga</span>
                </div>

                {selectedAvailability.isHeldCarryover && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] leading-relaxed text-rose-900">
                    Kunci fisik RUDIS {selectedRoom.id} dari sesi tanggal{' '}
                    <strong>{selectedAvailability.heldFromDate}</strong> belum dikembalikan ke
                    Sirkulasi Lt. 9. Ruangan sementara dikunci di sistem agar tidak terjadi
                    bentrok hingga kunci kembali.
                  </div>
                )}

                {selectedRoom.status !== 'maintenance' && (
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
                    <div
                      className={`relative h-7 w-full overflow-hidden rounded-lg border ${
                        selectedAvailability.isHeldCarryover
                          ? 'border-rose-200 bg-rose-50/80'
                          : 'border-emerald-200/90 bg-emerald-50'
                      }`}
                    >
                      {/* Area waktu yang sudah terlewat hari ini */}
                      {workingDay && nowMin > openMin && (
                        <div
                          className="absolute inset-y-0 left-0 bg-slate-200/70"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, ((nowMin - openMin) / totalOperationalMin) * 100)
                            )}%`,
                          }}
                        />
                      )}

                      {/* Segmen slot terpakai/terbooking hari ini */}
                      {selectedAvailability.occupiedSlots.map((slot, idx) => {
                        const sStart = Math.max(openMin, timeToMinutes(slot.start));
                        const sEnd = Math.min(closeMin, timeToMinutes(slot.end));
                        if (sEnd <= sStart) return null;
                        const leftPct = ((sStart - openMin) / totalOperationalMin) * 100;
                        const widthPct = ((sEnd - sStart) / totalOperationalMin) * 100;
                        const isTaken =
                          slot.status === 'active' || slot.status === 'waiting_extend';
                        return (
                          <div
                            key={`${slot.start}-${slot.end}-${idx}`}
                            title={`${slot.start}–${slot.end} WIB (${
                              isTaken
                                ? 'Sedang Dipakai'
                                : slot.isTentative
                                ? `Tentatif • Terkunci ${slot.lockTime} WIB`
                                : 'Booking Terkunci (H-30m)'
                            })`}
                            className={`absolute inset-y-0.5 rounded-[4px] border ${
                              isTaken
                                ? 'border-[#004B93]/40 bg-[#0055A5]'
                                : slot.isTentative
                                ? 'border-dashed border-amber-500/90 bg-amber-200/85'
                                : 'border-amber-600/35 bg-amber-400'
                            }`}
                            style={{
                              left: `${leftPct}%`,
                              width: `max(6px, ${widthPct}%)`,
                            }}
                          />
                        );
                      })}

                      {/* Penanda waktu saat ini */}
                      {isLibraryOpenNow && (
                        <div
                          title={`Sekarang ${currentTime} WIB`}
                          className="absolute inset-y-0 z-10 w-0.5 bg-rose-500"
                          style={{
                            left: `${Math.min(
                              100,
                              Math.max(0, ((nowMin - openMin) / totalOperationalMin) * 100)
                            )}%`,
                          }}
                        />
                      )}
                    </div>

                    <div className="flex justify-between font-mono text-[10px] text-slate-400">
                      <span>08:00</span>
                      <span>11:00</span>
                      <span>14:00</span>
                      <span>17:00</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-xs bg-emerald-400/80 border border-emerald-500/40" />
                        Tersedia
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-xs bg-[#0055A5]" />
                        Dipakai
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-xs bg-amber-400" />
                        Terkunci H-30m
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-xs border border-dashed border-amber-500 bg-amber-200" />
                        Tentatif
                      </span>
                      {isLibraryOpenNow && (
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2.5 w-0.5 bg-rose-500" />
                          Sekarang ({currentTime})
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {selectedAvailability.occupiedSlots.length === 0 ? (
                  !selectedAvailability.isHeldCarryover && (
                    <p className="rounded-xl bg-emerald-50/70 px-3 py-2 text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                      Belum ada peminjaman aktif/booking hari ini.
                    </p>
                  )
                ) : (
                  <div className="space-y-1.5">
                    {selectedAvailability.occupiedSlots.map((slot, idx) => {
                      const isTaken = slot.status === 'active' || slot.status === 'waiting_extend';
                      return (
                        <div
                          key={idx}
                          className={`flex items-center justify-between rounded-xl px-3 py-2 font-mono ${
                            slot.isTentative
                              ? 'bg-amber-50/60 border border-dashed border-amber-300/80'
                              : 'bg-slate-50 border border-slate-200/70'
                          }`}
                        >
                          <span className="font-semibold text-slate-900">
                            {slot.start} – {slot.end} WIB
                          </span>
                          <span
                            className={`text-[11px] font-sans font-semibold ${
                              isTaken
                                ? 'text-[#0055A5]'
                                : slot.isTentative
                                ? 'text-amber-700'
                                : 'text-amber-800'
                            }`}
                          >
                            {slot.status === 'active'
                              ? 'Sedang Dipakai'
                              : slot.status === 'waiting_extend'
                              ? 'Menunggu Extend'
                              : slot.isTentative
                              ? `Tentatif (Kunci ${slot.lockTime})`
                              : 'Booking Terkunci'}
                          </span>
                        </div>
                      );
                    })}
                    {selectedAvailability.occupiedSlots.some((s) => s.isTentative) && (
                      <p className="rounded-lg bg-amber-50/70 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                        Jadwal <strong>Tentatif</strong> baru terkunci permanen <strong>30 menit sebelum jam mulai</strong>. Pemakaian langsung (<strong>Walk-in</strong>) di Sirkulasi Lt. 9 dapat menggeser slot tentatif yang bertabrakan.
                      </p>
                    )}
                  </div>
                )}

                {selectedAvailability.freeWindowsToday.length > 0 &&
                  selectedAvailability.occupiedSlots.length > 0 && (
                    <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/60 px-3 py-2 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                        Jam Masih Kosong Hari Ini
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedAvailability.freeWindowsToday.map((win, idx) => (
                          <span
                            key={idx}
                            className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20"
                          >
                            {win.start}–{win.end}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedRoom(null)}
                  className="w-full sm:w-auto rounded-lg border border-[#DCE3EC] px-4 py-2.5 text-center font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  Tutup
                </button>
                {student ? (
                  <>
                    {myBooking &&
                      myBooking.roomId === selectedRoom.id &&
                      myBooking.date === todayDate &&
                      myBooking.status === 'active' &&
                      myBooking.extendCount === 0 && (
                        <Link
                          href={`/extend?room=${selectedRoom.id}`}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1 rounded-lg border border-[#B3CFE9] bg-[#EDF4FA] px-4 py-2.5 font-semibold text-[#004B93] hover:bg-[#D9E7F4] transition-colors"
                        >
                          <span>Perpanjang Sesi</span>
                        </Link>
                      )}
                    {selectedRoom.status !== 'maintenance' &&
                      !selectedAvailability.isHeldCarryover && (
                        <Link
                          href={`/booking?room=${selectedRoom.id}`}
                          className="rudis-btn-primary w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 font-semibold"
                        >
                          <span>Booking Ruangan</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                  </>
                ) : (
                  <>
                    {selectedRoom.status !== 'maintenance' &&
                      !selectedAvailability.isHeldCarryover && (
                        <>
                          <a
                            href={`/api/walkin/enter?mode=booking&room=${selectedRoom.id}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C5D0DF] bg-white px-4 py-2.5 font-semibold text-slate-800 hover:bg-[#EFF3F8] transition-colors"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>Walk-in Sekarang</span>
                          </a>
                          <Link
                            href="/login"
                            className="rudis-btn-primary w-full sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 font-semibold"
                          >
                            <span>Login &amp; Booking</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </>
                      )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}
    </StudentShell>
  );
}
