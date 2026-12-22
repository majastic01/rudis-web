'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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
  Info,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Ticket,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { StudentShell } from '@/components/StudentShell';
import { CircularTimePicker } from '@/components/CircularTimePicker';
import {
  getSlotLockTime,
  isSlotTentative,
  planWalkInShiftCascade,
} from '@/lib/bookingShift';
import { Booking, GUARANTEE_CARDS, STUDY_PROGRAMS } from '@/types/rudis';
import {
  CLOSE_TIME,
  formatDurationLabel,
  isWorkingDay,
  minutesToTime,
  OPEN_TIME,
  timeToMinutes,
} from '@/lib/time';

type WalkInTab = 'booking' | 'extend';

interface WalkInExtendTarget {
  bookingId: string;
  bookingCode: string;
  roomId: string;
  status: 'waiting_confirmation' | 'active' | 'waiting_extend';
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

function WalkInContent({ initialToken }: { initialToken?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenParam = (initialToken || searchParams.get('t') || '').trim();
  const preselectedRoom = searchParams.get('room') || '';
  const initialMode = searchParams.get('mode') === 'extend' ? 'extend' : 'booking';

  const {
    rooms,
    publicSlots,
    todayDate,
    currentTime,
    currentDay,
    createBooking,
    refreshDashboard,
    isReady,
  } = useRudis();

  // Verifikasi Token QR Harian (berganti tiap 00:00 WIB)
  const [tokenState, setTokenState] = useState<{
    checkedToken: string;
    valid: boolean;
    date: string;
  } | null>(null);

  const [tab, setTab] = useState<WalkInTab>(initialMode);

  // State Tab 1: Booking Walk-in
  const [nim, setNim] = useState('');
  const [name, setName] = useState('');
  const [studyProgram, setStudyProgram] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [memberCount, setMemberCount] = useState(3);
  const [purpose, setPurpose] = useState('');
  const [guaranteeCard, setGuaranteeCard] = useState('KTM');
  const [roomId, setRoomId] = useState(preselectedRoom || '7.1');
  const [rawEndTime, setRawEndTime] = useState<string | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // State Tab 2: Perpanjangan Walk-in (Non-Hybrid)
  const [lookupCode, setLookupCode] = useState('');
  const [lookupNim, setLookupNim] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [extTarget, setExtTarget] = useState<WalkInExtendTarget | null>(null);

  const [extRawEndTime, setExtRawEndTime] = useState<string | null>(null);
  const [extRepNim, setExtRepNim] = useState('');
  const [extRepName, setExtRepName] = useState('');
  const [extStudyProgram, setExtStudyProgram] = useState('');
  const [extEmail, setExtEmail] = useState('');
  const [extPhone, setExtPhone] = useState('');
  const [extMembers, setExtMembers] = useState(3);
  const [extPurpose, setExtPurpose] = useState('');
  const [extGuaranteeCard, setExtGuaranteeCard] = useState('KTM');
  const [extConsent, setExtConsent] = useState(false);
  const [extSubmitting, setExtSubmitting] = useState(false);
  const [extError, setExtError] = useState('');

  useEffect(() => {
    let active = true;
    const verify = async () => {
      if (!tokenParam) {
        if (active) setTokenState({ checkedToken: '', valid: false, date: '' });
        return;
      }
      try {
        const res = await fetch(`/api/walkin/verify?t=${encodeURIComponent(tokenParam)}`, {
          cache: 'no-store',
        });
        const data = (await res.json()) as { ok?: boolean; valid?: boolean; date?: string };
        if (active) {
          setTokenState({
            checkedToken: tokenParam,
            valid: Boolean(res.ok && data.ok && data.valid),
            date: data.date || '',
          });
        }
      } catch {
        if (active) setTokenState({ checkedToken: tokenParam, valid: false, date: '' });
      }
    };
    void verify();
    return () => {
      active = false;
    };
  }, [tokenParam]);

  const tokenLoading = !isReady || tokenState === null || tokenState.checkedToken !== tokenParam;

  if (tokenLoading) {
    return (
      <StudentShell breadcrumb="Walk-in Sirkulasi (Tanpa Login)" mobileTitle="Walk-in RUDIS">
        <div className="py-16 text-center text-sm text-[#475569]">
          Memverifikasi QR Code Walk-in hari ini...
        </div>
      </StudentShell>
    );
  }

  // JIKA LINK KEMARIN / LINK TANPA TOKEN HARI INI -> TOLAK TOTAL
  if (!tokenState.valid) {
    return (
      <StudentShell breadcrumb="QR Walk-in Kedaluwarsa" mobileTitle="QR Walk-in">
        <div className="mx-auto max-w-xl py-6">
          <div className="rudis-card overflow-hidden border-rose-200/90">
            <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 to-amber-500" />
            <div className="p-8 sm:p-10 text-center space-y-5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
                <QrCode className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl font-bold text-[#0F172A]">
                  Tautan QR Walk-in Tidak Valid atau Sudah Kedaluwarsa
                </h1>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  Link QR Walk-in diperbarui otomatis setiap hari pukul <strong>00:00 WIB</strong>.
                  Gunakan link baru dengan men-scan langsung <strong>QR Code terbaru</strong> di
                  meja sirkulasi Perpustakaan Lantai 9. Terima kasih.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Lihat Jadwal Ruangan</span>
                </Link>
                <Link
                  href="/booking"
                  className="rudis-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold"
                >
                  <span>Booking dengan Login OTP</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </StudentShell>
    );
  }

  // Kalkulasi Waktu Booking Walk-in
  const openMin = timeToMinutes(OPEN_TIME);
  const closeMin = timeToMinutes(CLOSE_TIME);
  const nowMin = timeToMinutes(currentTime);
  const workingDay = isWorkingDay(currentDay);
  const isWithinHours = nowMin >= openMin && nowMin <= closeMin - 5;

  const startMin = Math.min(closeMin - 5, Math.max(openMin, nowMin));
  const startTime = minutesToTime(startMin);

  const minEndMin = Math.min(closeMin, startMin + 5);
  const maxEndMin = Math.min(closeMin, startMin + 120);
  const minEndTime = minutesToTime(minEndMin);
  const maxEndTime = minutesToTime(maxEndMin);

  const endMin = Math.max(
    minEndMin,
    Math.min(maxEndMin, rawEndTime ? timeToMinutes(rawEndTime) : maxEndMin)
  );
  const endTime = minutesToTime(endMin);
  const durationMinutes = endMin - startMin;

  const isRoomHeldCarryover = (rId: string) =>
    publicSlots.some(
      (s) =>
        s.roomId === rId &&
        s.slotDate < todayDate &&
        (s.bookingStatus === 'active' || s.bookingStatus === 'waiting_extend')
    );

  const selectedRoom =
    rooms.find((r) => r.id === roomId && r.status !== 'maintenance' && !isRoomHeldCarryover(r.id)) ||
    rooms.find((r) => r.id === roomId) ||
    rooms.find((r) => r.status === 'active' && !isRoomHeldCarryover(r.id)) ||
    rooms[0];
  const effectiveRoomId = selectedRoom?.id || '';
  const selectedRoomSlots = publicSlots.filter((s) => s.roomId === effectiveRoomId);
  const heldCarryoverSlot = selectedRoomSlots.find(
    (s) =>
      s.slotDate < todayDate &&
      (s.bookingStatus === 'active' || s.bookingStatus === 'waiting_extend')
  );
  const todayRoomSlots = selectedRoomSlots.filter((s) => s.slotDate === todayDate);
  const walkInShiftPlan = planWalkInShiftCascade(
    todayRoomSlots.map((s) => ({
      slotId: s.id,
      startTime: s.startTime,
      endTime: s.endTime,
      slotType: s.slotType,
      bookingStatus: s.bookingStatus,
      isWalkIn: Boolean(s.isWalkIn),
    })),
    startMin,
    endMin,
    nowMin
  );
  const hasBlockingConflict = Boolean(heldCarryoverSlot) || !walkInShiftPlan.ok;
  const willAffectTentativeSlots =
    !hasBlockingConflict &&
    (walkInShiftPlan.shifts.length > 0 || walkInShiftPlan.cancellations.length > 0);

  const cleanNim = nim.replace(/\D/g, '');

  // Kalkulasi Waktu Perpanjangan Walk-in
  const extTargetRoom = extTarget ? rooms.find((r) => r.id === extTarget.roomId) : undefined;
  const extMinEndMin = extTarget ? timeToMinutes(extTarget.minExtendEndTime) : 0;
  const extMaxEndMin = extTarget ? timeToMinutes(extTarget.maxExtendEndTime) : 0;
  const extBaseEndMin = extTarget ? timeToMinutes(extTarget.endTime) : 0;
  const extNewEndMin = extTarget
    ? Math.max(
        extMinEndMin,
        Math.min(
          extMaxEndMin,
          extRawEndTime ? timeToMinutes(extRawEndTime) : extMaxEndMin
        )
      )
    : 0;
  const extNewEndTime = extTarget ? minutesToTime(extNewEndMin) : '17:00';
  const extDurationMin = extTarget ? Math.max(0, extNewEndMin - extBaseEndMin) : 0;
  const isExtAlreadyExtended = Boolean(extTarget && extTarget.extendCount >= 1);
  const canOpenExtForm = Boolean(
    extTarget &&
      extTarget.status === 'active' &&
      !extTarget.hasPendingExtend &&
      !isExtAlreadyExtended &&
      !extTarget.isAtClosing &&
      !extTarget.isBlockedByNextBooking &&
      extTarget.canExtendByDuration
  );

  const handleWalkInBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (!cleanNim || cleanNim.length < 5) {
      setError('NIM perwakilan wajib diisi dengan angka yang valid.');
      return;
    }
    if (!consentAccepted) {
      setError('Silakan centang persetujuan penggunaan data privasi terlebih dahulu.');
      return;
    }
    if (hasBlockingConflict) {
      setError(
        heldCarryoverSlot
          ? `RUDIS ${effectiveRoomId} terkunci karena kunci sesi ${heldCarryoverSlot.slotDate} belum kembali ke Sirkulasi Lt. 9.`
          : walkInShiftPlan.conflictReason ||
              `Slot ${startTime}–${endTime} di RUDIS ${effectiveRoomId} bentrok dengan jadwal terkunci.`
      );
      return;
    }

    setSubmitting(true);
    const res = await createBooking({
      roomId: effectiveRoomId,
      startTime,
      endTime,
      name,
      studyProgram,
      email,
      phone,
      memberCount,
      purpose,
      guaranteeCard,
      isWalkIn: true,
      walkInNim: cleanNim,
      walkInToken: tokenParam,
      consentAccepted,
    });
    setSubmitting(false);

    if (!res.ok || !res.booking) {
      setError(res.message);
      return;
    }
    router.push(`/ticket/${res.booking.bookingCode}`);
  };

  const handleLookupWalkInExtend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupLoading) return;
    setLookupError('');
    setExtError('');
    setExtTarget(null);

    const code = lookupCode.trim().toUpperCase();
    const initNim = lookupNim.replace(/\D/g, '').trim();
    if (!code || initNim.length < 5) {
      setLookupError('Masukkan Kode Booking dan NIM Peminjam Awal dengan benar.');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await fetch('/api/walkin/extend/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tokenParam,
          bookingCode: code,
          initialNim: initNim,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        target?: WalkInExtendTarget;
      };
      if (!res.ok || !data.ok || !data.target) {
        setLookupError(data.message || 'Sesi Walk-in tidak ditemukan.');
        return;
      }
      setExtTarget(data.target);
      setExtRawEndTime(null);
    } catch {
      setLookupError('Gagal terhubung ke server saat mencari sesi Walk-in.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleWalkInExtendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extTarget || extSubmitting) return;
    setExtError('');

    const cleanNewRepNim = extRepNim.replace(/\D/g, '').trim();
    const cleanInitNim = lookupNim.replace(/\D/g, '').trim();

    if (cleanNewRepNim.length < 5) {
      setExtError('NIM perwakilan baru wajib diisi dengan angka yang valid.');
      return;
    }
    if (cleanNewRepNim === cleanInitNim) {
      setExtError('NIM perwakilan baru wajib berbeda dari NIM peminjam sesi awal.');
      return;
    }
    if (!extConsent) {
      setExtError('Centang persetujuan privasi UU PDP sebelum mengajukan perpanjangan.');
      return;
    }

    setExtSubmitting(true);
    try {
      const res = await fetch('/api/walkin/extend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tokenParam,
          bookingCode: extTarget.bookingCode,
          initialNim: cleanInitNim,
          newRepNim: cleanNewRepNim,
          newRepName: extRepName,
          newRepStudyProgram: extStudyProgram,
          newRepEmail: extEmail,
          newRepPhone: extPhone,
          memberCount: extMembers,
          purpose: extPurpose,
          guaranteeCard: extGuaranteeCard,
          newEndTime: extNewEndTime,
          consentAccepted: extConsent,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        booking?: Booking;
      };
      if (!res.ok || !data.ok || !data.booking) {
        setExtError(data.message || 'Gagal mengajukan perpanjangan Walk-in.');
        setExtSubmitting(false);
        return;
      }
      await refreshDashboard();
      router.push(`/ticket/${data.booking.bookingCode}`);
    } catch {
      setExtError('Gagal terhubung ke server saat mengajukan perpanjangan Walk-in.');
    } finally {
      setExtSubmitting(false);
    }
  };

  return (
    <StudentShell breadcrumb="Walk-in Sirkulasi (Tanpa Login)" mobileTitle="Walk-in RUDIS">
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl sm:rounded-full bg-[#EDF4FA] px-3 py-1 text-[11px] font-bold text-[#003264] ring-1 ring-inset ring-blue-600/15">
              <QrCode className="h-3.5 w-3.5 shrink-0" />
              <span>QR Harian Sirkulasi Lt. 9 ({tokenState.date}) • Batas Peringatan 30 Detik</span>
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              {tab === 'booking'
                ? 'Booking Walk-in RUDIS (Tanpa Login)'
                : 'Perpanjangan Walk-in RUDIS (Tanpa Login)'}
            </h1>
            <p className="text-xs sm:text-sm text-[#475569]">
              {tab === 'booking'
                ? 'Khusus mahasiswa yang sudah berada di meja sirkulasi Lt. 9. Kode verifikasi memiliki batas peringatan 30 detik — tunjukkan ke petugas bersama KTM & cek SIUP.'
                : 'Khusus memperpanjang peminjaman yang sebelumnya diajukan lewat Walk-in (konsisten non-hybrid). Siapkan Kode Booking & NIM peminjam sesi awal.'}
            </p>
          </div>

          <div className="inline-flex w-full sm:w-auto rounded-lg border border-[#DCE3EC] bg-[#EFF3F8] p-1 self-start md:self-auto">
            <button
              type="button"
              onClick={() => setTab('booking')}
              className={`flex-1 sm:flex-initial text-center rounded-md px-3.5 sm:px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'booking'
                  ? 'bg-[#0055A5] text-white'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              Booking Walk-in
            </button>
            <button
              type="button"
              onClick={() => setTab('extend')}
              className={`flex-1 sm:flex-initial text-center rounded-md px-3.5 sm:px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'extend'
                  ? 'bg-[#0055A5] text-white'
                  : 'text-[#475569] hover:text-[#111827]'
              }`}
            >
              Perpanjangan Walk-in
            </button>
          </div>
        </div>

        {!workingDay && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-4 text-xs text-[#991B1B]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Hari <strong>{currentDay}</strong> perpustakaan tutup. Peminjaman hanya berlaku{' '}
              <strong>Senin–Jumat, 08:00–17:00 WIB</strong>.
            </span>
          </div>
        )}

        {workingDay && !isWithinHours && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-4 text-xs text-[#991B1B]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Saat ini pukul <strong>{currentTime} WIB</strong> (di luar jam operasional). Layanan
              RUDIS hanya dibuka <strong>08:00–17:00 WIB</strong>.
            </span>
          </div>
        )}

        {/* ==================== TAB 1: BOOKING WALK-IN ==================== */}
        {tab === 'booking' && (
          <>
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-4 text-xs text-[#991B1B]">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Pengajuan Walk-in Ditolak</p>
                  <p className="mt-0.5">{error}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleWalkInBookingSubmit}
                className="lg:col-span-8 rudis-card p-5 sm:p-6 space-y-6"
              >
                <div className="space-y-4">
                  <h2 className="border-b border-slate-200/70 pb-2 text-sm sm:text-base font-bold text-[#0F172A]">
                    1. Data Penanggung Jawab &amp; Kegiatan
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">1. NIM *</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        required
                        value={nim}
                        onChange={(e) => setNim(e.target.value.replace(/\D/g, ''))}
                        placeholder="Contoh: 105223046"
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                      />
                      <p className="text-[11px] text-[#64748B]">
                        Wajib sesuai fisik kartu jaminan yang diserahkan ke petugas Lt. 9.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        2. Nama *
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Masukkan nama lengkap"
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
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
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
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
                        4. Email Aktif *
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        5. Kontak WA Penanggung jawab *
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        6. Keperluan Kegiatan *
                      </label>
                      <input
                        type="text"
                        required
                        value={purpose}
                        onChange={(e) => setPurpose(e.target.value)}
                        placeholder="Contoh: Diskusi Tugas Besar"
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h2 className="border-b border-slate-200/70 pb-2 text-sm sm:text-base font-bold text-[#0F172A]">
                    2. Detail Ruangan, Jam Peminjaman &amp; Jaminan
                  </h2>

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
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-[#0F172A]">
                        10. Kartu Jaminan *
                      </label>
                      <select
                        required
                        value={guaranteeCard}
                        onChange={(e) => setGuaranteeCard(e.target.value)}
                        className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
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

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#0F172A]">
                      9. Ruang Diskusi yang Dipinjam *
                    </label>
                    <select
                      value={effectiveRoomId}
                      onChange={(e) => setRoomId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                    >
                      {rooms.map((r) => {
                        const held = isRoomHeldCarryover(r.id);
                        return (
                          <option
                            key={r.id}
                            value={r.id}
                            disabled={r.status === 'maintenance' || held}
                          >
                            {r.id} — {r.name} (Lantai {r.floor} • {r.furnitureType})
                            {r.status === 'maintenance'
                              ? ' [MAINTENANCE]'
                              : held
                              ? ' [KUNCI BELUM KEMBALI]'
                              : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      8. Jam Peminjaman Walk-in (Mulai Sekarang • Maks. 120 Menit) *
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <CircularTimePicker
                        label="Jam Mulai (Otomatis Sekarang) *"
                        value={startTime}
                        onChange={() => {}}
                        minTime={startTime}
                        maxTime={startTime}
                        disabled
                        helperText="Jam mulai resmi dicatat tepat saat kunci diserahkan di Lt. 9."
                      />

                      <CircularTimePicker
                        label="Jam Selesai (Maks. +2 Jam) *"
                        value={endTime}
                        onChange={(nextEnd) => setRawEndTime(nextEnd)}
                        minTime={minEndTime}
                        maxTime={maxEndTime}
                        disabled={!workingDay || !isWithinHours}
                        helperTone="accent"
                        helperText={`Durasi: ${formatDurationLabel(durationMinutes)} • Batas 17:00 WIB`}
                      />
                    </div>
                  </div>
                </div>

                {hasBlockingConflict && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      {heldCarryoverSlot ? (
                        <>
                          <strong>RUDIS {effectiveRoomId}</strong> sementara diblokir karena kunci
                          sesi tanggal <strong className="font-mono">{heldCarryoverSlot.slotDate}</strong>{' '}
                          belum dikembalikan ke Sirkulasi Lt. 9. Silakan pilih ruangan lain.
                        </>
                      ) : (
                        walkInShiftPlan.conflictReason
                      )}
                    </span>
                  </div>
                )}

                {willAffectTentativeSlots && (
                  <div className="rounded-xl border border-amber-300/80 bg-amber-50/85 p-3.5 text-xs text-amber-950 space-y-2">
                    <p className="flex items-center gap-1.5 font-bold text-amber-900">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                      <span>Walk-in Ini Otomatis Menggeser Booking Tentatif (Belum H-30 Menit)</span>
                    </p>
                    <ul className="space-y-1 font-mono text-[11px]">
                      {walkInShiftPlan.shifts.map((sh) => (
                        <li key={sh.slotId}>
                          • RUDIS {effectiveRoomId}: {sh.oldStartTime}–{sh.oldEndTime} &rarr;{' '}
                          <strong>
                            {sh.newStartTime}–{sh.newEndTime} WIB
                          </strong>
                          {sh.wasTrimmed ? ' (dipotong batas akhir)' : ''}
                        </li>
                      ))}
                      {walkInShiftPlan.cancellations.map((ca) => (
                        <li key={ca.slotId} className="text-[#991B1B]">
                          • RUDIS {effectiveRoomId}: {ca.oldStartTime}–{ca.oldEndTime} WIB &rarr;{' '}
                          <strong>Dibatalkan otomatis</strong> (melewati batas akhir)
                        </li>
                      ))}
                    </ul>
                    <p className="font-sans text-[11px] leading-relaxed text-amber-900/90">
                      Karena booking di atas belum memasuki batas kunci 30 menit sebelum jam mulai,
                      sistem akan menyesuaikan jadwalnya dan mengirim email pemberitahuan saat
                      kode Walk-in diterbitkan.
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 text-xs text-[#475569]">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={consentAccepted}
                      onChange={(e) => setConsentAccepted(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <span>
                      Saya menyetujui penggunaan data identitas (NIM, nama, email aktif, dan nomor
                      WA) untuk administrasi peminjaman RUDIS sesuai{' '}
                      <Link href="/privacy" className="font-semibold text-[#0055A5] underline">
                        Kebijakan Privasi &amp; Retensi 7 Hari RUDIS (UU PDP)
                      </Link>
                      .
                    </span>
                  </label>
                </div>

                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-slate-200/70 pt-4">
                  <Link
                    href="/"
                    className="rounded-lg border border-slate-200/80 bg-white px-5 py-2.5 text-center text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] transition"
                  >
                    Batal
                  </Link>
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !workingDay ||
                      !isWithinHours ||
                      hasBlockingConflict ||
                      !consentAccepted
                    }
                    className="inline-flex items-center justify-center gap-2 rudis-btn-primary px-6 py-2.5 text-sm font-semibold disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed transition cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Menerbitkan Kode Walk-in...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Buat Kode Walk-in (30 Detik)</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              <aside className="lg:col-span-4 rudis-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
                  <h2 className="text-base font-bold text-[#0F172A]">Ringkasan Walk-in</h2>
                  <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[11px] font-semibold text-[#92400E]">
                    Peringatan 30d
                  </span>
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#475569]">Ruangan</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {selectedRoom?.name} (Lt. {selectedRoom?.floor})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#475569]">Estimasi Waktu</dt>
                    <dd className="font-mono font-bold text-[#0055A5]">
                      {startTime} – {endTime} WIB
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#475569]">Durasi</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatDurationLabel(durationMinutes)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#475569]">NIM Perwakilan</dt>
                    <dd className="font-mono font-semibold text-[#0F172A]">{cleanNim || '—'}</dd>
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
                    <dt className="text-[#475569]">Jam Mulai Resmi</dt>
                    <dd className="font-semibold text-[#0055A5]">Saat Terima Kunci</dd>
                  </div>
                </dl>

                <div className="rounded-xl bg-[#EDF4FA] p-3.5 text-xs text-[#003264] space-y-1.5">
                  <p className="flex items-center gap-1.5 font-bold">
                    <Info className="h-4 w-4 shrink-0 text-[#0055A5]" />
                    <span>Alur Verifikasi di Meja Lt. 9</span>
                  </p>
                  <p className="leading-relaxed">
                    1. Seluruh anggota ruangan wajib mengisi data kunjungan pada sistem{' '}
                    <strong>SIUP</strong>.
                  </p>
                  <p className="leading-relaxed">
                    2. Tunjukkan <strong>Kode Booking</strong> &amp; fisik{' '}
                    <strong>{guaranteeCard || 'KTM'}</strong> asli ke petugas (batas peringatan{' '}
                    <strong>30 detik</strong>).
                  </p>
                </div>

                <div className="border-t border-slate-200/70 pt-3.5 space-y-2 text-xs">
                  <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                    <Clock className="h-3.5 w-3.5 text-[#0055A5]" />
                    <span>Slot Terisi Hari Ini ({selectedRoom?.name || 'Ruangan'})</span>
                  </p>
                  {todayRoomSlots.length === 0 ? (
                    heldCarryoverSlot ? (
                      <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800 font-medium">
                        Kunci dari tanggal {heldCarryoverSlot.slotDate} belum dikembalikan ke Lt. 9.
                      </p>
                    ) : (
                      <p className="rounded-lg bg-[#DCFCE7] px-3 py-2 text-[#166534] font-medium">
                        Belum ada jadwal terisi di ruangan ini hari ini.
                      </p>
                    )
                  ) : (
                    <div className="space-y-1.5">
                      {todayRoomSlots.map((slot) => {
                        const isBlockedSlot = walkInShiftPlan.conflictSlot?.slotId === slot.id;
                        const plannedShift = walkInShiftPlan.shifts.find(
                          (sh) => sh.slotId === slot.id
                        );
                        const plannedCancel = walkInShiftPlan.cancellations.find(
                          (ca) => ca.slotId === slot.id
                        );
                        const tentative = isSlotTentative(
                          {
                            startTime: slot.startTime,
                            slotType: slot.slotType,
                            bookingStatus: slot.bookingStatus,
                            isWalkIn: Boolean(slot.isWalkIn),
                          },
                          nowMin
                        );
                        return (
                          <div
                            key={slot.id}
                            className={`flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 font-mono text-[11px] ${
                              isBlockedSlot || plannedCancel
                                ? 'border border-[#DC2626]/30 bg-[#FEE2E2] text-[#991B1B]'
                                : plannedShift
                                ? 'border border-amber-300 bg-amber-50 text-amber-950'
                                : tentative
                                ? 'border border-dashed border-amber-300/80 bg-amber-50/50 text-amber-900'
                                : 'bg-[#F1F5F9] text-[#0F172A]'
                            }`}
                          >
                            <span className="font-semibold">
                              {slot.startTime}–{slot.endTime} WIB
                            </span>
                            <span className="font-sans font-medium text-right">
                              {isBlockedSlot
                                ? 'Terkunci'
                                : plannedCancel
                                ? 'Akan Batal'
                                : plannedShift
                                ? `Geser ${plannedShift.newStartTime}`
                                : slot.bookingStatus === 'active'
                                ? 'Sedang Dipakai'
                                : slot.bookingStatus === 'waiting_extend'
                                ? 'Perpanjangan'
                                : tentative
                                ? `Tentatif (Kunci ${getSlotLockTime(slot.startTime)})`
                                : 'Booking Terkunci'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </>
        )}

        {/* ==================== TAB 2: PERPANJANGAN WALK-IN ==================== */}
        {tab === 'extend' && (
          <div className="space-y-6">
            {/* Step 1: Cari & Verifikasi Kepemilikan Sesi Walk-in */}
            <form onSubmit={handleLookupWalkInExtend} className="rudis-card p-5 sm:p-6 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                  Langkah 1: Verifikasi Sesi Walk-in Anda
                </h2>
                <p className="text-xs text-[#475569]">
                  Masukkan <strong>Kode Booking</strong> dan <strong>NIM Peminjam Awal</strong> dari
                  sesi Walk-in yang sedang aktif digunakan kelompok Anda.
                </p>
              </div>

              {lookupError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{lookupError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5 space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Kode Booking Sesi Awal *
                  </label>
                  <input
                    type="text"
                    required
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: RDS-2612-7104"
                    className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-4 space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    NIM Peminjam Awal *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={lookupNim}
                    onChange={(e) => setLookupNim(e.target.value.replace(/\D/g, ''))}
                    placeholder="Contoh: 105223046"
                    className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 font-mono text-sm text-[#0F172A] focus:border-[#0055A5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="w-full rudis-btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {lookupLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    <span>{lookupLoading ? 'Mengecek...' : 'Cek Sesi Walk-in'}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Step 2: Status & Form Perpanjangan Walk-in */}
            {extTarget && (
              <>
                {extTarget.status === 'waiting_confirmation' ? (
                  <div className="rudis-card p-8 text-center space-y-3">
                    <KeyRound className="mx-auto h-9 w-9 text-[#D97706]" />
                    <h3 className="text-base font-bold text-[#0F172A]">
                      Kunci RUDIS {extTarget.roomId} Belum Diambil
                    </h3>
                    <p className="text-xs text-[#475569]">
                      Sesi <strong>{extTarget.bookingCode}</strong> masih menunggu penyerahan kunci
                      di meja Lt. 9.
                    </p>
                  </div>
                ) : extTarget.status === 'waiting_extend' || extTarget.hasPendingExtend ? (
                  <div className="rudis-card p-8 text-center space-y-3">
                    <Hourglass className="mx-auto h-9 w-9 text-[#0055A5]" />
                    <h3 className="text-base font-bold text-[#0F172A]">
                      Perpanjangan Sedang Menunggu Verifikasi Petugas
                    </h3>
                    <Link
                      href={`/ticket/${extTarget.bookingCode}`}
                      className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>Buka Tiket {extTarget.bookingCode}</span>
                    </Link>
                  </div>
                ) : isExtAlreadyExtended ||
                  extTarget.isAtClosing ||
                  extTarget.isBlockedByNextBooking ? (
                  <section className="rudis-card overflow-hidden border-rose-200/90 p-5 sm:p-6 space-y-4">
                    <div className="flex items-start gap-3 rounded-xl border border-rose-200/80 bg-rose-50/70 p-4 text-xs text-rose-950">
                      <CalendarX2 className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-rose-900">
                          {isExtAlreadyExtended
                            ? 'Peminjaman Ini Sudah Pernah Diperpanjang (Maksimal 1x)'
                            : extTarget.isAtClosing
                            ? 'Sesi Berakhir Tepat di Jam Tutup 17:00 WIB'
                            : `Ruangan RUDIS ${extTarget.roomId} Sudah Dibooking pada Pukul ${extTarget.nextBlockingSlot?.startTime}–${extTarget.nextBlockingSlot?.endTime} WIB`}
                        </p>
                        <p className="leading-relaxed text-rose-800">
                          {isExtAlreadyExtended
                            ? 'Sesuai aturan RUDIS, setiap sesi hanya dapat diperpanjang maksimal 1 kali.'
                            : extTarget.isAtClosing
                            ? 'Jam operasional berakhir pukul 17:00 WIB sehingga tidak bisa diperpanjang.'
                            : `Slot tepat setelah sesi Anda berakhir pukul ${extTarget.endTime} WIB sudah dibooking kelompok lain. Harap kembalikan kunci tepat waktu ke Lt. 9 atau pilih ruangan lain yang kosong.`}
                        </p>
                      </div>
                    </div>
                  </section>
                ) : !extTarget.canExtendByDuration ? (
                  <section className="rudis-card overflow-hidden border-amber-200/90 p-5 sm:p-6 space-y-4">
                    <div className="flex items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 text-xs text-amber-950">
                      <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                      <div className="space-y-1">
                        <p className="text-sm font-bold">
                          Belum Memenuhi Syarat Waktu (&gt; 1 Jam Pemakaian)
                        </p>
                        <p className="leading-relaxed">
                          Sesi di <strong>RUDIS {extTarget.roomId}</strong> ({extTarget.startTime}–
                          {extTarget.endTime} WIB) baru berjalan{' '}
                          <strong>{extTarget.elapsedMinutes} menit</strong>. Perpanjangan baru dapat
                          diajukan sekitar <strong>{extTarget.minutesUntilExtendable} menit</strong>{' '}
                          lagi.
                        </p>
                      </div>
                    </div>
                    {extTarget.nextBlockingSlot && (
                      <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-[#EDF4FA] p-3 text-xs text-[#003264]">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>
                          Info jadwal: RUDIS {extTarget.roomId} memiliki booking lain pukul{' '}
                          <strong className="font-mono">
                            {extTarget.nextBlockingSlot.startTime}–
                            {extTarget.nextBlockingSlot.endTime} WIB
                          </strong>
                          , sehingga nanti maksimal perpanjangan hanya{' '}
                          <strong>{formatDurationLabel(extTarget.maxExtendDurationMin)}</strong>{' '}
                          (sampai{' '}
                          <strong className="font-mono">{extTarget.maxExtendEndTime} WIB</strong>).
                        </span>
                      </div>
                    )}
                  </section>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <form
                      onSubmit={handleWalkInExtendSubmit}
                      className="lg:col-span-8 rudis-card p-5 sm:p-6 space-y-6"
                    >
                      {extError && (
                        <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3.5 text-xs text-[#991B1B]">
                          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                          <span>{extError}</span>
                        </div>
                      )}

                      <div className="rounded-xl border border-blue-200/80 bg-[#EDF4FA] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#003264]">
                            SESI WALK-IN TERVERIFIKASI • #{extTarget.bookingCode}
                          </p>
                          <h3 className="text-sm sm:text-base font-bold text-[#003264]">
                            {extTargetRoom?.name || `RUDIS ${extTarget.roomId}`} — Lantai{' '}
                            {extTarget.roomId.split('.')[0]}
                          </h3>
                          <p className="text-xs text-[#003264]/85">
                            Sesi awal:{' '}
                            <strong className="font-mono">
                              {extTarget.startTime}–{extTarget.endTime} WIB
                            </strong>{' '}
                            • Berjalan <strong>{extTarget.elapsedMinutes} menit</strong>
                          </p>
                        </div>
                        <span className="self-start sm:self-center rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#0055A5] ring-1 ring-blue-600/15">
                          Lanjut {extTarget.endTime}–{extNewEndTime}
                        </span>
                      </div>

                      {extTarget.nextBlockingSlot && (
                        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                          <span>
                            Ruangan ini sudah dibooking pada pukul{' '}
                            <strong className="font-mono">
                              {extTarget.nextBlockingSlot.startTime}–
                              {extTarget.nextBlockingSlot.endTime} WIB
                            </strong>
                            , sehingga perpanjangan maksimal hanya{' '}
                            <strong>{formatDurationLabel(extTarget.maxExtendDurationMin)}</strong>{' '}
                            (sampai{' '}
                            <strong className="font-mono">{extTarget.maxExtendEndTime} WIB</strong>).
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <CircularTimePicker
                          label="Jam Mulai Perpanjangan *"
                          value={extTarget.endTime}
                          onChange={() => {}}
                          minTime={extTarget.endTime}
                          maxTime={extTarget.endTime}
                          disabled
                          helperText={`Melanjutkan akhir sesi awal (${extTarget.endTime} WIB).`}
                        />
                        <CircularTimePicker
                          label={`Jam Selesai (Maks. ${extTarget.maxExtendEndTime} WIB) *`}
                          value={extNewEndTime}
                          onChange={(val) => setExtRawEndTime(val)}
                          minTime={extTarget.minExtendEndTime}
                          maxTime={extTarget.maxExtendEndTime}
                          disabled={!workingDay}
                          helperTone="accent"
                          helperText={`Tambahan: ${formatDurationLabel(extDurationMin)}`}
                        />
                      </div>

                      <div className="space-y-4">
                        <h3 className="border-b border-slate-200/70 pb-2 text-sm font-bold text-[#0F172A]">
                          Langkah 2: Data Perwakilan Baru (Wajib NIM Berbeda dari {lookupNim})
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              1. NIM Perwakilan Baru *
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              required
                              value={extRepNim}
                              onChange={(e) => setExtRepNim(e.target.value.replace(/\D/g, ''))}
                              placeholder="NIM berbeda dari sesi awal"
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 font-mono text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              2. Nama Lengkap *
                            </label>
                            <input
                              type="text"
                              required
                              value={extRepName}
                              onChange={(e) => setExtRepName(e.target.value)}
                              placeholder="Sesuai KTM perwakilan baru"
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              3. Program Studi *
                            </label>
                            <select
                              required
                              value={extStudyProgram}
                              onChange={(e) => setExtStudyProgram(e.target.value)}
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm"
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
                              4. Email Aktif *
                            </label>
                            <input
                              type="email"
                              required
                              value={extEmail}
                              onChange={(e) => setExtEmail(e.target.value)}
                              placeholder="nama@email.com"
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              5. Kontak WA Penanggung Jawab Baru *
                            </label>
                            <input
                              type="tel"
                              required
                              value={extPhone}
                              onChange={(e) => setExtPhone(e.target.value)}
                              placeholder="0812xxxxxxxx"
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              7. Jumlah Anggota (Min. 3) *
                            </label>
                            <input
                              type="number"
                              min={3}
                              required
                              value={extMembers}
                              onChange={(e) => setExtMembers(Number(e.target.value))}
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              6. Keperluan Kegiatan *
                            </label>
                            <input
                              type="text"
                              required
                              value={extPurpose}
                              onChange={(e) => setExtPurpose(e.target.value)}
                              placeholder="Contoh: Melanjutkan Diskusi"
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="block text-xs font-semibold text-[#0F172A]">
                              10. Kartu Jaminan Baru *
                            </label>
                            <select
                              required
                              value={extGuaranteeCard}
                              onChange={(e) => setExtGuaranteeCard(e.target.value)}
                              className="w-full rounded-lg border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs sm:text-sm"
                            >
                              {GUARANTEE_CARDS.map((card) => (
                                <option key={card} value={card}>
                                  {card === 'KTM' ? 'KTM (Kartu Tanda Mahasiswa)' : card}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 text-xs text-[#475569]">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={extConsent}
                            onChange={(e) => setExtConsent(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300"
                          />
                          <span>
                            Saya menyetujui penggunaan data identitas perwakilan baru sesuai{' '}
                            <Link href="/privacy" className="font-semibold text-[#0055A5] underline">
                              Kebijakan Privasi RUDIS (UU PDP)
                            </Link>
                            .
                          </span>
                        </label>
                      </div>

                      <div className="flex justify-end border-t border-slate-200/70 pt-4">
                        <button
                          type="submit"
                          disabled={extSubmitting || !canOpenExtForm || !workingDay || !extConsent}
                          className="inline-flex items-center justify-center gap-2 rudis-btn-primary px-6 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                        >
                          {extSubmitting ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Mengajukan Perpanjangan...</span>
                            </>
                          ) : (
                            <>
                              <RefreshCw className="h-4 w-4" />
                              <span>Ajukan Perpanjangan Walk-in (30 Detik)</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>

                    <aside className="lg:col-span-4 rudis-card p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
                        <h3 className="text-base font-bold text-[#0F172A]">Ringkasan Perpanjang</h3>
                        <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[11px] font-semibold text-[#92400E]">
                          Peringatan 30d
                        </span>
                      </div>
                      <dl className="space-y-2.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#475569]">Ruangan</dt>
                          <dd className="font-bold text-[#0F172A]">RUDIS {extTarget.roomId}</dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#475569]">Waktu Tambahan</dt>
                          <dd className="font-mono font-bold text-[#0055A5]">
                            {extTarget.endTime} – {extNewEndTime} WIB
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#475569]">Durasi Tambahan</dt>
                          <dd className="font-semibold text-[#0F172A]">
                            {formatDurationLabel(extDurationMin)}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#475569]">Perwakilan Baru</dt>
                          <dd className="font-mono font-semibold text-[#0F172A]">
                            {extRepNim || '—'}
                          </dd>
                        </div>
                      </dl>
                      <div className="rounded-xl border border-[#D97706]/30 bg-[#FEF3C7] p-3.5 text-xs text-[#92400E] space-y-1">
                        <p className="font-bold flex items-center gap-1.5">
                          <DoorOpen className="h-4 w-4 shrink-0" />
                          <span>Tukar KTM &amp; Cek SIUP di Lt. 9</span>
                        </p>
                        <p className="leading-relaxed">
                          Tunjukkan kode tiket &amp; tukar kartu jaminan perwakilan baru (
                          <strong>{extGuaranteeCard}</strong>) di meja Lt. 9 (batas peringatan 30
                          detik; verifikasi manual oleh petugas).
                        </p>
                      </div>
                    </aside>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </StudentShell>
  );
}

export function WalkInExperience({ initialToken }: { initialToken?: string }) {
  return (
    <Suspense
      fallback={
        <StudentShell breadcrumb="Walk-in Sirkulasi (Tanpa Login)" mobileTitle="Walk-in RUDIS">
          <div className="py-16 text-center text-sm text-[#475569]">Memuat formulir Walk-in...</div>
        </StudentShell>
      }
    >
      <WalkInContent initialToken={initialToken} />
    </Suspense>
  );
}
