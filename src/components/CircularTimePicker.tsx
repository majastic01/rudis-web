'use client';

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, Minus, Plus, X } from 'lucide-react';
import { minutesToTime, timeToMinutes } from '@/lib/time';

interface CircularTimePickerProps {
  label: string;
  value: string; // "HH:MM"
  onChange: (nextTime: string) => void;
  minTime: string; // "HH:MM"
  maxTime: string; // "HH:MM"
  helperText?: string;
  helperTone?: 'muted' | 'accent';
  disabled?: boolean;
}

// Outer ring: 12, 1..11 (radius 104px) | Inner ring: 00, 13..23 (radius 68px)
const OUTER_HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const INNER_HOURS = [0, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const MINUTE_MARKS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function polarPos(index12: number, radius: number, center = 132) {
  const angleRad = ((index12 * 30 - 90) * Math.PI) / 180;
  return {
    x: center + radius * Math.cos(angleRad),
    y: center + radius * Math.sin(angleRad),
  };
}

export function CircularTimePicker({
  label,
  value,
  onChange,
  minTime,
  maxTime,
  helperText,
  helperTone = 'muted',
  disabled = false,
}: CircularTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'hour' | 'minute'>('hour');
  const [draftHour, setDraftHour] = useState(13);
  const [draftMinute, setDraftMinute] = useState(0);

  const minTotal = timeToMinutes(minTime);
  const maxTotal = timeToMinutes(maxTime);

  const isHourAllowed = (hour: number) => {
    const hStart = hour * 60;
    const hEnd = hour * 60 + 59;
    return hEnd >= minTotal && hStart <= maxTotal;
  };

  const isMinuteAllowed = (hour: number, minute: number) => {
    const total = hour * 60 + minute;
    return total >= minTotal && total <= maxTotal;
  };

  const clampMinuteForHour = (hour: number, preferredMin: number) => {
    if (isMinuteAllowed(hour, preferredMin)) return preferredMin;
    const minM = Math.max(0, minTotal - hour * 60);
    const maxM = Math.min(59, maxTotal - hour * 60);
    if (preferredMin < minM) return minM;
    return maxM;
  };

  const openModal = () => {
    if (disabled) return;
    const currentTotal = timeToMinutes(value);
    const clamped = Math.max(minTotal, Math.min(maxTotal, currentTotal));
    setDraftHour(Math.floor(clamped / 60));
    setDraftMinute(clamped % 60);
    setStep('hour');
    setOpen(true);
  };

  const handleSelectHour = (hour: number) => {
    if (!isHourAllowed(hour)) return;
    const nextMin = clampMinuteForHour(hour, draftMinute);
    setDraftHour(hour);
    setDraftMinute(nextMin);
    setStep('minute');
  };

  const handleSelectMinute = (minute: number) => {
    if (!isMinuteAllowed(draftHour, minute)) return;
    setDraftMinute(minute);
  };

  const nudgeMinute = (delta: number) => {
    const nextTotal = draftHour * 60 + draftMinute + delta;
    if (nextTotal < minTotal || nextTotal > maxTotal) return;
    setDraftHour(Math.floor(nextTotal / 60));
    setDraftMinute(nextTotal % 60);
  };

  const handleConfirm = () => {
    const finalTotal = Math.max(minTotal, Math.min(maxTotal, draftHour * 60 + draftMinute));
    onChange(minutesToTime(finalTotal));
    setOpen(false);
  };

  // Compute hand angle and length for smooth SVG/CSS clock arm
  const handGeometry = useMemo(() => {
    if (step === 'hour') {
      const isInner = draftHour === 0 || draftHour >= 13;
      const idx = isInner ? INNER_HOURS.indexOf(draftHour) : OUTER_HOURS.indexOf(draftHour);
      const angle = idx * 30;
      const length = isInner ? 68 : 104;
      return { angle, length };
    }
    return { angle: draftMinute * 6, length: 102 };
  }, [step, draftHour, draftMinute]);

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-900">{label}</label>

      <button
        type="button"
        disabled={disabled}
        onClick={openModal}
        className="rudis-input flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm cursor-pointer hover:border-blue-400 disabled:bg-slate-100 disabled:text-slate-600 disabled:border-slate-200/80 disabled:hover:border-slate-200/80 disabled:cursor-not-allowed"
      >
        <span className="font-mono font-semibold text-slate-900">{value} WIB</span>
        <Clock className={`h-4 w-4 ${disabled ? 'text-slate-400' : 'text-blue-600'}`} />
      </button>

      {helperText && (
        <p
          className={`text-[11px] ${
            helperTone === 'accent' ? 'font-semibold text-[#0270D6]' : 'text-slate-500'
          }`}
        >
          {helperText}
        </p>
      )}

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="rudis-animate-fade fixed inset-0 z-[999] flex items-center justify-center overflow-y-auto bg-slate-900/50 p-2.5 sm:p-4 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
          <div
            className="rudis-animate-scale-in my-auto w-full max-w-[340px] max-h-[92dvh] overflow-y-auto rounded-3xl border border-slate-200/80 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Digital Time Display */}
            <div className="rudis-hero-gradient px-5 py-4 text-white">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium uppercase tracking-wider text-blue-100">
                  {label.replace('*', '').trim()}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg bg-white/15 p-1 text-white hover:bg-white/25 cursor-pointer"
                  aria-label="Tutup pemilih jam"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStep('hour')}
                  className={`rounded-xl px-3.5 py-1.5 font-mono text-3xl font-bold transition cursor-pointer ${
                    step === 'hour'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'bg-white/15 text-blue-100 hover:bg-white/25'
                  }`}
                >
                  {String(draftHour).padStart(2, '0')}
                </button>
                <span className="font-mono text-3xl font-bold text-blue-200">:</span>
                <button
                  type="button"
                  onClick={() => setStep('minute')}
                  className={`rounded-xl px-3.5 py-1.5 font-mono text-3xl font-bold transition cursor-pointer ${
                    step === 'minute'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'bg-white/15 text-blue-100 hover:bg-white/25'
                  }`}
                >
                  {String(draftMinute).padStart(2, '0')}
                </button>
                <span className="ml-1 text-xs font-semibold text-blue-100">WIB</span>
              </div>

              <p className="mt-2.5 text-center text-[11px] text-blue-100">
                Rentang dapat dipilih:{' '}
                <strong className="font-mono text-white">
                  {minTime} – {maxTime} WIB
                </strong>
              </p>
            </div>

            {/* Analog Circular Clock Face */}
            <div className="flex flex-col items-center px-3 sm:px-5 pt-4 sm:pt-5 pb-4 space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 text-[11px] font-medium text-slate-500">
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    step === 'hour'
                      ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-600/20'
                      : 'text-slate-400'
                  }`}
                >
                  1. Pilih Jam (24j)
                </span>
                <span>→</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 ${
                    step === 'minute'
                      ? 'bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-600/20'
                      : 'text-slate-400'
                  }`}
                >
                  2. Pilih Menit
                </span>
              </div>

              {/* 264x264 Round Dial (terskala otomatis pada layar < 375px agar tidak kepotong) */}
              <div className="relative h-[264px] w-[264px] scale-[0.88] min-[375px]:scale-100 origin-top -mb-7 min-[375px]:mb-0 select-none rounded-full border border-slate-200/90 bg-slate-100/90 shadow-inner">
                {/* Inner subtle ring guide for 24h hours */}
                {step === 'hour' && (
                  <div className="pointer-events-none absolute inset-[48px] rounded-full border border-dashed border-slate-300/70" />
                )}

                {/* Clock Hand */}
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 origin-bottom rounded-full bg-blue-600 transition-transform duration-200 ease-out"
                  style={{
                    width: '2px',
                    height: `${handGeometry.length}px`,
                    transform: `translate(-50%, -100%) rotate(${handGeometry.angle}deg)`,
                  }}
                >
                  <div className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-blue-600" />
                </div>

                {/* Center pivot dot */}
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600 ring-4 ring-blue-600/15" />

                {step === 'hour' ? (
                  <>
                    {/* Outer ring: 12, 01..11 */}
                    {OUTER_HOURS.map((h, idx) => {
                      const pos = polarPos(idx, 104);
                      const allowed = isHourAllowed(h);
                      const selected = draftHour === h;
                      return (
                        <button
                          key={`o-${h}`}
                          type="button"
                          disabled={!allowed}
                          onClick={() => handleSelectHour(h)}
                          style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
                          className={`absolute z-20 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-xs font-bold transition-all ${
                            selected
                              ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-300 scale-110'
                              : allowed
                              ? 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200/90 hover:bg-blue-50 hover:text-blue-700 hover:ring-blue-300 cursor-pointer'
                              : 'bg-slate-900/15 text-slate-400/80 cursor-not-allowed'
                          }`}
                        >
                          {String(h).padStart(2, '0')}
                        </button>
                      );
                    })}

                    {/* Inner ring: 00, 13..23 */}
                    {INNER_HOURS.map((h, idx) => {
                      const pos = polarPos(idx, 68);
                      const allowed = isHourAllowed(h);
                      const selected = draftHour === h;
                      return (
                        <button
                          key={`i-${h}`}
                          type="button"
                          disabled={!allowed}
                          onClick={() => handleSelectHour(h)}
                          style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
                          className={`absolute z-20 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[11px] font-bold transition-all ${
                            selected
                              ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-300 scale-110'
                              : allowed
                              ? 'bg-white text-slate-800 shadow-2xs ring-1 ring-slate-200/90 hover:bg-blue-50 hover:text-blue-700 hover:ring-blue-300 cursor-pointer'
                              : 'bg-slate-900/15 text-slate-400/70 cursor-not-allowed'
                          }`}
                        >
                          {String(h).padStart(2, '0')}
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <>
                    {/* Minute marks 00..55 */}
                    {MINUTE_MARKS.map((m, idx) => {
                      const pos = polarPos(idx, 102);
                      const allowed = isMinuteAllowed(draftHour, m);
                      const selected = draftMinute === m;
                      return (
                        <button
                          key={`m-${m}`}
                          type="button"
                          disabled={!allowed}
                          onClick={() => handleSelectMinute(m)}
                          style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
                          className={`absolute z-20 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-xs font-bold transition-all ${
                            selected
                              ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-300 scale-110'
                              : allowed
                              ? 'bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200/90 hover:bg-blue-50 hover:text-blue-700 hover:ring-blue-300 cursor-pointer'
                              : 'bg-slate-900/15 text-slate-400/75 cursor-not-allowed'
                          }`}
                        >
                          {String(m).padStart(2, '0')}
                        </button>
                      );
                    })}
                  </>
                )}
              </div>

              {/* Fine-tune minute stepper for exact free minutes (HH:MM) */}
              {step === 'minute' && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs">
                  <span className="text-[11px] text-slate-500">Atur menit tepat:</span>
                  <button
                    type="button"
                    onClick={() => nudgeMinute(-1)}
                    disabled={draftHour * 60 + draftMinute <= minTotal}
                    className="rounded-lg border border-slate-200 bg-white p-1 text-slate-700 hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
                    aria-label="Kurangi 1 menit"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center font-mono font-bold text-slate-900">
                    {String(draftMinute).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={() => nudgeMinute(1)}
                    disabled={draftHour * 60 + draftMinute >= maxTotal}
                    className="rounded-lg border border-slate-200 bg-white p-1 text-slate-700 hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
                    aria-label="Tambah 1 menit"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Legend for disabled hours */}
              <div className="flex items-center gap-4 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
                  Dipilih
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                  Terlewat / Tutup
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="rudis-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Pilih {String(draftHour).padStart(2, '0')}:{String(draftMinute).padStart(2, '0')}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
