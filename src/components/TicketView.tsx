'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw, Timer } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { getDeadlineStatus } from '@/lib/time';
import { Booking } from '@/types/rudis';

interface TicketViewProps {
  booking: Booking;
}

export function TicketView({ booking }: TicketViewProps) {
  const { currentTime, todayDate } = useRudis();
  const [nowMs, setNowMs] = useState(() => Date.now());

  const isFromPastDay = Boolean(todayDate && booking.date < todayDate);
  const isWaiting =
    booking.status === 'waiting_confirmation' || booking.status === 'waiting_extend';

  useEffect(() => {
    if (!isWaiting) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [isWaiting]);

  const slaMinutes: 10 | 5 | 0.5 = booking.isWalkIn
    ? 0.5
    : booking.status === 'waiting_extend'
    ? 5
    : 10;
  const slaText =
    slaMinutes === 0.5 ? '30 detik' : `${slaMinutes} menit`;
  const deadline = getDeadlineStatus(
    currentTime,
    booking.confirmationDeadlineAt,
    slaMinutes,
    nowMs,
    booking.date,
    todayDate
  );

  const statusMeta = {
    waiting_confirmation: {
      label: 'Menunggu Ambil Kunci',
      cls: 'bg-amber-300 text-amber-950',
      dot: 'bg-amber-950',
    },
    waiting_extend: {
      label: 'Menunggu Tukar KTM (Extend)',
      cls: 'bg-sky-200 text-sky-950',
      dot: 'bg-sky-950',
    },
    active: {
      label: 'Sedang Dipakai',
      cls: 'bg-emerald-300 text-emerald-950',
      dot: 'bg-emerald-950',
    },
    completed: {
      label: 'Selesai — Kunci & KTM Kembali',
      cls: 'bg-slate-200 text-slate-800',
      dot: 'bg-slate-700',
    },
    cancelled: {
      label: 'Dibatalkan / Dihanguskan',
      cls: 'bg-rose-200 text-rose-950',
      dot: 'bg-rose-950',
    },
  }[booking.status];

  const floorNum = booking.roomId.split('.')[0];
  const countdownText = deadline.countdownLabel;

  return (
    <div className="mx-auto max-w-4xl space-y-4 sm:space-y-6">
      {isFromPastDay &&
        (booking.status === 'active' ||
          booking.status === 'waiting_extend' ||
          booking.status === 'waiting_confirmation') && (
          <section className="rounded-xl border border-rose-300 bg-rose-50 p-4 sm:p-5 text-xs sm:text-sm text-rose-950 shadow-2xs">
            <p className="font-bold text-rose-900">
              Peringatan Sesi Tanggal Sebelumnya ({booking.date})
            </p>
            <p className="mt-1 leading-relaxed">
              {booking.status === 'waiting_confirmation'
                ? `Antrean booking RUDIS ${booking.roomId} pada tanggal ${booking.date} telah melewati hari operasional dan menunggu penutupan manual oleh petugas Lt. 9.`
                : `Sesi RUDIS ${booking.roomId} (${booking.startTime}–${booking.endTime} WIB) tanggal ${booking.date} telah melewati batas hari operasional. Harap segera mengembalikan kunci dan mengambil kartu jaminan (${booking.guaranteeCard}) di Resepsionis Lt. 9.`}
            </p>
          </section>
        )}

      {/* Countdown Warning Banner (Mobile Figma #40:5023 & Desktop #45:1489) */}
      {isWaiting && (
        <section
          className={`rounded-xl border p-4 sm:p-6 shadow-2xs ${
            deadline.isOverdue
              ? 'border-rose-300/70 bg-rose-50 text-rose-950'
              : 'border-amber-700/25 bg-[#FEF3C7] text-[#78350F]'
          }`}
        >
          {/* Mobile layout: Row 1 (Icon + Title + White Countdown Pill), Row 2 (Body) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
              <div className="flex items-center justify-between gap-2 sm:block">
                <div className="flex items-center gap-2 sm:items-start sm:gap-4">
                  <Timer className="h-4 w-4 sm:h-6 sm:w-6 shrink-0 sm:mt-0.5" />
                  <h1 className="text-base sm:text-lg font-semibold leading-snug sm:hidden">
                    {deadline.isOverdue ? 'Batas Waktu Lewat!' : 'Konfirmasi di Lt. 9'}
                  </h1>
                </div>

                {/* Mobile compact countdown badge */}
                <div className="sm:hidden shrink-0 rounded-lg bg-white px-3.5 py-1 shadow-2xs">
                  <span className="font-mono text-lg font-semibold text-[#DC2626]">
                    {countdownText}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <h1 className="hidden sm:block text-lg font-semibold">
                  {deadline.isOverdue
                    ? 'Melewati Batas Waktu Konfirmasi di Lt. 9!'
                    : 'Segera Konfirmasi di Resepsionis Lantai 9'}
                </h1>
                <p className="text-xs sm:text-sm leading-relaxed">
                  {deadline.isOverdue
                    ? `Batas peringatan ${slaText} telah lewat (${deadline.label}). Segera konfirmasi ke petugas Lt. 9 sebelum staf menghanguskan booking secara manual.`
                    : booking.isWalkIn
                    ? `Tunjukkan kode Walk-in di bawah beserta KTM fisik & cek SIUP kepada petugas Lt. 9 (batas peringatan 30 detik).`
                    : `Tunjukkan kode booking di bawah kepada staf perpustakaan sebelum batas waktu konfirmasi berakhir (10m booking awal / 5m perpanjangan).`}
                </p>
              </div>
            </div>

            {/* Desktop countdown card */}
            <div className="hidden sm:flex shrink-0 flex-col items-center rounded-xl border border-slate-200/90 bg-white px-6 py-3.5 text-center shadow-2xs">
              <p className="text-[11px] font-medium text-slate-600">
                {deadline.isOverdue ? 'Status Batas' : 'Sisa Waktu'}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#DC2626]">{countdownText}</p>
            </div>
          </div>
        </section>
      )}

      {/* Main Ticket Card */}
      <section className="rudis-card overflow-hidden">
        <div className="h-1 w-full rudis-accent-bar" />
        {/* Top Brand Accent (Centered on Mobile #40:5035, Split Row on Desktop #45:1503) */}
        <div className="rudis-hero-gradient flex flex-col items-center text-center sm:flex-row sm:items-center sm:justify-between sm:text-left gap-3 sm:gap-4 p-6 sm:p-8 text-white">
          <div className="space-y-1">
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-widest text-white/80">
              KODE BOOKING RUDIS
            </p>
            <p className="font-mono text-2xl sm:text-4xl font-bold tracking-wider leading-tight break-all">
              {booking.bookingCode}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[11px] sm:text-xs font-semibold shadow-xs ${statusMeta.cls}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            <span>{statusMeta.label}</span>
          </span>
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-8 space-y-4 sm:space-y-6">
          {/* 2x2 Mobile / 4-col Desktop Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 rounded-xl bg-slate-100 p-4">
            <div>
              <p className="text-[11px] font-medium text-slate-600">Ruangan</p>
              <p className="mt-0.5 text-sm sm:text-base font-semibold text-slate-900">
                RUDIS {booking.roomId} (Lt. {floorNum})
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-600">Jadwal Sesi</p>
              <p className="mt-0.5 font-mono text-sm sm:text-base font-semibold text-blue-600">
                {booking.startTime}–{booking.pendingExtendEndTime || booking.endTime} WIB
              </p>
              <p className="font-mono text-[11px] text-slate-500">{booking.date}</p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-600">Perwakilan</p>
              <p className="mt-0.5 text-xs sm:text-base font-semibold text-slate-900 truncate">
                {booking.pendingExtendName ||
                  booking.extendedByName ||
                  booking.representativeName}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-600">Jumlah Anggota</p>
              <p className="mt-0.5 text-xs sm:text-base font-semibold text-slate-900">
                {booking.pendingExtendMemberCount || booking.memberCount} Mahasiswa
              </p>
            </div>
          </div>

          {/* Mandatory Checklist at Lt. 9 */}
          <div className="space-y-2.5 sm:space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Langkah Wajib di Resepsionis Lt. 9
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              <div className="flex items-start gap-2.5 sm:gap-4 rounded-xl border border-slate-200/90 bg-slate-50 p-4">
                <div className="flex h-7 w-7 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs sm:text-sm font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/15">
                  1
                </div>
                <div className="space-y-0.5">
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                    Isi Data Mahasiswa di SIUP
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Seluruh anggota kelompok (minimal 3 orang) wajib mengisi formulir Data Mahasiswa
                    pada sistem SIUP di komputer layanan Lt. 9.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 sm:gap-4 rounded-xl border border-slate-200/90 bg-slate-50 p-4">
                <div className="flex h-7 w-7 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs sm:text-sm font-semibold text-blue-900 ring-1 ring-inset ring-blue-600/15">
                  2
                </div>
                <div className="space-y-0.5">
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900">
                    Serahkan / Tukar KTM
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {booking.status === 'waiting_extend'
                      ? `Tukar Kartu Jaminan lama (${booking.ktmHeldByName}) dengan kartu jaminan ${booking.pendingExtendName} di resepsionis.`
                      : `Serahkan kartu jaminan (${booking.guaranteeCard || 'KTM'}) penanggung jawab kepada petugas untuk ditukar kunci fisik RUDIS ${booking.roomId}.`}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Actions: Sembunyikan tombol extend jika sesi selesai/batal/sudah extend/sedang menunggu extend/lintas hari */}
          <div className="flex flex-col sm:flex-row-reverse sm:items-center sm:justify-between gap-2.5 border-t border-slate-200/80 pt-3 sm:pt-4">
            {!isFromPastDay &&
              (booking.status === 'active' || booking.status === 'waiting_confirmation') &&
              booking.extendCount === 0 &&
              (booking.isWalkIn ? (
                <a
                  href="/api/walkin/enter?mode=extend"
                  className="rudis-btn-primary inline-flex items-center justify-center gap-1.5 px-6 py-2.5 text-sm font-semibold"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Perpanjang Walk-in</span>
                </a>
              ) : (
                <Link
                  href={`/extend?code=${encodeURIComponent(booking.bookingCode)}`}
                  className="rudis-btn-primary inline-flex items-center justify-center gap-1.5 px-6 py-2.5 text-sm font-semibold"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Ajukan Perpanjangan (Extend)</span>
                </Link>
              ))}

            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 px-6 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-200/80 transition"
            >
              <ArrowLeft className="h-4 w-4 hidden sm:inline" />
              <span>Kembali ke Jadwal</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
