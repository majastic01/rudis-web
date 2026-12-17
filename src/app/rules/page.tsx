'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  Clock,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { StudentShell } from '@/components/StudentShell';

export default function RulesPage() {
  return (
    <StudentShell breadcrumb="Aturan Peminjaman RUDIS" mobileTitle="Aturan RUDIS">
      <div className="space-y-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Aturan &amp; Tata Tertib Peminjaman RUDIS
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Panduan lengkap penggunaan <strong>12 Ruang Diskusi (Lantai 7 &amp; 8)</strong> dan
            prosedur pengambilan kunci di Resepsionis Lantai 9.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-1 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#EDF7FF] text-[#0270D6]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                1. Syarat &amp; Ketentuan Umum
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Wajib login menggunakan email mahasiswa{' '}
                <strong className="text-[#0F172A]">@student.universitaspertamina.ac.id</strong>{' '}
                dengan verifikasi OTP Outlook.
              </li>
              <li>
                • Jumlah anggota kelompok minimal{' '}
                <strong className="text-[#0F172A]">3 orang</strong> dalam satu sesi peminjaman.
              </li>
              <li>
                • Jam operasional peminjaman berlaku pada hari kerja{' '}
                <strong className="text-[#0F172A]">Senin–Jumat pukul 08:00–17:00 WIB</strong>{' '}
                (hanya untuk hari yang sama).
              </li>
            </ul>
          </article>

          {/* Card 2 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-2 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D9EEFF] text-[#0058B8]">
                <Clock className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                2. Batas Durasi &amp; Waktu
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Jam mulai dapat dipilih bebas dalam satuan menit (
                <strong className="font-mono text-[#0F172A]">HH:MM</strong>).
              </li>
              <li>
                • Durasi maksimal per pengajuan adalah{' '}
                <strong className="text-[#0F172A]">2 jam (120 menit)</strong> dan tidak
                melewati pukul 17:00 WIB.
              </li>
              <li>
                • Status NIM akan otomatis direset setelah sesi selesai atau dibatalkan oleh
                staf, sehingga dapat meminjam kembali di hari yang sama.
              </li>
            </ul>
          </article>

          {/* Card 3 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-3 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#92400E]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                3. Pengambilan Kunci di Lt. 9
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Batas waktu peringatan konfirmasi di Resepsionis Lantai 9 adalah{' '}
                <strong className="text-[#92400E]">10 menit</strong> setelah booking awal
                dibuat.
              </li>
              <li>
                • Seluruh anggota wajib mengisi{' '}
                <strong className="text-[#0F172A]">Data Mahasiswa</strong> di komputer
                perpustakaan Lantai 9.
              </li>
              <li>
                • Penanggung jawab wajib menyerahkan{' '}
                <strong className="text-[#0F172A]">Kartu Jaminan asli (KTM / KTP / SIM)</strong>{' '}
                untuk ditukar dengan kunci ruangan.
              </li>
            </ul>
          </article>

          {/* Card 4 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-4 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#991B1B]">
                <ArrowLeftRight className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                4. Perpanjangan &amp; Pembatalan
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Perpanjangan (Extend) hanya boleh{' '}
                <strong className="text-[#0F172A]">1 kali</strong> (maks. +2 jam) oleh{' '}
                <strong className="text-[#0F172A]">perwakilan baru yang berbeda</strong> jika
                slot berikutnya kosong.
              </li>
              <li>
                • Konfirmasi penukaran Kartu Jaminan penanggung jawab baru di Lantai 9 maksimal{' '}
                <strong className="text-[#92400E]">5 menit</strong>.
              </li>
              <li>
                • Keterlambatan melewati batas peringatan berisiko booking dihanguskan secara
                manual oleh staf perpustakaan.
              </li>
            </ul>
          </article>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-white px-5 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Jadwal</span>
          </Link>
          <Link
            href="/booking"
            className="rudis-btn-primary inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold"
          >
            <CalendarClock className="h-4 w-4" />
            <span>Booking Sekarang</span>
          </Link>
        </div>
      </div>
    </StudentShell>
  );
}
