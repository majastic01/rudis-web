export type RoomStatus = 'active' | 'maintenance';

export type BookingStatus =
  | 'waiting_confirmation' // Sudah dapat kode booking, menunggu cek Data Mahasiswa + KTM di Lt. 9
  | 'active'               // Kunci sudah diserahkan, ruangan sedang dipakai
  | 'waiting_extend'       // Pengajuan perpanjangan menunggu verifikasi ulang + tukar KTM di Lt. 9
  | 'completed'            // Kunci & KTM sudah dikembalikan
  | 'cancelled';           // Dibatalkan mahasiswa atau dihanguskan manual oleh petugas

export interface Room {
  id: string;              // e.g. "7.1", "8.2"
  floor: 7 | 8;
  name: string;            // e.g. "RUDIS 7.1"
  furnitureType: string;   // e.g. "Meja Bundar & 6 Kursi Biasa" | "Meja Panjang & Sofa"
  capacity: number;
  facilities: string[];    // e.g. ["Whiteboard", "AC", "Stopkontak"]
  conditionNote: string;   // e.g. "AC mati — gunakan kipas/ventilasi" atau "Kondisi baik"
  status: RoomStatus;
}

export interface Booking {
  id: string;
  bookingCode: string;     // e.g. "RDS-101"
  roomId: string;
  date: string;            // YYYY-MM-DD
  startTime: string;       // "HH:MM" (08:00 - 16:00)
  endTime: string;         // "HH:MM" (09:00 - 17:00)
  representativeNim: string;
  representativeName: string;
  representativeEmail: string;
  phone: string;
  memberCount: number;     // min 3
  purpose: string;
  status: BookingStatus;
  isWalkIn?: boolean;
  extendCount: number;     // max 1
  extendedFromId?: string;
  extendedByNim?: string;
  extendedByName?: string;
  extendedByPhone?: string;
  extendedEndTime?: string;
  pendingExtendEndTime?: string;
  pendingExtendNim?: string;
  pendingExtendName?: string;
  pendingExtendPhone?: string;
  pendingExtendMemberCount?: number;
  ktmHeldByName: string;   // Nama pemilik KTM yang sedang dititipkan di resepsionis
  ktmHeldByNim: string;
  createdAt: string;
  keyGivenAt?: string;
  returnedAt?: string;
  cancelReason?: string;
}

export interface StudentSession {
  nim: string;
  email: string;
  name: string;
}

export interface StaffSession {
  name: string;
  role: string;
  email: string;
  initials: string;
}
