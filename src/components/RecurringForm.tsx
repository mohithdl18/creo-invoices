'use client';
import { useActionState, useState } from 'react';
import { saveRecurring } from '@/app/actions';
import { LineItems } from './LineItems';
import { Message, Submit } from './Submit';
import type { Client, Item, Kind, Line } from '@/lib/types';

type R = { id?: number; kind: Kind; name: string; client_id: number | null; day_of_month: number; start_date: string; end_date: string | null; active: boolean; auto_send: boolean; due_days: number; discount: string; notes: string | null; lines: Line[] };

export function RecurringForm({ r, clients, items, defaultTax, taxLabel }: { r: R; clients: Client[]; items: Item[]; defaultTax: string; taxLabel: string }) {
  const [state, action] = useActionState(saveRecurring, undefined);
  const [clientId, setClientId] = useState(r.client_id ? String(r.client_id) : '');
  const [discount, setDiscount] = useState(r.discount);
  const [day, setDay] = useState(String(r.day_of_month));
  const client = clients.find(c => String(c.id) === clientId);
  const [kind, setKind] = useState<Kind>(r.kind);
  const ng = kind === 'non_gst';
  return (
    <form action={action} className="space-y-5">
      {r.id && <input type="hidden" name="id" value={r.id} />}
      <Message state={state} />
      <div className="card grid gap-4 md:grid-cols-3">
        <div><label className="label" htmlFor="name">Name *</label><input id="name" name="name" className="input" defaultValue={r.name} placeholder="e.g. Monthly social media retainer" required /></div>
        <div className="md:col-span-2"><label className="label" htmlFor="client">Client *</label>
          <select id="client" name="client_id" className="input" value={clientId} onChange={e => { setClientId(e.target.value); const c = clients.find(x => String(x.id) === e.target.value); if (c && !r.id) setKind(c.default_kind); }} required>
            <option value="">Choose a client…</option>{clients.map(c => <option key={c.id} value={c.id}>{c.company ? `${c.company} (${c.name})` : c.name}</option>)}
          </select>
          {client && <div className="hint">Sent to {client.email}{client.cc_emails ? `, cc ${client.cc_emails}` : ''} · GST: {{ cgst_sgst: 'CGST + SGST', igst: 'IGST', none: 'none' }[client.tax_mode]} (change on the client)</div>}
        </div>
        <div><label className="label" htmlFor="kindsel">Create as</label>
          <select id="kindsel" name="kind" className="input" value={kind} onChange={e => setKind(e.target.value as Kind)}><option value="gst">GST invoice</option><option value="non_gst">Non-GST bill</option></select></div>
        <div><label className="label" htmlFor="day">Send on day of month *</label>
          <select id="day" name="day_of_month" className="input" value={day} onChange={e => setDay(e.target.value)}>{Array.from({ length: 31 }, (_, i) => i + 1).map(d => <option key={d} value={d}>{d}{d > 28 ? ' (or last day of shorter months)' : ''}</option>)}</select></div>
        <div><label className="label" htmlFor="start">Start from</label><input id="start" type="date" name="start_date" className="input" defaultValue={r.start_date} /></div>
        <div><label className="label" htmlFor="end">Stop after (optional)</label><input id="end" type="date" name="end_date" className="input" defaultValue={r.end_date ?? ''} /></div>
        <div><label className="label" htmlFor="due">Payment due (days after invoice)</label><input id="due" type="number" min={0} name="due_days" className="input" defaultValue={r.due_days} /></div>
        <div className="md:col-span-2 flex flex-wrap gap-6 items-end pb-2">
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" name="active" defaultChecked={r.active} className="size-4" /> Active</label>
          <label className="flex gap-2 items-center text-sm"><input type="checkbox" name="auto_send" defaultChecked={r.auto_send} className="size-4" /> Email it to the client automatically</label>
        </div>
      </div>
      <div className="card"><h2 className="font-semibold mb-3">Items billed every month</h2>
        <LineItems initial={r.lines} items={items} defaultTax={ng ? '0' : defaultTax} taxMode={ng ? 'none' : client?.tax_mode ?? 'cgst_sgst'} currency="INR" discount={discount} taxLabel={taxLabel} />
      </div>
      <div className="card grid gap-4 md:grid-cols-2">
        <div><label className="label" htmlFor="disc">Monthly discount (₹)</label><input id="disc" name="discount" className="input" value={discount} onChange={e => setDiscount(e.target.value)} /></div>
        <div><label className="label" htmlFor="notes">Note on each invoice</label><textarea id="notes" name="notes" rows={2} className="input" defaultValue={r.notes ?? ''} placeholder="e.g. Social media management for the month" /></div>
      </div>
      <div className="flex justify-end"><Submit>Save auto invoice</Submit></div>
    </form>
  );
}
