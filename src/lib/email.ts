import 'server-only';
import nodemailer from 'nodemailer';
import { sql } from './db';
import { getClient, getInvoice, getSettings } from './data';
import { renderInvoicePdf } from './pdf';
import { formatMoney, toMinor } from './money';
import { fmtDate } from './dates';

export function emailConfigured() { return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS); }

function transport() {
  if (!emailConfigured()) throw new Error('Email is not set up. Add SMTP_HOST, SMTP_USER and SMTP_PASS (see README).');
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } });
}
export function fill(tpl: string, vars: Record<string, string>) { return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => vars[k] ?? m); }

export async function emailDefaults(invoiceId: number) {
  const inv = await getInvoice(invoiceId); if (!inv) throw new Error('Invoice not found');
  const client = (await getClient(inv.client_id))!; const s = await getSettings();
  const vars = { client: client.name, company: client.company || client.name, number: inv.number, total: formatMoney(toMinor(inv.total), inv.currency),
    due_date: fmtDate(inv.due_date), issue_date: fmtDate(inv.issue_date), business: s.business_name };
  return { to: client.email, cc: client.cc_emails || '', subject: fill(s.email_subject, vars), body: fill(s.email_body, vars) };
}

/** Emails the invoice PDF to the client and marks it sent. Records the error on the invoice if sending fails. */
export async function sendInvoice(invoiceId: number, override?: { to?: string; cc?: string; subject?: string; body?: string }) {
  const inv = await getInvoice(invoiceId); if (!inv) throw new Error('Invoice not found');
  if (inv.status === 'void') throw new Error('Void invoices cannot be sent');
  const client = (await getClient(inv.client_id))!; const s = await getSettings();
  const d = await emailDefaults(invoiceId);
  const to = (override?.to ?? d.to).trim(), cc = (override?.cc ?? d.cc).trim();
  const emails = [to, cc].join(',').split(/[,;\s]+/).filter(Boolean);
  if (!to || emails.some(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) throw new Error('Check the email addresses');
  try {
    const pdf = await renderInvoicePdf(inv, client, s);
    await transport().sendMail({
      from: process.env.EMAIL_FROM || `${s.business_name} <${process.env.SMTP_USER}>`,
      replyTo: s.email || undefined, to, cc: cc || undefined,
      subject: override?.subject ?? d.subject, text: override?.body ?? d.body,
      attachments: [{ filename: `${inv.number.replace(/[^\w.-]+/g, '-')}.pdf`, content: Buffer.from(pdf), contentType: 'application/pdf' }],
    });
    await sql`UPDATE invoices SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END, sent_at = now(), sent_to = ${[to, cc].filter(Boolean).join(', ')}, email_error = NULL WHERE id = ${invoiceId}`;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sql`UPDATE invoices SET email_error = ${msg.slice(0, 500)} WHERE id = ${invoiceId}`;
    throw new Error(`Email failed: ${msg}`);
  }
}
