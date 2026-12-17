import type { Metadata } from 'next';
import { Geist_Mono, Poppins } from 'next/font/google';
import './globals.css';
import { RudisProvider } from '@/context/RudisContext';

const poppins = Poppins({
  variable: '--font-poppins',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'RUDIS — Layanan Ruang Diskusi Perpustakaan',
  description:
    'Sistem peminjaman, booking, dan monitor ketersediaan 12 Ruang Diskusi (RUDIS) Perpustakaan Universitas Pertamina.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      className={`${poppins.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F4F7FB] text-[#0F172A]">
        <RudisProvider>{children}</RudisProvider>
      </body>
    </html>
  );
}
