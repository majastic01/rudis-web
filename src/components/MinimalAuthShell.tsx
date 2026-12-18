'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, DoorOpen } from 'lucide-react';

interface MinimalAuthShellProps {
  backHref?: string;
  backLabel?: string;
  bottomLinkHref?: string;
  bottomLinkLabel?: string;
  children: React.ReactNode;
}

export function MinimalAuthShell({
  backHref = '/',
  backLabel = 'Jadwal',
  bottomLinkHref = '/staff/login',
  bottomLinkLabel = 'Masuk sebagai Staff Perpus',
  children,
}: MinimalAuthShellProps) {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F4F8FC] text-slate-900 relative overflow-hidden">
      {/* Subtle Ambient Azure & Emerald Glow */}
      <div className="pointer-events-none absolute -top-32 right-0 h-96 w-96 rounded-full bg-[#058EFF]/12 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 left-0 h-96 w-96 rounded-full bg-[#10B981]/10 blur-3xl" />

      {/* Minimal Auth Header */}
      <header className="relative z-10 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 sm:px-8 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#058EFF] to-[#026AD4] text-white shadow-[0_4px_12px_rgba(5,142,255,0.3)]">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold leading-5 tracking-tight text-slate-900 truncate">
                RUDIS
              </p>
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 truncate">
                Ruang Diskusi • 08:00–17:00
              </p>
            </div>
          </Link>

          <Link
            href={backHref}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700 transition-all whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </header>

      {/* Main Centered Card Area */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        {children}
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-slate-200/70 bg-white/80 backdrop-blur-sm px-4 sm:px-8 py-4">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-slate-500">
          <span>RUDIS — Layanan Ruang Diskusi Perpustakaan • Tim Majastic</span>
          <Link
            href={bottomLinkHref}
            className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
          >
            {bottomLinkLabel}
          </Link>
        </div>
      </footer>
    </div>
  );
}
