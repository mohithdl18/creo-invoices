'use client';
import { clientCode, formatNumber } from '@/lib/numbering';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { saveInvoice } from '@/app/actions';
import { LineItems } from './LineItems';
import { Message, Submit } from './Submit';
import type { Client, Item, Kind, Line, TaxMode } from '@/lib/types';

type Inv = { id?: number; number?: string; kind: Kind; client_id?: number | null; issue_date: string; due_date: string; currency: string; tax_mode: TaxMode; discount: string; notes: string | null; terms: string | null; lines: Line[] };

function addDays(iso: string, n: number) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export function InvoiceForm({ inv, clients, items, defaultTax, dueDays, taxLabel, numbering, kindFromLink }:
  { kindFromLink?: boolean; inv: Inv; clients: Client[]; items: Item[]; defaultTax: string; dueDays: number; taxLabel: string; emailReady?: boolean; numbering?: { format: string; next: number; padding: number } }) {
  const [state, action] = useActionState(saveInvoice, undefined);
  const [clientId, setClientId] = useState(inv.client_id ? String(inv.client_id) : '');
  const [kind, setKind] = useState<Kind>(inv.kind);
  const [taxMode, setTaxMode] = useState<TaxMode>(inv.tax_mode);
  const [issue, setIssue] = useState(inv.issue_date);
  const [due, setDue] = useState(inv.due_date);
  const [discount, setDiscount] = useState(inv.discount);
  const client = clients.find(c => String(c.id) === clientId);
  const ng = kind === 'non_gst';
  const effTax: TaxMode = ng ? 'none' : taxMode;
  const doc = ng ? 'bill' : 'invoice';
  const nextNo = numbering && client ? formatNumber(numbering.format, { client: client.code || clientCode(client.company || client.name), clientCount: client.next_number ?? 1, count: numbering.next, padding: numbering.padding, issueDate: issue || '2026-01-01' }) : null;
  return (
    <form action={action} className="space-y-5">
      {inv.id && <input type="hidden" name="id" value={inv.id} />}
      <input type="hidden" name="kind" value={kind} />
      <Message state={state} />
      <div className="card flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium mr-2">Type</span>
        {(['gst', 'non_gst'] as Kind[]).map(k => (
          <button key={k} type="button" disabled={!!inv.id && inv.kind !== k} onClick={() => setKind(k)}
            className={`btn ${kind === k ? 'btn-primary' : ''}`} aria-pressed={kind === k}>{k === 'gst' ? 'GST invoice' : 'Non-GST bill'}</button>))}
        <span className="text-xs text-muted">{inv.id ? 'The type can’t change after creation.' : ng ? 'No GST is charged.' : 'GST tax invoice.'}</span>
      </div>
      <div className="card grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <label className="label" htmlFor="client">Client *</label>
          <select id="client" name="client_id" className="input" required value={clientId} onChange={e => {
            setClientId(e.target.value); const c = clients.find(x => String(x.id) === e.target.value);
            if (c && !inv.id) { setTaxMode(c.tax_mode); if (!kindFromLink) setKind(c.default_kind); }
          }}>
            <option value="">Choose a client…</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.company ? `${c.company} (${c.name})` : c.name}</option>)}
          </select>
          {client && <div className="hint">Emails go to {client.email}{client.cc_emails ? `, cc ${client.cc_emails}` : ''}</div>}
          {!clients.length && <div className="hint">No clients yet — <Link className="underline" href="/clients/new">add one first</Link>.</div>}
        </div>
        <div><label className="label" htmlFor="number">{ng ? 'Bill' : 'Invoice'} number</label><input id="number" name="number" className="input" defaultValue={inv.number ?? ''} placeholder={nextNo ?? 'Automatic'} /><div className="hint">{nextNo ? <>Next: <b>{nextNo}</b> — leave blank to use it</> : 'Leave blank to use the next number'}</div></div>
        <div><label className="label" htmlFor="issue">{ng ? 'Bill' : 'Invoice'} date</label><input id="issue" type="date" name="issue_date" className="input" value={issue} onChange={e => { const d = Math.round((Date.parse(due) - Date.parse(issue)) / 864e5); setIssue(e.target.value); if (e.target.value) setDue(addDays(e.target.value, Number.isFinite(d) ? d : dueDays)); }} required /></div>
        <div><label className="label" htmlFor="due">Due date</label><input id="due" type="date" name="due_date" className="input" value={due} onChange={e => setDue(e.target.value)} required /></div>
        <div>
          {ng ? (<div><label className="label">GST</label><input type="hidden" name="tax_mode" value="none" /><div className="input bg-neutral-50 text-muted">No GST</div></div>) : (
          <div><label className="label" htmlFor="tax">GST</label>
            <select id="tax" name="tax_mode" className="input" value={taxMode} onChange={e => setTaxMode(e.target.value as TaxMode)}>
              <option value="cgst_sgst">CGST + SGST</option><option value="igst">IGST</option><option value="none">Zero-rated (export / LUT)</option>
            </select></div>)}
        </div>
      </div>
      <div className="card"><h2 className="font-semibold mb-3">Items</h2>
        <LineItems initial={inv.lines} items={items} defaultTax={ng ? '0' : defaultTax} taxMode={effTax} currency="INR" discount={discount} taxLabel={taxLabel} />
      </div>
      <div className="card grid gap-4 md:grid-cols-3">
        <div><label className="label" htmlFor="disc">Discount (₹)</label><input id="disc" name="discount" className="input" inputMode="decimal" value={discount} onChange={e => setDiscount(e.target.value)} /></div>
        <div><label className="label" htmlFor="notes">Note on {doc} (optional)</label><textarea id="notes" name="notes" rows={3} className="input" defaultValue={inv.notes ?? ''} placeholder="Leave empty and no Note is printed" /></div>
        <input type="hidden" name="terms" value="" />
        <div className="text-xs text-muted self-end pb-2">“Thank You”, your payment details with QR code, seal &amp; signature are added automatically. Terms &amp; Privacy are linked in the footer.</div>
      </div>
      <div className="flex flex-wrap gap-3 justify-end items-center">
        <span className="text-xs text-muted">{inv.id ? 'Saving does not email the client.' : `The ${doc} is generated as a PDF. You can review it and send it on the next page.`}</span>
        <Submit>{inv.id ? 'Save changes' : ng ? 'Generate bill' : 'Generate invoice'}</Submit>
      </div>
    </form>
  );
}
