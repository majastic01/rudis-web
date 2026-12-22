'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Clock,
  DoorOpen,
  FileText,
  Home,
  Info,
  LogOut,
  MapPin,
  Menu,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { CLOSE_TIME, isWorkingDay, OPEN_TIME, timeToMinutes } from '@/lib/time';

interface StudentShellProps {
  breadcrumb: string;
  mobileTitle?: string;
  children: React.ReactNode;
}

export function BrandDivider() {
  return <div className="h-px w-full bg-[#DCE3EC]" />;
}

interface NavItem {
  label: string;
  href: string;
  active: boolean;
  externalAnchor?: boolean;
  dot?: boolean;
  icon: React.ReactNode;
}

export function StudentShell({
  breadcrumb,
  children,
}: StudentShellProps) {
  const pathname = usePathname();
  const { student, logoutStudent, myBooking, currentDay, currentTime } = useRudis();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeTicket =
    student && myBooking && myBooking.status !== 'cancelled' ? myBooking : undefined;
  const ticketHref = activeTicket ? `/ticket/${activeTicket.bookingCode}` : '/ticket';
  const workingDay = isWorkingDay(currentDay);
  const nowMin = timeToMinutes(currentTime);
  const isOpenNow =
    workingDay && nowMin >= timeToMinutes(OPEN_TIME) && nowMin < timeToMinutes(CLOSE_TIME);

  const navItems: NavItem[] = student
    ? [
        {
          label: 'Jadwal Ruang',
          href: '/',
          active: pathname === '/',
          icon: <CalendarClock className="h-4 w-4" />,
        },
        {
          label: 'Booking Baru',
          href: '/booking',
          active: pathname.startsWith('/booking'),
          icon: <BookOpen className="h-4 w-4" />,
        },
        {
          label: 'Perpanjang',
          href: '/extend',
          active: pathname.startsWith('/extend'),
          icon: <RefreshCw className="h-4 w-4" />,
        },
        {
          label: 'Tiket Saya',
          href: ticketHref,
          active: pathname.startsWith('/ticket'),
          dot: Boolean(activeTicket),
          icon: <Ticket className="h-4 w-4" />,
        },
        {
          label: 'Aturan',
          href: '/rules',
          active: pathname.startsWith('/rules'),
          icon: <FileText className="h-4 w-4" />,
        },
      ]
    : [
        {
          label: 'Jadwal Ruang',
          href: '/',
          active: pathname === '/',
          icon: <CalendarClock className="h-4 w-4" />,
        },
        {
          label: 'Walk-in Lt. 9',
          href: '/api/walkin/enter?mode=booking',
          active: pathname.startsWith('/w/') || pathname.startsWith('/walkin'),
          externalAnchor: true,
          icon: <QrCode className="h-4 w-4" />,
        },
        {
          label: 'Aturan',
          href: '/rules',
          active: pathname.startsWith('/rules'),
          icon: <FileText className="h-4 w-4" />,
        },
        {
          label: 'Privasi',
          href: '/privacy',
          active: pathname.startsWith('/privacy'),
          icon: <ShieldCheck className="h-4 w-4" />,
        },
      ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FA] text-[#111827]">
      {/* Top Perpusnas Bar + Main Navbar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#DCE3EC]">
        <div className="h-[3px] w-full rudis-accent-bar" />

        {/* Main Navbar Row (Hanya di Halaman Peminjaman) */}
        <div className="mx-auto max-w-6xl px-4 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Left: RUDIS Brand */}
          <Link href="/" className="flex items-center gap-2.5 min-w-0 group shrink-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0055A5] text-white transition-colors group-hover:bg-[#004689]">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-sm sm:text-base font-bold tracking-tight text-[#111827]">
                RUDIS Perpustakaan
              </p>
              <p className="hidden sm:block text-[11px] font-medium text-[#475569]">
                Layanan Ruang Diskusi • Lt. 7 &amp; 8
              </p>
            </div>
          </Link>

          {/* Center: Desktop Clean Underline Tabs */}
          <nav
            aria-label="Navigasi Peminjaman RUDIS"
            className="hidden lg:flex items-center gap-1 self-stretch"
          >
            {navItems.map((item) => {
              const cls = `relative inline-flex items-center gap-1.5 px-2.5 xl:px-3 text-xs font-medium whitespace-nowrap transition-colors self-stretch ${
                item.active
                  ? 'text-[#0055A5] font-semibold'
                  : 'text-[#475569] hover:text-[#111827] hover:bg-[#EFF3F8]/70'
              }`;
              const inner = (
                <>
                  <span>{item.label}</span>
                  {item.dot && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#008751]"
                      title="Ada tiket aktif"
                    />
                  )}
                  {item.active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t-full bg-[#0055A5]" />
                  )}
                </>
              );

              if (item.externalAnchor) {
                return (
                  <a key={item.label} href={item.href} className={cls}>
                    {inner}
                  </a>
                );
              }
              return (
                <Link key={item.label} href={item.href} className={cls}>
                  {inner}
                </Link>
              );
            })}
          </nav>

          {/* Right: Auth / Profile Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {student ? (
              <div className="flex items-center gap-2 rounded-full border border-[#DCE3EC] bg-[#EFF3F8]/70 pl-1.5 pr-2 py-1">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0055A5] text-[11px] font-bold text-white">
                  {student.initials}
                </div>
                <div className="hidden xl:block min-w-0 leading-tight">
                  <p className="text-xs font-semibold text-[#111827] truncate max-w-[130px]">
                    {student.name}
                  </p>
                  <p className="text-[10px] font-mono text-[#475569]">NIM {student.nim}</p>
                </div>
                <button
                  type="button"
                  onClick={logoutStudent}
                  title="Keluar akun mahasiswa"
                  className="shrink-0 rounded-full p-1 text-slate-500 hover:bg-white hover:text-[#111827] cursor-pointer transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="rudis-btn-primary inline-flex shrink-0 items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap"
              >
                <User className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden min-[400px]:inline">Login Mahasiswa</span>
                <span className="min-[400px]:hidden">Masuk</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#DCE3EC] bg-white text-[#111827] hover:bg-[#EFF3F8] cursor-pointer transition-colors"
              aria-label="Toggle menu navigasi"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden rudis-animate-fade border-t border-[#DCE3EC] bg-white px-4 py-3.5 space-y-3">
            <div className="flex items-center justify-between rounded-lg bg-[#EFF3F8] px-3 py-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#111827]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isOpenNow ? 'bg-[#008751]' : 'bg-rose-500'
                  }`}
                />
                {isOpenNow
                  ? 'Buka • 08:00–17:00 WIB'
                  : workingDay
                  ? 'Tutup • Buka 08:00–17:00 WIB'
                  : `${currentDay} Tutup`}
              </span>
              <span className="font-mono text-[#475569]">{currentTime} WIB</span>
            </div>

            <nav className="grid grid-cols-1 gap-1">
              {navItems.map((item) => {
                const cls = `flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors ${
                  item.active
                    ? 'bg-[#EDF4FA] text-[#004B93]'
                    : 'text-[#475569] hover:bg-[#EFF3F8] hover:text-[#111827]'
                }`;
                const inner = (
                  <>
                    <span className="flex items-center gap-2.5">
                      <span className={item.active ? 'text-[#0055A5]' : 'text-slate-400'}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </span>
                    {item.dot && <span className="h-2 w-2 rounded-full bg-[#008751]" />}
                  </>
                );
                if (item.externalAnchor) {
                  return (
                    <a
                      key={item.label}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cls}
                    >
                      {inner}
                    </a>
                  );
                }
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cls}
                  >
                    {inner}
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-[#DCE3EC] pt-3 flex items-center gap-1.5 text-[11px] text-[#475569]">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#0055A5]" />
              <span>Konfirmasi kunci maks. 5 menit (kunci slot H-30m)</span>
            </div>
          </div>
        )}
      </header>

      {/* Secondary Subpage Breadcrumb (Tidak tampil di halaman utama '/') */}
      {pathname !== '/' && (
        <div className="border-b border-[#DCE3EC]/80 bg-white/70">
          <div className="mx-auto max-w-6xl px-4 lg:px-8 py-2 flex items-center justify-between gap-2 text-xs text-[#475569]">
            <nav className="flex items-center gap-1.5 min-w-0 truncate">
              <Link
                href="/"
                className="inline-flex items-center gap-1 hover:text-[#0055A5] transition-colors shrink-0"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Beranda</span>
              </Link>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
              <span className="font-semibold text-[#111827] truncate">{breadcrumb}</span>
            </nav>
            <span className="hidden sm:inline text-[11px] font-medium text-[#475569] shrink-0">
              Sirkulasi Lantai 9
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 px-4 lg:px-8 py-6 lg:py-8">
        <div className="rudis-animate-fade-up mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Proper Institutional Footer (Hanya Halaman Peminjaman & Publik) */}
      <footer className="border-t border-[#DCE3EC] bg-white">
        <div className="mx-auto max-w-6xl px-4 lg:px-8 py-6 sm:py-7">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            {/* Left: Library Service Info */}
            <div className="space-y-2.5 max-w-xl">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0055A5] text-white">
                  <DoorOpen className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#111827] leading-tight">
                    RUDIS — Layanan Ruang Diskusi Perpustakaan
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#0055A5] shrink-0" />
                  <span>Ruang Lt. 7 &amp; 8 • Meja Sirkulasi Lt. 9</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#008751] shrink-0" />
                  <span>Senin–Jumat, 08:00–17:00 WIB</span>
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-[#64748B]">
                Minimal 3 anggota • Durasi maks. 2 jam • Wajib isi SIUP &amp; titip Kartu Jaminan
                (KTM/KTP/SIM) saat ambil kunci di Sirkulasi Lt. 9.
              </p>
            </div>

            {/* Right: Navigation Links + Developed by Majastic Button */}
            <div className="flex flex-col sm:flex-row lg:flex-col sm:items-center lg:items-end justify-between gap-4 w-full lg:w-auto shrink-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#475569]">
                <Link href="/" className="hover:text-[#0055A5] transition-colors">
                  Jadwal Ruang
                </Link>
                <Link href="/rules" className="hover:text-[#0055A5] transition-colors">
                  Aturan Peminjaman
                </Link>
                <Link href="/privacy" className="hover:text-[#0055A5] transition-colors">
                  Privasi (UU PDP)
                </Link>
              </div>

              <a
                href="https://majasticstudio.com"
                target="_blank"
                rel="noopener noreferrer"
                title="Kunjungi website resmi Majastic Studio (majasticstudio.com)"
                className="group inline-flex w-full sm:w-auto items-center justify-between sm:justify-start gap-3 rounded-xl border border-[#DCE3EC] bg-[#F8FAFC] px-3.5 py-2 transition-all duration-200 ease-out hover:border-[#0055A5]/45 hover:bg-[#EDF4FA] hover:shadow-sm hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
              >
                <div className="flex items-center gap-3">
                  <div className="text-left leading-tight">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#64748B] group-hover:text-[#003F7D] transition-colors">
                      Developed by:
                    </span>
                    <span className="block text-[11px] font-semibold text-[#111827] group-hover:text-[#0055A5] transition-colors">
                      majasticstudio.com
                    </span>
                  </div>
                  <Image
                    src="/logonobg.png"
                    alt="Majastic Studio"
                    width={312}
                    height={418}
                    className="h-9 w-auto object-contain transition-transform duration-200 ease-out group-hover:scale-105"
                  />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-400 shrink-0 transition-all duration-200 ease-out group-hover:text-[#0055A5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#DCE3EC]/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#64748B] text-center sm:text-left">
            <span>
              RUDIS Perpustakaan • Sistem Layanan Peminjaman Ruang Diskusi
            </span>
            <span>
              Data pribadi terenkripsi &amp; retensi 7 hari sesuai Kebijakan Privasi
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
