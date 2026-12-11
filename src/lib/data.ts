import 'server-only';
import { sql } from './db';
import type { Client, Invoice, Item, Line, Recurring, Settings } from './types';

export async function getSettings(): Promise<Settings> {
  const [s] = await sql<Settings[]>`SELECT * FROM settings WHERE id = 1`;
  return s;
}
export async function getClients(): Promise<Client[]> { return [...await sql<Client[]>`SELECT * FROM clients ORDER BY name`]; }
export async function getClient(id: number) { const [c] = await sql<Client[]>`SELECT * FROM clients WHERE id = ${id}`; return c ?? null; }
export async function getItems(all = false): Promise<Item[]> { return [...await (all ? sql<Item[]>`SELECT * FROM items ORDER BY active DESC, name` : sql<Item[]>`SELECT * FROM items WHERE active ORDER BY name`)]; }

export type InvoiceRow = Invoice & { client_name: string; client_company: string | null; client_email: string };
export async function getInvoices(status?: string): Promise<InvoiceRow[]> {
  return [...await (status
    ? sql<InvoiceRow[]>`SELECT i.*, c.name client_name, c.company client_company, c.email client_email FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.status = ${status} ORDER BY i.issue_date DESC, i.id DESC`
    : sql<InvoiceRow[]>`SELECT i.*, c.name client_name, c.company client_company, c.email client_email FROM invoices i JOIN clients c ON c.id = i.client_id ORDER BY i.issue_date DESC, i.id DESC`)];
}
export async function getInvoice(id: number) {
  const [inv] = await sql<InvoiceRow[]>`SELECT i.*, c.name client_name, c.company client_company, c.email client_email FROM invoices i JOIN clients c ON c.id = i.client_id WHERE i.id = ${id}`;
  if (!inv) return null;
  const lines = await sql<Line[]>`SELECT description, quantity, rate, tax_rate, amount FROM invoice_lines WHERE invoice_id = ${id} ORDER BY position`;
  return { ...inv, lines: [...lines] };
}
export type RecurringRow = Recurring & { client_name: string; client_email: string; currency: string; tax_mode: string };
export async function getRecurrings(): Promise<RecurringRow[]> {
  return [...await sql<RecurringRow[]>`SELECT r.*, c.name client_name, c.email client_email, c.currency, c.tax_mode FROM recurring_invoices r JOIN clients c ON c.id = r.client_id ORDER BY r.active DESC, r.day_of_month, r.name`];
}
export async function getRecurring(id: number) {
  const [r] = await sql<RecurringRow[]>`SELECT r.*, c.name client_name, c.email client_email, c.currency, c.tax_mode FROM recurring_invoices r JOIN clients c ON c.id = r.client_id WHERE r.id = ${id}`;
  if (!r) return null;
  const lines = await sql<Line[]>`SELECT description, quantity, rate, tax_rate FROM recurring_lines WHERE recurring_id = ${id} ORDER BY position`;
  return { ...r, lines: [...lines] };
}
export async function getRecurringLinesMap() {
  const rows = await sql<(Line & { recurring_id: number })[]>`SELECT recurring_id, description, quantity, rate, tax_rate FROM recurring_lines ORDER BY position`;
  const m = new Map<number, Line[]>();
  for (const r of rows) m.set(r.recurring_id, [...(m.get(r.recurring_id) ?? []), r]);
  return m;
}
