'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { DUMMY_STUDENT_PRESETS } from '@/data/mockData';

export default function LoginPage() {
  const router = useRouter();
  const { loginStudent, student } = useRudis();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [consent, setConsent] = useState(true);
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [error, setError] = useState('');

  const emailPattern = /^([0-9]+)@student\.universitaspertamina\.ac\.id$/i;

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = email.trim().toLowerCase();
    const match = trimmed.match(emailPattern);

    if (!match) {
      setError(
        'Format email harus nim@student.universitaspertamina.ac.id (contoh: 105221001@student.universitaspertamina.ac.id)'
      );
      return;
    }

    if (!consent) {
      setError('Mohon setujui pernyataan penggunaan data untuk melanjutkan.');
      return;
    }

    const mockCode = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(mockCode);
    setOtpInput(mockCode); // Auto-fill di demo agar penguji mudah mencoba
    setStep('otp');
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (otpInput.trim() !== generatedOtp) {
      setError('Kode OTP tidak sesuai. Silakan periksa kembali kode simulasi di atas.');
      return;
    }

    const trimmed = email.trim().toLowerCase();
    const nim = trimmed.split('@')[0];
    const preset = DUMMY_STUDENT_PRESETS.find((p) => p.nim === nim);

    loginStudent({
      nim,
      email: trimmed,
      name: name.trim() || preset?.name || `Mahasiswa ${nim}`,
    });

    router.push('/booking');
  };

  const applyPreset = (nim: string, presetName: string) => {
    setEmail(`${nim}@student.universitaspertamina.ac.id`);
    setName(presetName);
    setError('');
  };

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F8F9FA] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 shadow-xl space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
            <Mail className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-extrabold text-gray-900">
            Login Mahasiswa via Outlook OTP
          </h1>
          <p className="text-xs text-slate-500">
            Gunakan email resmi kampus berformat{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
              nim@student.universitaspertamina.ac.id
            </code>
          </p>
        </div>

        {student && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Anda sudah login sebagai {student.name}</p>
              <p className="font-mono">{student.email}</p>
            </div>
            <Link
              href="/booking"
              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
            >
              Ke Form Booking
            </Link>
          </div>
        )}

        {/* Quick-Fill Demo Students */}
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
            <Sparkles className="h-3.5 w-3.5 text-amber-600" />
            Akun Simulasi Cepat (Khusus Demo):
          </p>
          <div className="flex flex-wrap gap-2">
            {DUMMY_STUDENT_PRESETS.map((preset) => (
              <button
                key={preset.nim}
                type="button"
                onClick={() => applyPreset(preset.nim, preset.name)}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-950 hover:bg-amber-100 transition cursor-pointer"
              >
                {preset.name} ({preset.nim})
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 'email' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Outlook Mahasiswa *
              </label>
              <input
                type="email"
                required
                placeholder="105221001@student.universitaspertamina.ac.id"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Lengkap (Opsional di demo)
              </label>
              <input
                type="text"
                placeholder="Nama sesuai KTM"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              <span>
                Saya menyetujui data NIM, email kampus, dan nomor telepon digunakan
                hanya untuk verifikasi & operasional peminjaman RUDIS Perpustakaan
                Universitas Pertamina (UU PDP).
              </span>
            </label>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition-all hover:scale-[1.01] cursor-pointer"
            >
              <span>Kirim Kode OTP ke Outlook</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-center space-y-1">
              <p className="text-xs text-blue-800">
                [Simulasi Email Terkirim dari Akun Perpustakaan ke{' '}
                <strong className="font-mono">{email}</strong>]
              </p>
              <p className="text-xs text-blue-700">Kode OTP Anda:</p>
              <p className="font-mono text-2xl font-bold tracking-widest text-blue-950">
                {generatedOtp}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Masukkan 6-Digit Kode OTP
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 font-mono text-base tracking-widest focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep('email')}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Ganti Email
              </button>
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Verifikasi & Masuk</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
