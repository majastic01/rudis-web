'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { MinimalAuthShell } from '@/components/MinimalAuthShell';

export default function StaffLoginPage() {
  const router = useRouter();
  const { loginStaff, staff, staffLoaded, refreshStaffSession } = useRudis();

  useEffect(() => {
    if (!staffLoaded) {
      void refreshStaffSession();
    }
  }, [staffLoaded, refreshStaffSession]);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');

    if (!identifier.trim() || !password) {
      setError('Username/ID pegawai dan kata sandi wajib diisi.');
      return;
    }

    setLoading(true);
    const res = await loginStaff(identifier, password);
    setLoading(false);

    if (!res.ok) {
      setError(res.message);
      return;
    }

    router.push('/staff');
  };

  return (
    <MinimalAuthShell
      backHref="/"
      backLabel="Jadwal Publik RUDIS"
      bottomLinkHref="/login"
      bottomLinkLabel="Bukan pegawai perpustakaan? Login OTP Mahasiswa"
    >
      <div className="rudis-animate-scale-in w-full max-w-md rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_50px_-12px_rgba(5,142,255,0.16)] overflow-hidden">
        <div className="h-1.5 w-full rudis-accent-bar" />

        <div className="p-5 sm:p-8 space-y-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D9EEFF] px-3 py-1 text-[11px] font-semibold text-[#0058B8]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Akses Khusus Pegawai Perpustakaan
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
              Masuk ke Portal Staff
            </h1>
            <p className="text-xs leading-5 text-[#475569]">
              Masuk menggunakan akun petugas perpustakaan untuk mengelola antrean kunci,
              verifikasi jaminan, dan kondisi 12 ruang diskusi.
            </p>
          </div>

          {staff && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#166534]/20 bg-[#DCFCE7] px-3.5 py-2.5 text-xs text-[#166534]">
              <span className="min-w-0">
                Aktif sebagai <strong>{staff.name}</strong>
              </span>
              <Link
                href="/staff"
                className="shrink-0 rounded-lg bg-[#166534] px-3 py-1 font-semibold text-white"
              >
                Dashboard →
              </Link>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] p-3 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F172A]">
                Username / ID Pegawai
              </label>
              <div className="relative">
                <UserCheck className="absolute left-3.5 top-3 h-4 w-4 text-[#64748B]" />
                <input
                  type="text"
                  required
                  disabled={loading}
                  placeholder="perpus1 atau perpus1@rudis.perpus"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full rounded-lg border border-slate-200/80 bg-white pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none focus:ring-2 focus:ring-[#058EFF]/15 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0F172A]">Kata Sandi</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#64748B]" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  disabled={loading}
                  placeholder="Masukkan kata sandi petugas"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200/80 bg-white pl-10 pr-10 py-2.5 text-xs sm:text-sm text-[#0F172A] focus:border-[#058EFF] focus:outline-none focus:ring-2 focus:ring-[#058EFF]/15 disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-2.5 rounded p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  aria-label="Tampilkan atau sembunyikan kata sandi"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rudis-btn-primary py-3 text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memverifikasi Akun Staff...</span>
                </>
              ) : (
                <span>Masuk ke Dashboard Lt. 9</span>
              )}
            </button>
          </form>

          <div className="border-t border-slate-200/70 pt-4 text-center text-xs text-[#475569]">
            Bukan pegawai perpustakaan?{' '}
            <Link href="/login" className="font-semibold text-[#0270D6] hover:underline">
              Login OTP Mahasiswa
            </Link>
          </div>
        </div>
      </div>
    </MinimalAuthShell>
  );
}
