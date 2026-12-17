'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, Loader2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { MinimalAuthShell } from '@/components/MinimalAuthShell';

export default function OtpVerifyPage() {
  const router = useRouter();
  const { pendingOtp, requestStudentOtp, verifyStudentOtp, clearPendingOtp } = useRudis();

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [rememberOverride, setRememberOverride] = useState<boolean | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [resendCooldown, setResendCooldown] = useState(60);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');
  const [error, setError] = useState('');
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const rememberMe = rememberOverride ?? Boolean(pendingOtp?.rememberMe);

  useEffect(() => {
    const syncRemaining = () => {
      if (pendingOtp?.expiresAt) {
        setSecondsLeft(Math.max(0, Math.floor((pendingOtp.expiresAt - Date.now()) / 1000)));
      }
    };
    syncRemaining();

    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
      setResendCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [pendingOtp?.expiresAt]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const handleDigitChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[idx] = '';
      setDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setDigits(next);
      inputRefs.current[Math.min(5, chars.length - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (idx < 5) inputRefs.current[idx + 1]?.focus();
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handleResend = async () => {
    if (!pendingOtp || resending || resendCooldown > 0) return;
    setError('');
    setInfoMsg('');
    setResending(true);

    const res = await requestStudentOtp(pendingOtp.email, rememberMe);
    setResending(false);

    if (!res.ok) {
      setError(res.message);
      if (res.cooldownSeconds) setResendCooldown(res.cooldownSeconds);
      return;
    }

    setDigits(['', '', '', '', '', '']);
    setSecondsLeft(res.expiresInSeconds ?? 300);
    setResendCooldown(res.cooldownSeconds ?? 60);
    setInfoMsg('Kode OTP baru telah dikirim ke kotak masuk Outlook Anda.');
    inputRefs.current[0]?.focus();
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setInfoMsg('');
    const code = digits.join('');
    if (code.length < 6) {
      setError('Masukkan lengkap 6 digit kode OTP.');
      return;
    }

    setLoading(true);
    const res = await verifyStudentOtp(code, rememberMe);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }
    router.push('/booking');
  };

  if (!pendingOtp) {
    return (
      <MinimalAuthShell backHref="/login" backLabel="Kembali ke Login">
        <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white p-8 text-center shadow-lg space-y-4">
          <p className="text-sm font-semibold text-[#0F172A]">
            Belum ada permintaan OTP aktif.
          </p>
          <Link
            href="/login"
            className="rudis-btn-primary inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold"
          >
            Masukkan Email Kampus
          </Link>
        </div>
      </MinimalAuthShell>
    );
  }

  return (
    <MinimalAuthShell backHref="/login" backLabel="Ubah Email">
      <div className="rudis-animate-scale-in w-full max-w-md rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_50px_-12px_rgba(5,142,255,0.16)] overflow-hidden">
        <div className="h-1.5 w-full rudis-accent-bar" />

        <div className="p-5 sm:p-8 space-y-5">
          {/* Step Indicator */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF7FF] px-3 py-1 text-[11px] font-semibold text-[#004494]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0270D6]" />
              Login OTP Outlook
            </span>
            <span className="text-[11px] font-medium text-[#475569]">
              Langkah 2 dari 2
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              Verifikasi Kode OTP
            </h1>
            <p className="text-xs leading-5 text-[#475569]">
              Periksa kotak masuk Outlook Anda (atau folder Junk/Other) dan masukkan 6 digit
              kode OTP untuk melanjutkan ke peminjaman RUDIS.
            </p>
          </div>

          {/* Target Email Box */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#058EFF]/25 bg-[#EDF7FF] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Mail className="h-4 w-4 shrink-0 text-[#0270D6]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold text-[#004494]">
                  Kode OTP terkirim ke
                </p>
                <p className="truncate font-mono text-xs font-medium text-[#0F172A]">
                  {pendingOtp.email}
                </p>
              </div>
            </div>
            <Link
              href="/login"
              onClick={clearPendingOtp}
              className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0270D6] hover:bg-[#F4F8FC]"
            >
              Ubah
            </Link>
          </div>

          {infoMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-[#166534]/20 bg-[#DCFCE7] p-3 text-xs text-[#166534]">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-5">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#0F172A]">
                Masukkan 6 Digit Kode OTP
              </label>

              <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                {digits.map((d, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      inputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    disabled={loading}
                    value={d}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    className="h-11 sm:h-12 w-full min-w-0 rounded-xl border border-slate-200/80 bg-white text-center font-mono text-base sm:text-lg font-bold text-[#0F172A] focus:border-[#058EFF] focus:scale-105 focus:outline-none focus:ring-4 focus:ring-[#058EFF]/18 transition-all disabled:opacity-60"
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-[#475569]">
                  Berlaku <strong className="font-mono text-[#0F172A]">{mm}:{ss}</strong>
                </span>
                <button
                  type="button"
                  disabled={resending || resendCooldown > 0}
                  onClick={handleResend}
                  className="inline-flex items-center gap-1 font-semibold text-[#0270D6] hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`h-3 w-3 ${resending ? 'animate-spin' : ''}`} />
                  <span>
                    {resending
                      ? 'Mengirim...'
                      : resendCooldown > 0
                      ? `Kirim Ulang (${resendCooldown}d)`
                      : 'Kirim Ulang OTP'}
                  </span>
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-xl bg-[#F4F7FB] border border-slate-200/70 px-3 py-2.5 text-[11px] text-[#334155] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberOverride(e.target.checked)}
                className="h-4 w-4 rounded border-slate-200/90 text-[#0270D6] accent-[#0270D6]"
              />
              <span>
                Ingat perangkat ini selama <strong className="text-[#0F172A]">7 hari</strong>{' '}
                <span className="text-[#64748B]">(nonaktifkan di komputer umum)</span>
              </span>
            </label>

            <button
              type="submit"
              disabled={loading || secondsLeft <= 0}
              className="w-full inline-flex items-center justify-center gap-2 rudis-btn-primary px-4 py-3 text-sm font-semibold cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memverifikasi Kode OTP...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Verifikasi &amp; Lanjut ke Booking</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </MinimalAuthShell>
  );
}
