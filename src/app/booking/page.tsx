'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { StudentShell } from '@/components/StudentShell';
import { CircularTimePicker } from '@/components/CircularTimePicker';
import {
  getSlotLockTime,
  isSlotTentative,
  LOGIN_CONFIRM_SLA_MINUTES,
} from '@/lib/bookingShift';
import { GUARANTEE_CARDS, STUDY_PROGRAMS } from '@/types/rudis';
import {
  CLOSE_TIME,
  formatDurationLabel,
  isWorkingDay,
  minutesToTime,
  OPEN_TIME,
  timeToMinutes,
} from '@/lib/time';

function BookingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoom = searchParams.get('room') || '';

  const {
    rooms,
    publicSlots,
    myBooking,
    todayDate,
    currentTime,
    currentDay,
    student,
    createBooking,
    isReady,
  } = useRudis();

  const [roomId, setRoomId] = useState(initialRoom);
  const [rawStartTime, setRawStartTime] = useState<string | null>(null);
  const [rawEndTime, setRawEndTime] = useState<string | null>(null);
  const [customName, setCustomName] = useState<string | null>(null);
  const [customStudyProgram, setCustomStudyProgram] = useState<string | null>(null);
  const [customEmail, setCustomEmail] = useState<string | null>(null);
  const [customPhone, setCustomPhone] = useState<string | null>(null);

  const defaultName =
    student?.name && student.name !== `Mahasiswa ${student.nim}` ? student.name : '';
  const name = customName ?? defaultName;
  const studyProgram = customStudyProgram ?? student?.studyProgram ?? '';
  const email = customEmail ?? student?.contactEmail ?? '';
  const phone = customPhone ?? student?.phone ?? '';
  const [memberCount, setMemberCount] = useState(3);
  const [purpose, setPurpose] = useState('');
  const [guaranteeCard, setGuaranteeCard] = useState('KTM');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isReady) {
    return (
      <StudentShell breadcrumb="Form Booking" mobileTitle="Form Booking RUDIS">
        <div className="py-16 text-center text-sm text-[#475569]">Memuat formulir...</div>
      </StudentShell>
    );
  }

  const openMin = timeToMinutes(OPEN_TIME);
  const closeMin = timeToMinutes(CLOSE_TIME);
  const nowMin = timeToMinutes(currentTime);
  const isWithinHours = nowMin >= openMin && nowMin <= closeMin - 5;

  const minStartMin = Math.min(closeMin - 5, Math.max(openMin, nowMin));
  const maxStartMin = closeMin - 5; // 16:55
  const minStartTime = minutesToTime(minStartMin);
  const maxStartTime = minutesToTime(maxStartMin);

  const startMin = Math.max(
    minStartMin,
    Math.min(maxStartMin, rawStartTime ? timeToMinutes(rawStartTime) : minStartMin)
  );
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
  const isTentativeSelection = startMin - nowMin > 30;
  const tentativeLockAt = getSlotLockTime(startTime);

  const handleStartTimeChange = (nextStart: string) => {
    const nextStartMin = timeToMinutes(nextStart);
    const prevDuration = Math.max(5, Math.min(120, endMin - startMin));
    const nextEndMin = Math.min(closeMin, nextStartMin + prevDuration);
    setRawStartTime(nextStart);
    setRawEndTime(minutesToTime(nextEndMin));
  };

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
  const conflictingSlot =
    heldCarryoverSlot ||
    todayRoomSlots.find((s) => {
      const sStart = timeToMinutes(s.startTime);
      const sEnd = timeToMinutes(s.endTime);
      return startMin < sEnd && endMin > sStart;
    });
  const workingDay = isWorkingDay(currentDay);
  const hasActiveSession =
    Boolean(myBooking) &&
    (myBooking?.status === 'waiting_confirmation' ||
      myBooking?.status === 'active' ||
      myBooking?.status === 'waiting_extend');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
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
    });
    setSubmitting(false);
    if (!res.ok || !res.booking) {
      setError(res.message);
      return;
    }
    router.push(`/ticket/${res.booking.bookingCode}`);
  };

  return (
    <StudentShell breadcrumb="Form Booking" mobileTitle="Form Booking RUDIS">
      <div className="space-y-6">
        {/* Title & Mode Toggle */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-[#0F172A]">Formulir Peminjaman RUDIS</h1>
            <p className="text-xs sm:text-sm text-[#475569]">
              Lengkapi 10 data peminjaman ruang diskusi sesuai form perpustakaan (maks. 120 menit).
            </p>
          </div>

          <div className="inline-flex w-full sm:w-auto rounded-lg border border-[#DCE3EC] bg-[#EFF3F8] p-1 self-start md:self-auto">
            <span className="flex-1 sm:flex-initial text-center rounded-md bg-[#0055A5] px-4 sm:px-5 py-2 text-xs font-semibold text-white">
              Booking Baru
            </span>
            <Link
              href="/extend"
              className="flex-1 sm:flex-initial text-center rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition"
            >
              Perpanjang (Extend)
            </Link>
          </div>
        </div>

        {/* Operational Day & Hours Notice */}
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
              Saat ini pukul <strong>{currentTime} WIB</strong> (di luar jam peminjaman). Peminjaman
              RUDIS hanya dapat diajukan pada jam operasional{' '}
              <strong>08:00–17:00 WIB</strong>.
            </span>
          </div>
        )}

        {hasActiveSession && myBooking && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-[#B3CFE9] bg-[#EDF4FA] p-4 text-xs text-[#003264]">
            <div>
              <p className="font-bold">
                Anda masih memiliki sesi aktif/menunggu ({myBooking.bookingCode})
              </p>
              <p className="mt-0.5 text-[#334155]">
                1 NIM hanya dapat meminjam 1 ruangan dalam satu waktu sampai sesi selesai atau
                dibatalkan staff.
              </p>
            </div>
            <Link
              href={`/ticket/${myBooking.bookingCode}`}
              className="rudis-btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 font-semibold self-start sm:self-auto"
            >
              <span>Lihat Tiket Aktif</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {!student ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#D97706]/30 bg-[#FEF3C7] p-4 text-xs text-[#92400E]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Login OTP Mahasiswa Diperlukan</p>
                <p className="mt-0.5">
                  Verifikasi email <code className="font-mono">@student.universitaspertamina.ac.id</code> untuk mengisi NIM otomatis.
                </p>
              </div>
            </div>
            <Link
              href="/login"
              className="rudis-btn-primary inline-flex shrink-0 items-center gap-1.5 px-4 py-2 font-semibold self-start sm:self-auto"
            >
              <span>Login OTP</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#166534]/20 bg-[#DCFCE7] px-4 py-3 text-xs text-[#166534]">
            <span className="flex items-start sm:items-center gap-2 min-w-0">
              <UserCheck className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0" />
              <span className="min-w-0 break-all">
                Terverifikasi: <strong>{student.name}</strong> ({student.email})
              </span>
            </span>
            <Link href="/login" className="shrink-0 font-semibold underline">
              Ganti Akun
            </Link>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-4 text-xs text-[#991B1B]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Pengajuan Ditolak</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* 12-Col Grid (Form 8 cols + Sticky Ringkasan 4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-8 rudis-card p-5 sm:p-6 space-y-6"
          >
            {/* Section 1: Data Penanggung Jawab (Field 1–6) */}
            <div className="space-y-4">
              <h2 className="border-b border-slate-200/70 pb-2 text-sm sm:text-base font-bold text-[#0F172A]">
                1. Data Penanggung Jawab &amp; Kegiatan
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    1. NIM *
                  </label>
                  <input
                    type="text"
                    disabled
                    value={student?.nim || 'Belum login'}
                    className="w-full rounded-lg border border-slate-200/70 bg-[#F1F5F9] px-3.5 py-2.5 font-mono text-sm text-[#475569]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    2. Nama *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setCustomName(e.target.value)}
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
                    onChange={(e) => setCustomStudyProgram(e.target.value)}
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
                    onChange={(e) => setCustomEmail(e.target.value)}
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
                    onChange={(e) => setCustomPhone(e.target.value)}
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

            {/* Section 2: Detail Peminjaman Ruangan (Field 7–10) */}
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
                  8. Jam Peminjaman (Maksimal 120 Menit) *
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <CircularTimePicker
                    label="Jam Mulai (HH:MM) *"
                    value={startTime}
                    onChange={handleStartTimeChange}
                    minTime={minStartTime}
                    maxTime={maxStartTime}
                    disabled={!workingDay || !isWithinHours}
                    helperText={`Mulai ${minStartTime} s.d. ${maxStartTime} WIB (Sekarang: ${currentTime}).`}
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

            {conflictingSlot && (
              <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {heldCarryoverSlot ? (
                    <>
                      <strong>RUDIS {effectiveRoomId}</strong> sementara diblokir karena kunci sesi
                      tanggal <strong className="font-mono">{heldCarryoverSlot.slotDate}</strong>{' '}
                      belum dikembalikan ke Sirkulasi Lt. 9. Silakan pilih ruangan lain.
                    </>
                  ) : (
                    <>
                      Jadwal{' '}
                      <strong className="font-mono">
                        {startTime}–{endTime} WIB
                      </strong>{' '}
                      di <strong>RUDIS {effectiveRoomId}</strong> bentrok dengan slot terisi pukul{' '}
                      <strong className="font-mono">
                        {conflictingSlot.startTime}–{conflictingSlot.endTime} WIB
                      </strong>
                      . Silakan geser jam mulai/selesai atau pilih ruangan lain.
                    </>
                  )}
                </span>
              </div>
            )}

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
                  !student ||
                  !workingDay ||
                  !isWithinHours ||
                  hasActiveSession ||
                  Boolean(conflictingSlot)
                }
                className="inline-flex items-center justify-center gap-2 rudis-btn-primary px-6 py-2.5 text-sm font-semibold disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyimpan Booking...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Buat Kode Booking</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right Column: Live Summary Card */}
          <aside className="lg:col-span-4 rudis-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-3">
              <h2 className="text-base font-bold text-[#0F172A]">Ringkasan Jadwal</h2>
              <span className="rounded-full bg-[#D9E7F4] px-3 py-1 text-[11px] font-semibold text-[#003F7D]">
                Booking Awal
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
                <dt className="text-[#475569]">Waktu</dt>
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
                <dt className="text-[#475569]">Program Studi</dt>
                <dd className="font-semibold text-[#0F172A] text-right">{studyProgram || '—'}</dd>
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
                <dt className="text-[#475569]">Batas Ambil Kunci</dt>
                <dd className="font-semibold text-[#92400E]">
                  {LOGIN_CONFIRM_SLA_MINUTES} Menit (Mulai Sesi)
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#475569]">Status Kunci Slot</dt>
                <dd
                  className={`font-semibold ${
                    isTentativeSelection ? 'text-amber-700' : 'text-[#0055A5]'
                  }`}
                >
                  {isTentativeSelection
                    ? `Tentatif (Kunci ${tentativeLockAt})`
                    : 'Terkunci Langsung'}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg bg-[#EDF4FA] border border-[#B3CFE9]/70 p-3.5 text-xs text-[#003264] space-y-1.5">
              <p className="flex items-center gap-1.5 font-bold">
                <Info className="h-4 w-4 shrink-0 text-[#0055A5]" />
                <span>Syarat &amp; Aturan H-30 Menit</span>
              </p>
              <p className="leading-relaxed">
                1. Isi Data Mahasiswa seluruh anggota di PC perpustakaan &amp; tukar kartu jaminan
                ({guaranteeCard || 'KTM'}) maksimal{' '}
                <strong>{LOGIN_CONFIRM_SLA_MINUTES} menit</strong> sejak sesi dimulai.
              </p>
              <p className="leading-relaxed">
                2. Booking terkunci otomatis <strong>30 menit sebelum jam mulai</strong>. Sebelum
                terkunci, pemakaian langsung (Walk-in) di Lt. 9 dapat menggeser jadwal Anda ke jam
                berikutnya.
              </p>
            </div>

            {/* Jadwal Terisi Hari Ini pada Ruangan Terpilih */}
            <div className="border-t border-slate-200/70 pt-3.5 space-y-2 text-xs">
              <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <Clock className="h-3.5 w-3.5 text-[#0055A5]" />
                <span>Slot Terisi Hari Ini ({selectedRoom?.name || 'Ruangan'})</span>
              </p>
              {todayRoomSlots.length === 0 ? (
                heldCarryoverSlot ? (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-800">
                    Kunci dari tanggal {heldCarryoverSlot.slotDate} belum kembali ke Lt. 9.
                  </p>
                ) : (
                  <p className="rounded-lg bg-emerald-50/80 px-3 py-2 text-[11px] text-emerald-700">
                    Belum ada jadwal yang terisi hari ini.
                  </p>
                )
              ) : (
                <div className="space-y-1.5">
                  {todayRoomSlots.map((slot) => {
                    const isClashing =
                      startMin < timeToMinutes(slot.endTime) &&
                      endMin > timeToMinutes(slot.startTime);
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
                        className={`flex items-center justify-between rounded-lg px-3 py-1.5 font-mono text-[11px] ${
                          isClashing
                            ? 'border border-[#DC2626]/30 bg-[#FEE2E2] text-[#991B1B]'
                            : tentative
                            ? 'border border-dashed border-amber-300 bg-amber-50/70 text-amber-950'
                            : 'bg-[#EFF3F8] text-[#111827]'
                        }`}
                      >
                        <span className="font-semibold">
                          {slot.startTime}–{slot.endTime} WIB
                        </span>
                        <span className="font-sans">
                          {isClashing
                            ? 'Bentrok'
                            : slot.bookingStatus === 'active'
                            ? 'Dipakai'
                            : slot.bookingStatus === 'waiting_extend'
                            ? 'Extend'
                            : tentative
                            ? 'Tentatif'
                            : 'Terkunci'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </StudentShell>
  );
}

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <StudentShell breadcrumb="Form Booking" mobileTitle="Form Booking RUDIS">
          <div className="py-16 text-center text-sm text-[#475569]">Memuat formulir...</div>
        </StudentShell>
      }
    >
      <BookingContent />
    </Suspense>
  );
}
