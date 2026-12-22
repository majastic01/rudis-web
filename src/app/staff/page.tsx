'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  DoorOpen,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Loader2,
  LogOut,
  Maximize2,
  Menu,
  MessageCircle,
  Monitor,
  QrCode,
  Search,
  Settings2,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useRudis, RoomUpdateInput } from '@/context/RudisContext';
import { BrandDivider } from '@/components/StudentShell';
import { getQueueDisplayState } from '@/lib/bookingShift';
import { evaluateRoomAvailability } from '@/lib/roomAvailability';
import {
  formatOverstayLabel,
  formatShortDateId,
  getBookingClockMetrics,
  isWorkingDay,
  timeToMinutes,
} from '@/lib/time';
import { AcStatus, Room, RoomStatus } from '@/types/rudis';

type StaffTab = 'queue' | 'active' | 'qr' | 'rooms' | 'history';

const ALL_FACILITIES = ['Whiteboard', 'Spidol', 'TV / HDMI', 'Lampu Normal'];

function buildWhatsAppReminderUrl(rawPhone: string, message: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('8')
    ? `62${digits}`
    : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export default function StaffDashboardPage() {
  const router = useRouter();
  const {
    rooms,
    publicSlots,
    staffBookings,
    todayDate,
    currentTime,
    currentDay,
    staff,
    staffLoaded,
    refreshStaffSession,
    logoutStaff,
    refreshStaffBookings,
    confirmKeyHandover,
    confirmExtendHandover,
    completeBooking,
    cancelBooking,
    updateRoomDetails,
    isReady,
  } = useRudis();

  const [tab, setTab] = useState<StaffTab>('queue');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [historyDateOverride, setHistoryDateOverride] = useState<string | null>(null);
  const historyDate = historyDateOverride ?? todayDate;
  const [historyPage, setHistoryPage] = useState(1);
  const HISTORY_PAGE_SIZE = 8;

  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savingRoom, setSavingRoom] = useState(false);

  // QR Code Harian Walk-in, QR Halaman Umum, & Link Monitor TV (berganti otomatis tiap 00:00 WIB)
  const [qrState, setQrState] = useState<{
    url: string;
    dataUrl: string;
    tvUrl: string;
    publicUrl: string;
    publicQrDataUrl: string;
    date: string;
    weekday: string;
    loading: boolean;
    error: string;
  }>({
    url: '',
    dataUrl: '',
    tvUrl: '',
    publicUrl: '',
    publicQrDataUrl: '',
    date: '',
    weekday: '',
    loading: true,
    error: '',
  });
  const [qrFullscreen, setQrFullscreen] = useState(false);
  const [copiedQrUrl, setCopiedQrUrl] = useState(false);
  const [copiedTvUrl, setCopiedTvUrl] = useState(false);
  const [tickMs, setTickMs] = useState(() => Date.now());

  useEffect(() => {
    if (!staffLoaded) {
      void refreshStaffSession();
    }
  }, [staffLoaded, refreshStaffSession]);

  useEffect(() => {
    if (!staff) return;
    void refreshStaffBookings(historyDate);
  }, [staff, historyDate, refreshStaffBookings]);

  useEffect(() => {
    const id = setInterval(() => setTickMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!staff || typeof window === 'undefined') return;
    let active = true;
    const loadDailyQr = async () => {
      try {
        const res = await fetch('/api/staff/walkin-qr', { cache: 'no-store' });
        const data = (await res.json()) as {
          ok?: boolean;
          path?: string;
          tvPath?: string;
          publicPath?: string;
          date?: string;
          weekday?: string;
          message?: string;
        };
        if (!res.ok || !data.ok || !data.path) {
          if (active) {
            setQrState((prev) => ({
              ...prev,
              loading: false,
              error: data.message || 'Gagal memuat QR Code harian.',
            }));
          }
          return;
        }

        const fullWalkinUrl = `${window.location.origin}${data.path}`;
        const fullTvUrl = data.tvPath ? `${window.location.origin}${data.tvPath}` : '';
        const fullPublicUrl = `${window.location.origin}${data.publicPath || '/'}`;

        const [dataUrl, publicQrDataUrl] = await Promise.all([
          QRCode.toDataURL(fullWalkinUrl, {
            width: 520,
            margin: 2,
            color: { dark: '#0F172A', light: '#FFFFFF' },
          }),
          QRCode.toDataURL(fullPublicUrl, {
            width: 480,
            margin: 2,
            color: { dark: '#003264', light: '#FFFFFF' },
          }),
        ]);

        if (active) {
          setQrState({
            url: fullWalkinUrl,
            dataUrl,
            tvUrl: fullTvUrl,
            publicUrl: fullPublicUrl,
            publicQrDataUrl,
            date: data.date || todayDate,
            weekday: data.weekday || '',
            loading: false,
            error: '',
          });
        }
      } catch {
        if (active) {
          setQrState((prev) => ({
            ...prev,
            loading: false,
            error: 'Gagal menghasilkan QR Code Walk-in & Monitor TV hari ini.',
          }));
        }
      }
    };

    void loadDailyQr();
    return () => {
      active = false;
    };
  }, [staff, todayDate]);

  // Double-check verifikasi di Antrean Konfirmasi
  const [checks, setChecks] = useState<
    Record<string, { dataMahasiswa: boolean; ktmReceived: boolean }>
  >({});

  // Edit Kondisi Ruangan sub-view
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [draft, setDraft] = useState<RoomUpdateInput>({
    status: 'active',
    furnitureType: '',
    acStatus: 'normal',
    facilities: [],
    conditionNote: '',
  });

  if (!isReady || !staffLoaded) {
    return (
      <div className="min-h-screen bg-[#EFF3F8] px-4 py-16 text-center text-sm text-[#475569]">
        Memuat Portal Staff RUDIS...
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="min-h-screen bg-[#EFF3F8] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-lg space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#D9E7F4] text-[#0055A5]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#0F172A]">Akses Portal Staff Perpus</h1>
            <p className="text-xs text-[#475569]">
              Silakan login menggunakan akun petugas perpustakaan untuk mengelola antrean kunci
              dan ruangan RUDIS.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              href="/staff/login"
              className="w-full rudis-btn-primary py-2.5 text-sm font-semibold"
            >
              Ke Halaman Login Staff
            </Link>
            <Link
              href="/"
              className="w-full rounded-lg border border-slate-200/90 bg-[#EFF3F8] py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              Kembali ke Jadwal Publik
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const matches = (txt: string) => txt.toLowerCase().includes(q);

  const queueBookings = staffBookings.filter(
    (b) =>
      (b.status === 'waiting_confirmation' || b.status === 'waiting_extend') &&
      (!q ||
        matches(b.bookingCode) ||
        matches(b.representativeNim) ||
        matches(b.representativeName) ||
        matches(b.pendingExtendNim || '') ||
        matches(b.pendingExtendName || '') ||
        matches(b.roomId))
  );

  const activeBookings = staffBookings
    .filter(
      (b) =>
        b.status === 'active' &&
        (!q ||
          matches(b.bookingCode) ||
          matches(b.representativeNim) ||
          matches(b.representativeName) ||
          matches(b.extendedByNim || '') ||
          matches(b.extendedByName || '') ||
          matches(b.ktmHeldByNim) ||
          matches(b.ktmHeldByName) ||
          matches(b.roomId))
    )
    .sort((a, b) => {
      const aMetrics = getBookingClockMetrics(
        a.date,
        a.startTime,
        a.endTime,
        todayDate,
        currentTime
      );
      const bMetrics = getBookingClockMetrics(
        b.date,
        b.startTime,
        b.endTime,
        todayDate,
        currentTime
      );
      if (aMetrics.overstayMin !== bMetrics.overstayMin) {
        return bMetrics.overstayMin - aMetrics.overstayMin;
      }
      return aMetrics.remainingMin - bMetrics.remainingMin;
    });

  const overdueCount = queueBookings.filter(
    (b) => getQueueDisplayState(b, todayDate, currentTime, tickMs).isOverdue
  ).length;

  // Hitung ruangan tersedia sekarang menggunakan evaluator jadwal bersama (konsisten dgn tabel publik & kunci kemarin)
  const workingDay = isWorkingDay(currentDay);
  const availableNowCount = rooms.filter((r) => {
    const avail = evaluateRoomAvailability(r, publicSlots, workingDay, currentTime, todayDate);
    return !avail.isFull && avail.isImmediate;
  }).length;

  const filteredRooms = rooms.filter(
    (r) =>
      !q ||
      matches(r.id) ||
      matches(r.name) ||
      matches(r.furnitureType) ||
      matches(r.conditionNote)
  );

  const historyBookings = staffBookings.filter((b) => {
    if (b.date !== historyDate) return false;
    if (!q) return true;
    return (
      matches(b.bookingCode) ||
      matches(b.representativeNim) ||
      matches(b.representativeName) ||
      matches(b.studyProgram) ||
      matches(b.representativeEmail) ||
      matches(b.extendedByEmail || '') ||
      matches(b.phone) ||
      matches(b.extendedByPhone || '') ||
      matches(b.purpose) ||
      matches(b.roomId) ||
      matches(b.startTime)
    );
  });

  const totalHistoryPages = Math.max(1, Math.ceil(historyBookings.length / HISTORY_PAGE_SIZE));
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
  const paginatedHistory = historyBookings.slice(
    (safeHistoryPage - 1) * HISTORY_PAGE_SIZE,
    safeHistoryPage * HISTORY_PAGE_SIZE
  );

  const toggleCheck = (id: string, field: 'dataMahasiswa' | 'ktmReceived') => {
    setChecks((prev) => ({
      ...prev,
      [id]: {
        dataMahasiswa: prev[id]?.dataMahasiswa ?? false,
        ktmReceived: prev[id]?.ktmReceived ?? false,
        [field]: !(prev[id]?.[field] ?? false),
      },
    }));
  };

  const handleHandover = async (bookingId: string, isExtend: boolean) => {
    if (busyBookingId) return;
    setBusyBookingId(bookingId);
    setActionFeedback(null);
    const res = isExtend
      ? await confirmExtendHandover(bookingId)
      : await confirmKeyHandover(bookingId);
    setBusyBookingId(null);

    if (!res.ok) {
      setActionFeedback({ ok: false, msg: res.message });
      return;
    }
    const sheetNote = res.sheetSynced
      ? ' Tersinkron ke Google Sheets.'
      : res.sheetWarning
      ? ` (Catatan Google Sheets: ${res.sheetWarning})`
      : '';
    setActionFeedback({ ok: true, msg: `${res.message}${sheetNote}` });
  };

  const handleComplete = async (bookingId: string) => {
    if (busyBookingId) return;
    setBusyBookingId(bookingId);
    setActionFeedback(null);
    const res = await completeBooking(bookingId);
    setBusyBookingId(null);
    setActionFeedback({ ok: res.ok, msg: res.message });
  };

  const handleCancel = async (bookingId: string) => {
    if (busyBookingId) return;
    setBusyBookingId(bookingId);
    setActionFeedback(null);
    const res = await cancelBooking(bookingId);
    setBusyBookingId(null);
    setActionFeedback({ ok: res.ok, msg: res.message });
  };

  const startEditingRoom = (r: Room) => {
    setEditingRoom(r);
    setDraft({
      status: r.status,
      furnitureType: r.furnitureType,
      acStatus: r.acStatus,
      facilities: [...r.facilities],
      conditionNote: r.conditionNote,
    });
  };

  const toggleDraftFacility = (fac: string) => {
    setDraft((prev) => ({
      ...prev,
      facilities: prev.facilities.includes(fac)
        ? prev.facilities.filter((f) => f !== fac)
        : [...prev.facilities, fac],
    }));
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom || savingRoom) return;
    setSavingRoom(true);
    const res = await updateRoomDetails(editingRoom.id, draft);
    setSavingRoom(false);
    setActionFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) {
      setEditingRoom(null);
    }
  };

  const handleCopyWalkinUrl = async () => {
    if (!qrState.url || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(qrState.url);
      setCopiedQrUrl(true);
      setTimeout(() => setCopiedQrUrl(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyTvUrl = async () => {
    if (!qrState.tvUrl || typeof navigator === 'undefined') return;
    try {
      await navigator.clipboard.writeText(qrState.tvUrl);
      setCopiedTvUrl(true);
      setTimeout(() => setCopiedTvUrl(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const navItems: {
    id: StaffTab;
    label: string;
    badge?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'queue',
      label: 'Antrean Konfirmasi',
      badge: queueBookings.length,
      icon: <ClipboardList className="h-4 w-4" />,
    },
    {
      id: 'active',
      label: 'Sedang Dipakai',
      badge: activeBookings.length,
      icon: <KeyRound className="h-4 w-4" />,
    },
    {
      id: 'qr',
      label: 'QR & Layar TV',
      icon: <QrCode className="h-4 w-4" />,
    },
    {
      id: 'rooms',
      label: 'Kondisi 12 Ruangan',
      icon: <Settings2 className="h-4 w-4" />,
    },
    {
      id: 'history',
      label: 'Riwayat Peminjaman',
      icon: <History className="h-4 w-4" />,
    },
  ];

  const renderSidebar = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-white p-4">
      <div className="space-y-5">
        {/* Brand */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/staff"
            onClick={() => {
              setEditingRoom(null);
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-3"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0055A5] text-white">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold leading-5 text-[#111827]">RUDIS</p>
              <p className="text-[11px] font-medium text-[#475569]">Portal Staff • Lt. 9</p>
            </div>
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="rounded-lg bg-[#F1F5F9] p-2 text-[#475569]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <BrandDivider />

        {/* Menu Portal Staff */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setEditingRoom(null);
                  setMobileMenuOpen(false);
                }}
                className={`relative flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EDF4FA] text-[#004B93] font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#0055A5]" />
                )}
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                      active
                        ? 'bg-[#0055A5] text-white'
                        : 'bg-[#F1F5F9] text-[#475569]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Staff Profile & Footer Links */}
      <div className="border-t border-slate-200/70 pt-4 space-y-2">
        <div className="rounded-xl bg-[#EFF3F8] border border-slate-200/70 p-3">
          <p className="text-xs font-bold text-[#0F172A]">{staff.name}</p>
          <p className="text-[11px] text-[#475569]">{staff.role}</p>
        </div>

        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#475569] hover:bg-[#EFF3F8]"
        >
          <ExternalLink className="h-4 w-4" />
          <span>Lihat Jadwal Publik</span>
        </Link>

        <button
          type="button"
          onClick={async () => {
            await logoutStaff();
            router.push('/staff/login');
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] transition cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar Portal Staff</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F5F7FA] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200/70 bg-white sticky top-0 h-screen overflow-y-auto">
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="rudis-animate-fade fixed inset-0 bg-[#0F172A]/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="rudis-animate-slide-left relative z-10 w-64 max-w-[85vw] h-full border-r border-slate-200/70 bg-white shadow-2xl overflow-y-auto">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Search + Status Pills + Walk-in CTA) */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
          <div className="h-[3px] w-full rudis-accent-bar" />
          <div className="px-4 lg:px-8 py-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-[#0F172A] cursor-pointer"
                aria-label="Buka menu staff"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kode booking, NIM, nama, atau ruangan..."
                  className="w-full rounded-lg border border-slate-200/90 bg-[#F5F7FA] pl-9 pr-3 py-2 text-xs text-[#0F172A] placeholder-[#64748B] focus:border-[#0055A5] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {overdueCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-3 py-1 text-[11px] font-bold text-[#B91C1C]">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
                  </span>
                  {overdueCount} Lewat Batas
                </span>
              )}
              <span className="rounded-full bg-[#EDF4FA] px-3 py-1 text-[11px] font-semibold text-[#003264]">
                {availableNowCount} Ruangan Tersedia
              </span>
              <button
                type="button"
                onClick={() => {
                  setTab('qr');
                  setEditingRoom(null);
                }}
                className="inline-flex items-center gap-1.5 rudis-btn-primary px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>QR Walk-in</span>
              </button>
            </div>
          </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 lg:p-8">
          <div
            key={`${tab}-${editingRoom?.id || 'list'}`}
            className="rudis-animate-fade-up mx-auto max-w-6xl space-y-6"
          >
            {actionFeedback && (
              <div
                className={`flex items-start sm:items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                  actionFeedback.ok
                    ? 'border-[#166534]/25 bg-[#DCFCE7] text-[#166534]'
                    : 'border-[#DC2626]/30 bg-[#FEE2E2] text-[#991B1B]'
                }`}
              >
                <span className="min-w-0 flex-1 break-words">{actionFeedback.msg}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  className="shrink-0 rounded p-0.5 hover:bg-black/5 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            {/* TAB 1: ANTREAN KONFIRMASI */}
            {tab === 'queue' && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div>
                    <h1 className="text-xl font-bold text-[#0F172A]">
                      Antrean Konfirmasi Kunci &amp; Perpanjangan
                    </h1>
                    <p className="text-xs text-[#475569]">
                      Verifikasi pengisian Data Mahasiswa di PC perpus dan penukaran KTM sebelum
                      menyerahkan kunci.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#0055A5]">
                    Waktu: {currentTime} WIB
                  </span>
                </div>

                {queueBookings.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-white p-10 text-center text-sm text-[#475569]">
                    Tidak ada antrean konfirmasi kunci atau perpanjangan saat ini.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {queueBookings.map((b) => {
                      const isExtend = b.status === 'waiting_extend';
                      const isFromPastDay = b.date < todayDate;
                      const queueDisplay = getQueueDisplayState(b, todayDate, currentTime, tickMs);
                      const sla = queueDisplay.slaMinutes;
                      const wasShifted =
                        (b.shiftCount ?? 0) > 0 &&
                        Boolean(b.originalStartTime && b.originalEndTime);
                      const c = checks[b.id] || {
                        dataMahasiswa: false,
                        ktmReceived: false,
                      };
                      const readyToConfirm = c.dataMahasiswa && c.ktmReceived;

                      return (
                        <article
                          key={b.id}
                          className={`rudis-card p-5 space-y-4 border-l-4 ${
                            queueDisplay.isOverdue
                              ? 'border-l-rose-500 ring-1 ring-rose-500/20'
                              : isExtend
                              ? 'border-l-blue-600'
                              : queueDisplay.isTentative
                              ? 'border-l-amber-300'
                              : 'border-l-amber-500'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
                              <div className="flex h-11 w-14 sm:w-16 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FA] font-mono text-xs font-bold text-[#003264]">
                                {b.roomId}
                              </div>
                              <div className="min-w-0 flex-1 space-y-1 break-words">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-[#0055A5]">
                                    #{b.bookingCode}
                                  </span>
                                  {isFromPastDay && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-900 ring-1 ring-inset ring-rose-600/20">
                                      Antrean Kemarin • {formatShortDateId(b.date)}
                                    </span>
                                  )}
                                  {b.isWalkIn && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900 ring-1 ring-inset ring-amber-600/20">
                                      {isExtend
                                        ? 'Perpanjang Walk-in QR (30d • Cek KTM & SIUP)'
                                        : 'Walk-in QR (30d • Cek KTM & SIUP)'}
                                    </span>
                                  )}
                                  {wasShifted && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-900 ring-1 ring-inset ring-sky-600/20">
                                      Digeser ({b.originalStartTime}–{b.originalEndTime})
                                    </span>
                                  )}
                                  <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                                    {isExtend
                                      ? `${b.pendingExtendName} (Perpanjangan)`
                                      : b.representativeName}
                                  </h2>
                                  <span className="text-xs text-[#475569]">
                                    NIM {isExtend ? b.pendingExtendNim : b.representativeNim} (
                                    {isExtend ? b.pendingExtendStudyProgram : b.studyProgram}) •{' '}
                                    {isExtend ? b.pendingExtendMemberCount : b.memberCount} Anggota
                                  </span>
                                </div>
                                <p className="text-xs text-[#475569]">
                                  <strong>RUDIS {b.roomId}</strong> •{' '}
                                  <span className="font-mono font-semibold text-[#0F172A]">
                                    {b.startTime} – {b.pendingExtendEndTime || b.endTime} WIB
                                  </span>{' '}
                                  • {isExtend ? b.pendingExtendPurpose || b.purpose : b.purpose} •
                                  Jaminan:{' '}
                                  <strong>
                                    {isExtend
                                      ? b.pendingExtendGuaranteeCard || b.guaranteeCard
                                      : b.guaranteeCard}
                                  </strong>{' '}
                                  • WA:{' '}
                                  <span className="font-mono font-semibold text-[#0F172A]">
                                    {isExtend ? b.pendingExtendPhone || b.phone : b.phone}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-[11px] font-bold ${
                                queueDisplay.isOverdue
                                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                  : queueDisplay.stage === 'tentative'
                                  ? 'border border-dashed border-amber-400 bg-amber-50 text-amber-900'
                                  : queueDisplay.stage === 'locked_prestart'
                                  ? 'bg-[#EDF4FA] text-[#003264]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {queueDisplay.isOverdue && <AlertTriangle className="h-3.5 w-3.5" />}
                              <span>{queueDisplay.badgeLabel}</span>
                            </span>
                          </div>

                          {/* 2 Checklist Boxes */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl bg-[#EFF3F8] p-3.5 border border-slate-200/70">
                            <label className="flex items-center gap-2.5 text-xs text-[#0F172A] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={c.dataMahasiswa}
                                onChange={() => toggleCheck(b.id, 'dataMahasiswa')}
                                className="h-4 w-4 rounded border-slate-200/90 text-[#0055A5]"
                              />
                              <span>
                                {isExtend
                                  ? 'Data perwakilan baru tercatat di SIUP'
                                  : 'Data Mahasiswa seluruh anggota sudah diisi di SIUP'}
                              </span>
                            </label>
                            <label className="flex items-center gap-2.5 text-xs text-[#0F172A] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={c.ktmReceived}
                                onChange={() => toggleCheck(b.id, 'ktmReceived')}
                                className="h-4 w-4 rounded border-slate-200/90 text-[#0055A5]"
                              />
                              <span>
                                {isExtend
                                  ? `Kartu Jaminan awal (${b.ktmHeldByName}) ditukar dengan ${
                                      b.pendingExtendGuaranteeCard || 'KTM'
                                    } ${b.pendingExtendName}`
                                  : `Kartu Jaminan (${b.guaranteeCard}) asli penanggung jawab sudah diterima`}
                              </span>
                            </label>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                            <p className="text-[11px] text-[#475569]">
                              {queueDisplay.isOverdue
                                ? `Melewati batas peringatan ${
                                    sla === 0.5 ? '30 detik' : `${sla} menit`
                                  }. Staff berhak menghanguskan secara manual jika tidak hadir.`
                                : queueDisplay.stage === 'tentative'
                                ? `Booking Tentatif (dapat tergeser Walk-in sebelum pukul ${queueDisplay.lockTime} WIB). Centang kedua verifikasi jika peminjam sudah hadir.`
                                : queueDisplay.stage === 'locked_prestart'
                                ? `Jadwal terkunci (H-30m). Batas konfirmasi 5 menit berakhir pukul ${queueDisplay.deadlineTimeHhMm} WIB.`
                                : b.isWalkIn
                                ? 'Walk-in QR (batas peringatan 30 detik). Cocokkan fisik KTM & SIUP sebelum menyetujui.'
                                : isExtend
                                ? 'Pastikan penukaran KTM selesai maksimal 5 menit.'
                                : 'Konfirmasi pengambilan kunci (batas 5 menit). Centang kedua verifikasi sebelum menyerahkan kunci.'}
                            </p>

                            <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full sm:w-auto">
                              <button
                                type="button"
                                disabled={busyBookingId === b.id}
                                onClick={() => void handleCancel(b.id)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#B91C1C]/30 bg-[#FEE2E2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#fbd7d1] disabled:opacity-50 transition cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{isExtend ? 'Tolak / Hanguskan' : 'Hanguskan (No-Show)'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={!readyToConfirm || busyBookingId === b.id}
                                onClick={() => void handleHandover(b.id, isExtend)}
                                className="inline-flex items-center justify-center gap-1.5 rudis-btn-primary px-4 py-2 text-xs font-semibold disabled:bg-[#CBD5E1] disabled:text-[#64748B] disabled:cursor-not-allowed transition cursor-pointer"
                              >
                                {busyBookingId === b.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <KeyRound className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {busyBookingId === b.id
                                    ? 'Memproses...'
                                    : isExtend
                                    ? 'Konfirmasi Perpanjangan'
                                    : 'Serahkan Kunci'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 2: SEDANG DIPAKAI */}
            {tab === 'active' && (
              <section className="space-y-4">
                <div>
                  <h1 className="text-xl font-bold text-[#0F172A]">
                    Ruangan Sedang Dipakai ({activeBookings.length})
                  </h1>
                  <p className="text-xs text-[#475569]">
                    Klik Selesai / Kembalikan Kunci saat kunci diterima kembali dan Kartu Jaminan
                    diserahkan ke mahasiswa (NIM otomatis reset).
                  </p>
                </div>

                {activeBookings.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 bg-white p-10 text-center text-sm text-[#475569]">
                    Tidak ada ruangan yang sedang dipakai saat ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeBookings.map((b) => {
                      const metrics = getBookingClockMetrics(
                        b.date,
                        b.startTime,
                        b.endTime,
                        todayDate,
                        currentTime
                      );
                      const endMin = timeToMinutes(b.endTime);
                      const remMin = metrics.remainingMin;
                      const overstayMin = metrics.overstayMin;
                      const isOverstay = metrics.isOverstay;
                      const elapsedMin = metrics.elapsedMin;

                      const activeRepName = b.extendedByName || b.representativeName;
                      const activeRepPhone = b.extendedByPhone || b.phone;

                      const nextBooked = staffBookings
                        .filter(
                          (other) =>
                            other.id !== b.id &&
                            other.date === todayDate &&
                            other.roomId === b.roomId &&
                            other.status !== 'cancelled' &&
                            other.status !== 'completed' &&
                            timeToMinutes(other.startTime) >= (metrics.isFromPastDay ? 0 : endMin)
                        )
                        .sort((x, y) => timeToMinutes(x.startTime) - timeToMinutes(y.startTime))[0];

                      const initialDurationMin = endMin - timeToMinutes(b.startTime);
                      const canExtendElapsed =
                        !metrics.isFromPastDay &&
                        (initialDurationMin <= 60 ? elapsedMin >= 50 : elapsedMin > 60);
                      const isBlockedByNext = Boolean(
                        nextBooked &&
                          (metrics.isFromPastDay || timeToMinutes(nextBooked.startTime) - endMin < 5)
                      );

                      const overstayText = formatOverstayLabel(overstayMin);
                      const dateInfoText = metrics.isFromPastDay ? ` tanggal ${b.date}` : '';

                      const waMessage = nextBooked
                        ? `Halo ${activeRepName}, waktu peminjaman RUDIS ${b.roomId}${dateInfoText} telah berakhir pukul ${b.endTime} WIB (lewat ${overstayText}). Mohon segera mengakhiri pemakaian dan mengembalikan kunci ke Sirkulasi Lt. 9 karena ruangan akan digunakan kelompok berikutnya pukul ${nextBooked.startTime} WIB. Terima kasih.`
                        : `Halo ${activeRepName}, waktu peminjaman RUDIS ${b.roomId}${dateInfoText} telah berakhir pukul ${b.endTime} WIB (lewat ${overstayText}). Mohon segera mengembalikan kunci dan mengambil kartu jaminan (${b.guaranteeCard}) Anda di Sirkulasi Lt. 9. Terima kasih.`;

                      const waUrl = buildWhatsAppReminderUrl(activeRepPhone, waMessage);

                      return (
                        <article
                          key={b.id}
                          className={`rudis-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                            isOverstay ? 'border-l-4 border-l-rose-500 ring-1 ring-rose-500/20' : ''
                          }`}
                        >
                          <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
                            <div
                              className={`flex h-11 w-16 sm:w-20 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] sm:text-xs font-bold ${
                                isOverstay
                                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                  : 'bg-[#EDF4FA] text-[#003264]'
                              }`}
                            >
                              RUDIS {b.roomId}
                            </div>
                            <div className="min-w-0 flex-1 space-y-1 break-words">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                                  {activeRepName}
                                </h2>
                                {metrics.isFromPastDay && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-900 ring-1 ring-inset ring-rose-600/25">
                                    Dari Kemarin • {formatShortDateId(b.date)}
                                  </span>
                                )}
                                <span className="font-mono text-xs text-[#475569]">
                                  #{b.bookingCode} • NIM {b.extendedByNim || b.representativeNim} •{' '}
                                  {b.memberCount} Anggota
                                </span>
                              </div>
                              <p className="text-xs text-[#475569]">
                                {metrics.isFromPastDay ? `Tanggal ${b.date} • ` : ''}Jadwal:{' '}
                                <strong className="text-[#0F172A]">
                                  {b.startTime} – {b.endTime} WIB
                                </strong>{' '}
                                • Jaminan ({b.guaranteeCard}):{' '}
                                <strong className="text-[#0055A5]">
                                  {b.ktmHeldByNim} ({b.ktmHeldByName})
                                </strong>
                              </p>
                              <p className="text-[11px] text-[#64748B]">
                                {isOverstay ? (
                                  <span className="font-semibold text-[#B91C1C]">
                                    WA: {activeRepPhone}
                                    {metrics.isFromPastDay
                                      ? ` • Kunci sejak ${formatShortDateId(
                                          b.date
                                        )} belum kembali (ruangan terkunci)`
                                      : nextBooked
                                      ? ` • Pemesan berikutnya pukul ${nextBooked.startTime} WIB sudah menunggu`
                                      : ' • Belum mengembalikan kunci ke Lt. 9'}
                                  </span>
                                ) : b.extendCount > 0 ? (
                                  'Sudah diperpanjang 1x'
                                ) : isBlockedByNext && nextBooked ? (
                                  <span className="font-semibold text-amber-700">
                                    Sudah dibooking berikutnya ({nextBooked.startTime}–{nextBooked.endTime} WIB) • Tidak bisa extend
                                  </span>
                                ) : canExtendElapsed ? (
                                  `Berjalan ${elapsedMin}m (> 1 jam • Layak perpanjang)`
                                ) : (
                                  `Berjalan ${elapsedMin}m`
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                            <span
                              className={`rounded-full px-3 py-1 text-center font-mono text-xs font-bold ${
                                isOverstay
                                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                  : 'bg-[#DCFCE7] text-[#166534]'
                              }`}
                            >
                              {isOverstay
                                ? `Lewat ${overstayText}`
                                : `${Math.floor(remMin / 60)}j ${remMin % 60}m tersisa`}
                            </span>
                            {isOverstay && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
                              >
                                <MessageCircle className="h-4 w-4" />
                                <span>Hubungi via WA</span>
                              </a>
                            )}
                            <button
                              type="button"
                              disabled={busyBookingId === b.id}
                              onClick={() => void handleComplete(b.id)}
                              className="rudis-btn-primary inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {busyBookingId === b.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-4 w-4" />
                              )}
                              <span>
                                {busyBookingId === b.id
                                  ? 'Menyelesaikan...'
                                  : 'Selesai / Kembalikan Kunci'}
                              </span>
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 3: QR WALK-IN, MONITOR TV, & QR HALAMAN UMUM */}
            {tab === 'qr' && (
              <section className="max-w-4xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h1 className="text-xl font-bold text-[#0F172A]">
                      QR Code &amp; Layar Monitor TV Perpustakaan (Lt. 9)
                    </h1>
                    <p className="text-xs text-[#475569]">
                      Kelola QR Walk-in Harian (reset otomatis <strong>00:00 WIB</strong>), tautan
                      tersembunyi <strong>Dashboard Monitor TV</strong>, dan QR Halaman Umum.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EDF4FA] px-3 py-1 text-xs font-semibold text-[#003264] self-start">
                    Berlaku: {qrState.weekday ? `${qrState.weekday}, ` : ''}
                    {qrState.date || todayDate}
                  </span>
                </div>

                {qrState.error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
                    {qrState.error}
                  </div>
                )}

                {/* CARD 1: DASHBOARD MONITOR TV PERPUSTAKAAN (LINK DISAMARKAN) */}
                <div className="rudis-card p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0055A5] text-white">
                      <Monitor className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-800">
                        Tautan Disamarkan • Khusus Monitor TV Perpus
                      </span>
                      <h2 className="text-base font-bold text-[#0F172A]">
                        Dashboard Monitor TV (Tabel 12 Ruangan + QR Walk-in Harian)
                      </h2>
                      <p className="text-xs text-[#475569] leading-relaxed max-w-xl">
                        Layar penuh 16:9 bersih tanpa sidebar/menu untuk dipajang di monitor TV
                        perpustakaan. Jadwal terupdate real-time &amp; QR Walk-in otomatis berganti
                        tiap pukul 00:00 WIB tanpa perlu login staff di TV.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    {qrState.tvUrl && (
                      <a
                        href={qrState.tvUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rudis-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Buka Layar TV</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyTvUrl()}
                      disabled={!qrState.tvUrl}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
                    >
                      {copiedTvUrl ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedTvUrl ? 'Link TV Disalin' : 'Salin Link TV'}</span>
                    </button>
                  </div>
                </div>

                {/* CARD 2: QR WALK-IN HARIAN (00:00 WIB) */}
                <div className="rudis-card p-4 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-5">
                    {qrState.dataUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={qrState.dataUrl}
                        alt="QR Code Harian Walk-in RUDIS"
                        className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
                      />
                    ) : (
                      <div className="flex h-56 w-56 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-xs text-slate-500">
                        {qrState.loading ? 'Menyiapkan QR Harian...' : 'QR tidak tersedia'}
                      </div>
                    )}
                    <p className="mt-3 text-center text-[11px] font-semibold text-[#003264]">
                      QR Walk-in Harian • Reset 00:00 WIB ({qrState.date || todayDate})
                    </p>
                  </div>

                  <div className="md:col-span-7 space-y-4">
                    <div className="space-y-2">
                      <h2 className="text-base font-bold text-[#0F172A]">
                        1. QR Code Harian Walk-in (Booking &amp; Perpanjangan 30 Detik)
                      </h2>
                      <ol className="list-decimal pl-4 space-y-1.5 text-xs text-[#475569] leading-relaxed">
                        <li>
                          Mengarah ke tautan samaran harian hari ini (tautan kemarin otomatis
                          ditolak setelah 00:00 WIB).
                        </li>
                        <li>
                          Mahasiswa dapat memilih <strong>Booking Walk-in</strong> (mulai sekarang)
                          atau <strong>Perpanjangan Walk-in</strong> (pakai Kode Booking &amp; NIM
                          sesi awal).
                        </li>
                        <li>
                          Cek kesesuaian <strong>KTM fisik &amp; SIUP</strong> lalu konfirmasi di
                          tab <strong>Antrean Konfirmasi</strong>.
                        </li>
                      </ol>
                    </div>

                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {qrState.dataUrl && (
                        <button
                          type="button"
                          onClick={() => setQrFullscreen(true)}
                          className="rudis-btn-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Mode Layar Penuh QR</span>
                        </button>
                      )}
                      {qrState.dataUrl && (
                        <a
                          href={qrState.dataUrl}
                          download={`qr-walkin-rudis-${qrState.date || todayDate}.png`}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Unduh PNG</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyWalkinUrl()}
                        disabled={!qrState.url}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer disabled:opacity-50"
                      >
                        {copiedQrUrl ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedQrUrl ? 'Tautan Disalin' : 'Salin Link Walk-in'}</span>
                      </button>
                      {qrState.url && (
                        <a
                          href={qrState.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-[#0055A5] hover:bg-[#EDF4FA]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Buka Form Hari Ini</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* CARD 3: QR CODE HALAMAN UMUM (STATIS UNTUK CETAK/POSTER) */}
                <div className="rudis-card p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                  <div className="md:col-span-4 flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-4">
                    {qrState.publicQrDataUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={qrState.publicQrDataUrl}
                        alt="QR Code Beranda Umum RUDIS"
                        className="h-44 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
                      />
                    ) : (
                      <div className="flex h-44 w-44 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-xs text-slate-500">
                        Menyiapkan QR...
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-8 space-y-3">
                    <div className="space-y-1">
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        QR Permanen • Bisa Dicetak
                      </span>
                      <h2 className="text-base font-bold text-[#0F172A]">
                        2. QR Code Halaman Umum RUDIS (Beranda Publik)
                      </h2>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Mengarah ke halaman umum (<code className="font-mono break-all">{qrState.publicUrl || '/'}</code>)
                        yang menampilkan papan 12 ruangan bersih (tanpa sidebar), portal Login
                        Mahasiswa, dan tombol Walk-in otomatis menuju tautan hari ini. Aman dicetak
                        permanen di poster atau meja perpustakaan.
                      </p>
                    </div>
                    {qrState.publicQrDataUrl && (
                      <a
                        href={qrState.publicQrDataUrl}
                        download="qr-beranda-umum-rudis.png"
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Unduh QR Beranda Umum (PNG)</span>
                      </a>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* TAB 4: KONDISI 12 RUANGAN & SUB-VIEW EDIT */}
            {tab === 'rooms' && !editingRoom && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-bold text-[#0F172A]">
                      Manajemen 12 Ruangan &amp; Fasilitas
                    </h1>
                    <p className="text-xs text-[#475569]">
                      Ubah status aktif / maintenance dan perbarui catatan kondisi (misal AC
                      mati) agar tampil di jadwal mahasiswa.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#166534]">
                      {rooms.filter((r) => r.status === 'active').length} Aktif
                    </span>
                    <span className="rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-bold text-[#B91C1C]">
                      {rooms.filter((r) => r.status === 'maintenance').length} Maintenance
                    </span>
                  </div>
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200/70 bg-[#EFF3F8] text-[#475569]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Ruangan</th>
                        <th className="px-4 py-3 font-semibold">Furniture &amp; Fasilitas</th>
                        <th className="px-4 py-3 font-semibold">Catatan Kondisi</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredRooms.map((r) => (
                        <tr key={r.id} className="hover:bg-[#EFF3F8]">
                          <td className="px-4 py-3.5 font-bold text-[#0F172A]">
                            {r.id} (Lt. {r.floor})
                          </td>
                          <td className="px-4 py-3.5 text-[#475569]">
                            <p className="font-medium text-[#0F172A]">{r.furnitureType}</p>
                            <p className="text-[11px]">{r.facilities.join(' • ')}</p>
                          </td>
                          <td className="px-4 py-3.5 text-[#475569]">{r.conditionNote}</td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                r.status === 'active'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : 'bg-[#FEE2E2] text-[#B91C1C]'
                              }`}
                            >
                              {r.status === 'active' ? 'Aktif' : 'Maintenance'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => startEditingRoom(r)}
                              className="rounded-lg border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-[#0055A5] hover:bg-[#EDF4FA] cursor-pointer"
                            >
                              {r.status === 'maintenance' ? 'Edit / Aktifkan' : 'Edit'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden grid grid-cols-1 gap-3">
                  {filteredRooms.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-[#0F172A]">
                          RUDIS {r.id} (Lt. {r.floor})
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            r.status === 'active'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FEE2E2] text-[#B91C1C]'
                          }`}
                        >
                          {r.status === 'active' ? 'Aktif' : 'Maintenance'}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569]">
                        <strong>{r.furnitureType}</strong> • {r.conditionNote}
                      </p>
                      <button
                        type="button"
                        onClick={() => startEditingRoom(r)}
                        className="w-full rounded-lg border border-slate-200/90 py-2 text-xs font-semibold text-[#0055A5]"
                      >
                        Edit Kondisi &amp; Fasilitas
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* TAB 4B: EDIT KONDISI RUANGAN SUB-VIEW (Persis Figma #40:2224) */}
            {tab === 'rooms' && editingRoom && (
              <section className="max-w-3xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingRoom(null)}
                      className="rounded-lg border border-slate-200/80 bg-white p-2 text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div>
                      <h1 className="text-lg sm:text-xl font-bold text-[#0F172A]">
                        Edit Kondisi &amp; Fasilitas RUDIS {editingRoom.id}
                      </h1>
                      <p className="text-xs text-[#475569]">
                        Lantai {editingRoom.floor} • Perubahan langsung tersinkronisasi ke
                        jadwal publik mahasiswa.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      draft.status === 'active'
                        ? 'bg-[#DCFCE7] text-[#166534]'
                        : 'bg-[#FEE2E2] text-[#B91C1C]'
                    }`}
                  >
                    {draft.status === 'active' ? 'Aktif' : 'Maintenance'}
                  </span>
                </div>

                <form onSubmit={handleSaveRoom} className="space-y-5">
                  {/* 1. Status Ketersediaan Ruangan */}
                  <div className="rudis-card p-4 sm:p-5 space-y-3">
                    <div>
                      <h2 className="text-sm font-bold text-[#0F172A]">
                        1. Status Ketersediaan Ruangan
                      </h2>
                      <p className="text-xs text-[#475569]">
                        Pilih Maintenance jika ruangan tidak boleh dipinjam sementara.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label
                        className={`flex items-start gap-2.5 rounded-xl border p-3.5 cursor-pointer ${
                          draft.status === 'active'
                            ? 'border-[#0055A5] bg-[#EDF4FA]/70'
                            : 'border-slate-200/90 bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="room-status"
                          checked={draft.status === 'active'}
                          onChange={() =>
                            setDraft((d) => ({ ...d, status: 'active' as RoomStatus }))
                          }
                          className="mt-1 text-[#0055A5]"
                        />
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">Aktif (Tersedia)</p>
                          <p className="text-[11px] text-[#475569]">
                            Ruangan muncul dan dapat dibooking oleh mahasiswa.
                          </p>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-2.5 rounded-xl border p-3.5 cursor-pointer ${
                          draft.status === 'maintenance'
                            ? 'border-[#B91C1C] bg-[#FEE2E2]/60'
                            : 'border-slate-200/90 bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name="room-status"
                          checked={draft.status === 'maintenance'}
                          onChange={() =>
                            setDraft((d) => ({ ...d, status: 'maintenance' as RoomStatus }))
                          }
                          className="mt-1 text-[#B91C1C]"
                        />
                        <div>
                          <p className="text-xs font-bold text-[#0F172A]">
                            Maintenance / Tidak Tersedia
                          </p>
                          <p className="text-[11px] text-[#475569]">
                            Ruangan dikunci sementara (misal AC mati atau perbaikan).
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  {/* 2. Inventaris Furniture & Fasilitas */}
                  <div className="rudis-card p-4 sm:p-5 space-y-4">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      2. Inventaris Furniture &amp; Fasilitas
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Tipe Meja &amp; Kursi
                        </label>
                        <input
                          type="text"
                          value={draft.furnitureType}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, furnitureType: e.target.value }))
                          }
                          className="w-full rounded-lg border border-slate-200/90 px-3 py-2 text-xs sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                          Kondisi AC
                        </label>
                        <select
                          value={draft.acStatus}
                          onChange={(e) =>
                            setDraft((d) => ({ ...d, acStatus: e.target.value as AcStatus }))
                          }
                          className="w-full rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs sm:text-sm"
                        >
                          <option value="normal">Normal / Dingin</option>
                          <option value="issue">Kurang Dingin / Perbaikan</option>
                          <option value="broken">Mati (Perlu Perbaikan)</option>
                          <option value="none">Non-AC (Tanpa AC)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#0F172A]">Fasilitas Tersedia</p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-xl bg-[#EFF3F8] border border-slate-200/70 p-3">
                        {ALL_FACILITIES.map((fac) => (
                          <label
                            key={fac}
                            className="flex items-center gap-2 text-xs text-[#0F172A] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={draft.facilities.includes(fac)}
                              onChange={() => toggleDraftFacility(fac)}
                              className="h-4 w-4 rounded border-slate-200/90 text-[#0055A5]"
                            />
                            <span>{fac}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                        Catatan Kondisi Terkini (Tampil ke Mahasiswa)
                      </label>
                      <textarea
                        rows={3}
                        value={draft.conditionNote}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, conditionNote: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200/90 px-3 py-2 text-xs sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setEditingRoom(null)}
                      className="rounded-lg border border-slate-200/80 bg-white px-5 py-2.5 text-xs font-semibold text-[#475569] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={savingRoom}
                      className="rudis-btn-primary px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {savingRoom ? 'Menyimpan...' : 'Simpan Perubahan Ruangan'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* TAB 5: RIWAYAT PEMINJAMAN (Filter Kalender Per Tanggal + Pagination, Sync Google Sheets Terpisah) */}
            {tab === 'history' && (
              <section className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h1 className="text-xl font-bold text-[#0F172A]">Riwayat Peminjaman</h1>
                    <p className="text-xs text-[#475569]">
                      Menampilkan log peminjaman harian pada tanggal terpilih (otomatis bersih saat
                      berganti hari; arsip jangka panjang tersimpan di Google Sheets).
                    </p>
                  </div>

                  {/* Filter Tanggal Kalender */}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-xs font-medium text-[#0F172A] shadow-2xs">
                      <Calendar className="h-4 w-4 text-[#0055A5]" />
                      <input
                        type="date"
                        value={historyDate}
                        onChange={(e) => {
                          setHistoryDateOverride(e.target.value || null);
                          setHistoryPage(1);
                        }}
                        className="bg-transparent font-mono text-xs text-[#0F172A] focus:outline-none cursor-pointer"
                      />
                    </label>
                    {historyDate !== todayDate && (
                      <button
                        type="button"
                        onClick={() => {
                          setHistoryDateOverride(null);
                          setHistoryPage(1);
                        }}
                        className="rounded-xl border border-blue-200 bg-[#EDF4FA] px-3 py-2 text-xs font-semibold text-[#0055A5] hover:bg-[#D9E7F4] cursor-pointer transition"
                      >
                        Hari Ini
                      </button>
                    )}
                  </div>
                </div>

                {paginatedHistory.length === 0 ? (
                  <div className="rudis-card p-10 text-center space-y-2">
                    <Calendar className="mx-auto h-9 w-9 text-slate-300" />
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Tidak ada peminjaman pada tanggal {historyDate}
                    </p>
                    <p className="text-xs text-[#475569]">
                      Setiap pergantian hari halaman dimulai kosong, dan tanggal sebelum Web RUDIS
                      berjalan atau arsip lama dapat dilihat langsung pada Google Sheets perpustakaan.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Desktop History Table */}
                    <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-xs">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200/70 bg-[#EFF3F8] text-[#475569]">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Kode &amp; Ruang</th>
                            <th className="px-4 py-3 font-semibold">Penanggung Jawab</th>
                            <th className="px-4 py-3 font-semibold">Email &amp; No. WA</th>
                            <th className="px-4 py-3 font-semibold">Keperluan &amp; Anggota</th>
                            <th className="px-4 py-3 font-semibold">Jam Peminjaman</th>
                            <th className="px-4 py-3 font-semibold">Jaminan</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0]">
                          {paginatedHistory.map((b) => (
                            <tr key={b.id} className="hover:bg-[#EFF3F8] align-top">
                              <td className="px-4 py-3">
                                <p className="font-mono font-bold text-[#0055A5]">
                                  #{b.bookingCode}
                                </p>
                                <p className="text-[11px] font-semibold text-[#0F172A]">
                                  RUDIS {b.roomId} • {b.isWalkIn ? 'Walk-in' : 'Booking Web'}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-[#0F172A]">
                                  {b.extendedByName || b.representativeName}{' '}
                                  <span className="font-mono text-[#64748B]">
                                    ({b.extendedByNim || b.representativeNim})
                                  </span>
                                </p>
                                <p className="text-[11px] text-[#64748B]">
                                  {b.extendedByStudyProgram || b.studyProgram}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-mono text-[11px] text-[#0F172A] break-all">
                                  {b.extendedByEmail || b.representativeEmail}
                                </p>
                                <p className="font-mono text-[11px] text-[#475569]">
                                  WA: {b.extendedByPhone || b.phone}
                                </p>
                              </td>
                              <td className="px-4 py-3 max-w-[200px]">
                                <p className="text-[#0F172A] line-clamp-2">{b.purpose}</p>
                                <p className="text-[11px] text-[#64748B]">{b.memberCount} Anggota</p>
                              </td>
                              <td className="px-4 py-3 font-mono text-[#475569] whitespace-nowrap">
                                {b.startTime} – {b.pendingExtendEndTime || b.endTime} WIB
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#0F172A]">
                                {b.guaranteeCard}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                                    b.status === 'completed'
                                      ? 'bg-[#DCFCE7] text-[#166534]'
                                      : b.status === 'cancelled'
                                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                      : b.status === 'active'
                                      ? 'bg-[#EDF4FA] text-[#003264]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                  }`}
                                >
                                  {b.status === 'completed'
                                    ? 'Selesai'
                                    : b.status === 'cancelled'
                                    ? 'Hangus'
                                    : b.status === 'active'
                                    ? 'Dipakai'
                                    : 'Antrean'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile History Cards */}
                    <div className="md:hidden space-y-2.5">
                      {paginatedHistory.map((b) => (
                        <div
                          key={b.id}
                          className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-[#0055A5]">
                              #{b.bookingCode} • RUDIS {b.roomId}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                b.status === 'completed'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : b.status === 'cancelled'
                                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                                  : b.status === 'active'
                                  ? 'bg-[#EDF4FA] text-[#003264]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {b.status === 'completed'
                                ? 'Selesai'
                                : b.status === 'cancelled'
                                ? 'Hangus'
                                : b.status === 'active'
                                ? 'Dipakai'
                                : 'Antrean'}
                            </span>
                          </div>
                          <p className="font-semibold text-[#0F172A]">
                            {b.extendedByName || b.representativeName} (
                            {b.extendedByNim || b.representativeNim})
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {b.extendedByStudyProgram || b.studyProgram} • {b.memberCount} Anggota
                            • Jaminan {b.guaranteeCard} • {b.isWalkIn ? 'Walk-in' : 'Booking Web'}
                          </p>
                          <p className="font-mono text-[11px] text-[#0F172A] break-all">
                            {b.extendedByEmail || b.representativeEmail} • WA:{' '}
                            {b.extendedByPhone || b.phone}
                          </p>
                          <p className="text-[11px] text-[#475569]">Keperluan: {b.purpose}</p>
                          <p className="font-mono text-[#475569]">
                            {b.startTime} – {b.pendingExtendEndTime || b.endTime} WIB
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Pagination Controls */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-xs">
                      <p className="text-[#475569]">
                        Menampilkan{' '}
                        <strong className="text-[#0F172A]">
                          {(safeHistoryPage - 1) * HISTORY_PAGE_SIZE + 1}–
                          {Math.min(
                            safeHistoryPage * HISTORY_PAGE_SIZE,
                            historyBookings.length
                          )}
                        </strong>{' '}
                        dari <strong className="text-[#0F172A]">{historyBookings.length}</strong>{' '}
                        data ({historyDate})
                      </p>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeHistoryPage <= 1}
                          onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 font-semibold text-[#0F172A] hover:bg-[#F5F7FA] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          <span>Sebelumnya</span>
                        </button>
                        <span className="px-2.5 font-mono font-semibold text-[#0F172A]">
                          {safeHistoryPage} / {totalHistoryPages}
                        </span>
                        <button
                          type="button"
                          disabled={safeHistoryPage >= totalHistoryPages}
                          onClick={() =>
                            setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 font-semibold text-[#0F172A] hover:bg-[#F5F7FA] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <span>Berikutnya</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            )}
          </div>
        </main>
      </div>

      {/* Mode Layar Penuh QR Harian Meja Sirkulasi Lt. 9 */}
      {qrFullscreen && qrState.dataUrl && (
        <div className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-[#0F172A]/95 p-3 sm:p-6 text-white backdrop-blur-xs">
          <div className="mt-auto mb-3 flex w-full max-w-md justify-end shrink-0">
            <button
              type="button"
              onClick={() => setQrFullscreen(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>Tutup Layar Penuh</span>
            </button>
          </div>

          <div className="mb-auto max-w-md w-full rounded-2xl border border-[#DCE3EC] bg-white p-5 sm:p-8 text-center text-[#111827] shadow-xl space-y-4 sm:space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-widest text-[#0055A5]">
                RUDIS Perpustakaan Lt. 9
              </p>
              <h2 className="text-2xl font-bold">Scan QR Walk-in Hari Ini</h2>
              <p className="text-xs text-[#475569]">
                Booking Langsung &amp; Perpanjangan Walk-in Tanpa Login Outlook
              </p>
            </div>

            <div className="mx-auto inline-block max-w-full rounded-xl border border-[#B3CFE9] bg-white p-2.5 sm:p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrState.dataUrl}
                alt="QR Code Harian Walk-in RUDIS"
                className="h-52 w-52 min-[380px]:h-64 min-[380px]:w-64 sm:h-80 sm:w-80"
              />
            </div>

            <div className="rounded-xl bg-[#EDF4FA] px-4 py-3 text-xs text-[#003264] space-y-1">
              <p className="font-bold">
                Berlaku: {qrState.weekday ? `${qrState.weekday}, ` : ''}
                {qrState.date || todayDate}
              </p>
              <p className="text-[11px] text-[#334155]">
                QR otomatis berganti setiap hari pukul 00:00 WIB • Siapkan KTM &amp; isi SIUP
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
