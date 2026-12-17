'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, XCircle } from 'lucide-react';
import { useRudis } from '@/context/RudisContext';
import { StudentShell } from '@/components/StudentShell';
import { TicketView } from '@/components/TicketView';
import { Booking } from '@/types/rudis';

export default function TicketPage() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(params.code || '').toUpperCase();
  const { myBooking, bookings, getBookingByCode, isReady } = useRudis();

  const cachedBooking =
    (myBooking?.bookingCode.toUpperCase() === code ? myBooking : undefined) ||
    bookings.find((b) => b.bookingCode.toUpperCase() === code);

  const [fetched, setFetched] = useState<{ code: string; booking: Booking | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!code) return;

    const load = async () => {
      const result = await getBookingByCode(code);
      if (!cancelled) {
        setFetched({ code, booking: result });
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [code, getBookingByCode]);

  const booking = (() => {
    if (fetched?.code === code && fetched.booking) {
      if (!fetched.booking.representativeNim && cachedBooking?.representativeNim) {
        return {
          ...fetched.booking,
          representativeNim: cachedBooking.representativeNim,
          representativeName: cachedBooking.representativeName,
          studyProgram: cachedBooking.studyProgram,
        };
      }
      return fetched.booking;
    }
    return cachedBooking;
  })();
  const stillLoading = !isReady || (!booking && fetched?.code !== code);

  if (stillLoading) {
    return (
      <StudentShell breadcrumb="Tiket Booking" mobileTitle="Tiket Booking">
        <div className="py-16 text-center text-sm text-slate-500">Memuat tiket...</div>
      </StudentShell>
    );
  }

  if (!booking) {
    return (
      <StudentShell breadcrumb="Tiket Tidak Ditemukan" mobileTitle="Tiket Booking">
        <div className="rudis-card mx-auto max-w-lg p-10 text-center space-y-4">
          <XCircle className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="text-xl font-bold text-slate-900">Tiket {code} Tidak Ditemukan</h1>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/"
              className="rudis-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali ke Jadwal</span>
            </Link>
          </div>
        </div>
      </StudentShell>
    );
  }

  return (
    <StudentShell breadcrumb="Tiket Booking" mobileTitle="Tiket Booking">
      <TicketView booking={booking} />
    </StudentShell>
  );
}
