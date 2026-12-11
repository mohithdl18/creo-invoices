import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getInvoice } from '@/lib/data';
import { emailConfigured, emailDefaults } from '@/lib/email';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtDate } from '@/lib/dates';
import { deleteInvoice, duplicateInvoice, setStatus } from '@/app/actions';
import { PageHead } from '@/components/PageHead';
import { StatusPill } from '@/components/StatusPill';
import { SendPanel } from '@/components/SendPanel';
import { Submit } from '@/components/Submit';

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string; error?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const inv = await getInvoice(id);
  if (!inv) notFound();
  const d = await emailDefaults(id);
  const act = (status: string, label: string, cls = 'btn', ask?: string) => (
    <form action={setStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><Submit className={cls} confirm={ask}>{label}</Submit></form>);
  return (
    <>
      <PageHead title={inv.number} sub={<span className="inline-flex flex-wrap gap-2 items-center"><StatusPill inv={inv} /> {inv.client_company || inv.client_name} · {formatMoney(toMinor(inv.total), inv.currency)} · due {fmtDate(inv.due_date)}</span>}>
        <a href={`/api/invoices/${id}/pdf?download=1`} className="btn">Download PDF</a>
        {inv.status !== 'void' && <Link href={`/invoices/${id}/edit`} className="btn">Edit</Link>}
        <form action={duplicateInvoice}><input type="hidden" name="id" value={id} /><Submit className="btn">Duplicate</Submit></form>
        {inv.status === 'sent' && act('paid', 'Mark as paid', 'btn btn-primary')}
        {inv.status === 'paid' && act('sent', 'Mark as unpaid')}
        {inv.status === 'draft' && act('sent', 'Mark as sent (without emailing)')}
      </PageHead>
      {sp.sent && <div className="alert alert-ok mb-4">Invoice saved and emailed to {inv.sent_to}.</div>}
      {sp.error && <div className="alert alert-err mb-4">{sp.error}</div>}
      {inv.email_error && !sp.error && <div className="alert alert-err mb-4">Last email attempt failed: {inv.email_error}</div>}
      <div className="grid gap-5 lg:grid-cols-[1fr_340px] items-start">
        <div className="card p-2"><iframe src={`/api/invoices/${id}/pdf`} title="Invoice PDF" className="w-full h-[78vh] rounded-lg" /></div>
        <div className="space-y-4">
          {inv.status !== 'void' && <SendPanel id={id} {...d} sentAt={inv.sent_at ? new Date(inv.sent_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + (inv.sent_to ? ` to ${inv.sent_to}` : '') : null} ready={emailConfigured()} />}
          <div className="card text-sm space-y-2">
            <h2 className="font-semibold">Details</h2>
            <div className="text-muted">Client email: <span className="text-ink">{inv.client_email}</span></div>
            {inv.recurring_id && <div className="text-muted">Created by <Link className="underline" href={`/recurring/${inv.recurring_id}`}>an auto invoice</Link> for {inv.period}</div>}
            {inv.paid_at && <div className="text-muted">Paid on {fmtDate(inv.paid_at)}</div>}
            <div className="flex flex-wrap gap-2 pt-2">
              {inv.status !== 'void' && inv.status !== 'paid' && act('void', 'Void invoice', 'btn btn-sm btn-danger', 'Void this invoice? It stays in your records, marked VOID.')}
              {inv.status === 'void' && act('draft', 'Restore as draft', 'btn btn-sm')}
              {(inv.status === 'draft' || inv.status === 'void') && <form action={deleteInvoice}><input type="hidden" name="id" value={id} /><Submit className="btn btn-sm btn-danger" confirm="Delete this invoice permanently?">Delete</Submit></form>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
