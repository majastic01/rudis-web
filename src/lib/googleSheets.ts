import { google } from 'googleapis';

export const SHEET_HEADERS = [
  'Timestamp',
  'NIM',
  'Nama',
  'Program Studi',
  'Email Aktif',
  'Kontak WA Penanggung jawab',
  'Keperluan Kegiatan',
  'Jumlah Anggota',
  'Jam Peminjaman',
  'Ruang Diskusi yang Dipinjam',
  'Kartu Jaminan',
] as const;

export interface CirculationSheetRow {
  timestamp?: Date;
  nim: string;
  name: string;
  studyProgram: string;
  email: string;
  phone: string;
  purpose: string;
  memberCount: number;
  startTime: string; // "HH:MM"
  endTime: string;   // "HH:MM"
  roomId: string;    // e.g. "8.1"
  guaranteeCard: string;
}

function getSheetConfig() {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID?.trim() || '';
  const tabName = process.env.GOOGLE_SHEET_TAB?.trim() || 'Sheet1';
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() || '';
  const rawPrivateKey = process.env.GOOGLE_PRIVATE_KEY?.trim() || '';
  const privateKey = rawPrivateKey
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n');

  return {
    spreadsheetId,
    tabName,
    clientEmail,
    privateKey,
  };
}

export function isGoogleSheetsConfigured(): boolean {
  const cfg = getSheetConfig();
  return Boolean(cfg.spreadsheetId && cfg.clientEmail && cfg.privateKey);
}

