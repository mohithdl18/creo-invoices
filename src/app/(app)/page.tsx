import Link from 'next/link';
import { getInvoices, getRecurrings } from '@/lib/data';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtDate, today } from '@/lib/dates';
import { nextRunDate } from '@/lib/recurring';
import { PageHead } from '@/components/PageHead';
import { StatusPill } from '@/components/StatusPill';

export default async function Dashboard() {
  const [invoices, recs] = await Promise.all([getInvoices(), getRecurrings()]);
  const t = today(), month = t.slice(0, 7);
  const sum = (list: typeof invoices) => { const m: Record<string, number> = {}; list.forEach(i => { m[i.currency] = (m[i.currency] ?? 0) + toMinor(i.total); }); return m; };
  const show = (m: Record<string, number>) => Object.keys(m).length ? Object.entries(m).map(([c, v]) => formatMoney(v, c)).join(' · ') : formatMoney(0);
  const unpaid = invoices.filter(i => i.status === 'sent');
  const overdue = unpaid.filter(i => i.due_date < t);
  const thisMonth = invoices.filter(i => i.issue_date.startsWith(month) && i.status !== 'void');
  const paidMonth = invoices.filter(i => i.status === 'paid' && (i.paid_at ?? '').startsWith(month));
  const upcoming = recs.filter(r => r.active).map(r => ({ ...r, next: nextRunDate(r, t) })).filter(r => r.next).sort((a, b) => a.next!.localeCompare(b.next!)).slice(0, 6);
  const stats = [
    ['Invoiced this month', show(sum(thisMonth)), `${thisMonth.length} invoices`, '/invoices'],
    ['Awaiting payment', show(sum(unpaid)), `${unpaid.length} sent, unpaid`, '/invoices?status=sent'],
    ['Overdue', show(sum(overdue)), `${overdue.length} past due date`, '/invoices?status=sent'],
    ['Paid this month', show(sum(paidMonth)), `${paidMonth.length} invoices`, '/invoices?status=paid'],
  ];
  return (
    <>
      <PageHead title="Dashboard" sub={fmtDate(t)}>
        <Link href="/recurring/new" className="btn">New auto invoice</Link>
        <Link href="/invoices/new" className="btn btn-primary">New invoice</Link>
      </PageHead>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        {stats.map(([l, v, s, href]) => (
          <Link key={l} href={href} className="card hover:border-neutral-400 transition-colors">
            <div className="text-[11px] uppercase tracking-wider text-muted">{l}</div>
            <div className={`text-xl font-semibold mt-1.5 ${l === 'Overdue' && overdue.length ? 'text-red-700' : ''}`}>{v}</div>
            <div className="text-xs text-muted mt-1">{s}</div>
          </Link>))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="card">
          <div className="flex justify-between items-center mb-2"><h2 className="font-semibold">Recent invoices</h2><Link href="/invoices" className="btn btn-sm">All</Link></div>
          {!invoices.length ? <p className="text-sm text-muted py-6 text-center">No invoices yet. <Link className="underline" href="/invoices/new">Create your first one</Link>.</p> : (
            <table className="tbl"><tbody>
              {invoices.slice(0, 8).map(i => (
                <tr key={i.id}><td><Link href={`/invoices/${i.id}`} className="font-medium hover:underline">{i.number}</Link><div className="text-xs text-muted">{i.client_company || i.client_name}</div></td>
                  <td className="text-sm">{fmtDate(i.issue_date)}</td><td><StatusPill inv={i} /></td><td className="num">{formatMoney(toMinor(i.total), i.currency)}</td></tr>))}
            </tbody></table>)}
        </div>
        <div className="card">
          <div className="flex justify-between items-center mb-2"><h2 className="font-semibold">Next auto invoices</h2><Link href="/recurring" className="btn btn-sm">Manage</Link></div>
          {!upcoming.length ? <p className="text-sm text-muted py-6 text-center">No auto invoices yet. <Link className="underline" href="/recurring/new">Set one up</Link>.</p> : (
            <table className="tbl"><tbody>
              {upcoming.map(r => <tr key={r.id}><td><Link href={`/recurring/${r.id}`} className="font-medium hover:underline">{r.name}</Link><div className="text-xs text-muted">{r.client_name} · {r.auto_send ? 'emails automatically' : 'creates draft'}</div></td><td className="num text-sm">{fmtDate(r.next)}</td></tr>)}
            </tbody></table>)}
          {recs.some(r => r.last_error) && <div className="alert alert-err mt-3 text-xs">An auto invoice had a problem — open Auto invoices to see it.</div>}
        </div>
      </div>
    </>
  );
}
