'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  Clock,
  KeyRound,
  Lock,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { StudentShell } from '@/components/StudentShell';
import { useRudis } from '@/context/RudisContext';

export default function RulesPage() {
  const { student } = useRudis();

  return (
    <StudentShell breadcrumb="Aturan Peminjaman RUDIS" mobileTitle="Aturan RUDIS">
      <div className="space-y-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Aturan &amp; Tata Tertib Peminjaman RUDIS
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Panduan lengkap penggunaan <strong>12 Ruang Diskusi (Lantai 7 &amp; 8)</strong>,
            jalur Booking Login OTP, jalur Walk-in QR Sirkulasi, dan prosedur di Lantai 9.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-1 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#EDF4FA] text-[#0055A5]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                1. Syarat &amp; Ketentuan Umum
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Pendaftaran reguler menggunakan email mahasiswa{' '}
                <strong className="text-[#0F172A] break-all">
                  @student.universitaspertamina.ac.id
                </strong>{' '}
                dengan verifikasi OTP Outlook (mendukung opsi <em>Ingat Perangkat 7 Hari</em>).
              </li>
              <li>
                • Jumlah anggota kelompok minimal{' '}
                <strong className="text-[#0F172A]">3 orang</strong> dalam satu sesi peminjaman.
              </li>
              <li>
                • Jam operasional berlaku pada hari kerja{' '}
                <strong className="text-[#0F172A]">Senin–Jumat pukul 08:00–17:00 WIB</strong>{' '}
                (khusus hari yang sama).
              </li>
            </ul>
          </article>

          {/* Card 2 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-2 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D9E7F4] text-[#003F7D]">
                <Clock className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                2. Batas Durasi &amp; Reset NIM
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Jam mulai dapat dipilih bebas dalam satuan menit (
                <strong className="font-mono text-[#0F172A]">HH:MM</strong>) hingga jam tutup
                17:00 WIB.
              </li>
              <li>
                • Durasi maksimal per pengajuan adalah{' '}
                <strong className="text-[#0F172A]">2 jam (120 menit)</strong>.
              </li>
              <li>
                • Status NIM otomatis di-reset setelah sesi selesai (kunci kembali) atau
                dibatalkan staff, sehingga dapat meminjam kembali di hari yang sama.
              </li>
            </ul>
          </article>

          {/* Card 3 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-3 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#92400E]">
                <KeyRound className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                3. Pengambilan Kunci &amp; SIUP (Lt. 9)
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Batas peringatan konfirmasi booking reguler di Sirkulasi Lt. 9 adalah{' '}
                <strong className="text-[#92400E]">5 menit</strong> sejak jam mulai sesi yang
                terjadwal.
              </li>
              <li>
                • Booking reguler baru terkunci permanen{' '}
                <strong className="text-[#0F172A]">30 menit sebelum jam mulai (H-30m)</strong>.
                Selama masih berstatus <em>Tentatif</em> (&gt; 30 menit sebelumnya), pemakaian
                langsung (Walk-in) di Sirkulasi dapat menggeser jadwal tersebut maju.
              </li>
              <li>
                • Seluruh anggota wajib mengisi{' '}
                <strong className="text-[#0F172A]">Data Mahasiswa (SIUP)</strong> di komputer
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
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#991B1B]">
                <ArrowLeftRight className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                4. Perpanjangan &amp; Pembatalan Manual
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Perpanjangan (<em>Extend</em>) maksimal{' '}
                <strong className="text-[#0F172A]">1 kali</strong> (maks. +2 jam) setelah pemakaian
                berjalan <strong className="text-[#0F172A]">&gt; 1 jam</strong> dan slot berikutnya
                belum dibooking.
              </li>
              <li>
                • Wajib menggunakan{' '}
                <strong className="text-[#0F172A]">NIM perwakilan baru yang berbeda</strong> (pada
                jalur login menggunakan <strong>OTP Surat Kuasa</strong> tanpa perlu logout akun
                awal) serta menukar KTM di Lt. 9 (peringatan{' '}
                <strong className="text-[#92400E]">5 menit</strong>).
              </li>
              <li>
                • Keterlambatan melewati batas peringatan tidak otomatis batal, namun berisiko
                dihanguskan secara manual oleh staff perpustakaan.
              </li>
            </ul>
          </article>

          {/* Card 5 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-5 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <QrCode className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                5. Jalur Walk-in QR Harian (Tanpa Login)
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Khusus mahasiswa yang sudah berada di meja sirkulasi Lt. 9 (misal mahasiswa baru atau
                kendala Outlook) melalui QR harian yang berganti otomatis pukul{' '}
                <strong className="text-[#0F172A]">00:00 WIB</strong>.
              </li>
              <li>
                • Bersifat konsisten non-hybrid (sesi Walk-in diperpanjang lewat tab Perpanjangan
                Walk-in) dengan batas peringatan konfirmasi{' '}
                <strong className="text-[#92400E]">30 detik</strong>.
              </li>
              <li>
                • Pemakaian Walk-in memprioritaskan mahasiswa di Sirkulasi dan dapat menggeser
                booking reguler yang masih <strong>Tentatif</strong> (belum H-30 menit).
              </li>
              <li>
                • Jam mulai resmi peminjaman Walk-in dicatat tepat saat kunci diserahkan oleh
                petugas perpustakaan.
              </li>
            </ul>
          </article>

          {/* Card 6 */}
          <article className="rudis-card-interactive rudis-animate-fade-up rudis-stagger-5 p-5 space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                6. Privasi &amp; Retensi Data 7 Hari
              </h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#475569]">
              <li>
                • Data pribadi sensitif dienkripsi (<code className="font-mono">AES-256-GCM</code>)
                dan papan publik hanya menampilkan status serta rentang waktu terpakai.
              </li>
              <li>
                • Data di server aplikasi dibersihkan otomatis setelah{' '}
                <strong className="text-[#0F172A]">7 hari</strong>, sementara arsip sirkulasi
                dikelola Perpustakaan.{' '}
                <Link href="/privacy" className="font-semibold text-[#0055A5] underline">
                  Baca Kebijakan Privasi &rarr;
                </Link>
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
            href={student ? '/booking' : '/login'}
            className="rudis-btn-primary inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold"
          >
            <CalendarClock className="h-4 w-4" />
            <span>{student ? 'Booking Sekarang' : 'Login & Booking'}</span>
          </Link>
        </div>
      </div>
    </StudentShell>
  );
}
