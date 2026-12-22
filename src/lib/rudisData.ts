import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import type { AcStatus, Booking, PublicRoomSlot, Room } from '@/types/rudis';
import { decryptPii } from '@/lib/piiCrypto';

type AdminClient = SupabaseClient<Database>;
type DbBookingRow = Database['public']['Tables']['bookings']['Row'];
type DbExtensionRow = Database['public']['Tables']['booking_extensions']['Row'];

function formatHmJakarta(isoString: string | null | undefined): string {
  if (!isoString) return '08:00';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(isoString));
  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hh = lookup.hour === '24' ? '00' : lookup.hour || '00';
  return `${hh}:${lookup.minute || '00'}`;
}

export function generateBookingCode(roomId: string, wibDate: string): string {
  const yyMm = wibDate.replace(/-/g, '').slice(2, 6); // e.g. 2612
  const roomPart = roomId.replace('.', '');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(2);
  const rand = chars[bytes[0] % chars.length] + chars[bytes[1] % chars.length];
  return `RDS-${yyMm}-${roomPart}${rand}`;
}

export async function fetchRoomsFromDb(supabase: AdminClient): Promise<Room[]> {
  const [{ data: roomRows, error: roomErr }, { data: facilityRows }, { data: rfRows }] =
    await Promise.all([
      supabase.from('rooms').select('*').order('id', { ascending: true }),
      supabase.from('facilities').select('*'),
      supabase.from('room_facilities').select('*'),
    ]);

  if (roomErr) {
    throw new Error(`Gagal memuat daftar ruangan: ${roomErr.message}`);
  }

  const facilityById = new Map((facilityRows || []).map((f) => [f.id, f]));

  return (roomRows || []).map((r) => {
    const linked = (rfRows || [])
      .filter((rf) => rf.room_id === r.id)
      .map((rf) => ({
        conditionStatus: rf.condition_status,
        facility: facilityById.get(rf.facility_id),
      }))
      .filter((item) => Boolean(item.facility));

    const acEntry = linked.find((item) => item.facility?.code === 'AC');
    let acStatus: AcStatus = 'none';
    if (acEntry) {
      acStatus =
        acEntry.conditionStatus === 'broken'
          ? 'broken'
          : acEntry.conditionStatus === 'issue'
          ? 'issue'
          : 'normal';
    }

    const facilities = linked
      .filter((item) => item.facility?.code !== 'AC')
      .map((item) => item.facility!.name);

    const floorNum = Number(r.floor) === 7 ? 7 : 8;
    const roomNumber = Number(r.id.split('.')[1] || 1);
    const shortTag = r.furniture_type.toLowerCase().includes('sofa') ? 'Sofa' : 'Standar';

    return {
      id: r.id,
      floor: floorNum,
      roomNumber,
      name: r.name,
      furnitureType: r.furniture_type,
      shortTag,
      acStatus,
      facilities,
      conditionNote: r.condition_note,
      status: r.status,
    };
  });
}

export async function fetchPublicRoomSlotsFromDb(
  supabase: AdminClient,
  slotDate: string
): Promise<PublicRoomSlot[]> {
  const { data: slots, error: slotErr } = await supabase
    .from('room_time_slots')
    .select(
      'id, room_id, booking_id, slot_date, start_time, end_time, slot_type, bookings!inner(status, is_walk_in)'
    )
    .eq('is_active', true)
    .lte('slot_date', slotDate)
    .order('slot_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (slotErr) {
    throw new Error(`Gagal memuat slot ruangan: ${slotErr.message}`);
  }

  if (!slots || slots.length === 0) return [];

  const result: PublicRoomSlot[] = [];
  for (const s of slots) {
    const joined = s.bookings as unknown as
      | { status: PublicRoomSlot['bookingStatus']; is_walk_in?: boolean }
      | { status: PublicRoomSlot['bookingStatus']; is_walk_in?: boolean }[]
      | null;
    const bookingMeta = Array.isArray(joined) ? joined[0] : joined;
    const bookingStatus = bookingMeta?.status || 'waiting_confirmation';
    const isWalkIn = Boolean(bookingMeta?.is_walk_in);

    // Slot dari hari sebelumnya hanya ikut memblokir jadwal hari ini jika kunci fisik masih dipegang peminjam (active/waiting_extend)
    if (
      s.slot_date < slotDate &&
      bookingStatus !== 'active' &&
      bookingStatus !== 'waiting_extend'
    ) {
      continue;
    }

    result.push({
      id: s.id,
      roomId: s.room_id,
      slotDate: s.slot_date,
      startTime: s.start_time.slice(0, 5),
      endTime: s.end_time.slice(0, 5),
      slotType: s.slot_type,
      bookingStatus,
      isWalkIn,
    });
  }

  return result;
}

