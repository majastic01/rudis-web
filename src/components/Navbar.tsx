'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  LogIn,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { student, logoutStudent, staff, logoutStaff } = useRudis();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaffPage = pathname.startsWith('/staff') || pathname.startsWith('/admin');

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Jika di halaman Portal Karyawan Perpus (Dark Hub style seperti Partner Hub GoWeb2)
  if (isStaffPage) {
    return (
      <header className="sticky top-0 z-40 border-b border-gray-700 bg-[#1e293b]/95 text-white backdrop-blur-md shadow-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3.5">
          <Link href="/staff" className="flex items-center gap-3 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-purple-600 text-white shadow-md shadow-blue-600/25">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-lg font-bold tracking-tight leading-none">
                RUDIS Perpus
              </span>
              <span className="text-[10px] uppercase tracking-widest font-semibold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-400">
                Staff Resepsionis Hub
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center rounded-lg border border-gray-600 px-3 py-1.5 text-xs font-medium text-gray-300 hover:border-gray-400 hover:text-white transition"
            >
              Lihat Halaman Mahasiswa
            </Link>

            {staff ? (
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex flex-col items-end">
                  <span className="text-sm font-semibold text-white">{staff.name}</span>
                  <span className="text-xs text-gray-400">{staff.role}</span>
                </div>
                <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-blue-500 to-purple-500 flex items-center justify-center text-white font-bold text-xs border-2 border-gray-600">
                  {staff.initials}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logoutStaff();
                    router.push('/staff/login');
                  }}
                  title="Logout Karyawan"
                  className="rounded-lg p-2 text-gray-400 hover:bg-gray-800 hover:text-red-400 transition cursor-pointer"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <Link
                href="/staff/login"
                className="rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-1.5 text-xs font-semibold text-white shadow-md shadow-blue-600/20"
              >
                Login Karyawan
              </Link>
            )}
          </div>
        </div>
      </header>
    );
  }

  // Halaman Publik / Mahasiswa (Light modern GoWeb2 style)
  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-300 ${
        isScrolled
          ? 'bg-white/95 backdrop-blur-md shadow-md py-3 text-gray-800 border-b border-gray-100'
          : 'bg-white/90 backdrop-blur-md py-3.5 text-gray-800 border-b border-gray-100'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/20 group-hover:scale-105 transition-transform">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-extrabold tracking-tight text-gray-900 leading-none">
              RUDIS
            </span>
            <span className="text-[11px] font-medium text-gray-500">
              Perpus Universitas Pertamina
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <ul className="hidden md:flex items-center space-x-7 font-medium text-sm">
          <li>
            <Link
              href="/"
              className="relative group py-1 text-gray-700 hover:text-blue-600 transition-colors"
            >
              Jadwal Ruangan
              <span
                className={`absolute -bottom-0.5 left-0 h-0.5 bg-blue-600 transition-all duration-300 ${
                  pathname === '/' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </Link>
          </li>
          <li>
            <Link
              href="/booking"
              className="relative group py-1 text-gray-700 hover:text-blue-600 transition-colors"
            >
              Booking & Perpanjang
              <span
                className={`absolute -bottom-0.5 left-0 h-0.5 bg-blue-600 transition-all duration-300 ${
                  pathname === '/booking' ? 'w-full' : 'w-0 group-hover:w-full'
                }`}
              />
            </Link>
          </li>
          <li>
            <Link
              href={staff ? '/staff' : '/staff/login'}
              className="inline-flex items-center gap-1.5 rounded-full bg-gray-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-gray-800 transition shadow-sm"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              <span>Portal Karyawan Perpus</span>
            </Link>
          </li>
        </ul>

        {/* Right Action */}
        <div className="hidden md:flex items-center gap-3">
          {student ? (
            <div className="flex items-center gap-2.5 rounded-full border border-gray-200 bg-gray-50 pl-3 pr-2 py-1">
              <User className="h-4 w-4 text-blue-600" />
              <div className="leading-tight">
                <p className="text-xs font-bold text-gray-800">{student.name}</p>
                <p className="text-[10px] font-mono text-gray-500">{student.nim}</p>
              </div>
              <button
                type="button"
                onClick={logoutStudent}
                title="Logout Mahasiswa"
                className="rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-700 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-5 py-2 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition-all hover:scale-105"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login Mahasiswa</span>
            </Link>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden rounded-lg p-2 text-gray-700 hover:bg-gray-100"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-gray-100 bg-white px-4 py-4 space-y-3 shadow-lg">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Jadwal Ruangan
          </Link>
          <Link
            href="/booking"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Booking & Perpanjang
          </Link>
          <Link
            href="/login"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm font-semibold text-blue-600 hover:bg-blue-50"
          >
            {student ? `Akun: ${student.name} (${student.nim})` : 'Login Mahasiswa (OTP)'}
          </Link>
          <Link
            href={staff ? '/staff' : '/staff/login'}
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white"
          >
            <ShieldCheck className="h-4 w-4 text-blue-400" />
            <span>Portal Karyawan Perpus</span>
          </Link>
        </div>
      )}
    </header>
  );
}
