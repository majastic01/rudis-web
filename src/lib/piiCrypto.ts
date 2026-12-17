import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';

function getPiiKey(): Buffer {
  const rawSecret =
    process.env.RUDIS_PII_KEY ||
    process.env.RUDIS_AUTH_SECRET;

  if (!rawSecret || rawSecret.length < 16) {
    throw new Error('RUDIS_AUTH_SECRET belum dikonfigurasi untuk enkripsi PII.');
  }

  return crypto
    .createHash('sha256')
    .update(`${rawSecret}:rudis-pii-aes256gcm-v1`)
    .digest();
}

export function encryptPii(plainText: string | null | undefined): string {
  const value = (plainText ?? '').trim();
  if (!value) return '';
  if (value.startsWith(PREFIX)) return value;

  const key = getPiiKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPii(storedText: string | null | undefined): string {
  const raw = storedText ?? '';
  if (!raw) return '';
  if (!raw.startsWith(PREFIX)) return raw;

  const parts = raw.slice(PREFIX.length).split(':');
  if (parts.length !== 3) return '';

  const [ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) return '';

  try {
    const key = getPiiKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}
