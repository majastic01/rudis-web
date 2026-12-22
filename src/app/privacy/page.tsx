'use client';

import Link from 'next/link';
import { ArrowLeft, Database, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { StudentShell } from '@/components/StudentShell';

export default function PrivacyPolicyPage() {
  return (
    <StudentShell breadcrumb="Kebijakan Privasi (UU PDP)" mobileTitle="Kebijakan Privasi">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0055A5] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Jadwal RUDIS</span>
          </Link>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Kebijakan Privasi &amp; Pelindungan Data RUDIS
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Disusun mengacu pada prinsip <strong>UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP)</strong> untuk layanan Ruang Diskusi Perpustakaan Universitas Pertamina.
          </p>
        </div>

        <section className="rudis-card p-5 sm:p-6 space-y-5 text-xs sm:text-sm leading-relaxed text-[#334155]">
          <div className="flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#0055A5] mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                1. Pengendali &amp; Tujuan Pemrosesan Data
              </h2>
              <p>
                <strong>Perpustakaan Universitas Pertamina</strong> merupakan Pengendali Data
                operasional RUDIS, sedangkan <strong>Tim Majastic</strong> membantu penyediaan
                sistem teknis secara kolaboratif. Data yang Anda kirimkan{' '}
                <strong>hanya digunakan</strong> untuk verifikasi identitas mahasiswa, pencatatan
                serah-terima kunci ruangan, pengingat jadwal/pengembalian kunci, dan arsip
                sirkulasi perpustakaan.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Database className="h-5 w-5 shrink-0 text-[#0055A5] mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                2. Data yang Dikumpulkan &amp; Privasi Publik
              </h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  <strong>Verifikasi Login:</strong> NIM dan email kampus resmi (
                  <code className="font-mono text-xs">@student.universitaspertamina.ac.id</code>).
                </li>
                <li>
                  <strong>Formulir Sirkulasi RUDIS:</strong> Nama, Program Studi, Email Aktif,
                  Nomor WhatsApp Penanggung Jawab, Keperluan Kegiatan, Jumlah Anggota, Jam &amp;
                  Ruangan, serta jenis Kartu Jaminan.
                </li>
                <li>
                  <strong>Tampilan Publik:</strong> Papan Ruang Kosong (<code>/</code>) dan halaman
                  Perpanjangan hanya menampilkan status ruangan dan rentang jam terpakai—tidak
                  pernah menampilkan NIM, nama, email, atau nomor telepon peminjam lain.
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 shrink-0 text-[#0055A5] mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                3. Keamanan Teknis &amp; Enkripsi
              </h2>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  Atribut pribadi sensitif (<strong>Nama Lengkap, Email Aktif, Nomor WhatsApp, dan Keperluan Kegiatan</strong>) disimpan di database operasional dalam bentuk terenkripsi{' '}
                  <code>AES-256-GCM</code>.
                </li>
                <li>
                  Sesi login menggunakan cookie <code>HttpOnly</code> bertanda tangan kriptografis{' '}
                  <code>HMAC-SHA256</code> dan kontrol akses berbasis peran (hanya petugas
                  perpustakaan terautentikasi yang dapat melihat daftar peminjam).
                </li>
              </ul>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Trash2 className="h-5 w-5 shrink-0 text-[#0055A5] mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
                4. Masa Retensi 7 Hari &amp; Hak Penghapusan Data
              </h2>
              <p>
                Arsip sirkulasi resmi disimpan pada spreadsheet terbatas (<em>Restricted</em>) milik
                Perpustakaan saat penyerahan kunci. Untuk meminimalkan penyimpanan data di database
                web, seluruh catatan transaksi final dan data profil sementara pada server aplikasi
                <strong> otomatis dihapus setelah 7 hari</strong> apabila sudah tidak memiliki sesi
                aktif.
              </p>
              <p>
                Mahasiswa berhak mengajukan permintaan koreksi atau penghapusan data pribadi dengan
                menghubungi petugas di <strong>Meja Sirkulasi Perpustakaan Lantai 9</strong>.
              </p>
            </div>
          </div>
        </section>
      </div>
    </StudentShell>
  );
}
