import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { RudisProvider } from '@/context/RudisContext';
import { Navbar } from '@/components/Navbar';
import { DemoControlPill } from '@/components/DemoControlPill';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'RUDIS — Peminjaman Ruang Diskusi Perpustakaan Universitas Pertamina',
  description:
    'Sistem peminjaman, booking, dan ketersediaan real-time Ruang Diskusi (RUDIS) Perpustakaan Universitas Pertamina oleh Tim Majastic.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-white text-gray-900">
        <RudisProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <footer className="border-t border-gray-200 bg-gray-900 py-8 text-gray-400">
            <div className="mx-auto max-w-7xl px-4 md:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
              <div>
                <p className="text-sm font-bold text-white">
                  RUDIS — Perpustakaan Universitas Pertamina
                </p>
                <p className="mt-1">
                  Lantai 7 & 8 (10 Ruang Diskusi) • Resepsionis & Pengambilan Kunci di Lantai 9
                </p>
              </div>
              <div className="text-center sm:text-right">
                <p>
                  Built by{' '}
                  <span className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">
                    Majastic
                  </span>{' '}
                  • Kolaborasi Uji Coba Sukarela
                </p>
                <p className="mt-1 text-gray-500">
                  Karyawan Perpustakaan?{' '}
                  <a href="/staff/login" className="text-blue-400 hover:underline font-medium">
                    Masuk ke Portal Resepsionis →
                  </a>
                </p>
              </div>
            </div>
          </footer>
          <DemoControlPill />
        </RudisProvider>
      </body>
    </html>
  );
}
