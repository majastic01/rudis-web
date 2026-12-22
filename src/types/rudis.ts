export type RoomStatus = 'active' | 'maintenance';
export type AcStatus = 'normal' | 'issue' | 'broken' | 'none';
export type WeekdayName =
  | 'Senin'
  | 'Selasa'
  | 'Rabu'
  | 'Kamis'
  | 'Jumat'
  | 'Sabtu'
  | 'Minggu';

export type BookingStatus =
  | 'waiting_confirmation'
  | 'active'
  | 'waiting_extend'
  | 'completed'
  | 'cancelled';

export interface Room {
  id: string;              // "7.1" .. "7.6", "8.1" .. "8.6"
  floor: 7 | 8;
  roomNumber: number;      // 1 .. 6
  name: string;            // "RUDIS 7.1"
  furnitureType: string;   // e.g. "Meja bundar, 6 kursi" | "Sofa & meja panjang"
  shortTag: 'Standar' | 'Sofa';
  acStatus: AcStatus;
  facilities: string[];    // e.g. ["Whiteboard", "Spidol", "TV / HDMI", "Lampu Normal"]
  conditionNote: string;
  status: RoomStatus;
}

export const STUDY_PROGRAMS = [
  'Teknik Perminyakan',
  'Teknik Geofisika',
  'Teknik Geologi',
  'Teknik Mesin',
  'Teknik Kimia',
  'Teknik Elektro',
  'Teknik Logistik',
  'Teknik Sipil',
  'Teknik Lingkungan',
  'Kimia',
  'Ilmu Komputer',
  'Manajemen',
  'Ilmu Ekonomi',
  'Ilmu Komunikasi',
  'Hubungan Internasional',
] as const;

export const GUARANTEE_CARDS = ['KTM', 'KTP', 'SIM'] as const;

export interface Booking {
  id: string;
  bookingCode: string;     // Standardized: RDS-2612-XXXX
  roomId: string;
  date: string;            // YYYY-MM-DD
  startTime: string;       // "HH:MM"
  endTime: string;         // "HH:MM"
  representativeNim: string;
  representativeName: string;
  studyProgram: string;    // Program Studi
  representativeEmail: string;
  phone: string;           // Kontak WA Penanggung jawab
  memberCount: number;     // min 3
  purpose: string;         // Keperluan Kegiatan
  guaranteeCard: string;   // Kartu Jaminan (KTM / KTP / SIM)
  status: BookingStatus;
  isWalkIn?: boolean;
  extendCount: number;     // max 1
  extendedByNim?: string;
  extendedByName?: string;
  extendedByStudyProgram?: string;
  extendedByEmail?: string;
  extendedByPhone?: string;
  pendingExtendEndTime?: string;
  pendingExtendNim?: string;
  pendingExtendName?: string;
  pendingExtendStudyProgram?: string;
  pendingExtendEmail?: string;
  pendingExtendPhone?: string;
  pendingExtendMemberCount?: number;
  pendingExtendPurpose?: string;
  pendingExtendGuaranteeCard?: string;
  ktmHeldByName: string;
  ktmHeldByNim: string;
  createdAt: string;       // "HH:MM"
  confirmationDeadlineAt?: string; // ISO timestamptz / "HH:MM" (5m login / 30s Walk-in / 5m extend)
  keyGivenAt?: string;
  returnedAt?: string;
  cancelReason?: string;
  sheetSynced?: boolean;
  originalStartTime?: string;
  originalEndTime?: string;
  shiftCount?: number;
}

export interface PublicRoomSlot {
  id: string;
  roomId: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  slotType: 'initial' | 'extension';
  bookingStatus: BookingStatus;
  isWalkIn?: boolean;
}

export interface StudentSession {
  nim: string;
  email: string;
  contactEmail?: string;
  name: string;
  studyProgram?: string;
  phone?: string;
  initials: string;
}

export interface StaffSession {
  id?: string;
  name: string;
  role: string;
  roleCode?: 'staff' | 'manager';
  email: string;
  initials: string;
}
