import type { Metadata } from 'next';
import Link from 'next/link';
import { sql } from '@/lib/db';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtPeriod, today } from '@/lib/dates';
import { PageHead } from '@/components/PageHead';
import { Board, type Card } from '@/components/Board';

export const metadata: Metadata = { title: 'Status board' };

type Row = Card & { status: string };

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ month?: string; type?: string }> }) {
  const sp = await searchParams;
  const t = today();
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? '') ? sp.month! : t.slice(0, 7);
  const kind = sp.type === 'gst' || sp.type === 'non_gst' ? sp.type : null;
  const kindSql = kind ? sql`AND i.kind = ${kind}` : sql``;
  // Open work (Created, Sent) is always shown; Received shows the chosen month.
  const rows = await sql<Row[]>`SELECT i.id, i.number, i.kind, i.status, i.total, i.currency, i.issue_date, i.due_date, i.paid_at, i.payment_ref, i.email_status, i.sent_at::text AS sent_at,
      COALESCE(c.company, c.name) AS client
    FROM invoices i JOIN clients c ON c.id = i.client_id
    WHERE (i.status IN ('draft','sent') OR (i.status = 'paid' AND to_char(i.paid_at, 'YYYY-MM') = ${month})) ${kindSql}
    ORDER BY CASE WHEN i.status = 'paid' THEN i.paid_at END DESC NULLS LAST, i.due_date, i.id`;
  const collected = await sql<{ currency: string; month: string; total: string; n: number }[]>`
    SELECT i.currency, to_char(i.paid_at, 'YYYY-MM') AS month, SUM(i.total)::text AS total, COUNT(*)::int AS n
    FROM invoices i WHERE i.status = 'paid' AND i.paid_at IS NOT NULL ${kindSql} GROUP BY 1, 2`;
  const fmtSum = (list: { currency: string; total: string }[]) => { const m: Record<string, number> = {}; list.forEach(r => { m[r.currency] = (m[r.currency] ?? 0) + toMinor(r.total); });
    return Object.entries(m).map(([c, v]) => formatMoney(v, c)).join(' · ') || formatMoney(0); };
  const fy = Number(month.slice(5)) >= 4 ? Number(month.slice(0, 4)) : Number(month.slice(0, 4)) - 1;
  const fyRows = collected.filter(r => r.month >= `${fy}-04` && r.month <= `${fy + 1}-03`);
  const monthRows = collected.filter(r => r.month === month);
  const outstanding = rows.filter(r => r.status === 'sent');
  const overdue = outstanding.filter(r => r.due_date < t);
  const prev = (() => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); })();
  const next = (() => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); })();
  const q = (o: Record<string, string | null>) => '/board?' + new URLSearchParams(Object.entries({ month, type: kind, ...o }).filter(([, v]) => v) as [string, string][]).toString();
  const sumRows = (list: Row[]) => { const m: Record<string, number> = {}; list.forEach(r => { m[r.currency] = (m[r.currency] ?? 0) + toMinor(r.total); }); return Object.entries(m).map(([c, v]) => formatMoney(v, c)).join(' · ') || formatMoney(0); };
  const stats = [
    [`Collected · ${fmtPeriod(month)}`, fmtSum(monthRows), `${monthRows.reduce((s, r) => s + r.n, 0)} invoices received`, true],
    [`Collected · FY ${String(fy).slice(2)}-${String(fy + 1).slice(2)}`, fmtSum(fyRows), 'April to March', false],
    ['Awaiting payment', sumRows(outstanding), `${outstanding.length} sent`, false],
    ['Overdue', sumRows(overdue), `${overdue.length} past due date`, false],
  ] as const;
  return (
    <>
      <PageHead title="Status board" sub="Every generated invoice lands in Generated, moves to Sent when you email it, and you drag it to Received when the money arrives — that’s what counts as collected.">
        <Link href="/invoices/new?type=non_gst" className="btn">New Non-GST bill</Link>
        <Link href="/invoices/new?type=gst" className="btn btn-primary">New GST invoice</Link>
      </PageHead>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 mb-5">
        {stats.map(([l, v, s, strong]) => (
          <div key={l} className={`card ${strong ? 'card-dark' : ''}`}>
            <div className={`relative text-[13.5px] ${strong ? 'text-neutral-300' : 'text-neutral-500'}`}>{l}</div>
            <div className={`relative text-[24px] font-semibold tracking-tight mt-2 ${l === 'Overdue' && overdue.length ? 'text-red-600' : ''}`}>{v}</div>
            <div className={`relative text-xs mt-1 ${strong ? 'text-neutral-400' : 'text-muted'}`}>{s}</div>
          </div>))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-1">{([[null, 'All'], ['gst', 'GST invoices'], ['non_gst', 'Non-GST bills']] as const).map(([k, l]) =>
          <Link key={l} href={q({ type: k })} className={`btn btn-sm ${kind === k ? 'btn-primary' : ''}`}>{l}</Link>)}</div>
        <div className="flex items-center gap-2 text-sm"><Link href={q({ month: prev })} className="btn btn-sm" aria-label="Previous month">←</Link>
          <span className="font-medium min-w-32 text-center">{fmtPeriod(month)}</span>
          <Link href={q({ month: next })} className={`btn btn-sm ${next > t.slice(0, 7) ? 'pointer-events-none opacity-40' : ''}`} aria-label="Next month">→</Link></div>
      </div>
      <Board key={`${month}-${kind}`} initial={rows.map(r => ({ ...r, status: r.status as Card['status'] }))} today={t} monthLabel={fmtPeriod(month)} />
      <p className="text-xs text-muted mt-5">Tip: on a phone, use the buttons on each card instead of dragging. Void invoices are not shown. Collected totals count only invoices in Received, by the date the money arrived.</p>
    </>
  );
}
