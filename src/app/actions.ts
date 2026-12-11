'use server';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { createSession, destroySession, requireAuth } from '@/lib/auth';
import { SECURITY, blockStatus, clearFailures, clientInfo, deviceLabel, ensureDeviceId, fmtUntil, inLockdown, isKnownDevice, logEvent, passwordProblem, recordFailure, totpEnabled, verifyPassword, verifyTotp } from '@/lib/security';
import { createInvoice, updateInvoice, type InvoiceInput } from '@/lib/invoices';
import { sendInvoice, sendSecurityAlert } from '@/lib/email';
import { runDue, runSchedule } from '@/lib/recurring';
import { today } from '@/lib/dates';
import { cleanCode, clientCode } from '@/lib/numbering';
import type { Kind, Line, Status, TaxMode } from '@/lib/types';

export type FormState = { error?: string; ok?: string } | undefined;
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const TAX: TaxMode[] = ['cgst_sgst', 'igst', 'none'];
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
function lines(f: FormData): Line[] {
  try { const v = JSON.parse(str(f, 'lines') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function urlOrNull(u: string) {
  if (!u) return null;
  const full = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  try { return new URL(full).toString(); } catch { throw new Error(`Not a valid link: ${u}`); }
}
const isRedirect = (e: unknown) => typeof e === 'object' && e !== null && 'digest' in e && String((e as { digest: string }).digest).startsWith('NEXT_REDIRECT');

// ---------- Auth ----------
export type LoginState = { error?: string; needCode?: boolean; left?: number } | undefined;
const pause = (ms: number) => new Promise(r => setTimeout(r, ms + Math.floor(Math.random() * 250)));

export async function login(_: LoginState, f: FormData): Promise<LoginState> {
  const problem = passwordProblem();
  if (problem) return { error: problem };
  const { ip, ua } = await clientInfo();
  const device = await ensureDeviceId();
  const label = deviceLabel(ua);
  const ev = { ip, device, ua };

  // 1. Is this device or network blocked?
  const { blocked } = await blockStatus([`device:${device}`, `ip:${ip}`]);
  if (blocked) {
    await logEvent('blocked_attempt', { ...ev, detail: blocked.key.split(':')[0] });
    await pause(700);
    return { error: `This ${blocked.key.startsWith('ip:') ? 'network' : 'device'} is blocked after too many wrong tries — ${fmtUntil(blocked.blocked_until!)}.` };
  }
  // 2. Under a wide attack, only devices that have signed in before may try.
  if ((await inLockdown()) && !(await isKnownDevice(device))) {
    await logEvent('lockdown', ev);
    await pause(700);
    return { error: 'Sign-in is temporarily limited to devices that have signed in before. Please try again later from a known device.' };
  }
  // 3. Check password (and the 6-digit code if two-step login is on).
  const passwordOk = await verifyPassword(String(f.get('password') ?? ''));
  const codeOk = !totpEnabled() || (passwordOk && (await verifyTotp(String(f.get('code') ?? '').replace(/\s/g, ''))));
  if (!passwordOk || !codeOk) {
    const r = await recordFailure(device, ip, label);
    await logEvent('login_failed', { ...ev, detail: passwordOk ? 'wrong code' : 'wrong password' });
    if (r.deviceBlocked || r.ipBlocked) {
      await logEvent('blocked', { ...ev, detail: r.ipBlocked ? `network ${ip}` : `device (${label})` });
      after(() => sendSecurityAlert(r.ipBlocked ? 'A network was blocked' : 'A device was blocked', [
        `After too many wrong sign-in tries, this ${r.ipBlocked ? 'network' : 'device'} was blocked ${SECURITY.blockHours ? `for ${SECURITY.blockHours} hours` : 'until you unblock it'}.`,
        `Device: ${label}`, `IP address: ${ip}`]));
      await pause(900);
      return { error: `Too many wrong tries. This ${r.ipBlocked ? 'network' : 'device'} is now blocked${SECURITY.blockHours ? ` for ${SECURITY.blockHours} hours` : ''}.` };
    }
    await pause(900);
    return { error: `${totpEnabled() ? 'Wrong password or code' : 'Wrong password'}. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left before this device is blocked.`, left: r.left };
  }
  // 4. Signed in.
  const known = await isKnownDevice(device);
  await clearFailures(device, ip);
  await createSession(device);
  await logEvent('login_ok', ev);
  if (!known) after(() => sendSecurityAlert('New sign-in', ['Someone signed in to your invoices from a new device.', `Device: ${label}`, `IP address: ${ip}`]));
  redirect('/');
}
export async function logout() { await destroySession(); redirect('/login'); }

// ---------- Security (Settings → Security) ----------
export async function revokeSession(f: FormData) {
  const me = await requireAuth();
  const id = str(f, 'id');
  const { ip, ua } = await clientInfo();
  if (id === 'others') await sql`UPDATE sessions SET revoked_at = now() WHERE revoked_at IS NULL AND id <> ${me.id}`;
  else await sql`UPDATE sessions SET revoked_at = now() WHERE id = ${id} AND revoked_at IS NULL`;
  await logEvent('session_revoked', { ip, device: me.device_id, ua, detail: id === 'others' ? 'all other devices' : 'one device' });
  if (id === me.id) redirect('/login');
  revalidatePath('/settings/security');
}
export async function unblock(f: FormData) {
  const me = await requireAuth();
  const key = str(f, 'key');
  const { ip, ua } = await clientInfo();
  if (key === 'all') await sql`DELETE FROM login_guard`;
  else await sql`DELETE FROM login_guard WHERE key = ${key}`;
  await logEvent('unblocked', { ip, device: me.device_id, ua, detail: key === 'all' ? 'everything' : key.split(':')[0] });
  revalidatePath('/settings/security');
}

// ---------- Invoices ----------
function invoiceInput(f: FormData): InvoiceInput {
  const tax = str(f, 'tax_mode') as TaxMode;
  const kind: Kind = str(f, 'kind') === 'non_gst' ? 'non_gst' : 'gst';
  return { kind, client_id: Number(str(f, 'client_id')), issue_date: str(f, 'issue_date'), due_date: str(f, 'due_date'), currency: 'INR',
    tax_mode: TAX.includes(tax) ? tax : 'cgst_sgst', discount: str(f, 'discount') || '0', notes: opt(f, 'notes'), terms: opt(f, 'terms'), lines: lines(f), number: opt(f, 'number') };
}
/** Generates (or updates) the invoice. It is NOT emailed here — sending only happens from the Send button. */
export async function saveInvoice(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  let id = Number(str(f, 'id')) || 0;
  const isNew = !id;
  try {
    const input = invoiceInput(f);
    if (id) await updateInvoice(id, input); else id = await createInvoice(input);
  } catch (e) { return { error: msg(e) }; }
  revalidatePath('/', 'layout');
  redirect(`/invoices/${id}?${isNew ? 'generated' : 'saved'}=1`);
}
export async function sendInvoiceAction(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  const id = Number(str(f, 'id'));
  try { await sendInvoice(id, { to: str(f, 'to'), cc: str(f, 'cc'), subject: str(f, 'subject'), body: String(f.get('body') ?? '') }); }
  catch (e) { revalidatePath(`/invoices/${id}`); return { error: msg(e) }; }
  revalidatePath('/', 'layout');
  return { ok: `Invoice emailed to ${str(f, 'to')}` };
}
export async function setStatus(f: FormData) {
  await requireAuth();
  const id = Number(str(f, 'id')), status = str(f, 'status');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(str(f, 'paid_at')) ? str(f, 'paid_at') : today();
  await moveTo(id, status as Status, date, opt(f, 'payment_ref'));
}
async function moveTo(id: number, status: Status, receivedOn = today(), ref: string | null = null) {
  if (!['draft', 'sent', 'paid', 'void'].includes(status)) throw new Error('Unknown status');
  if (status === 'paid' && receivedOn > today()) throw new Error('The received date cannot be in the future');
  // "paid" = Received: store the date and the optional UTR / reference number.
  await sql`UPDATE invoices SET status = ${status},
    paid_at = ${status === 'paid' ? receivedOn : null},
    payment_ref = ${status === 'paid' ? (ref?.trim().slice(0, 120) || null) : null}, updated_at = now() WHERE id = ${id}`;
  revalidatePath('/', 'layout');
}
/** Status board drag & drop. Received is set by hand when the money arrives. */
export async function moveInvoice(id: number, status: Status, receivedOn?: string, ref?: string): Promise<FormState> {
  await requireAuth();
  try {
    const [cur] = await sql`SELECT status FROM invoices WHERE id = ${id}`;
    if (!cur) return { error: 'Invoice not found' };
    if (cur.status === 'void') return { error: 'Void invoices cannot be moved' };
    await moveTo(id, status, receivedOn && /^\d{4}-\d{2}-\d{2}$/.test(receivedOn) ? receivedOn : today(), ref ?? null);
    return { ok: 'Moved' };
  } catch (e) { return { error: msg(e) }; }
}
export async function deleteInvoice(f: FormData) {
  await requireAuth();
  await sql`DELETE FROM invoices WHERE id = ${Number(str(f, 'id'))} AND status IN ('draft','void')`;
  revalidatePath('/', 'layout'); redirect('/invoices');
}
export async function duplicateInvoice(f: FormData) {
  await requireAuth();
  const id = Number(str(f, 'id'));
  const [inv] = await sql`SELECT * FROM invoices WHERE id = ${id}`;
  const ls = await sql<Line[]>`SELECT description, quantity, rate, tax_rate FROM invoice_lines WHERE invoice_id = ${id} ORDER BY position`;
  const issue = today(); const days = Math.max(0, Math.round((Date.parse(inv.due_date) - Date.parse(inv.issue_date)) / 864e5));
  const due = new Date(Date.parse(issue) + days * 864e5).toISOString().slice(0, 10);
  const newId = await createInvoice({ kind: inv.kind, client_id: inv.client_id, issue_date: issue, due_date: due, currency: 'INR', tax_mode: inv.tax_mode, discount: inv.discount,
    notes: inv.notes, terms: inv.terms, lines: ls });
  revalidatePath('/', 'layout'); redirect(`/invoices/${newId}/edit`);
}

// ---------- Clients ----------
export async function saveClient(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  const id = Number(str(f, 'id')) || 0;
  const name = str(f, 'name'), email = str(f, 'email');
  if (!name) return { error: 'Client name is required' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'Enter a valid email address' };
  const tax = TAX.includes(str(f, 'tax_mode') as TaxMode) ? str(f, 'tax_mode') : 'cgst_sgst';
  const v = { name, company: opt(f, 'company'), email, cc_emails: opt(f, 'cc_emails'), phone: opt(f, 'phone'), address: opt(f, 'address'),
    gstin: opt(f, 'gstin')?.toUpperCase() ?? null, tax_mode: tax, default_kind: str(f, 'default_kind') === 'non_gst' ? 'non_gst' : 'gst', currency: 'INR', notes: opt(f, 'notes'),
    code: cleanCode(str(f, 'code')) || clientCode(opt(f, 'company') || name), next_number: Math.max(1, Number(str(f, 'next_number')) || 1) };
  if (id) await sql`UPDATE clients SET ${sql(v)} WHERE id = ${id}`; else await sql`INSERT INTO clients ${sql(v)}`;
  revalidatePath('/', 'layout'); redirect('/clients');
}
export async function deleteClient(f: FormData) {
  await requireAuth();
  const id = Number(str(f, 'id'));
  const [used] = await sql`SELECT 1 FROM invoices WHERE client_id = ${id} LIMIT 1`;
  if (used) redirect(`/clients/${id}?error=${encodeURIComponent('This client has invoices, so it cannot be deleted.')}`);
  await sql`DELETE FROM clients WHERE id = ${id}`;
  revalidatePath('/', 'layout'); redirect('/clients');
}

// ---------- Price list ----------
export async function saveItem(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  const id = Number(str(f, 'id')) || 0;
  const v = { name: str(f, 'name'), description: opt(f, 'description'), rate: str(f, 'rate') || '0', tax_rate: str(f, 'tax_rate') || '0', unit: opt(f, 'unit'), active: f.get('active') !== 'off' };
  if (!v.name) return { error: 'Name is required' };
  if (!Number.isFinite(Number(v.rate)) || Number(v.rate) < 0) return { error: 'Enter a valid price' };
  if (id) await sql`UPDATE items SET ${sql(v)} WHERE id = ${id}`; else await sql`INSERT INTO items ${sql(v)}`;
  revalidatePath('/items');
  return { ok: 'Saved' };
}
export async function deleteItem(f: FormData) { await requireAuth(); await sql`DELETE FROM items WHERE id = ${Number(str(f, 'id'))}`; revalidatePath('/items'); }

// ---------- Auto invoices ----------
export async function saveRecurring(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  const id = Number(str(f, 'id')) || 0;
  const ls = lines(f).filter(l => l.description?.trim());
  const day = Number(str(f, 'day_of_month'));
  if (!str(f, 'name')) return { error: 'Give this auto invoice a name' };
  if (!Number(str(f, 'client_id'))) return { error: 'Choose a client' };
  if (!(day >= 1 && day <= 31)) return { error: 'Day of month must be 1–31' };
  if (!ls.length) return { error: 'Add at least one line item' };
  if (ls.some(l => !(Number(l.quantity) > 0) || !(Number(l.rate) >= 0))) return { error: 'Check quantities and prices' };
  const v = { name: str(f, 'name'), kind: str(f, 'kind') === 'non_gst' ? 'non_gst' : 'gst', client_id: Number(str(f, 'client_id')), day_of_month: day, start_date: str(f, 'start_date') || today(), end_date: opt(f, 'end_date'),
    active: f.get('active') === 'on', auto_send: f.get('auto_send') === 'on', due_days: Number(str(f, 'due_days') || 15), discount: str(f, 'discount') || '0', notes: opt(f, 'notes') };
  await sql.begin(async t => {
    let rid = id;
    if (id) await t`UPDATE recurring_invoices SET ${t(v)} WHERE id = ${id}`;
    else rid = (await t`INSERT INTO recurring_invoices ${t(v)} RETURNING id`)[0].id;
    await t`DELETE FROM recurring_lines WHERE recurring_id = ${rid}`;
    let i = 0;
    for (const l of ls) await t`INSERT INTO recurring_lines (recurring_id, position, description, quantity, rate, tax_rate) VALUES (${rid}, ${++i}, ${l.description.trim()}, ${l.quantity}, ${l.rate}, ${l.tax_rate || 0})`;
  });
  revalidatePath('/', 'layout'); redirect('/recurring');
}
export async function deleteRecurring(f: FormData) { await requireAuth(); await sql`DELETE FROM recurring_invoices WHERE id = ${Number(str(f, 'id'))}`; revalidatePath('/', 'layout'); redirect('/recurring'); }
export async function runRecurringNow(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  const r = await runSchedule(Number(str(f, 'id')));
  revalidatePath('/', 'layout');
  const text = { created: `Created ${r.invoice} (not emailed — auto-send is off)`, created_and_sent: `Created and emailed ${r.invoice}`, send_failed: `Created ${r.invoice}, but email failed: ${r.error}`,
    already_done: `This month's invoice already exists — nothing duplicated`, error: `Failed: ${r.error}` }[r.result];
  return r.result === 'error' || r.result === 'send_failed' ? { error: text } : { ok: text };
}
export async function runAllDue(): Promise<FormState> {
  await requireAuth();
  const res = await runDue();
  revalidatePath('/', 'layout');
  if (!res.length) return { ok: 'Nothing due right now.' };
  const bad = res.filter(r => r.result === 'error' || r.result === 'send_failed');
  return { [bad.length ? 'error' : 'ok']: res.map(r => `${r.schedule}: ${r.result.replace(/_/g, ' ')}${r.invoice ? ' ' + r.invoice : ''}${r.error ? ' — ' + r.error : ''}`).join(' · ') };
}

// ---------- Settings ----------
export async function saveSettings(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  try {
    const v = {
      business_name: str(f, 'business_name') || 'My Business', legal_name: str(f, 'legal_name') || str(f, 'business_name'), address: str(f, 'address'),
      gstin: opt(f, 'gstin')?.toUpperCase() ?? null, pan: opt(f, 'pan')?.toUpperCase() ?? null, email: str(f, 'email'), phone: opt(f, 'phone'), website: opt(f, 'website'),
      accent_color: /^#[0-9a-f]{6}$/i.test(str(f, 'accent_color')) ? str(f, 'accent_color') : '#1d1d1d',
      currency: 'INR',
      number_format: (() => { const v = str(f, 'number_format') || 'CREO-{CLIENT}-{CN}{N}'; if (!v.includes('{N}')) throw new Error('The number format must include {N} (the total invoice count) so numbers never repeat'); return v; })(),
      seq_next: Math.max(1, Number(str(f, 'seq_next')) || 1), number_padding: Math.min(8, Math.max(1, Number(str(f, 'number_padding')) || 3)),
      tax_label: str(f, 'tax_label') || 'GST', default_tax_rate: str(f, 'default_tax_rate') || '0', default_due_days: Number(str(f, 'default_due_days') || 15),
      notes: opt(f, 'notes'),
      bank_name: opt(f, 'bank_name'), branch: opt(f, 'branch'), account_name: opt(f, 'account_name'), account_number: opt(f, 'account_number'),
      ifsc: opt(f, 'ifsc')?.toUpperCase() ?? null,
      upi_id: (() => { const v = str(f, 'upi_id'); if (v && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v)) throw new Error('UPI ID should look like name@bank'); return v || null; })(),
      thank_you_text: opt(f, 'thank_you_text'), thank_you_sub: opt(f, 'thank_you_sub'), signatory_name: opt(f, 'signatory_name'),
      seal_top_text: opt(f, 'seal_top_text'), seal_bottom_text: opt(f, 'seal_bottom_text'),
      seal_color: /^#[0-9a-f]{6}$/i.test(str(f, 'seal_color')) ? str(f, 'seal_color') : '#1f3c88',
      terms_content: String(f.get('terms_content') ?? '').trim() || null, privacy_content: String(f.get('privacy_content') ?? '').trim() || null,
      bcc_email: (() => { const v = str(f, 'bcc_email'); if (v && v.split(/[,;\s]+/).filter(Boolean).some(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) throw new Error('BCC email address looks wrong'); return v || null; })(),
      terms_url: urlOrNull(str(f, 'terms_url')), privacy_url: urlOrNull(str(f, 'privacy_url')),
      email_subject: str(f, 'email_subject') || 'Invoice {{number}}', email_body: String(f.get('email_body') ?? ''),
    };
    for (const [field, data, mime] of [['logo', 'logo_data', 'logo_mime'], ['logo_white', 'logo_white_data', 'logo_white_mime'], ['qr', 'qr_data', 'qr_mime'], ['signature', 'signature_data', 'signature_mime'], ['seal', 'seal_data', 'seal_mime']] as const) {
      const file = f.get(field);
      if (file instanceof File && file.size > 0) {
        if (!['image/png', 'image/jpeg'].includes(file.type)) return { error: 'Images must be PNG (transparent background recommended) or JPG' };
        if (file.size > 1024 * 1024) return { error: 'Each image must be under 1 MB' };
        Object.assign(v, { [data]: Buffer.from(await file.arrayBuffer()).toString('base64'), [mime]: file.type });
      }
      if (f.get(`reset_${field}`) === 'on') Object.assign(v, { [data]: null, [mime]: null });
    }
    await sql`UPDATE settings SET ${sql(v)}, updated_at = now() WHERE id = 1`;
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e) }; }
  revalidatePath('/', 'layout');
  return { ok: 'Settings saved' };
}
