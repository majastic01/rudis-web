'use client';

import { Booking } from '@/types/rudis';
import { HOUR_SLOTS, timeToMinutes } from '@/lib/time';

interface RoomTimelineProps {
  roomId: string;
  bookings: Booking[];
  simTime: string;
}

export function RoomTimeline({ roomId, bookings, simTime }: RoomTimelineProps) {
  const roomBookings = bookings.filter(
    (b) => b.roomId === roomId && b.status !== 'cancelled' && b.status !== 'completed'
  );

  // 9 hourly blocks: 08-09, 09-10, ..., 16-17
  const blocks = HOUR_SLOTS.slice(0, -1).map((start, idx) => {
    const end = HOUR_SLOTS[idx + 1];
    const startMin = timeToMinutes(start);
    const endMin = timeToMinutes(end);
    const simMin = timeToMinutes(simTime);

    const matched = roomBookings.find((b) => {
      const bStart = timeToMinutes(b.startTime);
      const bEnd = timeToMinutes(b.pendingExtendEndTime || b.endTime);
      return startMin < bEnd && endMin > bStart;
    });

    const isCurrentHour = simMin >= startMin && simMin < endMin;

    let colorClass = 'bg-emerald-100 border-emerald-200 text-emerald-800';
    let title = `${start}–${end}: Tersedia`;

    if (matched) {
      if (matched.status === 'active' || matched.status === 'waiting_extend') {
        colorClass = 'bg-rose-500 border-rose-600 text-white';
        title = `${start}–${end}: Terpakai (${matched.startTime}–${
          matched.pendingExtendEndTime || matched.endTime
        })`;
      } else {
        colorClass = 'bg-amber-400 border-amber-500 text-amber-950';
        title = `${start}–${end}: Dibooking / Menunggu Kunci (${matched.startTime}–${matched.endTime})`;
      }
    }

    return {
      start,
      end,
      colorClass,
      title,
      isCurrentHour,
    };
  });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>Jadwal Hari Ini (08:00–17:00)</span>
        <span className="font-mono">Sekarang {simTime}</span>
      </div>
      <div className="grid grid-cols-9 gap-1">
        {blocks.map((block) => (
          <div
            key={block.start}
            title={block.title}
            className={`relative flex flex-col items-center justify-center rounded border py-1.5 text-[10px] font-mono font-medium transition ${
              block.colorClass
            } ${block.isCurrentHour ? 'ring-2 ring-blue-600 ring-offset-1' : ''}`}
          >
            <span>{block.start.slice(0, 2)}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-200 border border-emerald-300" />
          Kosong
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
          Dibooking
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
          Dipakai
        </span>
      </div>
    </div>
  );
}
