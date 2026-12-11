import 'server-only';
import type postgres from 'postgres';
import { sql } from './db';
import { computeTotals, fromMinor } from './money';
import type { Line, TaxMode } from './types';

type Tx = postgres.TransactionSql | postgres.Sql;

function fy(iso: string) { const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${String(s).slice(2)}-${String(s + 1).slice(2)}`; }
/** Prefix tokens: {YYYY} {YY} {MM} {FY} (Indian financial year, e.g. 26-27). */
export function formatNumber(prefix: string, n: number, padding: number, issueDate: string) {
  const p = prefix.replace(/\{YYYY\}/g, issueDate.slice(0, 4)).replace(/\{YY\}/g, issueDate.slice(2, 4)).replace(/\{MM\}/g, issueDate.slice(5, 7)).replace(/\{FY\}/g, fy(issueDate));
  return p + String(n).padStart(padding, '0');
}

/** Atomically takes the next invoice number (row lock on settings; skips any number already used). */
async function allocateNumber(tx: Tx, issueDate: string) {
  for (;;) {
    const [s] = await tx`UPDATE settings SET next_number = next_number + 1 WHERE id = 1 RETURNING next_number - 1 AS n, invoice_prefix, number_padding`;
    const number = formatNumber(s.invoice_prefix, s.n, s.number_padding, issueDate);
    const [dup] = await tx`SELECT 1 FROM invoices WHERE number = ${number}`;
    if (!dup) return number;
  }
}

export interface InvoiceInput {
  client_id: number; issue_date: string; due_date: string; currency: string; tax_mode: TaxMode;
  discount: string; notes: string | null; terms: string | null; lines: Line[];
  recurring_id?: number | null; period?: string | null; number?: string | null;
}

export function validate(input: InvoiceInput) {
  if (!input.client_id) throw new Error('Choose a client');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.issue_date) || !/^\d{4}-\d{2}-\d{2}$/.test(input.due_date)) throw new Error('Enter valid dates');
  if (input.due_date < input.issue_date) throw new Error('Due date cannot be before the invoice date');
  const lines = input.lines.filter(l => l.description.trim());
  if (!lines.length) throw new Error('Add at least one line item');
  for (const l of lines) {
    if (!(Number(l.quantity) > 0)) throw new Error(`Quantity must be more than 0 ("${l.description}")`);
    if (!Number.isFinite(Number(l.rate)) || Number(l.rate) < 0) throw new Error(`Enter a valid price ("${l.description}")`);
    if (!(Number(l.tax_rate) >= 0 && Number(l.tax_rate) <= 100)) throw new Error('Tax % must be between 0 and 100');
  }
  return lines;
}

async function writeLines(tx: Tx, invoiceId: number, lines: Line[], taxMode: TaxMode, discount: string) {
  const t = computeTotals(lines, discount, taxMode);
  await tx`DELETE FROM invoice_lines WHERE invoice_id = ${invoiceId}`;
  let i = 0;
  for (const l of t.lines) {
    await tx`INSERT INTO invoice_lines (invoice_id, position, description, quantity, rate, tax_rate, amount)
      VALUES (${invoiceId}, ${++i}, ${l.description.trim()}, ${l.quantity}, ${l.rate}, ${taxMode === 'none' ? 0 : l.tax_rate}, ${fromMinor(l.amountMinor)})`;
  }
  await tx`UPDATE invoices SET subtotal = ${fromMinor(t.subtotal)}, discount = ${fromMinor(t.discount)}, tax_total = ${fromMinor(t.tax)},
    total = ${fromMinor(t.total)}, updated_at = now() WHERE id = ${invoiceId}`;
}

export async function createInvoice(input: InvoiceInput, tx?: Tx): Promise<number> {
  const lines = validate(input);
  const run = async (t: Tx) => {
    const number = input.number?.trim() || await allocateNumber(t, input.issue_date);
    const [row] = await t`INSERT INTO invoices (number, client_id, issue_date, due_date, currency, tax_mode, notes, terms, recurring_id, period)
      VALUES (${number}, ${input.client_id}, ${input.issue_date}, ${input.due_date}, ${input.currency}, ${input.tax_mode}, ${input.notes}, ${input.terms},
        ${input.recurring_id ?? null}, ${input.period ?? null}) RETURNING id`;
    await writeLines(t, row.id, lines, input.tax_mode, input.discount);
    return row.id as number;
  };
  return tx ? run(tx) : (sql.begin(run) as Promise<number>);
}

export async function updateInvoice(id: number, input: InvoiceInput) {
  const lines = validate(input);
  await sql.begin(async t => {
    const [cur] = await t`SELECT status FROM invoices WHERE id = ${id} FOR UPDATE`;
    if (!cur) throw new Error('Invoice not found');
    if (cur.status === 'void') throw new Error('Void invoices cannot be edited');
    const number = input.number?.trim();
    if (number) {
      const [dup] = await t`SELECT 1 FROM invoices WHERE number = ${number} AND id <> ${id}`;
      if (dup) throw new Error(`Invoice number ${number} is already used`);
    }
    await t`UPDATE invoices SET client_id = ${input.client_id}, issue_date = ${input.issue_date}, due_date = ${input.due_date}, currency = ${input.currency},
      tax_mode = ${input.tax_mode}, notes = ${input.notes}, terms = ${input.terms}${number ? t`, number = ${number}` : t``} WHERE id = ${id}`;
    await writeLines(t, id, lines, input.tax_mode, input.discount);
  });
}
