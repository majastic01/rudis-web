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
  bottomLinkHref,
  bottomLinkLabel,
  children,
}: MinimalAuthShellProps) {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#F5F7FA] text-[#111827]">
      {/* Top Perpusnas Bar + Minimal Auth Header */}
      <header className="sticky top-0 z-20 border-b border-[#DCE3EC] bg-white">
        <div className="h-[3px] w-full rudis-accent-bar" />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 sm:px-8 py-3">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 min-w-0 group">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0055A5] text-white transition-colors group-hover:bg-[#004689]">
              <DoorOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold leading-5 tracking-tight text-[#111827] truncate">
                RUDIS
              </p>
              <p className="text-[10px] sm:text-[11px] font-medium text-[#475569] truncate">
                Ruang Diskusi • 08:00–17:00
              </p>
            </div>
          </Link>

          <Link
            href={backHref}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#DCE3EC] bg-white px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-[#9BBBD9] hover:bg-[#EDF4FA] hover:text-[#004B93] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </header>

      {/* Main Centered Card Area */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        {children}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#DCE3EC] bg-white px-4 sm:px-8 py-4">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left text-xs text-slate-500">
          <span>RUDIS — Layanan Ruang Diskusi Perpustakaan • Majastic Studio</span>
          {bottomLinkHref && bottomLinkLabel ? (
            <Link
              href={bottomLinkHref}
              className="font-semibold text-[#0055A5] hover:text-[#003F7D] hover:underline"
            >
              {bottomLinkLabel}
            </Link>
          ) : (
            <Link
              href="/rules"
              className="font-semibold text-[#0055A5] hover:text-[#003F7D] hover:underline"
            >
              Aturan Peminjaman RUDIS
            </Link>
          )}
        </div>
      </footer>
    </div>
  );
}
