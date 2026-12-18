'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  DoorOpen,
  FileText,
  Home,
  Info,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { isWorkingDay } from '@/lib/time';

interface StudentShellProps {
  breadcrumb: string;
  mobileTitle?: string;
  children: React.ReactNode;
}

export function BrandDivider() {
  return <div className="h-px w-full bg-gradient-to-r from-transparent via-slate-200 to-transparent" />;
}

export function StudentShell({
  breadcrumb,
  mobileTitle = 'RUDIS',
  children,
}: StudentShellProps) {
  const pathname = usePathname();
  const { student, logoutStudent, myBooking, currentDay } = useRudis();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loanMenuOpen, setLoanMenuOpen] = useState(true);

  const activeTicket =
    student && myBooking && myBooking.status !== 'cancelled' ? myBooking : undefined;

  const ticketHref = activeTicket ? `/ticket/${activeTicket.bookingCode}` : '/ticket';
  const workingDay = isWorkingDay(currentDay);
  const showSidebar = Boolean(student);

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="p-5 space-y-5">
        {/* Brand Header (Electric Azure) */}
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/"
            onClick={() => setDrawerOpen(false)}
            className="flex items-center gap-3 group"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#058EFF] to-[#026AD4] text-white shadow-[0_4px_12px_rgba(5,142,255,0.3)] group-hover:scale-105 transition-transform">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold leading-5 tracking-tight text-slate-900">
                RUDIS
              </p>
              <p className="text-[11px] font-medium text-slate-500">
                Ruang Diskusi • 08:00–17:00
              </p>
            </div>
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 cursor-pointer transition"
              aria-label="Tutup menu navigasi"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <BrandDivider />

        {/* Nav Menu Mahasiswa */}
        <nav className="space-y-1.5">
          <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            MENU UTAMA
          </p>

          <Link
            href="/"
            onClick={() => setDrawerOpen(false)}
            className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
              pathname === '/'
                ? 'bg-blue-50/90 text-blue-700 font-semibold ring-1 ring-inset ring-blue-600/15 shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            {pathname === '/' && (
              <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-blue-600" />
            )}
            <CalendarClock
              className={`h-4 w-4 ${pathname === '/' ? 'text-blue-600' : 'text-slate-400'}`}
            />
            <span>Jadwal Real-time</span>
          </Link>

          {/* Dropdown Peminjaman */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setLoanMenuOpen((v) => !v)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all cursor-pointer ${
                pathname.startsWith('/booking') ||
                pathname.startsWith('/extend') ||
                pathname.startsWith('/ticket')
                  ? 'bg-slate-100/90 text-slate-900 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3">
                <BookOpen className="h-4 w-4 text-blue-600" />
                <span>Peminjaman</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  loanMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {loanMenuOpen && (
              <div className="rudis-animate-fade ml-5 space-y-1 border-l-2 border-slate-100 pl-3">
                <Link
                  href="/booking"
                  onClick={() => setDrawerOpen(false)}
                  className={`block rounded-lg px-2.5 py-2 text-xs transition ${
                    pathname.startsWith('/booking')
                      ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/15'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  Booking Baru
                </Link>
                <Link
                  href="/extend"
                  onClick={() => setDrawerOpen(false)}
                  className={`block rounded-lg px-2.5 py-2 text-xs transition ${
                    pathname.startsWith('/extend')
                      ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/15'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  Perpanjang Durasi
                </Link>
                <Link
                  href={ticketHref}
                  onClick={() => setDrawerOpen(false)}
                  className={`block rounded-lg px-2.5 py-2 text-xs transition ${
                    pathname.startsWith('/ticket')
                      ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/15'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  Cek Tiket Booking
                </Link>
              </div>
            )}
          </div>

          <Link
            href="/rules"
            onClick={() => setDrawerOpen(false)}
            className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
              pathname === '/rules'
                ? 'bg-blue-50/90 text-blue-700 font-semibold ring-1 ring-inset ring-blue-600/15 shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
            }`}
          >
            {pathname === '/rules' && (
              <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-blue-600" />
            )}
            <FileText
              className={`h-4 w-4 ${pathname === '/rules' ? 'text-blue-600' : 'text-slate-400'}`}
            />
            <span>Aturan Peminjaman</span>
          </Link>
        </nav>
      </div>

      {/* Bottom Lt. 9 Info & Staff Link */}
      <div className="border-t border-slate-200/70 p-4 space-y-3">
        <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/40 border border-slate-200/70 p-3.5 space-y-1.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <Info className="h-3.5 w-3.5 text-blue-600" />
            <span>Sirkulasi Lt. 9</span>
          </p>
          <p className="text-[11px] leading-relaxed text-slate-600">
            Ambil kunci maks. <strong className="text-slate-800">10 menit</strong> setelah
            booking dengan menukar Kartu Jaminan &amp; isi Data Mahasiswa.
          </p>
        </div>

        <Link
          href="/staff/login"
          onClick={() => setDrawerOpen(false)}
          className="flex items-center justify-between rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-2xs hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 transition-all"
        >
          <span className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            <span>Portal Staff Perpus</span>
          </span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F4F8FC] text-slate-900">
      {/* Desktop Sidebar — HANYA tampil untuk mahasiswa yang sudah login */}
      {showSidebar && (
        <aside className="hidden lg:block w-[264px] shrink-0 border-r border-slate-200/80 bg-white sticky top-0 h-screen overflow-y-auto shadow-[4px_0_24px_-12px_rgba(15,23,42,0.06)]">
          {sidebarContent(false)}
        </aside>
      )}

      {/* Mobile Drawer — HANYA untuk mahasiswa yang sudah login */}
      {showSidebar && drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="rudis-animate-fade fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="rudis-animate-slide-left relative z-10 w-[264px] max-w-[85vw] h-full border-r border-slate-200 bg-white shadow-2xl overflow-y-auto">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
          <div className="h-[3px] w-full rudis-accent-bar" />
          <div className="px-4 lg:px-8 py-2.5 lg:py-3">
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {showSidebar ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(true)}
                    className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xs hover:bg-slate-50 cursor-pointer"
                    aria-label="Buka menu navigasi"
                  >
                    <Menu className="h-5 w-5" />
                  </button>

                  <div className="flex lg:hidden items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#058EFF] to-[#026AD4] text-white shadow-xs">
                      <DoorOpen className="h-4 w-4" />
                    </div>
                    <div className="truncate">
                      <p className="text-sm font-bold text-slate-900 truncate">{mobileTitle}</p>
                      <p className="text-[10px] text-slate-500">08:00–17:00 WIB</p>
                    </div>
                  </div>

                  <nav className="hidden lg:flex items-center gap-2 text-xs">
                    <Link
                      href="/"
                      className="inline-flex items-center gap-1.5 text-slate-500 hover:text-blue-600 transition"
                    >
                      <Home className="h-3.5 w-3.5" />
                      <span>Beranda</span>
                    </Link>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
                    <span className="font-semibold text-slate-800">{breadcrumb}</span>
                  </nav>
                </>
              ) : (
                <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 group">
                  <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#058EFF] to-[#026AD4] text-white shadow-[0_4px_12px_rgba(5,142,255,0.28)] group-hover:scale-105 transition-transform">
                    <DoorOpen className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm sm:text-base font-bold leading-tight text-slate-900 truncate">
                      RUDIS Perpustakaan
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                      Ruang Diskusi • Lt. 7 &amp; Lt. 8
                    </p>
                  </div>
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div
                className={`hidden sm:inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset ${
                  workingDay
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
                    : 'bg-rose-50 text-rose-700 ring-rose-600/20'
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {workingDay && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      workingDay ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                </span>
                <span>{workingDay ? 'Buka 08:00–17:00 WIB' : `${currentDay} Tutup`}</span>
              </div>

              {student ? (
                <div className="flex max-w-full items-center gap-2 rounded-full border border-slate-200/90 bg-white pl-1.5 pr-2.5 py-1 shadow-2xs">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#058EFF] to-[#026AD4] text-[11px] font-bold text-white">
                    {student.initials}
                  </div>
                  <div className="hidden sm:block min-w-0 leading-tight">
                    <p className="text-xs font-semibold text-slate-900 truncate max-w-[140px]">
                      {student.name}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500">NIM {student.nim}</p>
                  </div>
                  <button
                    type="button"
                    onClick={logoutStudent}
                    title="Keluar akun mahasiswa"
                    className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 cursor-pointer transition"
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
                  <span>Login Mahasiswa</span>
                </Link>
              )}
            </div>
          </div>
          </div>
        </header>

        {/* Mobile Breadcrumb (Hanya saat sudah login) */}
        {showSidebar && (
          <div className="lg:hidden px-4 pt-3 flex items-center gap-1.5 text-xs text-slate-500">
            <Link href="/" className="inline-flex items-center gap-1 hover:text-blue-600">
              <Home className="h-3.5 w-3.5" />
              <span>Beranda</span>
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
            <span className="font-semibold text-slate-800">{breadcrumb}</span>
          </div>
        )}

        {/* Main Workspace */}
        <main className="flex-1 p-4 lg:p-8">
          <div className="rudis-animate-fade-up mx-auto max-w-6xl">{children}</div>
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200/70 bg-white/70 px-4 lg:px-8 py-4 text-center text-xs leading-relaxed text-slate-500">
          RUDIS — Layanan Ruang Diskusi Perpustakaan • Uji Coba Kolaborasi oleh{' '}
          <strong className="text-blue-700">Tim Majastic</strong> •{' '}
          <Link href="/rules" className="font-medium text-slate-600 hover:text-blue-700 underline">
            Aturan
          </Link>{' '}
          •{' '}
          <Link href="/privacy" className="font-medium text-slate-600 hover:text-blue-700 underline">
            Kebijakan Privasi (UU PDP)
          </Link>
          {!showSidebar && (
            <>
              {' '}•{' '}
              <Link
                href="/staff/login"
                className="font-medium text-slate-500 hover:text-blue-700 underline"
              >
                Portal Staff
              </Link>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
