import 'server-only';
import crypto from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { sql } from './db';

/* ------------------------------------------------------------------ *
 * Security settings (all can be changed with environment variables)
 * ------------------------------------------------------------------ */
const num = (v: string | undefined, d: number, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : d; };
export const SECURITY = {
  /** Wrong tries allowed on one device before that device is blocked. */
  maxTries: num(process.env.LOGIN_MAX_ATTEMPTS, 5, 1, 20),
  /** How long a blocked device / network stays blocked (hours). 0 = until you unblock it. */
  blockHours: num(process.env.LOGIN_BLOCK_HOURS, 24, 0, 24 * 365),
  /** Wrong tries allowed from one network (IP address), across all devices, before it is blocked. */
  maxTriesPerIp: num(process.env.LOGIN_MAX_ATTEMPTS_PER_IP, 15, 3, 200),
  /** Wrong tries across the whole internet in one hour that switch on "lockdown" (only known devices may sign in). */
  lockdownAfter: num(process.env.LOGIN_LOCKDOWN_AFTER, 30, 5, 1000),
  /** A session lasts this many hours, then you must sign in again. */
  sessionHours: num(process.env.SESSION_HOURS, 8, 1, 24),
};
export const PROD = process.env.NODE_ENV === 'production';
export const SESSION_COOKIE = PROD ? '__Host-creo_session' : 'creo_session';
export const DEVICE_COOKIE = PROD ? '__Host-creo_device' : 'creo_device';

export function sessionSecret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set and at least 32 characters long. Create one with: npm run security -- secret');
  return s;
}
export const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const hmac = (v: string) => crypto.createHmac('sha256', sessionSecret()).update(v).digest('base64url');
export function safeEqual(a: string, b: string) {
  const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y) && a.length === b.length;
}

/* ------------------------------------------------------------------ *
 * Who is asking: IP address, browser, and a signed device id cookie
 * ------------------------------------------------------------------ */
export async function clientInfo() {
  const h = await headers();
  const ip = (h.get('x-real-ip') || h.get('x-forwarded-for')?.split(',')[0] || '').trim().slice(0, 64) || 'unknown';
  const ua = (h.get('user-agent') || '').slice(0, 300);
  return { ip, ua };
}
/** Short human label for a browser, e.g. "Chrome on Android". */
export function deviceLabel(ua: string | null) {
  if (!ua) return 'Unknown device';
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const o = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unknown OS';
  return `${b} on ${o}`;
}
/** Reads this browser's device id (signed, so it can't be forged). Returns null if missing or tampered with. */
export async function readDeviceId() {
  const v = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!v) return null;
  const [id, sig] = v.split('.');
  return id && sig && /^[A-Za-z0-9_-]{20,64}$/.test(id) && safeEqual(sig, hmac(id)) ? id : null;
}
/** Gives this browser a device id if it doesn't have one yet (only possible inside server actions / route handlers). */
export async function ensureDeviceId() {
  const existing = await readDeviceId();
  if (existing) return existing;
  const id = crypto.randomBytes(24).toString('base64url');
  (await cookies()).set(DEVICE_COOKIE, `${id}.${hmac(id)}`, { httpOnly: true, secure: PROD, sameSite: 'strict', path: '/', maxAge: 400 * 86400 });
  return id;
}

/* ------------------------------------------------------------------ *
 * Password: ADMIN_PASSWORD_HASH (recommended, made with `npm run security -- hash`) or ADMIN_PASSWORD
 * ------------------------------------------------------------------ */
