'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { checkPassword, createSession, destroySession, requireAuth } from '@/lib/auth';
import { createInvoice, updateInvoice, type InvoiceInput } from '@/lib/invoices';
import { sendInvoice } from '@/lib/email';
import { runDue, runSchedule } from '@/lib/recurring';
import { today } from '@/lib/dates';
import type { Line, TaxMode } from '@/lib/types';

export type FormState = { error?: string; ok?: string } | undefined;
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const TAX: TaxMode[] = ['cgst_sgst', 'igst', 'none'];
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
function lines(f: FormData): Line[] {
  try { const v = JSON.parse(str(f, 'lines') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
const isRedirect = (e: unknown) => typeof e === 'object' && e !== null && 'digest' in e && String((e as { digest: string }).digest).startsWith('NEXT_REDIRECT');

// ---------- Auth ----------
export async function login(_: FormState, f: FormData): Promise<FormState> {
  if (!checkPassword(str(f, 'password'))) { await new Promise(r => setTimeout(r, 600)); return { error: 'Wrong password' }; }
  await createSession();
  redirect('/');
}
export async function logout() { await destroySession(); redirect('/login'); }

// ---------- Invoices ----------
function invoiceInput(f: FormData): InvoiceInput {
  const tax = str(f, 'tax_mode') as TaxMode;
  return { client_id: Number(str(f, 'client_id')), issue_date: str(f, 'issue_date'), due_date: str(f, 'due_date'), currency: str(f, 'currency') || 'INR',
    tax_mode: TAX.includes(tax) ? tax : 'cgst_sgst', discount: str(f, 'discount') || '0', notes: opt(f, 'notes'), terms: opt(f, 'terms'), lines: lines(f), number: opt(f, 'number') };
}
export async function saveInvoice(_: FormState, f: FormData): Promise<FormState> {
  await requireAuth();
  let id = Number(str(f, 'id')) || 0;
  try {
    const input = invoiceInput(f);
    if (id) await updateInvoice(id, input); else id = await createInvoice(input);
    if (str(f, 'then') === 'send') await sendInvoice(id);
  } catch (e) { if (id && str(f, 'then') === 'send') { revalidatePath('/', 'layout'); redirect(`/invoices/${id}?error=${encodeURIComponent(msg(e))}`); } return { error: msg(e) }; }
  revalidatePath('/', 'layout');
  redirect(`/invoices/${id}${str(f, 'then') === 'send' ? '?sent=1' : ''}`);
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
  if (!['draft', 'sent', 'paid', 'void'].includes(status)) return;
  await sql`UPDATE invoices SET status = ${status}, paid_at = ${status === 'paid' ? today() : null}, updated_at = now() WHERE id = ${id}`;
  revalidatePath('/', 'layout');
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
  const newId = await createInvoice({ client_id: inv.client_id, issue_date: issue, due_date: due, currency: inv.currency, tax_mode: inv.tax_mode, discount: inv.discount,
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
    gstin: opt(f, 'gstin')?.toUpperCase() ?? null, tax_mode: tax, currency: (str(f, 'currency') || 'INR').toUpperCase(), notes: opt(f, 'notes') };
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
  const v = { name: str(f, 'name'), client_id: Number(str(f, 'client_id')), day_of_month: day, start_date: str(f, 'start_date') || today(), end_date: opt(f, 'end_date'),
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
export async function runAllDue(_: FormState): Promise<FormState> {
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
      currency: (str(f, 'currency') || 'INR').toUpperCase(), invoice_prefix: str(f, 'invoice_prefix'),
      next_number: Math.max(1, Number(str(f, 'next_number')) || 1), number_padding: Math.min(8, Math.max(1, Number(str(f, 'number_padding')) || 4)),
      tax_label: str(f, 'tax_label') || 'GST', default_tax_rate: str(f, 'default_tax_rate') || '0', default_due_days: Number(str(f, 'default_due_days') || 15),
      payment_details: opt(f, 'payment_details'), notes: opt(f, 'notes'), terms: opt(f, 'terms'),
      email_subject: str(f, 'email_subject') || 'Invoice {{number}}', email_body: String(f.get('email_body') ?? ''),
    };
    const logo = f.get('logo');
    if (logo instanceof File && logo.size > 0) {
      if (!['image/png', 'image/jpeg'].includes(logo.type)) return { error: 'Logo must be a PNG or JPG' };
      if (logo.size > 1024 * 1024) return { error: 'Logo must be under 1 MB' };
      Object.assign(v, { logo_data: Buffer.from(await logo.arrayBuffer()).toString('base64'), logo_mime: logo.type });
    }
    if (f.get('remove_logo') === 'on') Object.assign(v, { logo_data: null, logo_mime: null });
    await sql`UPDATE settings SET ${sql(v)}, updated_at = now() WHERE id = 1`;
  } catch (e) { if (isRedirect(e)) throw e; return { error: msg(e) }; }
  revalidatePath('/', 'layout');
  return { ok: 'Settings saved' };
}
