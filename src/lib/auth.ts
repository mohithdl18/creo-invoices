import 'server-only';
import crypto from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from './db';
import { PROD, SECURITY, SESSION_COOKIE, clientInfo, logEvent, readDeviceId, sha256 } from './security';

/*
 * Sessions live in the database. The browser only holds a random 256-bit token (httpOnly, Secure, SameSite=Strict);
 * the database stores its SHA-256, so a database leak can't be used to sign in.
 * Every session ends 8 hours after sign-in (SESSION_HOURS), is tied to the device it was created on,
 * and can be signed out from Settings → Security.
 */
export type Session = { id: string; device_id: string; created_at: Date; expires_at: Date; ip: string | null; user_agent: string | null };

export async function createSession(deviceId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const { ip, ua } = await clientInfo();
  const expires = new Date(Date.now() + SECURITY.sessionHours * 3600e3);
  await sql`INSERT INTO sessions (id, device_id, ip, user_agent, expires_at) VALUES (${sha256(token)}, ${deviceId}, ${ip}, ${ua}, ${expires})`;
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: PROD, sameSite: 'strict', path: '/', expires });
  // tidy up old sessions now and then
  if (Math.random() < 0.1) await sql`DELETE FROM sessions WHERE expires_at < now() - interval '30 days'`;
}

/** The signed-in session for this request, or null. Checked against the database once per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const device = await readDeviceId();
  if (!device) return null;
  const [s] = await sql<Session[]>`SELECT id, device_id, created_at, expires_at, ip, user_agent FROM sessions
    WHERE id = ${sha256(token)} AND revoked_at IS NULL AND expires_at > now()`;
  if (!s || s.device_id !== device) return null; // a copied cookie doesn't work on another device
  await sql`UPDATE sessions SET last_seen_at = now() WHERE id = ${s.id} AND last_seen_at < now() - interval '2 minutes'`;
  return s;
});

export async function isAuthed() { return !!(await getSession()); }

/** Use at the top of every protected page, server action and route handler. */
export async function requireAuth() {
  const s = await getSession();
  if (s) return s;
  const hadCookie = !!(await cookies()).get(SESSION_COOKIE)?.value;
  redirect(hadCookie ? '/login?expired=1' : '/login');
}

export async function destroySession() {
  const s = await getSession();
  if (s) {
    await sql`UPDATE sessions SET revoked_at = now() WHERE id = ${s.id}`;
    const { ip, ua } = await clientInfo();
    await logEvent('logout', { ip, device: s.device_id, ua });
  }
  (await cookies()).set(SESSION_COOKIE, '', { httpOnly: true, secure: PROD, sameSite: 'strict', path: '/', maxAge: 0 });
}