export async function hydrateBookingsBatch(
  supabase: AdminClient,
  rows: DbBookingRow[],
  includeContactPii: boolean
): Promise<Booking[]> {
  if (rows.length === 0) return [];

  const bookingIds = rows.map((r) => r.id);
  const [{ data: extRows }, { data: custodyRows }] = await Promise.all([
    supabase.from('booking_extensions').select('*').in('booking_id', bookingIds),
    supabase
      .from('ktm_custodies')
      .select('*')
      .in('booking_id', bookingIds)
      .order('received_at', { ascending: false }),
  ]);

  const studentIdSet = new Set<string>();
  for (const r of rows) studentIdSet.add(r.student_id);
  for (const e of extRows || []) studentIdSet.add(e.new_student_id);

  const { data: studentRows } = await supabase
    .from('students')
    .select('*')
    .in('id', Array.from(studentIdSet));

  const studentById = new Map((studentRows || []).map((s) => [s.id, s]));
  const extByBookingId = new Map<string, DbExtensionRow[]>();
  for (const ext of extRows || []) {
    const arr = extByBookingId.get(ext.booking_id) || [];
    arr.push(ext);
    extByBookingId.set(ext.booking_id, arr);
  }
  const custodyByBookingId = new Map<
    string,
    Database['public']['Tables']['ktm_custodies']['Row'][]
  >();
  for (const c of custodyRows || []) {
    const arr = custodyByBookingId.get(c.booking_id) || [];
    arr.push(c);
    custodyByBookingId.set(c.booking_id, arr);
  }

  const hydrated: Booking[] = [];
  for (const row of rows) {
    const studentRow = studentById.get(row.student_id);
    if (!studentRow) continue;

    const extensions = extByBookingId.get(row.id) || [];
    const custodies = custodyByBookingId.get(row.id) || [];
    const approvedExt = extensions.find((e) => e.status === 'approved');
    const pendingExt = extensions.find((e) => e.status === 'pending');

    const approvedExtStudent = approvedExt ? studentById.get(approvedExt.new_student_id) : undefined;
    const pendingExtStudent = pendingExt ? studentById.get(pendingExt.new_student_id) : undefined;

    const activeCustody = custodies.find((c) => c.is_currently_held);
    const ktmHolderStudent =
      activeCustody?.student_id === approvedExt?.new_student_id && approvedExtStudent
        ? approvedExtStudent
        : studentRow;

    const initialCustody = custodies.find((c) => c.custody_type === 'initial');
    const returnedCustody = custodies.find((c) => c.returned_at);

    const repName = decryptPii(studentRow.full_name);
    const repPhone = decryptPii(studentRow.phone);
    const repContactEmail =
      decryptPii(row.contact_email || studentRow.contact_email) || studentRow.email;
    const basePurpose = decryptPii(row.purpose);

    const approvedExtName = approvedExtStudent ? decryptPii(approvedExtStudent.full_name) : undefined;
    const approvedExtPhone = approvedExtStudent ? decryptPii(approvedExtStudent.phone) : undefined;
    const approvedExtEmail = approvedExt
      ? decryptPii(approvedExt.contact_email || approvedExtStudent?.contact_email) ||
        approvedExtStudent?.email
      : undefined;
    const approvedExtPurpose = approvedExt ? decryptPii(approvedExt.purpose) : undefined;

    const pendingExtName = pendingExtStudent ? decryptPii(pendingExtStudent.full_name) : undefined;
    const pendingExtPhone = pendingExtStudent ? decryptPii(pendingExtStudent.phone) : undefined;
    const pendingExtEmail = pendingExt
      ? decryptPii(pendingExt.contact_email || pendingExtStudent?.contact_email) ||
        pendingExtStudent?.email
      : undefined;
    const pendingExtPurpose = pendingExt ? decryptPii(pendingExt.purpose) : undefined;

    const rowExtra = row as unknown as {
      original_start_time?: string | null;
      original_end_time?: string | null;
      shift_count?: number | null;
    };

    hydrated.push({
      id: row.id,
      bookingCode: row.booking_code,
      roomId: row.room_id,
      date: row.booking_date,
      startTime: row.start_time.slice(0, 5),
      endTime: approvedExt ? approvedExt.end_time.slice(0, 5) : row.end_time.slice(0, 5),
      representativeNim: studentRow.nim,
      representativeName: repName,
      studyProgram: studentRow.study_program,
      representativeEmail: includeContactPii ? repContactEmail : '',
      phone: includeContactPii ? repPhone : '',
      memberCount: row.member_count,
      purpose: approvedExtPurpose || basePurpose,
      guaranteeCard: approvedExt ? approvedExt.guarantee_card : row.guarantee_card,
      status: row.status,
      isWalkIn: row.is_walk_in,
      extendCount: approvedExt ? 1 : 0,
      extendedByNim: approvedExtStudent?.nim,
      extendedByName: approvedExtName,
      extendedByStudyProgram: approvedExtStudent?.study_program,
      extendedByEmail: includeContactPii ? approvedExtEmail : undefined,
      extendedByPhone: includeContactPii ? approvedExtPhone : undefined,
      pendingExtendEndTime: pendingExt ? pendingExt.end_time.slice(0, 5) : undefined,
      pendingExtendNim: pendingExtStudent?.nim,
      pendingExtendName: pendingExtName,
      pendingExtendStudyProgram: pendingExtStudent?.study_program,
      pendingExtendEmail: includeContactPii ? pendingExtEmail : undefined,
      pendingExtendPhone: includeContactPii ? pendingExtPhone : undefined,
      pendingExtendMemberCount: pendingExt?.member_count,
      pendingExtendPurpose: pendingExtPurpose,
      pendingExtendGuaranteeCard: pendingExt?.guarantee_card,
      ktmHeldByName: decryptPii(ktmHolderStudent.full_name),
      ktmHeldByNim: ktmHolderStudent.nim,
      createdAt: formatHmJakarta(row.created_at),
      confirmationDeadlineAt:
        row.status === 'waiting_extend'
          ? pendingExt?.confirmation_deadline_at ?? row.confirmation_deadline_at ?? undefined
          : row.confirmation_deadline_at ?? undefined,
      keyGivenAt: initialCustody ? formatHmJakarta(initialCustody.received_at) : undefined,
      returnedAt: returnedCustody?.returned_at
        ? formatHmJakarta(returnedCustody.returned_at)
        : undefined,
      cancelReason: row.cancel_reason ?? undefined,
      sheetSynced: Boolean(row.sheet_synced_at),
      originalStartTime: rowExtra.original_start_time
        ? rowExtra.original_start_time.slice(0, 5)
        : undefined,
      originalEndTime: rowExtra.original_end_time
        ? rowExtra.original_end_time.slice(0, 5)
        : undefined,
      shiftCount: typeof rowExtra.shift_count === 'number' ? rowExtra.shift_count : 0,
    });
  }

  return hydrated;
}

export async function hydrateSingleBooking(
  supabase: AdminClient,
  row: DbBookingRow,
  includeContactPii: boolean
): Promise<Booking | null> {
  const [single] = await hydrateBookingsBatch(supabase, [row], includeContactPii);
  return single || null;
}
