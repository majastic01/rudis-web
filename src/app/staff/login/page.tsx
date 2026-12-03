'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';

const STAFF_PRESETS = [
  {
    name: 'Ibu Sari Wulandari',
    role: 'Petugas Resepsionis Lt. 9',
    email: 'resepsionis.perpus@universitaspertamina.ac.id',
    initials: 'SW',
  },
  {
    name: 'Pak Hendra Wijaya',
    role: 'Manajer Perpustakaan',
    email: 'manajer.perpus@universitaspertamina.ac.id',
    initials: 'HW',
  },
];

export default function StaffLoginPage() {
  const router = useRouter();
  const { loginStaff, staff } = useRudis();

  const [email, setEmail] = useState('resepsionis.perpus@universitaspertamina.ac.id');
  const [password, setPassword] = useState('perpus123');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password.trim()) {
      setError('Email dan password petugas wajib diisi.');
      return;
    }
    const matched = STAFF_PRESETS.find((s) => s.email === email.trim().toLowerCase());
    const displayName = matched?.name || 'Petugas Perpustakaan';
    const initials = displayName
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    loginStaff({
      name: displayName,
      role: matched?.role || 'Staf Resepsionis Lt. 9',
      email: email.trim(),
      initials,
    });
    router.push('/staff');
  };

  const quickLogin = (preset: (typeof STAFF_PRESETS)[number]) => {
    loginStaff(preset);
    router.push('/staff');
  };

  return (
    <div className="min-h-[calc(100vh-140px)] bg-gray-900 flex items-center justify-center px-4 py-12 relative overflow-hidden">
      {/* Ambient Glow Orbs (Persis gaya PartnerLogin.vue GoWeb2) */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] right-[-5%] w-96 h-96 bg-blue-600/20 rounded-full blur-[100px]" />
        <div className="absolute bottom-[-10%] left-[-5%] w-96 h-96 bg-purple-600/15 rounded-full blur-[100px]" />
      </div>

      <div className="w-full max-w-md bg-gray-800/50 backdrop-blur-lg border border-gray-700 rounded-2xl p-8 shadow-2xl relative z-10">
        <div className="text-center mb-7">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-purple-600 text-white shadow-lg shadow-blue-600/25">
              <BookOpen className="h-5 w-5" />
            </div>
            <span className="text-white font-bold text-lg">RUDIS Staff Hub</span>
          </div>
          <h1 className="text-2xl font-bold text-white mb-1.5">Portal Karyawan Perpus</h1>
          <p className="text-gray-400 text-sm">
            Masuk ke dashboard verifikasi kunci, KTM & kondisi ruangan (Lt. 9)
          </p>
        </div>

        {staff && (
          <div className="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between gap-2">
            <span>Aktif sebagai <strong>{staff.name}</strong></span>
            <Link
              href="/staff"
              className="rounded-lg bg-emerald-600 px-3 py-1 font-semibold text-white hover:bg-emerald-500"
            >
              Buka Dashboard →
            </Link>
          </div>
        )}

        {/* Quick Demo Staff Entry */}
        <div className="mb-6 rounded-xl bg-blue-900/20 border border-blue-500/30 p-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-300">
            <Sparkles className="h-3.5 w-3.5" />
            Masuk Cepat Simulasi Karyawan (1-Klik):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STAFF_PRESETS.map((preset) => (
              <button
                key={preset.email}
                type="button"
                onClick={() => quickLogin(preset)}
                className="rounded-lg border border-gray-600 bg-gray-800/80 px-3 py-2 text-left hover:border-blue-500 hover:bg-gray-700/70 transition cursor-pointer"
              >
                <p className="text-xs font-bold text-white">{preset.name}</p>
                <p className="text-[10px] text-gray-400">{preset.role}</p>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/50 text-red-400 text-xs text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-medium text-gray-400 ml-1">Email Karyawan</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-500" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-gray-700/50 border border-gray-600 rounded-lg pl-10 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-gray-400 ml-1">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-gray-500" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-gray-700/50 border border-gray-600 rounded-lg pl-10 pr-4 py-3 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold py-3 rounded-lg shadow-lg shadow-blue-600/30 transition-all transform hover:scale-[1.02] cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Login ke Dashboard Karyawan</span>
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-gray-500">
          <Link href="/" className="hover:text-gray-300 transition">
            ← Kembali ke Jadwal Publik Mahasiswa
          </Link>
        </div>
      </div>
    </div>
  );
}
