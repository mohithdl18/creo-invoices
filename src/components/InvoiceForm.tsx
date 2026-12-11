'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { saveInvoice } from '@/app/actions';
import { LineItems } from './LineItems';
import { Message, Submit } from './Submit';
import type { Client, Item, Line, TaxMode } from '@/lib/types';

type Inv = { id?: number; number?: string; client_id?: number | null; issue_date: string; due_date: string; currency: string; tax_mode: TaxMode; discount: string; notes: string | null; terms: string | null; lines: Line[] };

function addDays(iso: string, n: number) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

export function InvoiceForm({ inv, clients, items, defaultTax, dueDays, taxLabel, emailReady }:
  { inv: Inv; clients: Client[]; items: Item[]; defaultTax: string; dueDays: number; taxLabel: string; emailReady: boolean }) {
  const [state, action] = useActionState(saveInvoice, undefined);
  const [clientId, setClientId] = useState(inv.client_id ? String(inv.client_id) : '');
  const [currency, setCurrency] = useState(inv.currency);
  const [taxMode, setTaxMode] = useState<TaxMode>(inv.tax_mode);
  const [issue, setIssue] = useState(inv.issue_date);
  const [due, setDue] = useState(inv.due_date);
  const [discount, setDiscount] = useState(inv.discount);
  const client = clients.find(c => String(c.id) === clientId);
  return (
    <form action={action} className="space-y-5">
      {inv.id && <input type="hidden" name="id" value={inv.id} />}
      <Message state={state} />
      <div className="card grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <label className="label" htmlFor="client">Client *</label>
          <select id="client" name="client_id" className="input" required value={clientId} onChange={e => {
            setClientId(e.target.value); const c = clients.find(x => String(x.id) === e.target.value);
            if (c && !inv.id) { setCurrency(c.currency); setTaxMode(c.tax_mode); }
          }}>
            <option value="">Choose a client…</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.company ? `${c.company} (${c.name})` : c.name}</option>)}
          </select>
          {client && <div className="hint">Emails go to {client.email}{client.cc_emails ? `, cc ${client.cc_emails}` : ''}</div>}
          {!clients.length && <div className="hint">No clients yet — <Link className="underline" href="/clients/new">add one first</Link>.</div>}
        </div>
        <div><label className="label" htmlFor="number">Invoice number</label><input id="number" name="number" className="input" defaultValue={inv.number ?? ''} placeholder="Automatic" /><div className="hint">Leave blank to use the next number</div></div>
        <div><label className="label" htmlFor="issue">Invoice date</label><input id="issue" type="date" name="issue_date" className="input" value={issue} onChange={e => { const d = Math.round((Date.parse(due) - Date.parse(issue)) / 864e5); setIssue(e.target.value); if (e.target.value) setDue(addDays(e.target.value, Number.isFinite(d) ? d : dueDays)); }} required /></div>
        <div><label className="label" htmlFor="due">Due date</label><input id="due" type="date" name="due_date" className="input" value={due} onChange={e => setDue(e.target.value)} required /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="cur">Currency</label><input id="cur" name="currency" className="input uppercase" maxLength={3} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} /></div>
          <div><label className="label" htmlFor="tax">Tax</label>
            <select id="tax" name="tax_mode" className="input" value={taxMode} onChange={e => setTaxMode(e.target.value as TaxMode)}>
              <option value="cgst_sgst">CGST + SGST</option><option value="igst">IGST</option><option value="none">No tax</option>
            </select></div>
        </div>
      </div>
      <div className="card"><h2 className="font-semibold mb-3">Items</h2>
        <LineItems initial={inv.lines} items={items} defaultTax={defaultTax} taxMode={taxMode} currency={currency} discount={discount} taxLabel={taxLabel} />
      </div>
      <div className="card grid gap-4 md:grid-cols-3">
        <div><label className="label" htmlFor="disc">Discount (amount)</label><input id="disc" name="discount" className="input" inputMode="decimal" value={discount} onChange={e => setDiscount(e.target.value)} /></div>
        <div><label className="label" htmlFor="notes">Notes on invoice</label><textarea id="notes" name="notes" rows={3} className="input" defaultValue={inv.notes ?? ''} /></div>
        <div><label className="label" htmlFor="terms">Terms</label><textarea id="terms" name="terms" rows={3} className="input" defaultValue={inv.terms ?? ''} /></div>
      </div>
      <div className="flex flex-wrap gap-2 justify-end">
        <Submit className="btn" name="then" value="save">Save</Submit>
        <Submit name="then" value="send" confirm={client ? `Save and email this invoice to ${client.email}?` : undefined}>{emailReady ? 'Save & email to client' : 'Save & email (email not set up)'}</Submit>
      </div>
    </form>
  );
}
