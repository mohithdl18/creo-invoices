'use client';
import { useActionState } from 'react';
import { saveClient } from '@/app/actions';
import { Message, Submit } from './Submit';
import type { Client } from '@/lib/types';

export function ClientForm({ c }: { c: Partial<Client> }) {
  const [state, action] = useActionState(saveClient, undefined);
  const f = (k: keyof Client) => (c[k] as string | null | undefined) ?? '';
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-2 max-w-3xl">
      {c.id && <input type="hidden" name="id" value={c.id} />}
      <div className="md:col-span-2"><Message state={state} /></div>
      <div><label className="label" htmlFor="name">Contact name *</label><input id="name" name="name" className="input" defaultValue={f('name')} required /></div>
      <div><label className="label" htmlFor="company">Company / billing name</label><input id="company" name="company" className="input" defaultValue={f('company')} /></div>
      <div><label className="label" htmlFor="email">Invoice email *</label><input id="email" type="email" name="email" className="input" defaultValue={f('email')} required /></div>
      <div><label className="label" htmlFor="cc">Cc emails</label><input id="cc" name="cc_emails" className="input" defaultValue={f('cc_emails')} placeholder="accounts@client.com, owner@client.com" /></div>
      <div><label className="label" htmlFor="phone">Phone</label><input id="phone" name="phone" className="input" defaultValue={f('phone')} /></div>
      <div><label className="label" htmlFor="gstin">GSTIN</label><input id="gstin" name="gstin" className="input uppercase" defaultValue={f('gstin')} /></div>
      <div className="md:col-span-2"><label className="label" htmlFor="address">Billing address</label><textarea id="address" name="address" rows={3} className="input" defaultValue={f('address')} /></div>
      <div><label className="label" htmlFor="tax">GST on GST invoices</label>
        <select id="tax" name="tax_mode" className="input" defaultValue={c.tax_mode ?? 'cgst_sgst'}>
          <option value="cgst_sgst">CGST + SGST (same state)</option><option value="igst">IGST (other state)</option><option value="none">Zero-rated (export under LUT)</option>
        </select></div>
      <div><label className="label" htmlFor="kind">Usually billed with</label>
        <select id="kind" name="default_kind" className="input" defaultValue={c.default_kind ?? 'gst'}><option value="gst">GST invoice</option><option value="non_gst">Non-GST bill</option></select>
        <div className="hint">Pre-selected on new invoices for this client — you can still switch per invoice.</div></div>
      <div><label className="label" htmlFor="code">Client code (in invoice numbers)</label><input id="code" name="code" className="input uppercase" maxLength={8} defaultValue={f('code')} placeholder="Auto — e.g. SC for The Soya Chaap Co." />
        <div className="hint">Used as CREO-<b>{(c.code || 'SC')}</b>-002006. Leave blank to make it from the name.</div></div>
      <div><label className="label" htmlFor="next_number">This client’s next invoice count</label><input id="next_number" name="next_number" type="number" min={1} className="input" defaultValue={c.next_number ?? 1} />
        <div className="hint">2 → this client’s 2nd invoice prints as …-002…</div></div>
      <div className="md:col-span-2"><label className="label" htmlFor="notes">Internal notes</label><textarea id="notes" name="notes" rows={2} className="input" defaultValue={f('notes')} /></div>
      <div className="md:col-span-2 flex justify-end"><Submit>Save client</Submit></div>
    </form>
  );
}
