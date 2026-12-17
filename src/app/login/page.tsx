'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, Hash, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { MinimalAuthShell } from '@/components/MinimalAuthShell';

const STUDENT_DOMAIN = 'student.universitaspertamina.ac.id';

function extractNimDigits(raw: string): string {
  const localPart = raw.split('@')[0] ?? raw;
  return localPart.replace(/\D/g, '').slice(0, 15);
}

export default function LoginPage() {
  const router = useRouter();
  const { requestStudentOtp, student } = useRudis();

  const [nim, setNim] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [consent, setConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fullEmail = nim ? `${nim}@${STUDENT_DOMAIN}` : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    if (!nim || nim.length < 5) {
      setError('Masukkan NIM mahasiswa (minimal 5 digit angka) terlebih dahulu.');
      return;
    }
    if (!consent) {
      setError('Mohon centang persetujuan penggunaan data sesuai UU PDP terlebih dahulu.');
      return;
    }

    setLoading(true);
    const res = await requestStudentOtp(fullEmail, rememberMe);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }
    router.push('/login/otp');
  };

  return (
    <MinimalAuthShell>
      <div className="rudis-animate-scale-in w-full max-w-md rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_50px_-12px_rgba(5,142,255,0.16)] overflow-hidden">
        <div className="h-1.5 w-full rudis-accent-bar" />

        <div className="p-5 sm:p-8 space-y-6">
          {/* Step Indicator */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF7FF] px-3 py-1 text-[11px] font-semibold text-[#004494]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0270D6]" />
              Login OTP Outlook
            </span>
            <span className="text-[11px] font-medium text-[#475569]">
              Langkah 1 dari 2
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              Verifikasi Mahasiswa
            </h1>
            <p className="text-xs leading-5 text-[#475569]">
              Masukkan NIM Anda untuk menerima kode OTP 6 digit di email Outlook kampus
              Universitas Pertamina.
            </p>
          </div>

          {student && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#166534]/20 bg-[#DCFCE7] px-3.5 py-2.5 text-xs text-[#166534]">
              <div className="min-w-0">
                <p className="font-semibold truncate">Aktif: {student.name}</p>
                <p className="font-mono text-[11px]">{student.nim}</p>
              </div>
              <Link
                href="/booking"
                className="shrink-0 rounded-lg bg-[#166534] px-3 py-1.5 font-semibold text-white"
              >
                Ke Booking →
              </Link>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="student-nim" className="block text-xs font-semibold text-[#0F172A]">
                NIM Mahasiswa
              </label>
              <div className="flex flex-col sm:flex-row rounded-xl border border-slate-200/80 bg-white overflow-hidden transition-all focus-within:border-[#058EFF] focus-within:ring-2 focus-within:ring-[#058EFF]/18">
                <div className="relative flex-1 flex items-center">
                  <Hash className="absolute left-3.5 h-4 w-4 text-[#64748B] pointer-events-none" />
                  <input
                    id="student-nim"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="username"
                    required
                    disabled={loading}
                    value={nim}
                    onChange={(e) => setNim(extractNimDigits(e.target.value))}
                    placeholder="Contoh: 105223046"
                    className="w-full bg-transparent pl-9 pr-3 py-2.5 text-sm font-mono font-medium tracking-wide text-[#0F172A] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:outline-none disabled:opacity-60"
                  />
                </div>
                <div className="flex items-center bg-[#F4F7FB] border-t sm:border-t-0 sm:border-l border-slate-200/80 px-3 py-2 sm:py-2.5 text-[10px] sm:text-[11px] font-mono font-medium text-[#0270D6] select-none break-all sm:shrink-0">
                  @{STUDENT_DOMAIN}
                </div>
              </div>
              <p className="text-[11px] text-[#475569]">
                {fullEmail ? (
                  <>
                    OTP akan dikirim ke:{' '}
                    <span className="font-mono font-semibold text-[#004494]">{fullEmail}</span>
                  </>
                ) : (
                  'Cukup ketik angka NIM saja — domain Outlook kampus otomatis terpasang.'
                )}
              </p>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl bg-[#EDF7FF]/70 border border-[#058EFF]/20 p-3 text-[11px] leading-relaxed text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-200/90 text-[#0270D6] accent-[#0270D6]"
              />
              <div>
                <span className="font-semibold text-[#004494]">
                  Ingat perangkat ini selama 7 hari
                </span>
                <p className="text-[#475569]">
                  Tidak perlu minta OTP ulang saat membuka website. Aktifkan hanya di HP/laptop
                  pribadi, jangan di komputer umum perpustakaan.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl bg-[#F4F7FB] border border-slate-200/70 p-3 text-[11px] leading-relaxed text-[#475569] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-200/90 text-[#0270D6] accent-[#0270D6]"
              />
              <span>
                Saya menyetujui penggunaan data identitas (NIM, nama, email, dan nomor telepon)
                untuk keperluan administrasi peminjaman RUDIS sesuai{' '}
                <Link href="/privacy" className="font-semibold text-[#0270D6] underline">
                  Kebijakan Privasi (UU PDP)
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rudis-btn-primary px-4 py-3 text-sm font-semibold cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mengirim Kode OTP ke Outlook...</span>
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  <span>Kirim Kode OTP ke Outlook</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </MinimalAuthShell>
  );
}
