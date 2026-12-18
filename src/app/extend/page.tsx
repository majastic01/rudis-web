'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarX2,
  CheckCircle2,
  Clock,
  DoorOpen,
  Hourglass,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { StudentShell } from '@/components/StudentShell';
import { CircularTimePicker } from '@/components/CircularTimePicker';
import { GUARANTEE_CARDS, STUDY_PROGRAMS } from '@/types/rudis';
import { formatDurationLabel, isWorkingDay, minutesToTime, timeToMinutes } from '@/lib/time';

interface ExtendTargetItem {
  bookingId: string;
  bookingCode: string;
  roomId: string;
  status: 'waiting_confirmation' | 'active' | 'waiting_extend';
  isWalkIn?: boolean;
  startTime: string;
  endTime: string;
  extendCount: number;
  hasPendingExtend: boolean;
  nextBlockingSlot: { startTime: string; endTime: string } | null;
  initialDurationMin: number;
  elapsedMinutes: number;
  canExtendByDuration: boolean;
  minutesUntilExtendable: number;
  isAtClosing: boolean;
  isBlockedByNextBooking: boolean;
  minExtendEndTime: string;
  maxExtendEndTime: string;
  maxExtendDurationMin: number;
}

interface ExpiredCarryoverItem {
  bookingCode: string;
  roomId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
}

