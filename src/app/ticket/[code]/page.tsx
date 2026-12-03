'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  KeyRound,
  Monitor,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';

export default function TicketPage() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(params.code || '').toUpperCase();
  const { bookings, isReady } = useRudis();

  if (!isReady) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center text-sm text-slate-500">
        Memuat tiket...
      </div>
    );
  }

  const booking = bookings.find((b) => b.bookingCode.toUpperCase() === code);

  if (!booking) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center space-y-4">
        <XCircle className="mx-auto h-12 w-12 text-rose-500" />
        <h1 className="text-xl font-bold text-slate-900">Tiket {code} Tidak Ditemukan</h1>
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F294A] px-4 py-2 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Jadwal
        </Link>
      </div>
    );
  }

  const statusMeta = {
    waiting_confirmation: {
      label: 'Menunggu Konfirmasi & Pengambilan Kunci di Lt. 9',
      cls: 'bg-amber-100 text-amber-900 border-amber-300',
    },
    waiting_extend: {
      label: 'Menunggu Konfirmasi Perpanjangan & Tukar KTM di Lt. 9',
      cls: 'bg-blue-100 text-blue-900 border-blue-300',
    },
    active: {
      label: 'Kunci Diserahkan — Ruangan Sedang Dipakai',
      cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    },
    completed: {
      label: 'Selesai — Kunci & KTM Sudah Kembali',
      cls: 'bg-slate-100 text-slate-700 border-slate-300',
    },
    cancelled: {
      label: 'Dibatalkan / Dihanguskan',
      cls: 'bg-rose-100 text-rose-800 border-rose-300',
    },
  }[booking.status];

  return (
    <div className="mx-auto max-w-xl px-4 py-8 space-y-6">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Kembali ke Jadwal Ruangan
      </Link>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* Ticket Header */}
        <div className="bg-[#0F294A] p-6 text-center text-white space-y-2">
          <p className="text-xs uppercase tracking-widest text-blue-200">
            Kode Booking RUDIS
          </p>
          <p className="font-mono text-4xl font-extrabold tracking-wider">
            {booking.bookingCode}
          </p>
          <div className="pt-1">
            <span
              className={`inline-block rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.cls}`}
            >
              {statusMeta.label}
            </span>
          </div>
        </div>

        {/* Details */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-xs border border-slate-100">
            <div>
              <p className="text-slate-500">Ruangan</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                RUDIS {booking.roomId}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Waktu Pemakaian</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                {booking.startTime} – {booking.pendingExtendEndTime || booking.endTime} WIB
              </p>
            </div>
            <div>
              <p className="text-slate-500">Perwakilan</p>
              <p className="mt-0.5 font-semibold text-slate-800">
                {booking.pendingExtendName || booking.representativeName}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                {booking.pendingExtendNim || booking.representativeNim}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Jumlah Anggota</p>
              <p className="mt-0.5 font-semibold text-slate-800">
                {booking.pendingExtendMemberCount || booking.memberCount} Orang
              </p>
            </div>
          </div>

          {/* Checklist Lt 9 */}
          <div className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F294A]">
              <ClipboardCheck className="h-4 w-4 text-blue-600" />
              <span>Langkah Wajib di Resepsionis Lt. 9</span>
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                <Monitor className="h-5 w-5 shrink-0 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">
                    1. Isi Data Mahasiswa di Komputer Perpustakaan
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    Seluruh {booking.pendingExtendMemberCount || booking.memberCount} anggota
                    yang masuk ruangan wajib mengisi Data Mahasiswa di komputer aset kampus.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                <CreditCard className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">
                    2.{' '}
                    {booking.status === 'waiting_extend'
                      ? 'Tukar KTM dengan KTM Perwakilan Baru'
                      : 'Tunjukkan Kode & Titipkan KTM Asli'}
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {booking.status === 'waiting_extend'
                      ? `Petugas akan menukar KTM lama (${booking.ktmHeldByName}) dengan KTM ${booking.pendingExtendName}.`
                      : `Perwakilan (${booking.representativeName}) wajib menitipkan KTM asli di meja resepsionis sebelum menerima kunci.`}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                <KeyRound className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-slate-900">
                    3. Verifikasi Petugas & Terima Kunci
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    Petugas akan mengkonfirmasi kode ini di Dashboard Petugas lalu menyerahkan kunci RUDIS {booking.roomId}.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Shortcut demo for testing */}
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Ingin simulasi petugas menerima tiket ini?
            </span>
            <Link
              href="/staff"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-4 py-2 font-bold text-white shadow-md transition self-start sm:self-auto"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Buka Portal Karyawan
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
