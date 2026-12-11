import 'server-only';
import crypto from 'node:crypto';
import { Resend } from 'resend';
import { sql } from './db';
import { getClient, getInvoice, getSettings } from './data';
import { renderInvoicePdf } from './pdf';
import { formatMoney, toMinor } from './money';
import { fmtDate } from './dates';

/** Emails are sent through Resend (resend.com). Needs RESEND_API_KEY and EMAIL_FROM on a verified domain. */
export function emailConfigured() { return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM); }
export function emailFrom() { return process.env.EMAIL_FROM || ''; }

let client: Resend | null = null;
function resend() {
  if (!emailConfigured()) throw new Error('Email is not set up. Add RESEND_API_KEY and EMAIL_FROM to your environment variables (see RESEND_SETUP.md).');
  client ??= new Resend(process.env.RESEND_API_KEY);
  return client;
}
export function fill(tpl: string, vars: Record<string, string>) { return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => vars[k] ?? m); }
const split = (v: string) => v.split(/[,;\s]+/).map(e => e.trim()).filter(Boolean);
const valid = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

export async function emailDefaults(invoiceId: number) {
  const inv = await getInvoice(invoiceId); if (!inv) throw new Error('Invoice not found');
  const c = (await getClient(inv.client_id))!; const s = await getSettings();
  const vars = { doc: inv.kind === 'non_gst' ? 'bill' : 'invoice', client: c.name, company: c.company || c.name, number: inv.number, total: formatMoney(toMinor(inv.total)),
    due_date: fmtDate(inv.due_date), issue_date: fmtDate(inv.issue_date), business: s.business_name };
  return { to: c.email, cc: c.cc_emails || '', subject: fill(s.email_subject, vars), body: fill(s.email_body, vars) };
}

/** Emails the invoice PDF to the client via Resend and moves it to Sent. Records the error on the invoice if sending fails. */
export async function sendInvoice(invoiceId: number, override?: { to?: string; cc?: string; subject?: string; body?: string }) {
  const inv = await getInvoice(invoiceId); if (!inv) throw new Error('Invoice not found');
  if (inv.status === 'void') throw new Error('Void invoices cannot be sent');
  const c = (await getClient(inv.client_id))!; const s = await getSettings();
  const d = await emailDefaults(invoiceId);
  const to = split(override?.to ?? d.to), cc = split(override?.cc ?? d.cc);
  const bcc = split(s.bcc_email ?? '').filter(e => !to.includes(e) && !cc.includes(e));
  if (!to.length || [...to, ...cc, ...bcc].some(e => !valid(e))) throw new Error('Check the email addresses');
  try {
    const pdf = await renderInvoicePdf(inv, c, s);
    const { data, error } = await resend().emails.send({
      from: emailFrom(),
      to, cc: cc.length ? cc : undefined, bcc: bcc.length ? bcc : undefined,
      replyTo: s.email || undefined,
      subject: override?.subject ?? d.subject,
      text: override?.body ?? d.body,
      attachments: [{ filename: `${inv.number.replace(/[^\w.-]+/g, '-')}.pdf`, content: Buffer.from(pdf) }],
      tags: [{ name: 'invoice_id', value: String(inv.id) }],
    }, {
      // Protects against a double-click sending the same email twice (same content within the same minute).
      idempotencyKey: `inv-${inv.id}-` + crypto.createHash('sha256').update(JSON.stringify([to, cc, bcc, override?.subject ?? d.subject, override?.body ?? d.body, inv.total, Math.floor(Date.now() / 60000)])).digest('hex').slice(0, 32),
    });
    if (error) throw new Error(error.message);
    await sql`UPDATE invoices SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END, sent_at = now(),
      sent_to = ${[...to, ...cc].join(', ')}, email_error = NULL, email_id = ${data?.id ?? null}, email_status = 'sent', email_status_at = now() WHERE id = ${invoiceId}`;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sql`UPDATE invoices SET email_error = ${msg.slice(0, 500)} WHERE id = ${invoiceId}`;
    throw new Error(`Email failed: ${msg}`);
  }
}

const FINAL = ['bounced', 'complained', 'canceled', 'failed', 'clicked'];
/** Asks Resend what happened to the last email for this invoice (delivered, bounced…) and stores it. Never throws. */
export async function refreshEmailStatus(invoiceId: number) {
  if (!emailConfigured()) return null;
  try {
    const [row] = await sql<{ email_id: string | null; email_status: string | null }[]>`SELECT email_id, email_status FROM invoices WHERE id = ${invoiceId}`;
    if (!row?.email_id || (row.email_status && FINAL.includes(row.email_status))) return row?.email_status ?? null;
    const { data } = await resend().emails.get(row.email_id);
    const status = data?.last_event ?? null;
    if (status && status !== row.email_status) await sql`UPDATE invoices SET email_status = ${status}, email_status_at = now() WHERE id = ${invoiceId}`;
    return status ?? row.email_status;
  } catch { return null; }
}
/** Daily job helper: refresh delivery status for emails sent in the last 7 days. */
export async function refreshRecentStatuses() {
  const rows = await sql<{ id: number }[]>`SELECT id FROM invoices WHERE email_id IS NOT NULL AND sent_at > now() - interval '7 days'
    AND (email_status IS NULL OR email_status IN ('sent','queued','scheduled','delivery_delayed'))`;
  for (const r of rows) await refreshEmailStatus(r.id);
  return rows.length;
}

/** Friendly label + colour for the delivery status Resend reports. */
export function emailStatusLabel(s: string | null | undefined): { text: string; tone: 'ok' | 'warn' | 'bad' | 'muted' } | null {
  if (!s) return null;
  const m: Record<string, { text: string; tone: 'ok' | 'warn' | 'bad' | 'muted' }> = {
    sent: { text: 'Email sent', tone: 'muted' }, queued: { text: 'Email queued', tone: 'muted' }, scheduled: { text: 'Email scheduled', tone: 'muted' },
    delivered: { text: 'Email delivered', tone: 'ok' }, opened: { text: 'Email opened', tone: 'ok' }, clicked: { text: 'Email opened', tone: 'ok' },
    delivery_delayed: { text: 'Delivery delayed', tone: 'warn' }, bounced: { text: 'Email bounced', tone: 'bad' }, complained: { text: 'Marked as spam', tone: 'bad' },
    failed: { text: 'Email failed', tone: 'bad' }, canceled: { text: 'Email canceled', tone: 'bad' },
  };
  return m[s] ?? { text: `Email ${s.replace(/_/g, ' ')}`, tone: 'muted' };
}

/** Short security notice to the business email (SECURITY_ALERT_EMAIL, or the email in Settings). Never throws. */
export async function sendSecurityAlert(subject: string, lines: string[]) {
  if (!emailConfigured() || process.env.SECURITY_ALERTS === 'off') return;
  try {
    const s = await getSettings();
    const to = process.env.SECURITY_ALERT_EMAIL || s.email;
    if (!to) return;
    await resend().emails.send({
      from: emailFrom(), to: [to], subject: `[Security] ${subject} — ${s.business_name} invoices`,
      text: [...lines, '', `Time: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (India time)`, '',
        'If this wasn’t you, sign in and open Settings → Security to sign out other devices, and change your password.'].join('\n'),
    });
  } catch (e) { console.error('Security alert email failed:', e); }
}
