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
        <div style="height: 6px; background: linear-gradient(90deg, #058EFF 0%, #06B6D4 52%, #10B981 100%);"></div>
        <div style="padding: 28px 24px; color: #0f172a;">
          <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: #0270D6; text-transform: uppercase;">
            RUDIS • Layanan Ruang Diskusi Perpustakaan
          </p>
          <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">
            Kode Verifikasi OTP Login
          </h1>
          <p style="margin: 0 0 20px; font-size: 13px; line-height: 1.6; color: #475569;">
            Gunakan 6 digit kode di bawah ini untuk masuk ke layanan peminjaman ruang diskusi menggunakan email <strong>${recipientEmail}</strong>.
          </p>
          <div style="margin: 0 0 20px; padding: 18px; border-radius: 12px; background: #EDF7FF; border: 1px solid #B8E0FF; text-align: center;">
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: #004494;">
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
      '- Jika Anda setuju menjadi penanggung jawab baru dan bersedia menukar kartu jaminan (KTM) di Resepsionis Lt. 9 dalam 5 menit, bacakan kode ini kepada peminjam awal di ruangan.',
      '- Jika Anda tidak berada dalam kelompok diskusi tersebut, JANGAN berikan kode ini kepada siapa pun.',
      '',
      'Salam,',
      'Layanan Ruang Diskusi (RUDIS) Perpustakaan',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; background: #ffffff;">
        <div style="height: 6px; background: linear-gradient(90deg, #058EFF 0%, #06B6D4 52%, #10B981 100%);"></div>
        <div style="padding: 28px 24px; color: #0f172a;">
          <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; color: #0270D6; text-transform: uppercase;">
            Surat Kuasa Perpanjangan RUDIS • Bukan Kode Login
          </p>
          <h1 style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #0f172a;">
            Persetujuan Perwakilan Baru RUDIS ${roomId}
          </h1>
          <p style="margin: 0 0 16px; font-size: 13px; line-height: 1.6; color: #475569;">
            Peminjam sesi awal (<strong>NIM ${requesterNim}</strong>, jadwal <strong>${currentStartTime}–${currentEndTime} WIB</strong>) menunjuk Anda (<strong>${recipientEmail}</strong>) sebagai penanggung jawab baru untuk perpanjangan waktu ruangan.
          </p>
          <div style="margin: 0 0 20px; padding: 18px; border-radius: 12px; background: #EDF7FF; border: 1px solid #B8E0FF; text-align: center;">
            <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: #0270D6; text-transform: uppercase; letter-spacing: 0.06em;">
              Kode OTP Surat Kuasa
            </p>
            <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em; color: #004494;">
              ${otpCode}
            </span>
          </div>
          <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
            • Kode ini berlaku <strong>5 menit</strong> dan <strong>tidak dapat dipakai untuk login akun Anda</strong>.
          </p>
          <p style="margin: 0 0 8px; font-size: 12px; color: #475569;">
            • Jika Anda setuju, bacakan kode di atas kepada peminjam awal di ruangan lalu bersiap menukar kartu jaminan (KTM) di Resepsionis Lt. 9 dalam waktu <strong>5 menit</strong>.
          </p>
          <p style="margin: 0; font-size: 12px; color: #b91c1c;">
            • Abaikan &amp; jangan bagikan kode ini bila Anda tidak sedang berdiskusi di RUDIS ${roomId}.
          </p>
        </div>
      </div>
    `,
  });
}
