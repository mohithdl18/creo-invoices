import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { sql } from '@/lib/db';
import { getClients, getItems, getRecurring, getSettings } from '@/lib/data';
import { deleteRecurring } from '@/app/actions';
import { fmtDate, today } from '@/lib/dates';
import { formatMoney, toMinor } from '@/lib/money';
import { nextRunDate } from '@/lib/recurring';
import { PageHead } from '@/components/PageHead';
import { RecurringForm } from '@/components/RecurringForm';
import { RunNow } from '@/components/RunButtons';
import { Submit } from '@/components/Submit';
import { StatusPill } from '@/components/StatusPill';

export const metadata: Metadata = { title: 'Auto invoice' };

export default async function RecurringPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ client?: string }> }) {
  const { id } = await params; const { client } = await searchParams;
  const [s, clients, items] = await Promise.all([getSettings(), getClients(), getItems()]);
  const common = { clients, items, defaultTax: String(Number(s.default_tax_rate)), taxLabel: s.tax_label };
  if (id === 'new') {
    return (<><PageHead title="New auto invoice" sub="Set it once — the invoice is created and emailed on the same day every month." />
      <RecurringForm {...common} r={{ kind: clients.find(c => c.id === Number(client))?.default_kind ?? 'gst', name: '', client_id: Number(client) || null, day_of_month: 1, start_date: today(), end_date: null, active: true, auto_send: true, due_days: s.default_due_days, discount: '0', notes: null, lines: [] }} /></>);
  }
  const r = await getRecurring(Number(id));
  if (!r) notFound();
  const history = await sql<{ id: number; number: string; period: string; status: string; due_date: string; total: string; currency: string; email_error: string | null }[]>`
    SELECT id, number, period, status, due_date, total, currency, email_error FROM invoices WHERE recurring_id = ${r.id} ORDER BY period DESC`;
  const next = nextRunDate(r);
  return (
    <>
      <PageHead title={r.name} sub={`${r.client_name} · day ${r.day_of_month} of every month · next ${next ? fmtDate(next) : '—'}`}>
        {r.active && <RunNow id={r.id} />}
        <form action={deleteRecurring}><input type="hidden" name="id" value={r.id} /><Submit className="btn btn-danger" confirm="Delete this auto invoice? Invoices already created are kept.">Delete</Submit></form>
      </PageHead>
      {r.last_error && <div className="alert alert-err mb-4">Last problem: {r.last_error}</div>}
      <RecurringForm {...common} r={{ ...r, discount: String(Number(r.discount)) }} />
      <div className="card mt-6"><h2 className="font-semibold mb-2">Invoices created</h2>
        {!history.length ? <p className="text-sm text-muted">None yet.</p> : (
          <table className="tbl"><tbody>{history.map(h => <tr key={h.id}><td><Link href={`/invoices/${h.id}`} className="font-medium hover:underline">{h.number}</Link></td><td>{h.period}</td><td><StatusPill inv={h} />{h.email_error && <span className="text-xs text-red-700 ml-2">email failed</span>}</td><td className="num">{formatMoney(toMinor(h.total), h.currency)}</td></tr>)}</tbody></table>)}
      </div>
    </>
  );
}