export function passwordProblem(): string | null {
  const hash = process.env.ADMIN_PASSWORD_HASH, plain = process.env.ADMIN_PASSWORD;
  if (hash) return /^scrypt:\d+:\d+:\d+:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/.test(hash.trim()) ? null : 'ADMIN_PASSWORD_HASH is not in the right format. Make it again with: npm run security -- hash';
  if (!plain) return 'No password is set. Add ADMIN_PASSWORD_HASH (recommended) or ADMIN_PASSWORD to your environment variables.';
  if (PROD && plain.length < 12) return 'ADMIN_PASSWORD is too short. Use at least 12 characters (or better, ADMIN_PASSWORD_HASH).';
  return null;
}
export async function verifyPassword(input: string) {
  if (!input || input.length > 256 || passwordProblem()) return false;
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (hash) {
    const [, N, r, p, salt, expected] = hash.trim().split(':');
    const want = Buffer.from(expected, 'base64');
    const got = await new Promise<Buffer>((res, rej) => crypto.scrypt(input, Buffer.from(salt, 'base64'), want.length, { N: +N, r: +r, p: +p, maxmem: 256 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  }
  return safeEqual(input, process.env.ADMIN_PASSWORD!);
}

/* ------------------------------------------------------------------ *
 * Two-step login (authenticator app, TOTP) — on when TOTP_SECRET is set
 * ------------------------------------------------------------------ */
export const totpEnabled = () => !!process.env.TOTP_SECRET;
function base32(s: string) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const c of s.replace(/[\s=-]/g, '').toUpperCase()) { const v = A.indexOf(c); if (v < 0) throw new Error('TOTP_SECRET is not valid base32'); bits += v.toString(2).padStart(5, '0'); }
  return Buffer.from((bits.match(/.{8}/g) ?? []).map(b => parseInt(b, 2)));
}
function totpAt(key: Buffer, step: number) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', key).update(msg).digest(), o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
/** Checks a 6-digit code (allows 30 s clock drift) and refuses a code that was already used. */
export async function verifyTotp(code: string) {
  if (!/^\d{6}$/.test(code)) return false;
  const key = base32(process.env.TOTP_SECRET!), now = Math.floor(Date.now() / 30000);
  for (const step of [now, now - 1, now + 1]) {
    if (!safeEqual(totpAt(key, step), code)) continue;
    const [row] = await sql`INSERT INTO security_state (k, v) VALUES ('totp_last_step', ${String(step)})
      ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v WHERE security_state.v::bigint < EXCLUDED.v::bigint RETURNING v`;
    return !!row; // no row = this code (or a newer one) was already used
  }
  return false;
}

/* ------------------------------------------------------------------ *
 * Blocking devices and networks after wrong tries
 * ------------------------------------------------------------------ */
export async function logEvent(kind: string, info: { ip?: string | null; device?: string | null; ua?: string | null; detail?: string | null } = {}) {
  await sql`INSERT INTO security_events (kind, ip, device_id, user_agent, detail) VALUES (${kind}, ${info.ip ?? null}, ${info.device ?? null}, ${info.ua ?? null}, ${info.detail ?? null})`;
  // keep the log small: 180 days
  if (Math.random() < 0.02) await sql`DELETE FROM security_events WHERE at < now() - interval '180 days'`;
}
type Guard = { key: string; failures: number; blocked_until: Date | null };
export async function blockStatus(keys: string[]) {
  const rows = await sql<Guard[]>`SELECT key, failures, blocked_until FROM login_guard WHERE key = ANY(${keys})`;
  const blocked = rows.find(r => r.blocked_until && r.blocked_until.getTime() > Date.now());
  return { blocked: blocked ?? null, rows };
}
const FOREVER = '9999-12-31T00:00:00Z';
/** Records one wrong try. Returns how many tries this device has left, and whether something just got blocked. */
export async function recordFailure(device: string, ip: string, label: string) {
  const until = SECURITY.blockHours === 0 ? FOREVER : new Date(Date.now() + SECURITY.blockHours * 3600e3).toISOString();
  const bump = async (key: string, max: number) => {
    // failures older than 24 hours are forgotten
    const [r] = await sql<{ failures: number; blocked_until: Date | null }[]>`
      INSERT INTO login_guard (key, failures, first_failure_at, last_failure_at, label) VALUES (${key}, 1, now(), now(), ${label})
      ON CONFLICT (key) DO UPDATE SET
        failures = CASE WHEN login_guard.first_failure_at < now() - interval '24 hours' THEN 1 ELSE login_guard.failures + 1 END,
        first_failure_at = CASE WHEN login_guard.first_failure_at < now() - interval '24 hours' THEN now() ELSE login_guard.first_failure_at END,
        last_failure_at = now(), label = EXCLUDED.label
      RETURNING failures, blocked_until`;
    if (r.failures >= max && !(r.blocked_until && r.blocked_until.getTime() > Date.now())) {
      await sql`UPDATE login_guard SET blocked_until = ${until} WHERE key = ${key}`;
      return { failures: r.failures, justBlocked: true };
    }
    return { failures: r.failures, justBlocked: false };
  };
  const d = await bump(`device:${device}`, SECURITY.maxTries);
  const n = ip !== 'unknown' ? await bump(`ip:${ip}`, SECURITY.maxTriesPerIp) : { failures: 0, justBlocked: false };
  return { left: Math.max(0, SECURITY.maxTries - d.failures), deviceBlocked: d.justBlocked, ipBlocked: n.justBlocked };
}
export async function clearFailures(device: string, ip: string) {
  await sql`DELETE FROM login_guard WHERE key IN (${`device:${device}`}, ${`ip:${ip}`}) AND (blocked_until IS NULL OR blocked_until < now())`;
}
/** Lots of wrong tries everywhere (a spread-out attack) → only devices that signed in before may try. */
export async function inLockdown() {
  const [{ n }] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM security_events WHERE kind = 'login_failed' AND at > now() - interval '1 hour'`;
  return n >= SECURITY.lockdownAfter;
}
export async function isKnownDevice(device: string) {
  const [r] = await sql`SELECT 1 FROM security_events WHERE kind = 'login_ok' AND device_id = ${device} LIMIT 1`;
  return !!r;
}
export function fmtUntil(d: Date) {
  if (d.getUTCFullYear() >= 9999) return 'until it is unblocked from a signed-in device';
  return `until ${d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
}
