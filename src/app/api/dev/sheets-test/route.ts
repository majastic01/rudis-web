import { NextResponse } from 'next/server';
import {
  appendCirculationRow,
  isGoogleSheetsConfigured,
  verifyGoogleSheetsAccess,
} from '@/lib/googleSheets';

export async function GET(req: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ ok: false, message: 'Not found' }, { status: 404 });
  }

  try {
    if (!isGoogleSheetsConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Konfigurasi Google Sheets belum lengkap pada .env.local (pastikan GOOGLE_SHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, dan GOOGLE_PRIVATE_KEY terisi).',
        },
        { status: 400 }
      );
    }

    const info = await verifyGoogleSheetsAccess();
    const tabExists = info.availableTabs.includes(info.tabName);

    if (!tabExists) {
      return NextResponse.json(
        {
          ok: false,
          message: `Koneksi ke spreadsheet "${info.title}" berhasil, tetapi tab "${info.tabName}" tidak ditemukan. Sesuaikan GOOGLE_SHEET_TAB atau buat tab tersebut.`,
          title: info.title,
          configuredTab: info.tabName,
          availableTabs: info.availableTabs,
        },
        { status: 400 }
      );
    }

    const url = new URL(req.url);
    const shouldWrite = url.searchParams.get('write') === '1';

    if (shouldWrite) {
      await appendCirculationRow({
        nim: '105223046',
        name: 'Uji Coba Koneksi RUDIS',
        studyProgram: 'Ilmu Komputer',
        email: '105223046@student.universitaspertamina.ac.id',
        phone: '081200000000',
        purpose: 'Verifikasi setup Google Sheets API RUDIS',
        memberCount: 3,
        startTime: '13:30',
        endTime: '15:30',
        roomId: '8.1',
        guaranteeCard: 'KTM',
      });

      const refreshed = await verifyGoogleSheetsAccess();
      return NextResponse.json({
        ok: true,
        mode: 'read_and_append',
        message: `Berhasil! 1 baris uji coba telah ditulis ke tab "${info.tabName}" pada spreadsheet "${info.title}".`,
        title: info.title,
        configuredTab: info.tabName,
        availableTabs: info.availableTabs,
        headers: refreshed.headers,
      });
    }

    return NextResponse.json({
      ok: true,
      mode: 'read_only',
      message: `Koneksi ke spreadsheet "${info.title}" (tab "${info.tabName}") berhasil! Tambahkan ?write=1 untuk tes menulis 1 baris uji coba.`,
      title: info.title,
      configuredTab: info.tabName,
      availableTabs: info.availableTabs,
      headers: info.headers,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('GET /api/dev/sheets-test error:', errMsg);
    return NextResponse.json(
      {
        ok: false,
        message: `Gagal terhubung ke Google Sheets: ${errMsg}`,
      },
      { status: 500 }
    );
  }
}
