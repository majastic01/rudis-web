import nodemailer from 'nodemailer';

function createRudisTransporter() {
  const host = (process.env.SMTP_HOST || 'smtp.office365.com').trim();
  const port = Number(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER?.trim();
  // Bersihkan spasi bawaan format 16-digit Google App Password (xxxx xxxx xxxx xxxx)
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, '');
  const from = process.env.SMTP_FROM?.trim() || user;

  if (!user || !pass || !from) {
    throw new Error(
      'Konfigurasi email pengirim belum lengkap (SMTP_USER / SMTP_PASS / SMTP_FROM) pada .env.local.'
    );
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: {
      user,
      pass,
    },
    tls: {
      minVersion: 'TLSv1.2',
    },
  });

  return { transporter, from };
}

export async function sendStudentOtpEmail(recipientEmail: string, otpCode: string) {
  const { transporter, from } = createRudisTransporter();

  await transporter.sendMail({
    from,
    replyTo: from,
    to: recipientEmail,
    subject: `[RUDIS Perpustakaan] Kode OTP Verifikasi: ${otpCode}`,
    text: [
      'Halo Mahasiswa Universitas Pertamina,',
      '',
      `Kode OTP verifikasi login RUDIS Anda adalah: ${otpCode}`,
      'Kode ini berlaku selama 5 menit dan bersifat rahasia. Jangan bagikan kepada siapa pun.',
      '',
      'Jika Anda tidak merasa meminta kode ini, silakan abaikan email ini.',
      '',
      'Salam,',
      'Layanan Ruang Diskusi (RUDIS) Perpustakaan',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
        <div style="height: 6px; background: linear-gradient(90deg, #0055A5 0%, #006F7A 55%, #008751 100%);"></div>
        <div style="padding: 28px 24px; color: #0f172a;">
          <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: #0055A5; text-transform: uppercase;">
            RUDIS • Layanan Ruang Diskusi Perpustakaan
          </p>
          <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">
            Kode Verifikasi OTP Login
          </h1>
          <p style="margin: 0 0 20px; font-size: 13px; line-height: 1.6; color: #475569;">
            Gunakan 6 digit kode di bawah ini untuk masuk ke layanan peminjaman ruang diskusi menggunakan email <strong>${recipientEmail}</strong>.
          </p>
          <div style="margin: 0 0 20px; padding: 18px; border-radius: 12px; background: #EDF4FA; border: 1px solid #B3CFE9; text-align: center;">
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: #003264;">
              ${otpCode}
            </span>
          </div>
          <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
            • Kode berlaku selama <strong>5 menit</strong> (maksimal 5 kali percobaan).
          </p>
          <p style="margin: 0; font-size: 12px; color: #64748b;">
            • Demi keamanan, jangan bagikan kode OTP ini kepada siapa pun.
          </p>
        </div>
      </div>
    `,
  });
}

export interface ExtendAuthEmailParams {
  recipientEmail: string;
  otpCode: string;
  roomId: string;
  requesterNim: string;
  currentStartTime: string;
  currentEndTime: string;
}

export async function sendExtendAuthOtpEmail({
  recipientEmail,
  otpCode,
  roomId,
  requesterNim,
  currentStartTime,
  currentEndTime,
}: ExtendAuthEmailParams) {
  const { transporter, from } = createRudisTransporter();

  await transporter.sendMail({
    from,
    replyTo: from,
    to: recipientEmail,
    subject: `[RUDIS Perpustakaan] Kode Surat Kuasa Perpanjangan RUDIS ${roomId}: ${otpCode}`,
    text: [
      'Halo Mahasiswa Universitas Pertamina,',
      '',
      `Peminjam awal (NIM ${requesterNim}) di RUDIS ${roomId} (sesi ${currentStartTime}–${currentEndTime} WIB) mengajukan Anda sebagai perwakilan/penanggung jawab baru untuk perpanjangan waktu ruang diskusi.`,
      '',
      `Kode OTP Surat Kuasa Perpanjangan: ${otpCode}`,
      '',
      'PENTING:',
      '- Kode ini KHUSUS untuk persetujuan perpanjangan RUDIS (BUKAN kode login akun).',
      '- Jika Anda setuju menjadi penanggung jawab baru dan bersedia menukar kartu jaminan (KTM) di Sirkulasi Lt. 9 dalam 5 menit, bacakan kode ini kepada peminjam awal di ruangan.',
      '- Jika Anda tidak berada dalam kelompok diskusi tersebut, JANGAN berikan kode ini kepada siapa pun.',
      '',
      'Salam,',
      'Layanan Ruang Diskusi (RUDIS) Perpustakaan',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
        <div style="height: 6px; background: linear-gradient(90deg, #0055A5 0%, #006F7A 55%, #008751 100%);"></div>
        <div style="padding: 28px 24px; color: #0f172a;">
          <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: #0055A5; text-transform: uppercase;">
            Surat Kuasa Perpanjangan RUDIS • Bukan Kode Login
          </p>
          <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">
            Persetujuan Perwakilan Baru RUDIS ${roomId}
          </h1>
          <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
            Peminjam sesi awal (<strong>NIM ${requesterNim}</strong>, jadwal <strong>${currentStartTime}–${currentEndTime} WIB</strong>) menunjuk Anda (<strong>${recipientEmail}</strong>) sebagai penanggung jawab baru untuk perpanjangan waktu ruangan.
          </p>
          <div style="margin: 0 0 20px; padding: 18px; border-radius: 12px; background: #EDF4FA; border: 1px solid #B3CFE9; text-align: center;">
            <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: #0055A5; text-transform: uppercase; letter-spacing: 0.06em;">
              Kode OTP Surat Kuasa
            </p>
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: #003264;">
              ${otpCode}
            </span>
          </div>
          <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
            • Kode ini berlaku <strong>5 menit</strong> dan <strong>tidak dapat dipakai untuk login akun Anda</strong>.
          </p>
          <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
            • Jika Anda setuju, bacakan kode di atas kepada peminjam awal di ruangan lalu bersiap menukar kartu jaminan (KTM) di Sirkulasi Lt. 9 dalam waktu <strong>5 menit</strong>.
          </p>
          <p style="margin: 0; font-size: 12px; color: #b91c1c;">
            • Abaikan &amp; jangan bagikan kode ini bila Anda tidak sedang berdiskusi di RUDIS ${roomId}.
          </p>
        </div>
      </div>
    `,
  });
}

export interface BookingShiftedEmailParams {
  recipientEmails: string[];
  recipientName: string;
  bookingCode: string;
  roomId: string;
  bookingDate: string;
  oldStartTime: string;
  oldEndTime: string;
  newStartTime?: string;
  newEndTime?: string;
  action: 'shifted' | 'trimmed' | 'cancelled';
  cancelReason?: string;
}

export async function sendBookingShiftedEmail({
  recipientEmails,
  recipientName,
  bookingCode,
  roomId,
  bookingDate,
  oldStartTime,
  oldEndTime,
  newStartTime,
  newEndTime,
  action,
  cancelReason,
}: BookingShiftedEmailParams) {
  const uniqueRecipients = Array.from(
    new Set(recipientEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  );
  if (uniqueRecipients.length === 0) return;

  const { transporter, from } = createRudisTransporter();

  const isCancelled = action === 'cancelled';
  const subject = isCancelled
    ? `[RUDIS Perpustakaan] Booking ${bookingCode} Dibatalkan (Tergeser Walk-in)`
    : `[RUDIS Perpustakaan] Perubahan Jadwal ${bookingCode}: ${newStartTime}–${newEndTime} WIB`;

  const textLines = isCancelled
    ? [
        `Halo ${recipientName},`,
        '',
        `Booking RUDIS ${roomId} (${bookingCode}) tanggal ${bookingDate} jadwal ${oldStartTime}–${oldEndTime} WIB dibatalkan otomatis karena ruangan dipakai oleh peminjam langsung (Walk-in) sebelum batas penguncian H-30 menit dan pergeseran jadwal sudah melewati batas layanan.`,
        cancelReason ? `Keterangan: ${cancelReason}` : '',
        '',
        'Status NIM Anda sudah di-reset otomatis dan Anda dapat langsung membuat booking ruangan lain yang tersedia.',
        '',
        'Salam,',
        'Layanan Ruang Diskusi (RUDIS) Perpustakaan',
      ].filter(Boolean)
    : [
        `Halo ${recipientName},`,
        '',
        `Sesuai aturan peminjaman RUDIS (booking baru terkunci H-30 menit sebelum jadwal mulai), ruangan RUDIS ${roomId} saat ini digunakan oleh peminjam langsung (Walk-in).`,
        '',
        `Jadwal booking ${bookingCode} Anda pada ${bookingDate} telah digeser otomatis:`,
        `- Jadwal Semula : ${oldStartTime} – ${oldEndTime} WIB`,
        `- Jadwal Terbaru: ${newStartTime} – ${newEndTime} WIB${
          action === 'trimmed' ? ' (dipotong mengikuti jam tutup 17:00 WIB)' : ''
        }`,
        '',
        `Harap datang ke Meja Sirkulasi Perpustakaan Lantai 9 maksimal 5 menit setelah jam mulai terbaru (${newStartTime} WIB) untuk verifikasi SIUP & kartu jaminan.`,
        '',
        'Salam,',
        'Layanan Ruang Diskusi (RUDIS) Perpustakaan',
      ];

  await transporter.sendMail({
    from,
    replyTo: from,
    to: uniqueRecipients.join(', '),
    subject,
    text: textLines.join('\n'),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
        <div style="height: 6px; background: ${
          isCancelled
            ? 'linear-gradient(90deg, #DC2626 0%, #F59E0B 100%)'
            : 'linear-gradient(90deg, #0055A5 0%, #D97706 100%)'
        };"></div>
        <div style="padding: 26px 24px; color: #0f172a;">
          <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: ${
            isCancelled ? '#B91C1C' : '#0055A5'
          }; text-transform: uppercase;">
            RUDIS • Pemberitahuan Pergeseran Jadwal (${bookingCode})
          </p>
          <h1 style="margin: 0 0 12px; font-size: 19px; font-weight: 700; color: #0f172a;">
            ${
              isCancelled
                ? `Booking RUDIS ${roomId} Tergeser & Dibatalkan`
                : `Jadwal RUDIS ${roomId} Bergeser ke ${newStartTime}–${newEndTime} WIB`
            }
          </h1>
          <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
            Halo <strong>${recipientName}</strong>, sesuai ketentuan perpustakaan bahwa booking baru terkunci <strong>H-30 menit</strong> sebelum jadwal dimulai, ruangan <strong>RUDIS ${roomId}</strong> (${bookingDate}) dipakai terlebih dahulu oleh peminjam Walk-in di Sirkulasi Lt. 9.
          </p>
          <div style="margin: 0 0 18px; padding: 14px 16px; border-radius: 12px; background: ${
            isCancelled ? '#FEF2F2' : '#EDF4FA'
          }; border: 1px solid ${isCancelled ? '#FECACA' : '#B3CFE9'}; font-size: 13px;">
            <p style="margin: 0 0 6px; color: #475569;">
              Jadwal Semula: <strong>${oldStartTime} – ${oldEndTime} WIB</strong>
            </p>
            ${
              isCancelled
                ? `<p style="margin: 0; color: #B91C1C;">Status Terbaru: <strong>Dibatalkan (NIM sudah di-reset otomatis)</strong></p>`
                : `<p style="margin: 0; color: #003264;">Jadwal Terbaru: <strong>${newStartTime} – ${newEndTime} WIB</strong>${
                    action === 'trimmed' ? ' (mengikuti batas tutup 17:00 WIB)' : ''
                  }</p>`
            }
          </div>
          <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #475569;">
            ${
              isCancelled
                ? 'Anda dapat langsung memilih ruangan lain yang tersedia di website RUDIS.'
                : `Batas konfirmasi ambil kunci adalah <strong>5 menit</strong> setelah jam mulai terbaru (maks. setelah pukul <strong>${newStartTime} WIB</strong>) di Sirkulasi Lt. 9.`
            }
          </p>
        </div>
      </div>
    `,
  });
}
