'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  KeyRound,
  PlusCircle,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { HOUR_SLOTS, minutesToTime, timeToMinutes } from '@/lib/time';
import { RoomStatus } from '@/types/rudis';

type StaffTab = 'queue' | 'active' | 'walkin' | 'rooms' | 'history';

export default function StaffDashboardPage() {
  const {
    rooms,
    bookings,
    simTime,
    staff,
    loginStaff,
    confirmKeyHandover,
    confirmExtendHandover,
    completeBooking,
    cancelBooking,
    createBooking,
    updateRoomCondition,
    isReady,
  } = useRudis();

  const [tab, setTab] = useState<StaffTab>('queue');
  const [search, setSearch] = useState('');
  const [checks, setChecks] = useState<
    Record<string, { dataMahasiswa: boolean; ktmReceived: boolean }>
  >({});

  // Walk-in form
  const [walkRoom, setWalkRoom] = useState('7.3');
  const [walkStart, setWalkStart] = useState('10:00');
  const [walkDur, setWalkDur] = useState<1 | 2>(2);
  const [walkNim, setWalkNim] = useState('');
  const [walkName, setWalkName] = useState('');
  const [walkPhone, setWalkPhone] = useState('');
  const [walkMembers, setWalkMembers] = useState(3);
  const [walkPurpose, setWalkPurpose] = useState('Kerja Kelompok (Walk-in)');
  const [walkFeedback, setWalkFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Room editor
  const [editingRoom, setEditingRoom] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<RoomStatus>('active');
  const [draftNote, setDraftNote] = useState('');

  if (!isReady) {
    return (
      <div className="min-h-screen bg-[#0f172a] px-4 py-16 text-center text-sm text-gray-400">
        Memuat Dashboard Karyawan...
      </div>
    );
  }

  // Jika belum login staf, tampilkan prompt cepat ala Partner Hub (tetap bisa masuk 1 klik untuk demo)
  if (!staff) {
    return (
      <div className="min-h-[calc(100vh-140px)] bg-[#0f172a] text-gray-100 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full rounded-2xl bg-[#1e293b] border border-gray-700 p-8 text-center space-y-5 shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/20 text-blue-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Akses Portal Karyawan Perpus</h1>
            <p className="text-xs text-gray-400">
              Silakan login sebagai petugas resepsionis untuk mengelola konfirmasi kunci, KTM, dan kondisi ruangan.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <Link
              href="/staff/login"
              className="w-full rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition"
            >
              Ke Halaman Login Karyawan
            </Link>
            <button
              type="button"
              onClick={() =>
                loginStaff({
                  name: 'Ibu Sari Wulandari',
                  role: 'Petugas Resepsionis Lt. 9',
                  email: 'resepsionis.perpus@universitaspertamina.ac.id',
                  initials: 'SW',
                })
              }
              className="w-full rounded-lg border border-gray-600 bg-gray-800/70 py-2 text-xs font-semibold text-gray-200 hover:bg-gray-700 transition cursor-pointer"
            >
              Demo Cepat: Masuk sebagai Ibu Sari (Resepsionis)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const q = search.trim().toLowerCase();
  const matchesQuery = (text: string) => text.toLowerCase().includes(q);

  const queueBookings = bookings.filter(
    (b) =>
      (b.status === 'waiting_confirmation' || b.status === 'waiting_extend') &&
      (!q ||
        matchesQuery(b.bookingCode) ||
        matchesQuery(b.representativeNim) ||
        matchesQuery(b.representativeName) ||
        matchesQuery(b.roomId))
  );

  const activeBookings = bookings.filter(
    (b) =>
      b.status === 'active' &&
      (!q ||
        matchesQuery(b.bookingCode) ||
        matchesQuery(b.representativeNim) ||
        matchesQuery(b.representativeName) ||
        matchesQuery(b.roomId))
  );

  const historyBookings = bookings.filter(
    (b) =>
      !q ||
      matchesQuery(b.bookingCode) ||
      matchesQuery(b.representativeNim) ||
      matchesQuery(b.representativeName) ||
      matchesQuery(b.roomId)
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

  const handleWalkInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const walkEnd = minutesToTime(
      Math.min(timeToMinutes('17:00'), timeToMinutes(walkStart) + walkDur * 60)
    );
    const res = createBooking({
      roomId: walkRoom,
      startTime: walkStart,
      endTime: walkEnd,
      name: walkName,
      phone: walkPhone,
      memberCount: walkMembers,
      purpose: walkPurpose,
      isWalkIn: true,
      walkInNim: walkNim,
    });
    setWalkFeedback({ ok: res.ok, msg: res.message });
    if (res.ok) {
      setWalkNim('');
      setWalkName('');
      setWalkPhone('');
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Kode Booking',
      'Ruangan',
      'Tanggal',
      'Mulai',
      'Selesai',
      'NIM Perwakilan',
      'Nama Perwakilan',
      'No Telepon',
      'Jumlah Anggota',
      'Tujuan',
      'Status',
      'Perpanjangan',
      'KTM Dititip',
      'Catatan',
    ];
    const rows = bookings.map((b) => [
      b.bookingCode,
      b.roomId,
      b.date,
      b.startTime,
      b.endTime,
      b.representativeNim,
      b.representativeName,
      b.phone,
      String(b.memberCount),
      b.purpose,
      b.status,
      b.extendCount > 0 ? `Ya (oleh ${b.extendedByNim})` : 'Tidak',
      `${b.ktmHeldByName} (${b.ktmHeldByNim})`,
      b.cancelReason || (b.isWalkIn ? 'Walk-in Manual' : 'Booking Online'),
    ]);

    const csvContent =
      [headers, ...rows]
        .map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
        )
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `laporan-rudis-${bookings[0]?.date || 'hari-ini'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeRoomsCount = rooms.filter((r) => r.status === 'active').length;

  return (
    <div className="min-h-screen bg-[#0f172a] text-gray-100 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
        {/* Top Title + Primary Action (Persis gaya PartnerDashboard.vue) */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white mb-1">
              Dashboard Karyawan Perpus
            </h1>
            <p className="text-gray-400 text-sm">
              Kelola antrean verifikasi kunci, KTM titipan, perpanjangan, dan kondisi 10 RUDIS (Jam simulasi: <span className="font-mono text-blue-400">{simTime} WIB</span>).
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setTab('walkin')}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white text-xs sm:text-sm font-bold rounded-lg shadow-lg shadow-blue-600/20 transition-all hover:scale-105 cursor-pointer"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Input Walk-in</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#1e293b] border border-gray-700 hover:border-gray-500 text-gray-200 text-xs sm:text-sm font-semibold rounded-lg transition cursor-pointer"
            >
              <Download className="h-4 w-4 text-blue-400" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* 4 KPI Stat Cards (Persis PartnerDashboard.vue) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#1e293b] p-5 rounded-xl border border-gray-700/50 hover:border-gray-600 transition-colors flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-lg bg-amber-500/20 text-amber-400">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
                Menunggu Kunci
              </p>
              <p className="text-2xl font-bold text-white">{queueBookings.length}</p>
            </div>
          </div>

          <div className="bg-[#1e293b] p-5 rounded-xl border border-gray-700/50 hover:border-gray-600 transition-colors flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-lg bg-rose-500/20 text-rose-400">
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
                Sedang Dipakai
              </p>
              <p className="text-2xl font-bold text-white">{activeBookings.length}</p>
            </div>
          </div>

          <div className="bg-[#1e293b] p-5 rounded-xl border border-gray-700/50 hover:border-gray-600 transition-colors flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-lg bg-blue-500/20 text-blue-400">
              <CreditCard className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
                Transaksi Hari Ini
              </p>
              <p className="text-2xl font-bold text-white">{bookings.length}</p>
            </div>
          </div>

          <div className="bg-[#1e293b] p-5 rounded-xl border border-gray-700/50 hover:border-gray-600 transition-colors flex items-center gap-4 shadow-sm">
            <div className="p-3 rounded-lg bg-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
                Ruangan Siap Pakai
              </p>
              <p className="text-2xl font-bold text-white">{activeRoomsCount} / 10</p>
            </div>
          </div>
        </div>

        {/* Main Panel Container (Persis PartnerDashboard.vue Client Management Panel) */}
        <div className="bg-[#1e293b] rounded-xl border border-gray-700/50 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-gray-700 flex flex-col lg:flex-row justify-between lg:items-center gap-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'queue', label: `Antrean Konfirmasi (${queueBookings.length})` },
                { id: 'active', label: `Sedang Dipakai (${activeBookings.length})` },
                { id: 'walkin', label: '+ Walk-in Manual' },
                { id: 'rooms', label: 'Kondisi 10 Ruangan' },
                { id: 'history', label: `Riwayat (${bookings.length})` },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as StaffTab)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {(tab === 'queue' || tab === 'active' || tab === 'history') && (
              <div className="relative w-full lg:w-72">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari kode (RDS-...), NIM, nama..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full rounded-lg border border-gray-600 bg-[#0f172a] pl-9 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="p-5 space-y-4">
            {/* TAB 1: ANTREAN KONFIRMASI */}
            {tab === 'queue' &&
              (queueBookings.length === 0 ? (
                <div className="text-center py-10 text-gray-400 text-sm">
                  Belum ada antrean konfirmasi kunci atau perpanjangan saat ini.
                </div>
              ) : (
                queueBookings.map((b) => {
                  const isExtend = b.status === 'waiting_extend';
                  const c = checks[b.id] || { dataMahasiswa: false, ktmReceived: false };
                  const readyToConfirm = c.dataMahasiswa && c.ktmReceived;

                  return (
                    <div
                      key={b.id}
                      className="bg-[#0f172a] p-5 rounded-lg border border-gray-700/50 hover:border-blue-500/30 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                    >
                      <div className="flex gap-4 items-start flex-1">
                        <div className="h-12 w-12 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-mono font-bold text-sm shrink-0">
                          {b.roomId}
                        </div>

                        <div className="space-y-2 flex-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-base font-bold text-white font-mono">
                              {b.bookingCode}
                            </h3>
                            <span className="font-mono text-xs text-blue-300">
                              {b.startTime} – {b.pendingExtendEndTime || b.endTime} WIB
                            </span>
                            <span
                              className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                                isExtend
                                  ? 'bg-blue-500 text-white'
                                  : 'bg-yellow-500 text-black'
                              }`}
                            >
                              {isExtend ? 'Perpanjangan' : 'Ambil Kunci'}
                            </span>
                          </div>

                          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-400">
                            <span>
                              Perwakilan:{' '}
                              <strong className="text-gray-200">
                                {isExtend ? b.pendingExtendName : b.representativeName}
                              </strong>{' '}
                              (<span className="font-mono">{isExtend ? b.pendingExtendNim : b.representativeNim}</span>)
                            </span>
                            <span>
                              Telp: <strong className="text-gray-200">{isExtend ? b.pendingExtendPhone : b.phone}</strong> •{' '}
                              {isExtend ? b.pendingExtendMemberCount : b.memberCount} org
                            </span>
                            <span>Tujuan: {b.purpose}</span>
                          </div>

                          {/* 2 Checklist Verifikasi Petugas */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            <label className="flex items-start gap-2 rounded-lg border border-gray-700 bg-gray-800/50 p-2.5 text-xs text-gray-300 cursor-pointer hover:border-gray-600">
                              <input
                                type="checkbox"
                                checked={c.dataMahasiswa}
                                onChange={() => toggleCheck(b.id, 'dataMahasiswa')}
                                className="mt-0.5 h-4 w-4 rounded border-gray-600 bg-gray-700 text-blue-500"
                              />
                              <span>
                                <strong className="text-white">Cek 1:</strong> Semua anggota isi <em>Data Mahasiswa</em> di PC perpus.
                              </span>
                            </label>

                            <label className="flex items-start gap-2 rounded-lg border border-gray-700 bg-gray-800/50 p-2.5 text-xs text-gray-300 cursor-pointer hover:border-gray-600">
                              <input
                                type="checkbox"
                                checked={c.ktmReceived}
                                onChange={() => toggleCheck(b.id, 'ktmReceived')}
                                className="mt-0.5 h-4 w-4 rounded border-gray-600 bg-gray-700 text-blue-500"
                              />
                              <span>
                                <strong className="text-white">Cek 2:</strong>{' '}
                                {isExtend
                                  ? `Tukar KTM (${b.ktmHeldByName}) → ${b.pendingExtendName}.`
                                  : `KTM asli (${b.representativeName}) diterima.`}
                              </span>
                            </label>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-row lg:flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!readyToConfirm}
                          onClick={() =>
                            isExtend
                              ? confirmExtendHandover(b.id)
                              : confirmKeyHandover(b.id)
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-4 py-2.5 text-xs font-bold text-white disabled:from-gray-700 disabled:to-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                          <KeyRound className="h-4 w-4" />
                          <span>{isExtend ? 'Setujui Extend' : 'Serahkan Kunci'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => cancelBooking(b.id)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/20 transition cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isExtend ? 'Tolak Extend' : 'Hanguskan (No-Show)'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              ))}

            {/* TAB 2: SEDANG DIPAKAI */}
            {tab === 'active' &&
              (activeBookings.length === 0 ? (
                <div className="text-center py-10 text-gray-400 text-sm">
                  Tidak ada kunci ruangan yang sedang dipinjam saat ini.
                </div>
              ) : (
                activeBookings.map((b) => {
                  const elapsed = Math.max(
                    0,
                    timeToMinutes(simTime) - timeToMinutes(b.startTime)
                  );
                  const eligibleExtend = elapsed > 60 && b.extendCount === 0;

                  return (
                    <div
                      key={b.id}
                      className="bg-[#0f172a] p-5 rounded-lg border border-gray-700/50 hover:border-blue-500/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-4">
                        <div className="h-12 w-12 rounded-lg bg-rose-600 flex items-center justify-center text-white font-mono font-bold text-sm shrink-0">
                          {b.roomId}
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-white">
                              {b.bookingCode}
                            </span>
                            <span className="font-mono text-xs text-gray-300">
                              {b.startTime} – {b.endTime} WIB
                            </span>
                            <span className="rounded-full bg-gray-800 px-2.5 py-0.5 text-[11px] text-gray-300">
                              Berjalan {elapsed} mnt
                            </span>
                            {eligibleExtend && (
                              <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                                &gt; 1 Jam (Siap Extend)
                              </span>
                            )}
                            {b.extendCount > 0 && (
                              <span className="rounded-full bg-purple-500/20 border border-purple-500/40 px-2.5 py-0.5 text-[11px] font-semibold text-purple-300">
                                Diperpanjang 1x
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-400">
                            KTM Dititip:{' '}
                            <strong className="text-white">{b.ktmHeldByName}</strong> (
                            <span className="font-mono">{b.ktmHeldByNim}</span>) • Telp:{' '}
                            {b.extendedByPhone || b.phone}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => completeBooking(b.id)}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Selesai (Kunci & KTM Kembali)</span>
                      </button>
                    </div>
                  );
                })
              ))}

            {/* TAB 3: WALK-IN MANUAL */}
            {tab === 'walkin' && (
              <form
                onSubmit={handleWalkInSubmit}
                className="bg-[#0f172a] p-6 rounded-xl border border-gray-700/60 space-y-4 max-w-2xl"
              >
                <div className="flex items-center gap-2 text-white">
                  <UserPlus className="h-5 w-5 text-blue-400" />
                  <h2 className="text-base font-bold">
                    Input Peminjaman Langsung (Walk-in / Cadangan)
                  </h2>
                </div>

                {walkFeedback && (
                  <div
                    className={`rounded-lg border p-3 text-xs ${
                      walkFeedback.ok
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : 'border-red-500/40 bg-red-500/10 text-red-300'
                    }`}
                  >
                    {walkFeedback.msg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-gray-400 mb-1">Ruangan *</label>
                    <select
                      value={walkRoom}
                      onChange={(e) => setWalkRoom(e.target.value)}
                      className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white"
                    >
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id} disabled={r.status === 'maintenance'}>
                          {r.name} {r.status === 'maintenance' ? '[MAINTENANCE]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Jam Mulai & Durasi *
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={walkStart}
                        onChange={(e) => setWalkStart(e.target.value)}
                        className="flex-1 rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm font-mono text-white"
                      >
                        {HOUR_SLOTS.slice(0, -1).map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <select
                        value={walkDur}
                        onChange={(e) => setWalkDur(Number(e.target.value) as 1 | 2)}
                        className="rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white"
                      >
                        <option value={1}>1 Jam</option>
                        <option value={2}>2 Jam</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">NIM Perwakilan *</label>
                    <input
                      type="text"
                      required
                      placeholder="105221099"
                      value={walkNim}
                      onChange={(e) => setWalkNim(e.target.value)}
                      className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm font-mono text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Nama Perwakilan *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Nama Mahasiswa"
                      value={walkName}
                      onChange={(e) => setWalkName(e.target.value)}
                      className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">No. Telepon *</label>
                    <input
                      type="tel"
                      required
                      placeholder="08xxxxxxxxxx"
                      value={walkPhone}
                      onChange={(e) => setWalkPhone(e.target.value)}
                      className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-gray-400 mb-1">
                      Jumlah Anggota (Min. 3) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={walkMembers}
                      onChange={(e) => setWalkMembers(Number(e.target.value))}
                      className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">Tujuan Pemakaian *</label>
                  <input
                    type="text"
                    required
                    value={walkPurpose}
                    onChange={(e) => setWalkPurpose(e.target.value)}
                    className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-blue-600/20 transition cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>Catat Walk-in & Serahkan Kunci</span>
                </button>
              </form>
            )}

            {/* TAB 4: KELOLA KONDISI 10 RUANGAN */}
            {tab === 'rooms' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rooms.map((room) => {
                  const isEditing = editingRoom === room.id;
                  return (
                    <div
                      key={room.id}
                      className="bg-[#0f172a] p-5 rounded-xl border border-gray-700/50 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="rounded-lg bg-indigo-600 px-2.5 py-1 font-mono text-xs font-bold text-white">
                            {room.id}
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-white">{room.name}</h3>
                            <p className="text-[11px] text-gray-400">{room.furnitureType}</p>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            room.status === 'active'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-gray-700 text-gray-300'
                          }`}
                        >
                          {room.status === 'active' ? 'Aktif' : 'Maintenance'}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2.5">
                          <select
                            value={draftStatus}
                            onChange={(e) => setDraftStatus(e.target.value as RoomStatus)}
                            className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-1.5 text-xs text-white"
                          >
                            <option value="active">Aktif (Dapat Dipinjam)</option>
                            <option value="maintenance">Maintenance (Ditutup Sementara)</option>
                          </select>
                          <input
                            type="text"
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            className="w-full rounded-lg border border-gray-600 bg-gray-800 px-3 py-1.5 text-xs text-white"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                updateRoomCondition(room.id, draftStatus, draftNote);
                                setEditingRoom(null);
                              }}
                              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRoom(null)}
                              className="rounded-lg border border-gray-600 px-3 py-1.5 text-xs text-gray-300 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3 rounded-lg bg-gray-800/60 p-3 text-xs">
                          <span className="flex items-start gap-1.5 text-gray-300">
                            {room.conditionNote.toLowerCase().includes('ac') ||
                            room.status === 'maintenance' ? (
                              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                            ) : (
                              <Wrench className="h-4 w-4 shrink-0 text-gray-400" />
                            )}
                            {room.conditionNote}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoom(room.id);
                              setDraftStatus(room.status);
                              setDraftNote(room.conditionNote);
                            }}
                            className="shrink-0 rounded-lg border border-gray-600 bg-gray-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-gray-600 cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* TAB 5: RIWAYAT */}
            {tab === 'history' && (
              <div className="overflow-x-auto rounded-xl border border-gray-700/60 bg-[#0f172a]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-gray-700 bg-gray-800/60 text-gray-400">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Kode</th>
                      <th className="px-4 py-3 font-semibold">Ruangan</th>
                      <th className="px-4 py-3 font-semibold">Waktu</th>
                      <th className="px-4 py-3 font-semibold">Perwakilan</th>
                      <th className="px-4 py-3 font-semibold">Anggota</th>
                      <th className="px-4 py-3 font-semibold">Tujuan</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {historyBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-gray-800/40">
                        <td className="px-4 py-3 font-mono font-bold text-blue-400">
                          {b.bookingCode}
                        </td>
                        <td className="px-4 py-3 font-semibold text-white">RUDIS {b.roomId}</td>
                        <td className="px-4 py-3 font-mono text-gray-300">
                          {b.startTime}–{b.endTime}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-white">{b.representativeName}</p>
                          <p className="font-mono text-[11px] text-gray-400">
                            {b.representativeNim} • {b.phone}
                          </p>
                          {b.extendCount > 0 && (
                            <p className="text-[11px] text-purple-300">
                              Diperpanjang: {b.extendedByName} ({b.extendedByNim})
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-300">{b.memberCount} org</td>
                        <td className="px-4 py-3 text-gray-300">{b.purpose}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              b.status === 'active'
                                ? 'bg-rose-500 text-white'
                                : b.status === 'waiting_confirmation'
                                ? 'bg-yellow-500 text-black'
                                : b.status === 'waiting_extend'
                                ? 'bg-blue-500 text-white'
                                : b.status === 'completed'
                                ? 'bg-emerald-500 text-white'
                                : 'bg-gray-600 text-gray-200'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
