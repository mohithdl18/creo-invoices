import type { Metadata } from 'next';
import Link from 'next/link';
import { getRecurringLinesMap, getRecurrings } from '@/lib/data';
import { computeTotals, formatMoney } from '@/lib/money';
import { fmtDate, fmtPeriod, today } from '@/lib/dates';
import { nextRunDate } from '@/lib/recurring';
import { PageHead } from '@/components/PageHead';
import { RunAllDue, RunNow } from '@/components/RunButtons';
import type { TaxMode } from '@/lib/types';

export const metadata: Metadata = { title: 'Auto invoices' };

export default async function Recurring() {
  const [rows, linesMap] = await Promise.all([getRecurrings(), getRecurringLinesMap()]);
  const t = today();
  return (
    <>
      <PageHead title="Auto invoices" sub="Like auto-pay, for invoices: each one is created and emailed every month on the day you choose.">
        <RunAllDue /><Link href="/recurring/new" className="btn btn-primary">New auto invoice</Link>
      </PageHead>
      {!rows.length ? <div className="card text-center py-12 text-sm text-muted">No auto invoices yet. <Link className="underline" href="/recurring/new">Create one</Link> for each monthly retainer.</div> : (
        <div className="grid gap-4">
          {rows.map(r => {
            const tot = computeTotals(linesMap.get(r.id) ?? [], r.discount, r.kind === 'non_gst' ? 'none' : (r.tax_mode as TaxMode));
            const next = nextRunDate(r, t);
            return (
              <div key={r.id} className="card grid gap-4 md:grid-cols-[1.4fr_1fr_1fr_auto] items-start">
                <div><Link href={`/recurring/${r.id}`} className="font-semibold hover:underline">{r.name}</Link>
                  <div className="text-sm text-muted">{r.client_name} · {r.client_email}</div>
                  <div className="mt-1.5 flex gap-2"><span className={`pill ${r.active ? 'pill-on' : 'pill-off'}`}>{r.active ? 'Active' : 'Paused'}</span><span className="pill pill-draft">{r.auto_send ? 'Auto-email' : 'Draft only'}</span><span className={`pill ${r.kind === 'non_gst' ? 'pill-ng' : 'pill-gst'}`}>{r.kind === 'non_gst' ? 'Non-GST bill' : 'GST invoice'}</span></div></div>
                <div className="text-sm"><div className="text-muted text-xs uppercase tracking-wider">Every month on</div><div className="font-medium">Day {r.day_of_month}</div><div className="text-muted mt-1">Next: {next ? fmtDate(next) : '—'}</div></div>
                <div className="text-sm"><div className="text-muted text-xs uppercase tracking-wider">Amount</div><div className="font-medium">{formatMoney(tot.total, r.currency)}</div>
                  <div className="text-muted mt-1">Last: {r.last_period ? fmtPeriod(r.last_period) : 'never'}</div></div>
                <div className="flex md:flex-col gap-2 md:items-end max-md:pt-1 max-md:border-t max-md:border-line max-md:pt-3"><Link href={`/recurring/${r.id}`} className="btn btn-sm">Edit</Link>{r.active && r.last_period !== t.slice(0, 7) && <RunNow id={r.id} label="Send now" />}</div>
                {r.last_error && <div className="md:col-span-4 alert alert-err text-xs">Last problem: {r.last_error}</div>}
              </div>);
          })}
        </div>)}
      <p className="text-xs text-muted mt-6">Auto invoices run once a day (around 9:00 am India time). If a day is missed, it catches up the next day. Each schedule creates at most one invoice per month.</p>
    </>
  );
}
