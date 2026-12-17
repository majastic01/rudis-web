import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const STUDENT_COOKIE_NAME = 'rudis_student_session';
export const STAFF_COOKIE_NAME = 'rudis_staff_session';

const SHORT_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 jam (default perangkat umum)
const REMEMBER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 hari (ingat perangkat pribadi)
const STAFF_SESSION_TTL_SECONDS = 60 * 60 * 10; // 10 jam (1 shift kerja resepsionis)

export interface StudentTokenPayload {
  nim: string;
  email: string;
  name: string;
  studyProgram?: string;
  rememberMe?: boolean;
  exp: number;
}

export interface StaffTokenPayload {
  staffId: string;
  email: string;
  name: string;
  role: 'staff' | 'manager';
  exp: number;
}

function getAuthSecret(): string {
  const secret = process.env.RUDIS_AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('RUDIS_AUTH_SECRET belum diisi (minimal 16 karakter) pada .env.local.');
  }
  return secret;
}

export function hashOtpCode(email: string, code: string): string {
  const secret = getAuthSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

export function hashExtendAuthOtpCode(bookingId: string, newRepNim: string, code: string): string {
  const secret = getAuthSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`extend_kuasa:${bookingId.trim()}:${newRepNim.trim()}:${code.trim()}`)
    .digest('hex');
}

export function generateDailyWalkinToken(wibDate: string): string {
  const secret = getAuthSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`walkin-qr-daily:${wibDate.trim()}`)
    .digest('hex')
    .slice(0, 20);
}

export function verifyDailyWalkinToken(
  token: string | null | undefined,
  wibDate: string
): boolean {
  const clean = (token || '').trim().toLowerCase();
  if (!/^[0-9a-f]{20}$/.test(clean)) return false;
  const expected = generateDailyWalkinToken(wibDate);
  return timingSafeEqualHex(clean, expected);
}

export function generateTvDisplayKey(): string {
  const secret = getAuthSecret();
  return crypto
    .createHmac('sha256', secret)
    .update('rudis-tv-monitor-v1')
    .digest('hex')
    .slice(0, 16);
}

export function verifyTvDisplayKey(key: string | null | undefined): boolean {
  const clean = (key || '').trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(clean)) return false;
  const expected = generateTvDisplayKey();
  return timingSafeEqualHex(clean, expected);
}

export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length === 0 || aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function hashStaffPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyStaffPassword(plainPassword: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const derivedHex = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
    return timingSafeEqualHex(derivedHex, expectedHex);
  } catch {
    return false;
  }
}

function signSignedPayload<T extends object>(payload: T): string {
  const secret = getAuthSecret();
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T extends { exp?: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const secret = process.env.RUDIS_AUTH_SECRET;
  if (!secret || secret.length < 16) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signStudentSession(
  data: Omit<StudentTokenPayload, 'exp' | 'rememberMe'>,
  options?: { rememberMe?: boolean }
): { token: string; maxAge: number } {
  const rememberMe = Boolean(options?.rememberMe);
  const ttlSeconds = rememberMe ? REMEMBER_SESSION_TTL_SECONDS : SHORT_SESSION_TTL_SECONDS;
  const payload: StudentTokenPayload = {
    ...data,
    rememberMe,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  return { token: signSignedPayload(payload), maxAge: ttlSeconds };
}

export function verifyStudentSession(token: string | undefined): StudentTokenPayload | null {
  const parsed = verifySignedPayload<StudentTokenPayload>(token);
  if (!parsed || !parsed.nim || !parsed.email) return null;
  return parsed;
}

export async function getStudentFromCookie(): Promise<StudentTokenPayload | null> {
  const store = await cookies();
  const raw = store.get(STUDENT_COOKIE_NAME)?.value;
  return verifyStudentSession(raw);
}

export function signStaffSession(
  data: Omit<StaffTokenPayload, 'exp'>
): { token: string; maxAge: number } {
  const payload: StaffTokenPayload = {
    ...data,
    exp: Math.floor(Date.now() / 1000) + STAFF_SESSION_TTL_SECONDS,
  };
  return { token: signSignedPayload(payload), maxAge: STAFF_SESSION_TTL_SECONDS };
}

export function verifyStaffSession(token: string | undefined): StaffTokenPayload | null {
  const parsed = verifySignedPayload<StaffTokenPayload>(token);
  if (!parsed || !parsed.staffId || !parsed.email || !parsed.role) return null;
  return parsed;
}

export async function getStaffFromCookie(): Promise<StaffTokenPayload | null> {
  const store = await cookies();
  const raw = store.get(STAFF_COOKIE_NAME)?.value;
  return verifyStaffSession(raw);
}
