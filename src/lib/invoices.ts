import 'server-only';
import type postgres from 'postgres';
import { sql } from './db';
import { computeTotals, fromMinor } from './money';
import type { Kind, Line, TaxMode } from './types';
import { clientCode, formatNumber } from './numbering';

type Tx = postgres.TransactionSql | postgres.Sql;

export { formatNumber } from './numbering';

/**
 * Atomically takes the next number: CREO-{CLIENT}-{CN}{N}.
 * Row locks on settings (business-wide count) and the client (that client's count) so two invoices can never get the same number.
 * GST invoices and Non-GST bills share the same counts.
 */
async function allocateNumber(tx: Tx, issueDate: string, clientId: number) {
  const [c] = await tx`SELECT id, name, company, code FROM clients WHERE id = ${clientId} FOR UPDATE`;
  if (!c) throw new Error('Client not found');
  let code = c.code as string | null;
  if (!code) { code = clientCode(c.company || c.name); await tx`UPDATE clients SET code = ${code} WHERE id = ${clientId}`; }
  for (;;) {
    const [s] = await tx`UPDATE settings SET seq_next = seq_next + 1 WHERE id = 1 RETURNING seq_next - 1 AS n, number_format, number_padding`;
    const [cl] = await tx`UPDATE clients SET next_number = next_number + 1 WHERE id = ${clientId} RETURNING next_number - 1 AS n`;
    const number = formatNumber(s.number_format, { client: code, clientCount: cl.n, count: s.n, padding: s.number_padding, issueDate });
    const [dup] = await tx`SELECT 1 FROM invoices WHERE number = ${number}`;
    if (!dup) return number;
  }
}

export interface InvoiceInput {
  kind: Kind; client_id: number; issue_date: string; due_date: string; currency: string; tax_mode: TaxMode;
  discount: string; notes: string | null; terms: string | null; lines: Line[];
  recurring_id?: number | null; period?: string | null; number?: string | null;
}

export function validate(input: InvoiceInput) {
  if (input.kind !== 'gst' && input.kind !== 'non_gst') throw new Error('Choose GST invoice or Non-GST bill');
  if (input.kind === 'non_gst') input.tax_mode = 'none'; // Non-GST bills never charge GST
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
    const number = input.number?.trim() || await allocateNumber(t, input.issue_date, input.client_id);
    const [row] = await t`INSERT INTO invoices (number, kind, client_id, issue_date, due_date, currency, tax_mode, notes, terms, recurring_id, period)
      VALUES (${number}, ${input.kind}, ${input.client_id}, ${input.issue_date}, ${input.due_date}, ${input.currency}, ${input.tax_mode}, ${input.notes}, ${input.terms},
        ${input.recurring_id ?? null}, ${input.period ?? null}) RETURNING id`;
    await writeLines(t, row.id, lines, input.tax_mode, input.discount);
    return row.id as number;
  };
  return tx ? run(tx) : (sql.begin(run) as Promise<number>);
}

export async function updateInvoice(id: number, input: InvoiceInput) {
  const lines = validate(input);
  await sql.begin(async t => {
    const [cur] = await t`SELECT status, kind FROM invoices WHERE id = ${id} FOR UPDATE`;
    if (!cur) throw new Error('Invoice not found');
    // The type is fixed once a number is issued (each type has its own series).
    input.kind = cur.kind; if (cur.kind === 'non_gst') input.tax_mode = 'none';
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
