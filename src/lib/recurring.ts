import 'server-only';
import { sql } from './db';
import { createInvoice } from './invoices';
import { sendInvoice } from './email';
import { addDays, scheduledDate, today } from './dates';
import type { Line, Recurring, TaxMode } from './types';

export type RunResult = { schedule: string; period: string; result: 'created' | 'created_and_sent' | 'send_failed' | 'already_done' | 'error'; invoice?: string; error?: string };

/**
 * Creates this month's invoice for one schedule (at most one per schedule per month — enforced by a
 * UNIQUE(recurring_id, period) constraint and a row lock), then emails it if auto-send is on.
 */
export async function runSchedule(id: number, date = today()): Promise<RunResult> {
  const period = date.slice(0, 7);
  let created: { id: number; number: string } | null = null; let name = `#${id}`; let autoSend = false;
  try {
    await sql.begin(async t => {
      const [r] = await t<(Recurring & { tax_mode: TaxMode; currency: string })[]>`SELECT r.*, c.tax_mode, c.currency FROM recurring_invoices r JOIN clients c ON c.id = r.client_id WHERE r.id = ${id} FOR UPDATE OF r`;
      if (!r) throw new Error('Schedule not found');
      name = r.name; autoSend = r.auto_send;
      const [exists] = await t`SELECT id FROM invoices WHERE recurring_id = ${id} AND period = ${period}`;
      if (exists) return;
      const lines = await t<Line[]>`SELECT description, quantity, rate, tax_rate FROM recurring_lines WHERE recurring_id = ${id} ORDER BY position`;
      const s = (await t`SELECT terms FROM settings WHERE id = 1`)[0];
      const issue = scheduledDate(period, r.day_of_month) <= date ? scheduledDate(period, r.day_of_month) : date;
      const invId = await createInvoice({ kind: r.kind, client_id: r.client_id, issue_date: issue, due_date: addDays(issue, r.due_days), currency: 'INR', tax_mode: r.kind === 'non_gst' ? 'none' : r.tax_mode,
        discount: r.discount, notes: r.notes, terms: s?.terms ?? null, lines, recurring_id: id, period }, t);
      const [inv] = await t`SELECT number FROM invoices WHERE id = ${invId}`;
      await t`UPDATE recurring_invoices SET last_period = ${period}, last_run_at = now(), last_error = NULL WHERE id = ${id}`;
      created = { id: invId, number: inv.number };
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/duplicate key|unique/i.test(msg)) return { schedule: name, period, result: 'already_done' };
    await sql`UPDATE recurring_invoices SET last_error = ${msg.slice(0, 500)}, last_run_at = now() WHERE id = ${id}`;
    return { schedule: name, period, result: 'error', error: msg };
  }
  const c = created as { id: number; number: string } | null;
  if (!c) return { schedule: name, period, result: 'already_done' };
  if (!autoSend) return { schedule: name, period, result: 'created', invoice: c.number };
  try { await sendInvoice(c.id); return { schedule: name, period, result: 'created_and_sent', invoice: c.number }; }
  catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await sql`UPDATE recurring_invoices SET last_error = ${msg.slice(0, 500)} WHERE id = ${id}`;
    return { schedule: name, period, result: 'send_failed', invoice: c.number, error: msg };
  }
}

/** Daily job: runs every active schedule whose day has arrived this month (catches up missed days), and retries failed auto-sends. */
export async function runDue(date = today()) {
  const period = date.slice(0, 7);
  const due = await sql<Recurring[]>`SELECT * FROM recurring_invoices WHERE active AND start_date <= ${date} AND (end_date IS NULL OR end_date >= ${date})
    AND (last_period IS NULL OR last_period <> ${period}) ORDER BY id`;
  const results: RunResult[] = [];
  for (const r of due) if (scheduledDate(period, r.day_of_month) <= date) results.push(await runSchedule(r.id, date));
  const retry = await sql<{ id: number; number: string }[]>`SELECT i.id, i.number FROM invoices i JOIN recurring_invoices r ON r.id = i.recurring_id
    WHERE r.auto_send AND i.status = 'draft' AND i.email_error IS NOT NULL AND i.period = ${period}`;
  for (const i of retry) {
    try { await sendInvoice(i.id); results.push({ schedule: 'retry', period, result: 'created_and_sent', invoice: i.number }); }
    catch (e) { results.push({ schedule: 'retry', period, result: 'send_failed', invoice: i.number, error: e instanceof Error ? e.message : String(e) }); }
  }
  return results;
}

export function nextRunDate(r: Pick<Recurring, 'active' | 'day_of_month' | 'start_date' | 'end_date' | 'last_period'>, date = today()) {
  if (!r.active) return null;
  let period = (r.start_date > date ? r.start_date : date).slice(0, 7);
  for (let i = 0; i < 24; i++) {
    const d = scheduledDate(period, r.day_of_month);
    const doneThisMonth = r.last_period === period;
    if (!doneThisMonth && d >= r.start_date) return d < date ? date : d;
    const [y, m] = period.split('-').map(Number); period = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
    if (r.end_date && `${period}-01` > r.end_date) return null;
  }
  return null;
}
