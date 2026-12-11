import Link from 'next/link';
import { getInvoices } from '@/lib/data';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtDate } from '@/lib/dates';
import { PageHead } from '@/components/PageHead';
import { StatusPill } from '@/components/StatusPill';

const TABS = [['', 'All'], ['draft', 'Drafts'], ['sent', 'Sent · unpaid'], ['paid', 'Paid'], ['void', 'Void']];

export default async function Invoices({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const { status = '', q = '' } = await searchParams;
  let rows = await getInvoices(TABS.some(t => t[0] === status) && status ? status : undefined);
  if (q) rows = rows.filter(r => `${r.number} ${r.client_name} ${r.client_company ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHead title="Invoices" sub="Create, email and track invoices"><Link href="/invoices/new" className="btn btn-primary">New invoice</Link></PageHead>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-1 flex-wrap">{TABS.map(([k, l]) => <Link key={k} href={k ? `/invoices?status=${k}` : '/invoices'} className={`btn btn-sm ${status === k ? 'btn-primary' : ''}`}>{l}</Link>)}</div>
        <form><input type="hidden" name="status" value={status} /><input name="q" defaultValue={q} placeholder="Search number or client" className="input w-64" /></form>
      </div>
      <div className="card p-2 overflow-x-auto">
        {!rows.length ? <p className="text-sm text-muted py-10 text-center">No invoices here.</p> : (
          <table className="tbl min-w-[680px]">
            <thead><tr><th>Number</th><th>Client</th><th>Date</th><th>Due</th><th>Status</th><th className="num">Total</th><th /></tr></thead>
            <tbody>{rows.map(i => (
              <tr key={i.id}>
                <td><Link href={`/invoices/${i.id}`} className="font-medium hover:underline">{i.number}</Link>{i.recurring_id && <div className="text-[11px] text-muted">Auto invoice</div>}</td>
                <td>{i.client_company || i.client_name}</td><td>{fmtDate(i.issue_date)}</td><td>{fmtDate(i.due_date)}</td>
                <td><StatusPill inv={i} />{i.email_error && <div className="text-[11px] text-red-700 mt-1">Email failed</div>}</td>
                <td className="num font-medium">{formatMoney(toMinor(i.total), i.currency)}</td>
                <td className="num"><a href={`/api/invoices/${i.id}/pdf`} className="btn btn-sm">PDF</a></td>
              </tr>))}</tbody>
          </table>)}
      </div>
    </>
  );
}
