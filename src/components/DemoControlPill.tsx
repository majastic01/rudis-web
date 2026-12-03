'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Clock, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';

const TIME_PRESETS = ['08:15', '10:30', '11:15', '14:00'];

export function DemoControlPill() {
  const { simTime, setSimTime, resetMockData } = useRudis();
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      {open && (
        <div className="w-72 rounded-2xl border border-gray-700 bg-[#0f172a]/95 p-4 text-white shadow-2xl backdrop-blur-lg space-y-3">
          <div className="flex items-center justify-between border-b border-gray-800 pb-2">
            <span className="text-xs font-bold tracking-wider uppercase text-blue-400">
              Simulasi Demo RUDIS
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 text-gray-400 hover:bg-gray-800 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[11px] text-gray-400">
              <Clock className="h-3.5 w-3.5 text-blue-400" />
              <span>Jam Simulasi Perpustakaan</span>
            </label>
            <select
              value={simTime}
              onChange={(e) => setSimTime(e.target.value)}
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-1.5 font-mono text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {[
                '07:45',
                '08:15',
                '09:30',
                '10:05',
                '10:30',
                '11:15',
                '12:30',
                '14:00',
                '15:30',
                '16:45',
              ].map((t) => (
                <option key={t} value={t}>
                  {t} WIB
                </option>
              ))}
            </select>
            <div className="grid grid-cols-4 gap-1 pt-1">
              {TIME_PRESETS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSimTime(t)}
                  className={`rounded-md py-1 font-mono text-[11px] transition cursor-pointer ${
                    simTime === t
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold'
                      : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
            <Link
              href="/"
              className="rounded-lg border border-gray-700 bg-gray-800/80 py-1.5 text-center font-medium text-gray-200 hover:bg-gray-700"
            >
              View Mahasiswa
            </Link>
            <Link
              href="/staff"
              className="rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 py-1.5 text-center font-semibold text-white hover:from-blue-500 hover:to-purple-500"
            >
              Portal Karyawan
            </Link>
          </div>

          <button
            type="button"
            onClick={resetMockData}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/60 py-1.5 text-xs text-gray-300 hover:bg-gray-800 hover:text-white transition cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Data Dummy</span>
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-full border border-gray-700 bg-[#0f172a] px-4 py-2 text-xs font-semibold text-white shadow-xl hover:scale-105 transition cursor-pointer"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-blue-400" />
        <span className="font-mono">{simTime} WIB</span>
        <span className="rounded-full bg-blue-600/30 px-2 py-0.5 text-[10px] text-blue-300">
          Demo
        </span>
      </button>
    </div>
  );
}
