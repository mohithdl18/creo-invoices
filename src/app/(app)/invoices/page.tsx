import type { Metadata } from 'next';
import Link from 'next/link';
import { getInvoices } from '@/lib/data';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtDate } from '@/lib/dates';
import { PageHead } from '@/components/PageHead';
import { KindPill, StatusPill } from '@/components/StatusPill';

export const metadata: Metadata = { title: 'Invoices' };

const TABS = [['', 'All statuses'], ['draft', 'Created'], ['sent', 'Sent'], ['paid', 'Received'], ['void', 'Void']];
const KINDS = [['', 'All'], ['gst', 'GST Invoices'], ['non_gst', 'Non-GST Bills']];

export default async function Invoices({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; type?: string }> }) {
  const { status = '', q = '', type = '' } = await searchParams;
  const kind = type === 'gst' || type === 'non_gst' ? type : '';
  let rows = await getInvoices({ status: TABS.some(t => t[0] === status) && status ? status : undefined, kind: kind || undefined });
  const href = (o: Record<string, string>) => { const p = new URLSearchParams(Object.entries({ status, type: kind, ...o }).filter(([, v]) => v)); const s = p.toString(); return s ? `/invoices?${s}` : '/invoices'; };
  if (q) rows = rows.filter(r => `${r.number} ${r.client_name} ${r.client_company ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <PageHead title="Invoices" sub="GST invoices and Non-GST bills">
        <Link href="/invoices/new?type=non_gst" className="btn">New Non-GST bill</Link><Link href="/invoices/new?type=gst" className="btn btn-primary">New GST invoice</Link></PageHead>
      <div className="flex gap-1 border-b border-line mb-4 scroll-x">{KINDS.map(([k, l]) => <Link key={k} href={href({ type: k })} className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${kind === k ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>{l}</Link>)}</div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex gap-1 flex-wrap scroll-x max-md:w-full">{TABS.map(([k, l]) => <Link key={k} href={href({ status: k })} className={`btn btn-sm ${status === k ? 'btn-primary' : ''}`}>{l}</Link>)}</div>
        <form className="max-md:w-full"><input type="hidden" name="status" value={status} /><input type="hidden" name="type" value={kind} /><input name="q" defaultValue={q} placeholder="Search number or client" className="input w-64 max-md:w-full" /></form>
      </div>
      <div className="card p-2 overflow-x-auto">
        {!rows.length ? <p className="text-sm text-muted py-10 text-center">No invoices here.</p> : (
          <table className="tbl rtbl min-w-[680px]">
            <thead><tr><th>Number</th><th>Type</th><th>Client</th><th>Date</th><th>Due</th><th>Status</th><th className="num">Total</th><th /></tr></thead>
            <tbody>{rows.map(i => (
              <tr key={i.id}>
                <td className="max-md:order-1"><Link href={`/invoices/${i.id}`} className="font-medium hover:underline">{i.number}</Link>{i.recurring_id && <div className="text-[11px] text-muted">Auto invoice</div>}</td>
                <td className="r max-md:order-2"><KindPill kind={i.kind} /></td>
                <td className="max-md:order-3 max-md:font-medium">{i.client_company || i.client_name}</td><td className="max-md:order-5" data-label="Date">{fmtDate(i.issue_date)}</td><td className="r max-md:order-6" data-label="Due">{fmtDate(i.due_date)}</td>
                <td className="max-md:order-7"><StatusPill inv={i} />{(i.email_error || ['bounced', 'complained', 'failed'].includes(i.email_status ?? '')) && <div className="text-[11px] text-red-700 mt-1">{i.email_status === 'bounced' ? 'Email bounced' : i.email_status === 'complained' ? 'Marked as spam' : 'Email failed'}</div>}</td>
                <td className="num r font-semibold max-md:order-4">{formatMoney(toMinor(i.total), i.currency)}</td>
                <td className="num r max-md:order-8"><a href={`/api/invoices/${i.id}/pdf`} className="btn btn-sm">PDF</a></td>
              </tr>))}</tbody>
          </table>)}
      </div>
    </>
  );
}
