'use client';

import Link from 'next/link';
import { ArrowLeft, Ticket } from 'lucide-react';
import { StudentShell } from '@/components/StudentShell';
import { TicketView } from '@/components/TicketView';
import { useRudis } from '@/context/RudisContext';

export default function TicketLookupPage() {
  const { myBooking, student, isReady } = useRudis();

  if (!isReady) {
    return (
      <StudentShell breadcrumb="Tiket Booking" mobileTitle="Tiket Booking">
        <div className="py-16 text-center text-sm text-slate-500">Memuat tiket...</div>
      </StudentShell>
    );
  }

  const displayBooking =
    student && myBooking && myBooking.status !== 'cancelled' ? myBooking : undefined;

  if (!displayBooking) {
    return (
      <StudentShell breadcrumb="Tiket Booking" mobileTitle="Tiket Booking">
        <div className="rudis-card mx-auto max-w-lg p-10 text-center space-y-4">
          <Ticket className="mx-auto h-12 w-12 text-[#0055A5]" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900">Belum Ada Tiket Booking Aktif</h1>
            <p className="text-xs text-slate-500">
              {student
                ? 'Anda belum memiliki peminjaman aktif atau menunggu konfirmasi hari ini.'
                : 'Login OTP mahasiswa atau buat booking ruangan untuk melihat tiket Anda.'}
            </p>
          </div>
          <Link
            href={student ? '/booking' : '/login'}
            className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{student ? 'Buat Booking Baru' : 'Login OTP Mahasiswa'}</span>
          </Link>
        </div>
      </StudentShell>
    );
  }

  return (
    <StudentShell breadcrumb="Tiket Booking" mobileTitle="Tiket Booking">
      <TicketView booking={displayBooking} />
    </StudentShell>
  );
}