function createSheetsClient() {
  const cfg = getSheetConfig();
  if (!cfg.spreadsheetId || !cfg.clientEmail || !cfg.privateKey) {
    throw new Error(
      'Konfigurasi Google Sheets belum lengkap pada .env.local (GOOGLE_SHEET_ID / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY).'
    );
  }

  const auth = new google.auth.JWT({
    email: cfg.clientEmail,
    key: cfg.privateKey,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  return {
    sheets: google.sheets({ version: 'v4', auth }),
    spreadsheetId: cfg.spreadsheetId,
    tabName: cfg.tabName,
  };
}

function escapeTabName(tabName: string): string {
  return `'${tabName.replace(/'/g, "''")}'`;
}

function sanitizeTextCell(value: string): string {
  const trimmed = value.trim();
  // Cegah formula injection saat dibuka/diexport ke Excel sambil menjaga nomor "+62..."
  if (/^[=@\t\r]/.test(trimmed) || /^[+-](?![0-9])/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function formatWibTimestamp(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hh = map.hour === '24' ? '00' : map.hour || '00';
  return `${map.day}/${map.month}/${map.year} ${hh}:${map.minute}:${map.second}`;
}

function normalizeHeader(h: unknown): string {
  return String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Cari indeks kolom berdasarkan prioritas exact match lalu substring match,
 * sehingga kompatibel baik dengan sheet baru (11 kolom) maupun sheet arsip lama / MS Form.
 */
function findHeaderIndex(headers: string[], exactCandidates: string[], partialCandidates: string[]): number {
  for (const exact of exactCandidates) {
    const idx = headers.findIndex((h) => h === exact);
    if (idx !== -1) return idx;
  }
  for (const partial of partialCandidates) {
    const idx = headers.findIndex((h) => h.includes(partial));
    if (idx !== -1) return idx;
  }
  return -1;
}

function buildHeaderAwareRow(rawHeaders: unknown[], entry: CirculationSheetRow): (string | number)[] {
  const headers = rawHeaders.map(normalizeHeader);
  const timestampVal = formatWibTimestamp(entry.timestamp ?? new Date());
  const timeRangeVal = `${entry.startTime.replace(':', '.')}-${entry.endTime.replace(':', '.')}`;

  const fieldValues: Array<{
    exact: string[];
    partial: string[];
    value: string | number;
  }> = [
    {
      exact: ['timestamp', 'completion time', 'waktu'],
      partial: ['timestamp', 'completion time'],
      value: timestampVal,
    },
    {
      exact: ['nim'],
      partial: ['nim'],
      value: sanitizeTextCell(entry.nim),
    },
    {
      exact: ['nama', 'nama lengkap', 'nama penanggung jawab'],
      partial: ['nama'],
      value: sanitizeTextCell(entry.name),
    },
    {
      exact: ['program studi', 'prodi'],
      partial: ['program studi', 'prodi'],
      value: sanitizeTextCell(entry.studyProgram),
    },
    {
      exact: ['email aktif', 'email mahasiswa'],
      partial: ['email aktif', 'email'],
      value: sanitizeTextCell(entry.email),
    },
    {
      exact: ['kontak wa penanggung jawab', 'kontak wa', 'no wa', 'whatsapp'],
      partial: ['kontak wa', 'wa', 'telepon', 'no hp'],
      value: sanitizeTextCell(entry.phone),
    },
    {
      exact: ['keperluan kegiatan', 'keperluan', 'tujuan'],
      partial: ['keperluan', 'tujuan'],
      value: sanitizeTextCell(entry.purpose),
    },
    {
      exact: ['jumlah anggota', 'anggota'],
      partial: ['jumlah anggota', 'anggota'],
      value: entry.memberCount,
    },
    {
      exact: ['jam peminjaman', 'jam'],
      partial: ['jam peminjaman', 'waktu peminjaman'],
      value: timeRangeVal,
    },
    {
      exact: ['ruang diskusi yang dipinjam', 'ruang diskusi', 'ruangan'],
      partial: ['ruang diskusi', 'ruang'],
      value: sanitizeTextCell(entry.roomId),
    },
    {
      exact: ['kartu jaminan', 'jaminan'],
      partial: ['kartu jaminan', 'jaminan'],
      value: sanitizeTextCell(entry.guaranteeCard),
    },
  ];

  const row: (string | number)[] = new Array(headers.length).fill('');
  let matchedCount = 0;

  for (const field of fieldValues) {
    const idx = findHeaderIndex(headers, field.exact, field.partial);
    if (idx !== -1) {
      row[idx] = field.value;
      matchedCount++;
    }
  }

  // Fallback jika baris 1 memakai format lain yang tidak punya header dikenali
  if (matchedCount === 0) {
    return fieldValues.map((f) => f.value);
  }

  return row;
}

export async function verifyGoogleSheetsAccess(): Promise<{
  title: string;
  tabName: string;
  availableTabs: string[];
  headers: string[];
}> {
  const { sheets, spreadsheetId, tabName } = createSheetsClient();
  const [metaRes, headerRes] = await Promise.all([
    sheets.spreadsheets.get({
      spreadsheetId,
      fields: 'properties.title,sheets.properties.title',
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${escapeTabName(tabName)}!1:1`,
    }),
  ]);

  const title = metaRes.data.properties?.title || 'Spreadsheet';
  const availableTabs = (metaRes.data.sheets || [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));
  const headers = ((headerRes.data.values?.[0] as unknown[]) || []).map((v) => String(v));

  return {
    title,
    tabName,
    availableTabs,
    headers,
  };
}

export async function appendCirculationRow(entry: CirculationSheetRow): Promise<void> {
  const { sheets, spreadsheetId, tabName } = createSheetsClient();
  const escapedTab = escapeTabName(tabName);

  // 1. Baca Baris 1 untuk mengenali struktur kolom yang sudah ada di spreadsheet
  const headerRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${escapedTab}!1:1`,
  });

  let existingHeaders = (headerRes.data.values?.[0] as unknown[]) || [];

  // 2. Jika sheet masih benar-benar kosong, tulis 11 kolom header standar ke A1:K1 terlebih dahulu
  if (existingHeaders.length === 0 || existingHeaders.every((cell) => !String(cell ?? '').trim())) {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `${escapedTab}!A1:K1`,
      valueInputOption: 'RAW',
      requestBody: {
        values: [[...SHEET_HEADERS]],
      },
    });
    existingHeaders = [...SHEET_HEADERS];
  }

  // 3. Susun baris data menyesuaikan posisi kolom dari header yang ada di sheet
  const rowValues = buildHeaderAwareRow(existingHeaders, entry);

  await sheets.spreadsheets.values.append({
    spreadsheetId,
    range: `${escapedTab}!A1`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [rowValues],
    },
  });
}
