'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { HOUR_SLOTS, minutesToTime, timeToMinutes } from '@/lib/time';

function BookingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoom = searchParams.get('room') || '7.3';

  const {
    rooms,
    bookings,
    simTime,
    student,
    createBooking,
    requestExtend,
    isReady,
  } = useRudis();

  const [mode, setMode] = useState<'new' | 'extend'>('new');
  const [roomId, setRoomId] = useState(initialRoom);
  const [startTime, setStartTime] = useState('11:00');
  const [durationHours, setDurationHours] = useState<1 | 2>(2);
  const [customName, setCustomName] = useState<string | null>(null);
  const name = customName ?? student?.name ?? '';
  const [phone, setPhone] = useState('081234567890');
  const [memberCount, setMemberCount] = useState(3);
  const [purpose, setPurpose] = useState('Diskusi Tugas Kelompok');

  // Extend mode state
  const [selectedActiveId, setSelectedActiveId] = useState('');
  const [extendHours, setExtendHours] = useState<1 | 2>(2);
  const [error, setError] = useState('');

  if (!isReady) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-slate-500">
        Memuat formulir...
      </div>
    );
  }

  const endTime = minutesToTime(
    Math.min(timeToMinutes('17:00'), timeToMinutes(startTime) + durationHours * 60)
  );

  const activeRoomsForExtend = bookings.filter((b) => b.status === 'active');

  const selectedExtendBooking =
    activeRoomsForExtend.find((b) => b.id === selectedActiveId) ||
    activeRoomsForExtend[0];

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const result = createBooking({
      roomId,
      startTime,
      endTime,
      name,
      phone,
      memberCount,
      purpose,
    });
    if (!result.ok || !result.booking) {
      setError(result.message);
      return;
    }
    router.push(`/ticket/${result.booking.bookingCode}`);
  };

  const handleSubmitExtend = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!student) {
      setError('Silakan login dengan email mahasiswa perwakilan baru terlebih dahulu.');
      return;
    }
    if (!selectedExtendBooking) {
      setError('Tidak ada ruangan yang sedang dipakai saat ini.');
      return;
    }

    const newEndTime = minutesToTime(
      Math.min(
        timeToMinutes('17:00'),
        timeToMinutes(selectedExtendBooking.endTime) + extendHours * 60
      )
    );

    const result = requestExtend({
      bookingId: selectedExtendBooking.id,
      newEndTime,
      newRepNim: student.nim,
      newRepName: name || student.name,
      newRepPhone: phone,
      memberCount,
    });

    if (!result.ok || !result.booking) {
      setError(result.message);
      return;
    }
    router.push(`/ticket/${result.booking.bookingCode}`);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0F294A]">
            Formulir Peminjaman & Perpanjangan RUDIS
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Jam simulasi saat ini: <strong className="font-mono">{simTime} WIB</strong> •
            Batas layanan hingga 17:00 WIB
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => {
              setMode('new');
              setError('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'new'
                ? 'bg-[#0F294A] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span>Booking / Pinjam Baru</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('extend');
              setError('');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              mode === 'extend'
                ? 'bg-[#0F294A] text-white'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Perpanjang Waktu</span>
          </button>
        </div>
      </div>

      {/* Login status bar */}
      {!student ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Anda belum login dengan email kampus</p>
              <p className="text-amber-800">
                Untuk mengajukan booking atau perpanjangan, silakan login OTP menggunakan{' '}
                <code className="font-mono">nim@student.universitaspertamina.ac.id</code>.
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-amber-400 transition self-start sm:self-auto"
          >
            <span>Login OTP Sekarang</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            <span>
              Terverifikasi sebagai <strong>{student.name}</strong> (
              <span className="font-mono">{student.email}</span>)
            </span>
          </div>
          <Link href="/login" className="font-semibold underline hover:text-emerald-700">
            Ganti Akun
          </Link>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
          <div>
            <p className="font-semibold">Pengajuan Ditolak Sistem</p>
            <p className="mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {mode === 'new' ? (
        <form
          onSubmit={handleSubmitNew}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pilih Ruang Diskusi *
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id} disabled={r.status === 'maintenance'}>
                    {r.name} (Lt. {r.floor}) — {r.furnitureType}
                    {r.status === 'maintenance' ? ' [MAINTENANCE]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jumlah Anggota (Min. 3 Orang) *
              </label>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={memberCount}
                onChange={(e) => setMemberCount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Sudah termasuk perwakilan; semua wajib isi Data Mahasiswa di komputer perpus.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Jam Mulai *
              </label>
              <select
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono focus:border-blue-600 focus:outline-none"
              >
                {HOUR_SLOTS.slice(0, -1).map((slot) => (
                  <option key={slot} value={slot}>
                    {slot} WIB
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Durasi Peminjaman (Maks. 2 Jam) *
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[1, 2].map((hr) => (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => setDurationHours(hr as 1 | 2)}
                    className={`rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                      durationHours === hr
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {hr} Jam (s/d{' '}
                    {minutesToTime(
                      Math.min(timeToMinutes('17:00'), timeToMinutes(startTime) + hr * 60)
                    )}
                    )
                  </button>
                ))}
              </div>
            </div>
          </div>

          <hr className="border-slate-100" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                NIM Perwakilan (Dari Akun Login)
              </label>
              <input
                type="text"
                disabled
                value={student?.nim || 'Belum login'}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 font-mono text-sm text-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Perwakilan (Sesuai KTM) *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Contoh: Siti Nurhaliza"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                No. Telepon / WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tujuan Pemakaian *
              </label>
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Contoh: Kerja Kelompok / Rapat"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Pengingat Prosedur di Lt. 9:</p>
            <p>
              Setelah submit, Anda akan memperoleh <strong>Kode Booking</strong>. Kunci baru
              diberikan setelah seluruh anggota mengisi <strong>Data Mahasiswa</strong> di komputer
              perpustakaan dan perwakilan menitipkan <strong>KTM asli</strong> di resepsionis.
            </p>
          </div>

          <button
            type="submit"
            disabled={!student}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 disabled:from-gray-300 disabled:to-gray-300 disabled:shadow-none disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Buat Booking & Dapatkan Kode</span>
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleSubmitExtend}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
        >
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900 space-y-1">
            <p className="font-semibold">Syarat Wajib Perpanjangan Waktu:</p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>Sudah memakai ruangan <strong>lebih dari 1 jam (&gt; 60 menit)</strong>.</li>
              <li>Slot jam berikutnya belum di-booking mahasiswa lain.</li>
              <li>Maksimal 1x perpanjangan (maks. 2 jam) & tidak melewati 17:00.</li>
              <li>
                Wajib memakai <strong>identitas perwakilan berbeda</strong> dan{' '}
                <strong>menukar KTM</strong> di resepsionis Lt. 9.
              </li>
            </ul>
          </div>

          {activeRoomsForExtend.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              Tidak ada ruangan yang berstatus <strong>Sedang Dipakai</strong> saat ini.
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pilih Ruangan yang Sedang Dipakai *
                </label>
                <select
                  value={selectedExtendBooking?.id || ''}
                  onChange={(e) => setSelectedActiveId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {activeRoomsForExtend.map((b) => {
                    const elapsed = timeToMinutes(simTime) - timeToMinutes(b.startTime);
                    return (
                      <option key={b.id} value={b.id}>
                        RUDIS {b.roomId} ({b.startTime}–{b.endTime}) • Kode {b.bookingCode} •
                        Berjalan {Math.max(0, elapsed)} menit
                      </option>
                    );
                  })}
                </select>
                {selectedExtendBooking && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      Peminjam awal NIM{' '}
                      <strong className="font-mono">
                        {selectedExtendBooking.representativeNim}
                      </strong>{' '}
                      • Durasi berjalan:{' '}
                      <strong>
                        {Math.max(
                          0,
                          timeToMinutes(simTime) - timeToMinutes(selectedExtendBooking.startTime)
                        )}{' '}
                        menit
                      </strong>
                    </span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tambahan Durasi Perpanjangan *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[1, 2].map((hr) => (
                      <button
                        key={hr}
                        type="button"
                        onClick={() => setExtendHours(hr as 1 | 2)}
                        className={`rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                          extendHours === hr
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        +{hr} Jam
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jumlah Anggota Saat Ini (Min. 3) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={memberCount}
                    onChange={(e) => setMemberCount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Perwakilan Baru (Sesuai KTM Baru) *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    No. Telepon Perwakilan Baru *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!student}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 disabled:from-gray-300 disabled:to-gray-300 disabled:shadow-none disabled:cursor-not-allowed transition-all cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Ajukan Perpanjangan Waktu</span>
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-12 text-center text-sm text-slate-500">
          Memuat halaman booking...
        </div>
      }
    >
      <BookingContent />
    </Suspense>
  );
}