function ExtendContent() {
  const router = useRouter();
  const { publicSlots, rooms, currentDay, student, requestExtend, isReady } = useRudis();

  const [target, setTarget] = useState<ExtendTargetItem | null>(null);
  const [expiredCarryover, setExpiredCarryover] = useState<ExpiredCarryoverItem | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [loadingTarget, setLoadingTarget] = useState(true);

  const [rawNewEndTime, setRawNewEndTime] = useState<string | null>(null);
  const [newRepNim, setNewRepNim] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpFeedback, setOtpFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [newRepName, setNewRepName] = useState('');
  const [studyProgram, setStudyProgram] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [memberCount, setMemberCount] = useState(3);
  const [purpose, setPurpose] = useState('');
  const [guaranteeCard, setGuaranteeCard] = useState('KTM');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    let cancelled = false;
    const loadTarget = async () => {
      try {
        const res = await fetch('/api/extend/target', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          requiresAuth?: boolean;
          target?: ExtendTargetItem | null;
          expiredCarryover?: ExpiredCarryoverItem | null;
        };
        if (!cancelled && data.ok) {
          setRequiresAuth(Boolean(data.requiresAuth));
          setTarget(data.target ?? null);
          setExpiredCarryover(data.expiredCarryover ?? null);
        }
      } catch {
        // Ignore transient network failures
      } finally {
        if (!cancelled) setLoadingTarget(false);
      }
    };

    void loadTarget();
    return () => {
      cancelled = true;
    };
  }, [publicSlots, student?.nim]);

  if (!isReady || loadingTarget) {
    return (
      <StudentShell breadcrumb="Perpanjang Durasi (Extend)" mobileTitle="Perpanjang Durasi">
        <div className="py-16 text-center text-sm text-[#475569]">Memuat sesi aktif...</div>
      </StudentShell>
    );
  }

  const targetRoom = target ? rooms.find((r) => r.id === target.roomId) : undefined;
  const workingDay = isWorkingDay(currentDay);

  const minExtendEndMin = target ? timeToMinutes(target.minExtendEndTime) : 0;
  const maxExtendEndMin = target ? timeToMinutes(target.maxExtendEndTime) : 0;
  const baseEndMin = target ? timeToMinutes(target.endTime) : 0;

  const newEndMin = target
    ? Math.max(
        minExtendEndMin,
        Math.min(maxExtendEndMin, rawNewEndTime ? timeToMinutes(rawNewEndTime) : maxExtendEndMin)
      )
    : 0;
  const newEndTime = target ? minutesToTime(newEndMin) : '17:00';
  const extendDurationMinutes = target ? Math.max(0, newEndMin - baseEndMin) : 0;

  const isAlreadyExtended = Boolean(target && target.extendCount >= 1);
  const canOpenExtendForm = Boolean(
    target &&
      target.status === 'active' &&
      !target.hasPendingExtend &&
      !isAlreadyExtended &&
      !target.isAtClosing &&
      !target.isBlockedByNextBooking &&
      target.canExtendByDuration
  );

  const cleanRepNim = newRepNim.replace(/\D/g, '');
  const isRepNimValid = cleanRepNim.length >= 5 && cleanRepNim.length <= 15;
  const isSameAsInitial = Boolean(student?.nim && cleanRepNim === student.nim);

  const handleRequestPowerOtp = async () => {
    if (!target || otpSending || otpCooldown > 0) return;
    setError('');
    setOtpFeedback(null);

    if (!isRepNimValid) {
      setOtpFeedback({ ok: false, text: 'Masukkan NIM perwakilan baru terlebih dahulu (angka).' });
      return;
    }
    if (isSameAsInitial) {
      setOtpFeedback({
        ok: false,
        text: 'NIM perwakilan baru harus berbeda dari NIM peminjam sesi awal.',
      });
      return;
    }

    setOtpSending(true);
    try {
      const res = await fetch('/api/extend/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: target.bookingId,
          newRepNim: cleanRepNim,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        cooldownSeconds?: number;
      };

      if (!res.ok || !data.ok) {
        if (typeof data.cooldownSeconds === 'number') {
          setOtpCooldown(data.cooldownSeconds);
        }
        setOtpFeedback({
          ok: false,
          text: data.message || 'Gagal mengirim Kode OTP Surat Kuasa.',
        });
        return;
      }

      setOtpCooldown(data.cooldownSeconds ?? 60);
      setOtpFeedback({
        ok: true,
        text:
          data.message ||
          `Kode OTP Surat Kuasa dikirim ke ${cleanRepNim}@student.universitaspertamina.ac.id.`,
      });
    } catch {
      setOtpFeedback({
        ok: false,
        text: 'Gagal terhubung ke server saat mengirim Kode OTP Surat Kuasa.',
      });
    } finally {
      setOtpSending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !target || !student) return;
    setError('');

    if (!canOpenExtendForm) {
      setError('Sesi belum memenuhi syarat perpanjangan.');
      return;
    }
    if (!isRepNimValid) {
      setError('NIM perwakilan baru wajib diisi dengan angka yang valid.');
      return;
    }
    if (isSameAsInitial) {
      setError('Perwakilan baru wajib menggunakan NIM yang berbeda dari peminjam sesi awal.');
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Kode OTP Surat Kuasa wajib diisi (6 digit angka dari email kampus perwakilan baru).');
      return;
    }

    setSubmitting(true);
    const res = await requestExtend({
      bookingId: target.bookingId,
      newRepNim: cleanRepNim,
      otpCode: otpCode.trim(),
      newEndTime,
      newRepName,
      newRepStudyProgram: studyProgram,
      newRepEmail: email,
      newRepPhone: phone,
      memberCount,
      purpose,
      guaranteeCard,
    });
    setSubmitting(false);

    if (!res.ok || !res.booking) {
      setError(res.message);
      return;
    }
    router.push(`/ticket/${res.booking.bookingCode}`);
  };

  return (
    <StudentShell breadcrumb="Perpanjang Durasi (Extend)" mobileTitle="Perpanjang Durasi">
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Ajukan Perpanjangan Durasi (Extend)
            </h1>
            <p className="text-xs sm:text-sm text-[#475569]">
              Ajukan langsung dari akun Anda tanpa perlu logout menggunakan{' '}
              <strong>Surat Kuasa OTP</strong> perwakilan kelompok baru (maksimal{' '}
              <strong>1 kali, +2 jam</strong> selama slot belum dibooking).
            </p>
          </div>

          <div className="inline-flex w-full sm:w-auto rounded-xl border border-slate-200/90 bg-[#F1F5F9] p-1 self-start md:self-auto">
            <Link
              href="/booking"
              className="flex-1 sm:flex-initial text-center rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition"
            >
              Booking Baru
            </Link>
            <span className="flex-1 sm:flex-initial text-center rounded-lg bg-gradient-to-r from-[#058EFF] to-[#026AD4] px-3.5 sm:px-4 py-2 text-xs font-semibold text-white shadow-xs">
              Perpanjang (Extend)
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-4 text-xs text-[#991B1B]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Perpanjangan Ditolak</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* BELUM LOGIN */}
        {requiresAuth || !student ? (
          <div className="rudis-card p-8 sm:p-10 text-center space-y-4">
            <UserCheck className="mx-auto h-10 w-10 text-[#0270D6]" />
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-bold text-[#0F172A]">
                Login Peminjam Sesi Awal Diperlukan
              </h2>
              <p className="text-xs text-[#475569] leading-relaxed">
                Silakan masuk menggunakan email kampus mahasiswa yang meminjam ruangan saat ini.
                Anda tidak perlu logout untuk memberi kuasa ke perwakilan baru.
              </p>
            </div>
            <Link
              href="/login?redirect=/extend"
              className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold"
            >
              <span>Login Mahasiswa</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : !target ? (
          expiredCarryover ? (
            <div className="rudis-card border-rose-200/90 p-8 sm:p-10 text-center space-y-4">
              <AlertTriangle className="mx-auto h-10 w-10 text-rose-600" />
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Sesi Tanggal {expiredCarryover.date} Tidak Dapat Diperpanjang
                </h2>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Tiket <strong>#{expiredCarryover.bookingCode}</strong> (RUDIS{' '}
                  {expiredCarryover.roomId}, {expiredCarryover.startTime}–{expiredCarryover.endTime}{' '}
                  WIB) tercatat pada tanggal <strong>{expiredCarryover.date}</strong> dan sudah
                  melewati hari operasional. Harap segera kembalikan kunci &amp; ambil kartu jaminan
                  di Resepsionis Lt. 9.
                </p>
              </div>
              <Link
                href={`/ticket/${expiredCarryover.bookingCode}`}
                className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold"
              >
                <Ticket className="h-4 w-4" />
                <span>Buka Tiket {expiredCarryover.bookingCode}</span>
              </Link>
            </div>
          ) : (
            /* TIDAK PUNYA PEMINJAMAN AKTIF */
            <div className="rudis-card p-10 text-center space-y-3">
              <DoorOpen className="mx-auto h-10 w-10 text-slate-400" />
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Tidak Ada Sesi Ruangan yang Sedang Anda Pinjam
                </h2>
                <p className="text-xs text-[#475569] leading-relaxed">
                  Akun <strong>NIM {student.nim}</strong> saat ini belum memiliki peminjaman RUDIS
                  berstatus aktif hari ini. Perpanjangan diajukan langsung dari akun peminjam sesi
                  awal.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Monitor Ruangan</span>
                </Link>
                <Link
                  href="/booking"
                  className="rudis-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold"
                >
                  <span>Buat Booking Baru</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )
        ) : target.isWalkIn ? (
          /* KONSISTENSI NON-HYBRID: BOOKING WALK-IN HARUS EXTEND VIA WALK-IN QR */
          <div className="rudis-card p-8 sm:p-10 text-center space-y-4">
            <ShieldAlert className="mx-auto h-10 w-10 text-[#D97706]" />
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-bold text-[#0F172A]">
                Sesi Ini Terdaftar Melalui Jalur Walk-in
              </h2>
              <p className="text-xs text-[#475569] leading-relaxed">
                Tiket <strong>{target.bookingCode}</strong> (RUDIS {target.roomId}) dibuat melalui
                jalur <strong>Walk-in QR</strong>. Sesuai aturan konsistensi, perpanjangan wajib
                diajukan melalui tab <strong>Perpanjangan Walk-in</strong> dengan scan QR Code hari
                ini di meja resepsionis Lt. 9.
              </p>
            </div>
            <Link
              href={`/ticket/${target.bookingCode}`}
              className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold"
            >
              <Ticket className="h-4 w-4" />
              <span>Buka Tiket {target.bookingCode}</span>
            </Link>
          </div>
        ) : target.status === 'waiting_confirmation' ? (
          /* KUNCI BELUM DIAMBIL DI LT. 9 */
          <div className="rudis-card p-8 sm:p-10 text-center space-y-4">
            <KeyRound className="mx-auto h-10 w-10 text-[#D97706]" />
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-bold text-[#0F172A]">
                Kunci RUDIS {target.roomId} Belum Diambil
              </h2>
              <p className="text-xs text-[#475569] leading-relaxed">
                Tiket <strong>{target.bookingCode}</strong> ({target.startTime}–{target.endTime} WIB)
                masih menunggu konfirmasi pengambilan kunci &amp; titip KTM di Resepsionis Lt. 9.
                Perpanjangan hanya tersedia setelah sesi aktif berjalan lebih dari 1 jam.
              </p>
            </div>
            <Link
              href={`/ticket/${target.bookingCode}`}
              className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold"
            >
              <Ticket className="h-4 w-4" />
              <span>Buka Tiket {target.bookingCode}</span>
            </Link>
          </div>
        ) : target.status === 'waiting_extend' || target.hasPendingExtend ? (
          /* SEDANG MENUNGGU KONFIRMASI PERPANJANGAN */
          <div className="rudis-card p-8 sm:p-10 text-center space-y-4">
            <Hourglass className="mx-auto h-10 w-10 text-[#0270D6]" />
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-base font-bold text-[#0F172A]">
                Perpanjangan RUDIS {target.roomId} Menunggu Tukar KTM
              </h2>
              <p className="text-xs text-[#475569] leading-relaxed">
                Pengajuan perpanjangan untuk tiket <strong>{target.bookingCode}</strong> sudah
                tercatat. Harap perwakilan baru segera menuju Resepsionis Lt. 9 dalam 5 menit
                untuk verifikasi &amp; menukar kartu jaminan.
              </p>
            </div>
            <Link
              href={`/ticket/${target.bookingCode}`}
              className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold"
            >
              <Ticket className="h-4 w-4" />
              <span>Lihat Tiket &amp; Timer 5 Menit</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left 8 cols */}
            <div className="lg:col-span-8 space-y-6">
              {/* KONDISI BLOCKED: Sudah dibooking / 1x / tutup */}
              {isAlreadyExtended || target.isAtClosing || target.isBlockedByNextBooking ? (
                <section className="rudis-card overflow-hidden border-rose-200/90">
                  <div className="border-b border-rose-200/80 bg-gradient-to-r from-rose-50 via-red-50/70 to-white px-5 py-5 sm:px-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-800 ring-1 ring-inset ring-rose-600/20">
                          <CalendarX2 className="h-3 w-3" />
                          Tidak Bisa Diperpanjang
                        </span>
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                          {targetRoom?.name || `RUDIS ${target.roomId}`} — Lantai{' '}
                          {target.roomId.split('.')[0]}
                        </h2>
                        <p className="text-xs text-slate-600">
                          Tiket <strong className="font-mono">{target.bookingCode}</strong> • Sesi
                          aktif:{' '}
                          <strong className="font-mono text-slate-900">
                            {target.startTime} – {target.endTime} WIB
                          </strong>{' '}
                          (berjalan {target.elapsedMinutes} menit)
                        </p>
                      </div>

                      <div className="shrink-0 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-left sm:text-right shadow-2xs">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-rose-600">
                          {isAlreadyExtended ? 'Batas Perpanjangan' : 'Status Jadwal'}
                        </p>
                        <p className="font-mono text-sm font-bold text-rose-700">
                          {isAlreadyExtended
                            ? 'Maksimal 1x Tercapai'
                            : target.isAtClosing
                            ? 'Tutup 17:00 WIB'
                            : `Terbooking ${target.nextBlockingSlot?.startTime}–${target.nextBlockingSlot?.endTime}`}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="flex items-start gap-3 rounded-xl border border-rose-200/80 bg-rose-50/70 p-4 text-xs text-rose-950">
                      <ShieldAlert className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-rose-900">
                          {isAlreadyExtended
                            ? 'Peminjaman Ini Sudah Pernah Diperpanjang'
                            : target.isAtClosing
                            ? 'Sesi Berakhir Tepat di Jam Tutup Perpustakaan'
                            : `Ruangan Ini Sudah Dibooking pada Pukul ${target.nextBlockingSlot?.startTime}–${target.nextBlockingSlot?.endTime} WIB`}
                        </p>
                        <p className="leading-relaxed text-rose-800">
                          {isAlreadyExtended ? (
                            <>
                              Sesuai aturan RUDIS, setiap peminjaman hanya dapat diperpanjang{' '}
                              <strong>maksimal 1 kali</strong>.
                            </>
                          ) : target.isAtClosing ? (
                            <>
                              Sesi di <strong>RUDIS {target.roomId}</strong> berakhir pukul{' '}
                              <strong>17:00 WIB</strong> sesuai jam operasional perpustakaan.
                            </>
                          ) : (
                            <>
                              Tepat setelah sesi Anda berakhir pukul{' '}
                              <strong className="font-mono">{target.endTime} WIB</strong>,{' '}
                              <strong>RUDIS {target.roomId}</strong> sudah dibooking oleh kelompok
                              lain pada pukul{' '}
                              <strong className="font-mono">
                                {target.nextBlockingSlot?.startTime}–
                                {target.nextBlockingSlot?.endTime} WIB
                              </strong>
                              . Ruangan tidak dapat diperpanjang agar hak pemesan berikutnya tetap
                              terjaga.
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <KeyRound className="h-4 w-4 text-blue-600" />
                          <span>1. Kembalikan Kunci Tepat Waktu</span>
                        </p>
                        <p className="text-xs leading-relaxed text-slate-600">
                          Akhiri diskusi dan kembalikan kunci beserta ambil KTM di Resepsionis Lt. 9
                          sebelum pukul{' '}
                          <strong className="font-mono text-slate-900">{target.endTime} WIB</strong>.
                        </p>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <DoorOpen className="h-4 w-4 text-blue-600" />
                          <span>2. Cari Ruangan Lain yang Kosong</span>
                        </p>
                        <p className="text-xs leading-relaxed text-slate-600">
                          Jika diskusi masih berlanjut, pilih ruangan lain yang tersedia di Lantai 7
                          atau Lantai 8 lalu ajukan booking baru.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-slate-200/70 pt-4">
                      <Link
                        href={`/ticket/${target.bookingCode}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-5 py-2.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] transition"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Kembali ke Tiket</span>
                      </Link>
                      <Link
                        href="/"
                        className="rudis-btn-primary inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold"
                      >
                        <span>Cari Ruangan Kosong Lainnya</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </section>
              ) : !target.canExtendByDuration ? (
                /* BELUM > 1 JAM PEMAKAIAN */
                <section className="rudis-card overflow-hidden border-amber-200/90">
                  <div className="border-b border-amber-200/80 bg-gradient-to-r from-amber-50 via-yellow-50/70 to-white px-5 py-5 sm:px-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 ring-1 ring-inset ring-amber-600/20">
                          <Hourglass className="h-3 w-3" />
                          Menunggu Syarat Waktu (&gt; 1 Jam)
                        </span>
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                          {targetRoom?.name || `RUDIS ${target.roomId}`} — Lantai{' '}
                          {target.roomId.split('.')[0]}
                        </h2>
                        <p className="text-xs text-slate-600">
                          Sesi aktif: <strong className="font-mono">{target.startTime} – {target.endTime} WIB</strong>{' '}
                          • Baru berjalan <strong>{target.elapsedMinutes} menit</strong>
                        </p>
                      </div>

                      <div className="shrink-0 rounded-xl border border-amber-200 bg-white px-4 py-2.5 text-left sm:text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                          Dapat Diajukan Dalam
                        </p>
                        <p className="font-mono text-sm font-bold text-amber-800">
                          ± {target.minutesUntilExtendable} menit lagi
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 space-y-4 text-xs text-slate-700">
                    <div className="flex items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-amber-950">
                      <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                      <div className="space-y-1">
                        <p className="font-bold">Perpanjangan Baru Dibuka Setelah &gt; 1 Jam di Ruangan</p>
                        <p className="leading-relaxed">
                          Sesuai aturan perpustakaan, pengajuan perpanjangan baru dapat dilakukan
                          setelah kelompok menggunakan ruangan lebih dari 1 jam. Saat ini waktu
                          pemakaian baru berjalan <strong>{target.elapsedMinutes} menit</strong>.
                        </p>
                      </div>
                    </div>

                    {target.nextBlockingSlot && (
                      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-[#EDF7FF] p-3.5 text-[#004494]">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Info Slot Berikutnya:</strong> RUDIS {target.roomId} sudah
                          dibooking kelompok lain pada pukul{' '}
                          <strong className="font-mono">
                            {target.nextBlockingSlot.startTime}–{target.nextBlockingSlot.endTime}{' '}
                            WIB
                          </strong>
                          , sehingga nanti maksimal perpanjangan yang tersedia adalah{' '}
                          <strong>{formatDurationLabel(target.maxExtendDurationMin)}</strong> (sampai{' '}
                          <strong className="font-mono">{target.maxExtendEndTime} WIB</strong>).
                        </span>
                      </div>
                    )}

                    <div className="flex justify-end pt-2">
                      <Link
                        href={`/ticket/${target.bookingCode}`}
                        className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold"
                      >
                        <Ticket className="h-4 w-4" />
                        <span>Kembali ke Tiket {target.bookingCode}</span>
                      </Link>
                    </div>
                  </div>
                </section>
              ) : (
                /* FORM PERPANJANGAN DENGAN SURAT KUASA OTP */
                <form onSubmit={handleSubmit} className="rudis-card p-5 sm:p-6 space-y-6">
                  <div className="space-y-4">
                    <h2 className="border-b border-slate-200/70 pb-2 text-sm sm:text-base font-bold text-[#0F172A]">
                      1. Informasi Ruangan &amp; Waktu Perpanjangan
                    </h2>

                    <div className="rounded-xl border border-blue-200/80 bg-[#EDF7FF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#004494]">
                          RUANGAN YANG SEDANG DIPINJAM • #{target.bookingCode}
                        </p>
                        <h3 className="text-sm sm:text-base font-bold text-[#004494]">
                          {targetRoom?.name || `RUDIS ${target.roomId}`} — Lantai{' '}
                          {target.roomId.split('.')[0]}
                          {targetRoom ? ` (${targetRoom.furnitureType})` : ''}
                        </h3>
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#004494]/85">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            Sesi aktif:{' '}
                            <strong className="font-mono">
                              {target.startTime} – {target.endTime} WIB
                            </strong>
                          </span>
                          <span>•</span>
                          <span>
                            Berjalan <strong>{target.elapsedMinutes} menit</strong> (Layak
                            perpanjang)
                          </span>
                        </p>
                      </div>

                      <span className="self-start sm:self-center shrink-0 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0270D6] shadow-2xs ring-1 ring-blue-600/15">
                        Slot {target.endTime}–{newEndTime} Kosong
                      </span>
                    </div>

                    {target.nextBlockingSlot && (
                      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                        <span>
                          <strong>Perhatian Batas Jadwal:</strong> Ruangan ini sudah dibooking pada
                          pukul{' '}
                          <strong className="font-mono">
                            {target.nextBlockingSlot.startTime}–{target.nextBlockingSlot.endTime}{' '}
                            WIB
                          </strong>{' '}
                          oleh kelompok lain, sehingga Anda maksimal hanya bisa memperpanjang{' '}
                          <strong>{formatDurationLabel(target.maxExtendDurationMin)}</strong>{' '}
                          (sampai pukul{' '}
                          <strong className="font-mono">{target.maxExtendEndTime} WIB</strong>).
                        </span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#0F172A]">
                        8. Jam Peminjaman Perpanjangan (Maksimal{' '}
                        {formatDurationLabel(target.maxExtendDurationMin)}) *
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <CircularTimePicker
                          label="Jam Mulai Perpanjangan (HH:MM) *"
                          value={target.endTime}
                          onChange={() => {}}
                          minTime={target.endTime}
                          maxTime={target.endTime}
                          disabled
                          helperText={`Otomatis melanjutkan akhir sesi aktif (${target.endTime} WIB).`}
                        />

                        <CircularTimePicker
                          label="Jam Selesai Perpanjangan *"
                          value={newEndTime}
                          onChange={(nextEnd) => setRawNewEndTime(nextEnd)}
                          minTime={target.minExtendEndTime}
                          maxTime={target.maxExtendEndTime}
                          disabled={!workingDay}
                          helperTone="accent"
                          helperText={`Tambahan: ${formatDurationLabel(
                            extendDurationMinutes
                          )} • Batas maksimal ${target.maxExtendEndTime} WIB`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          7. Jumlah Anggota (Min. 3 Orang) *
                        </label>
                        <input
                          type="number"
                          min={3}
                          required
                          value={memberCount}
                          onChange={(e) => setMemberCount(Number(e.target.value))}
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          10. Kartu Jaminan Baru *
                        </label>
                        <select
                          required
                          value={guaranteeCard}
                          onChange={(e) => setGuaranteeCard(e.target.value)}
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        >
                          <option value="">Pilih Kartu Jaminan</option>
                          {GUARANTEE_CARDS.map((card) => (
                            <option key={card} value={card}>
                              {card === 'KTM' ? 'KTM (Kartu Tanda Mahasiswa)' : card}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Surat Kuasa OTP & Data Perwakilan Baru */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                      <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                        2. Surat Kuasa OTP &amp; Data Perwakilan Baru
                      </h2>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF7FF] px-3 py-1 text-[11px] font-semibold text-[#004494] self-start sm:self-auto">
                        <UserCheck className="h-3.5 w-3.5" />
                        Peminjam Awal: NIM {student.nim}
                      </span>
                    </div>

                    <div className="rounded-xl border border-blue-200/80 bg-[#F8FAFC] p-4 space-y-3">
                      <div className="flex items-start gap-2.5 text-xs text-[#334155]">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-[#0270D6] mt-0.5" />
                        <p className="leading-relaxed">
                          Masukkan <strong>NIM perwakilan baru</strong> lalu kirim{' '}
                          <strong>OTP Surat Kuasa</strong> ke Outlook perwakilan baru tersebut.
                          Perwakilan baru cukup membacakan kode 6 digit kepada Anda sambil tetap di
                          ruangan (data perpanjangan tetap tercatat atas akun &amp; NIM perwakilan
                          baru).
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                        <div className="md:col-span-7 space-y-1.5">
                          <label className="block text-xs font-semibold text-[#0F172A]">
                            1. NIM Perwakilan Baru *
                          </label>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                required
                                value={newRepNim}
                                onChange={(e) => {
                                  setNewRepNim(e.target.value.replace(/\D/g, ''));
                                  setOtpFeedback(null);
                                }}
                                placeholder="Contoh: 105223099"
                                className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleRequestPowerOtp()}
                              disabled={
                                otpSending || otpCooldown > 0 || !isRepNimValid || isSameAsInitial
                              }
                              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#0270D6] bg-[#EDF7FF] px-3.5 py-2.5 text-xs font-semibold text-[#004494] hover:bg-[#D9EEFF] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition"
                            >
                              {otpSending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {otpSending
                                  ? 'Mengirim...'
                                  : otpCooldown > 0
                                  ? `Kirim Ulang (${otpCooldown}s)`
                                  : 'Kirim OTP Kuasa'}
                              </span>
                            </button>
                          </div>
                          <p className="text-[11px] text-[#64748B] flex items-start gap-1.5">
                            <Mail className="h-3 w-3 shrink-0 mt-0.5" />
                            <span className="min-w-0 break-all">
                              Tujuan Outlook:{' '}
                              <span className="font-mono text-[#0F172A]">
                                {cleanRepNim || 'nim_baru'}@student.universitaspertamina.ac.id
                              </span>
                            </span>
                          </p>
                          {isSameAsInitial && (
                            <p className="text-[11px] font-semibold text-[#DC2626]">
                              NIM tidak boleh sama dengan peminjam sesi awal ({student.nim}).
                            </p>
                          )}
                        </div>

                        <div className="md:col-span-5 space-y-1.5">
                          <label className="block text-xs font-semibold text-[#0F172A]">
                            Kode OTP Surat Kuasa (6 Digit) *
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            required
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="6 digit OTP dari B"
                            className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-center font-mono text-base font-bold tracking-[0.25em] text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                          />
                          <p className="text-[11px] text-[#64748B]">
                            Hanya berlaku untuk persetujuan perpanjangan ini (bukan login akun).
                          </p>
                        </div>
                      </div>

                      {otpFeedback && (
                        <div
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                            otpFeedback.ok
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-rose-200 bg-rose-50 text-rose-900'
                          }`}
                        >
                          {otpFeedback.ok ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                          ) : (
                            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                          )}
                          <span>{otpFeedback.text}</span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          2. Nama Lengkap Perwakilan Baru *
                        </label>
                        <input
                          type="text"
                          required
                          value={newRepName}
                          onChange={(e) => setNewRepName(e.target.value)}
                          placeholder="Sesuai KTM perwakilan baru"
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          3. Program Studi *
                        </label>
                        <select
                          required
                          value={studyProgram}
                          onChange={(e) => setStudyProgram(e.target.value)}
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        >
                          <option value="">Pilih Program Studi</option>
                          {STUDY_PROGRAMS.map((prodi) => (
                            <option key={prodi} value={prodi}>
                              {prodi}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          4. Email Aktif Perwakilan Baru *
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          5. Kontak WA Penanggung Jawab Baru *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1.5">
                        <label className="block text-xs font-semibold text-[#0F172A]">
                          6. Keperluan Kegiatan *
                        </label>
                        <input
                          type="text"
                          required
                          value={purpose}
                          onChange={(e) => setPurpose(e.target.value)}
                          placeholder="Contoh: Melanjutkan Diskusi Tugas Besar"
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-slate-200/70 pt-4">
                    <Link
                      href={`/ticket/${target.bookingCode}`}
                      className="rounded-lg border border-slate-200/80 bg-white px-5 py-2.5 text-center text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
                    >
                      Batal
                    </Link>
                    <button
                      type="submit"
                      disabled={submitting || !workingDay || !isRepNimValid || isSameAsInitial}
                      className="inline-flex items-center justify-center gap-2 rudis-btn-primary px-6 py-2.5 text-sm font-semibold disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Mengajukan Perpanjangan...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4" />
                          <span>Ajukan Perpanjangan dengan OTP Kuasa</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Right 4 cols: Summary Card */}
            <aside
              className={`lg:col-span-4 rudis-card p-5 space-y-4 ${
                !canOpenExtendForm && !target.canExtendByDuration ? 'border-amber-200/90' : !canOpenExtendForm ? 'border-rose-200/90' : ''
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
                <h2 className="text-base font-bold text-[#0F172A]">Ringkasan Perpanjangan</h2>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    canOpenExtendForm
                      ? 'bg-[#D9EEFF] text-[#0058B8]'
                      : !target.canExtendByDuration && !target.isBlockedByNextBooking && !isAlreadyExtended && !target.isAtClosing
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {canOpenExtendForm
                    ? 'Tersedia'
                    : !target.canExtendByDuration &&
                      !target.isBlockedByNextBooking &&
                      !isAlreadyExtended &&
                      !target.isAtClosing
                    ? 'Tunggu > 1 Jam'
                    : 'Tidak Tersedia'}
                </span>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#475569]">Ruangan Dipinjam</dt>
                  <dd className="font-bold text-[#0F172A]">
                    {targetRoom?.name || `RUDIS ${target.roomId}`} (Lt.{' '}
                    {target.roomId.split('.')[0]})
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#475569]">Sesi Saat Ini</dt>
                  <dd className="font-mono font-semibold text-[#0F172A]">
                    {target.startTime} – {target.endTime} WIB
                  </dd>
                </div>

                {canOpenExtendForm ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Waktu Tambahan</dt>
                      <dd className="font-mono font-bold text-[#0270D6]">
                        {target.endTime} – {newEndTime} WIB
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Durasi Tambahan</dt>
                      <dd className="font-semibold text-[#0F172A]">
                        {formatDurationLabel(extendDurationMinutes)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Perwakilan Baru</dt>
                      <dd className="font-mono font-semibold text-[#0F172A]">
                        {cleanRepNim ? `NIM ${cleanRepNim}` : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Program Studi</dt>
                      <dd className="font-semibold text-[#0F172A] text-right">
                        {studyProgram || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Anggota</dt>
                      <dd className="font-semibold text-[#0F172A]">{memberCount} Orang</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Kartu Jaminan</dt>
                      <dd className="font-semibold text-[#0F172A]">{guaranteeCard || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-[#475569]">Batas Konfirmasi</dt>
                      <dd className="font-semibold text-[#92400E]">5 Menit di Lt. 9</dd>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#475569]">Status</dt>
                    <dd className="font-semibold text-rose-700 text-right">
                      {isAlreadyExtended
                        ? 'Maksimal 1x extend'
                        : target.isAtClosing
                        ? 'Jam tutup 17:00'
                        : target.isBlockedByNextBooking
                        ? `Dibooking ${target.nextBlockingSlot?.startTime}`
                        : `Berjalan ${target.elapsedMinutes}m (< 1 jam)`}
                    </dd>
                  </div>
                )}
              </dl>

              {canOpenExtendForm ? (
                <div className="rounded-xl border border-[#D97706]/30 bg-[#FEF3C7] p-3.5 text-xs text-[#92400E] space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Penukaran Kartu Jaminan di Lt. 9</span>
                  </p>
                  <p className="leading-relaxed">
                    Setelah submit dengan OTP Kuasa, perwakilan baru (
                    <strong className="font-mono">{cleanRepNim || 'NIM baru'}</strong>) datang ke
                    Resepsionis Lt. 9 dalam <strong>5 menit</strong> untuk verifikasi &amp; menukar
                    kartu jaminan ({guaranteeCard || 'KTM'}).
                  </p>
                </div>
              ) : !target.canExtendByDuration &&
                !target.isBlockedByNextBooking &&
                !isAlreadyExtended &&
                !target.isAtClosing ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
                  <p className="font-bold">Belum Mencapai 1 Jam</p>
                  <p className="leading-relaxed">
                    Form perpanjangan akan terbuka otomatis setelah pemakaian mencapai lebih dari 1
                    jam (± {target.minutesUntilExtendable} menit lagi).
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold text-rose-800">
                    <CalendarX2 className="h-4 w-4 shrink-0" />
                    <span>Tidak Bisa Diperpanjang</span>
                  </p>
                  <p className="leading-relaxed text-rose-800">
                    Kembalikan kunci tepat waktu sebelum pukul{' '}
                    <strong className="font-mono">{target.endTime} WIB</strong> dan pilih ruangan
                    lain apabila diskusi belum selesai.
                  </p>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </StudentShell>
  );
}

export default function ExtendPage() {
  return (
    <Suspense
      fallback={
        <StudentShell breadcrumb="Perpanjang Durasi (Extend)" mobileTitle="Perpanjang Durasi">
          <div className="py-16 text-center text-sm text-[#475569]">Memuat sesi aktif...</div>
        </StudentShell>
      }
    >
      <ExtendContent />
    </Suspense>
  );
}
