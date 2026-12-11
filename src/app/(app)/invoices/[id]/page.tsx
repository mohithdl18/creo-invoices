import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getInvoice } from '@/lib/data';
import { emailConfigured, emailDefaults, emailStatusLabel, refreshEmailStatus } from '@/lib/email';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtDate, today } from '@/lib/dates';
import { deleteInvoice, duplicateInvoice, setStatus } from '@/app/actions';
import { PageHead } from '@/components/PageHead';
import { Icon } from '@/components/Icon';
import { KindPill, StatusPill } from '@/components/StatusPill';
import { SendPanel } from '@/components/SendPanel';
import { Submit } from '@/components/Submit';

export const metadata: Metadata = { title: 'Invoice' };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sent?: string; error?: string; generated?: string; saved?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  await refreshEmailStatus(id); // ask Resend whether the last email was delivered
  const inv = await getInvoice(id);
  if (!inv) notFound();
  const d = await emailDefaults(id);
  const act = (status: string, label: string, cls = 'btn', ask?: string) => (
    <form action={setStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><Submit className={cls} confirm={ask}>{label}</Submit></form>);
  return (
    <>
      <PageHead title={inv.number} sub={<span className="inline-flex flex-wrap gap-2 items-center"><KindPill kind={inv.kind} /> <StatusPill inv={inv} /> {inv.client_company || inv.client_name} · {formatMoney(toMinor(inv.total), inv.currency)} · due {fmtDate(inv.due_date)}</span>}>
        <a href={`/api/invoices/${id}/pdf?download=1`} className="btn">Download PDF</a>
        {inv.status !== 'void' && <Link href={`/invoices/${id}/edit`} className="btn">Edit</Link>}
        <form action={duplicateInvoice}><input type="hidden" name="id" value={id} /><Submit className="btn">Duplicate</Submit></form>
        {inv.status === 'paid' && act('sent', 'Move back to Sent')}
        {inv.status === 'draft' && act('sent', 'Mark as sent (shared another way)')}
      </PageHead>
      {sp.generated && <div className="alert alert-ok mb-4"><b>{inv.kind === 'non_gst' ? 'Bill' : 'Invoice'} {inv.number} generated.</b> It has not been emailed. Check the PDF, then press <b>Send</b> on the right when you’re ready.</div>}
      {sp.saved && <div className="alert alert-ok mb-4">Changes saved. The client has not been emailed{inv.sent_at ? ' the new version — press Send to share it' : ''}.</div>}
      {sp.error && <div className="alert alert-err mb-4">{sp.error}</div>}
      {inv.email_error && !sp.error && <div className="alert alert-err mb-4">Last email attempt failed: {inv.email_error}</div>}
      <div className="grid gap-5 lg:grid-cols-[1fr_340px] items-start">
        <div className="card p-2 max-md:hidden"><iframe src={`/api/invoices/${id}/pdf`} title="Invoice PDF" className="w-full h-[78vh] rounded-lg" /></div>
        {/* Phones can't show a PDF inside the page, so they get a preview card that opens it full screen. */}
        <a href={`/api/invoices/${id}/pdf`} target="_blank" rel="noopener" className="md:hidden card-dark card flex items-center gap-4 active:scale-[.99] transition-transform">
          <span className="relative w-14 h-[72px] rounded-lg bg-white text-ink flex flex-col items-center justify-center shrink-0 shadow-lg">
            <Icon name="doc" size={22} /><span className="text-[9px] font-semibold mt-0.5">PDF</span>
          </span>
          <span className="relative min-w-0 flex-1">
            <span className="block font-semibold truncate">{inv.number}</span>
            <span className="block text-xs text-neutral-400 truncate">{inv.client_company || inv.client_name} · {formatMoney(toMinor(inv.total), inv.currency)}</span>
            <span className="btn btn-lime btn-sm mt-2.5">View PDF</span>
          </span>
        </a>
        <div className="space-y-4">
          {inv.status !== 'void' && <SendPanel id={id} {...d} sentAt={inv.sent_at ? new Date(inv.sent_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + (inv.sent_to ? ` to ${inv.sent_to}` : '') : null} ready={emailConfigured()} />}
          {(inv.status === 'sent' || inv.status === 'draft') && (
            <form action={setStatus} className="card space-y-3 border-green-700/30">
              <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="paid" />
              <h2 className="font-semibold">Payment received?</h2>
              <div><label className="label" htmlFor="paid_at">Received on</label><input id="paid_at" type="date" name="paid_at" className="input" defaultValue={today()} max={today()} required /></div>
              <div><label className="label" htmlFor="payment_ref">UTR / reference number <span className="text-muted font-normal">(optional)</span></label><input id="payment_ref" name="payment_ref" className="input" placeholder="e.g. HDFCN52026121012345" maxLength={120} /></div>
              <Submit className="btn btn-primary w-full">Move to Received</Submit>
              <p className="hint">Counts towards money collected on the <Link className="underline" href="/board">Status board</Link>.</p>
            </form>)}
          <div className="card text-sm space-y-2">
            <h2 className="font-semibold">Details</h2>
            <div className="text-muted">Client email: <span className="text-ink">{inv.client_email}</span></div>
            {(() => { const st = emailStatusLabel(inv.email_status); return st && (
              <div className="text-muted">Email status: <span className={`pill ${st.tone === 'ok' ? 'pill-paid' : st.tone === 'bad' ? 'pill-void' : st.tone === 'warn' ? 'pill-overdue' : 'pill-draft'}`} style={{ textTransform: 'none' }}>{st.text}</span>
                {st.tone === 'bad' && <div className="text-xs text-red-700 mt-1">Check the client’s email address, then send again.</div>}</div>); })()}
            {inv.recurring_id && <div className="text-muted">Created by <Link className="underline" href={`/recurring/${inv.recurring_id}`}>an auto invoice</Link> for {inv.period}</div>}
            {inv.paid_at && <div className="text-muted">Received on <span className="text-ink">{fmtDate(inv.paid_at)}</span></div>}
            {inv.payment_ref && <div className="text-muted">UTR / reference: <span className="text-ink font-mono text-xs">{inv.payment_ref}</span></div>}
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
