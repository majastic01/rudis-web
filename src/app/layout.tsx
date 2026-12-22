import type { Metadata } from 'next';
import { Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { RudisProvider } from '@/context/RudisContext';

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const geistMono = Geist_Mono({
  variable: '--font-mono',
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
      className={`${plusJakartaSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F5F7FA] text-[#111827] antialiased">
        <RudisProvider>{children}</RudisProvider>
      </body>
    </html>
  );
}
