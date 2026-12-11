/* eslint-disable @next/next/no-img-element -- logos are inline data URLs */
'use client';
import { useActionState, useState } from 'react';
import { saveSettings } from '@/app/actions';
import { Message, Submit } from './Submit';
import type { Settings } from '@/lib/types';

const F = ({ label, name, v, hint, type = 'text', area }: { label: string; name: string; v: string | number | null; hint?: string; type?: string; area?: number }) => (
  <div className={area ? 'md:col-span-2' : ''}><label className="label" htmlFor={name}>{label}</label>
    {area ? <textarea id={name} name={name} rows={area} className="input" defaultValue={v ?? ''} /> : <input id={name} name={name} type={type} className="input" defaultValue={v ?? ''} />}
    {hint && <div className="hint">{hint}</div>}</div>);

export function SettingsForm({ s, preview }: { s: Settings; preview: string }) {
  const [state, action] = useActionState(saveSettings, undefined);
  const [logo, setLogo] = useState(s.logo_data ? `data:${s.logo_mime};base64,${s.logo_data}` : '');
  return (
    <form action={action} className="space-y-5">
      <Message state={state} />
      <section className="card grid gap-4 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Business details (printed on every invoice)</h2>
        <F label="Display name" name="business_name" v={s.business_name} /><F label="Legal name" name="legal_name" v={s.legal_name} />
        <F label="Address" name="address" v={s.address} area={3} />
        <F label="GSTIN" name="gstin" v={s.gstin} /><F label="PAN" name="pan" v={s.pan} />
        <F label="Email (clients reply here)" name="email" v={s.email} type="email" /><F label="Phone" name="phone" v={s.phone} />
        <F label="Website" name="website" v={s.website} />
        <div><label className="label" htmlFor="accent">Accent colour</label><input id="accent" name="accent_color" type="color" className="h-10 w-20 rounded-lg border border-line" defaultValue={s.accent_color} /></div>
      </section>
      <section className="card grid gap-4 md:grid-cols-[200px_1fr] items-center"><h2 className="font-semibold md:col-span-2">Logo</h2>
        <div className="h-24 rounded-xl border border-dashed border-neutral-300 flex items-center justify-center bg-neutral-50">{logo ? <img src={logo} alt="Logo preview" className="max-h-20 max-w-[180px] object-contain" /> : <span className="text-xs text-muted">No logo</span>}</div>
        <div className="space-y-2"><input type="file" name="logo" accept="image/png,image/jpeg" className="text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) setLogo(URL.createObjectURL(f)); }} />
          <div className="hint">PNG or JPG, under 1 MB. Shown at the top of every invoice.</div>
          {s.logo_data && <label className="flex gap-2 items-center text-sm"><input type="checkbox" name="remove_logo" /> Remove logo</label>}</div>
      </section>
      <section className="card grid gap-4 md:grid-cols-3"><h2 className="font-semibold md:col-span-3">Invoice numbering &amp; defaults</h2>
        <F label="Number prefix" name="invoice_prefix" v={s.invoice_prefix} hint="Tokens: {FY} → 26-27, {YYYY}, {YY}, {MM}" />
        <F label="Next number" name="next_number" v={s.next_number} type="number" hint={`Next invoice: ${preview}`} />
        <F label="Digits" name="number_padding" v={s.number_padding} type="number" hint="4 → 0001" />
        <F label="Default currency" name="currency" v={s.currency} /><F label="Tax name" name="tax_label" v={s.tax_label} hint="e.g. GST, VAT" />
        <F label="Default tax %" name="default_tax_rate" v={Number(s.default_tax_rate)} />
        <F label="Payment due after (days)" name="default_due_days" v={s.default_due_days} type="number" />
      </section>
      <section className="card grid gap-4 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Printed on invoices</h2>
        <F label="Payment details (bank / UPI)" name="payment_details" v={s.payment_details} area={5} />
        <F label="Default note" name="notes" v={s.notes} area={2} /><F label="Default terms" name="terms" v={s.terms} area={2} />
      </section>
      <section className="card grid gap-4 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Email to clients</h2>
        <F label="Subject" name="email_subject" v={s.email_subject} />
        <F label="Message" name="email_body" v={s.email_body} area={7} hint="Placeholders: {{client}} {{company}} {{number}} {{total}} {{due_date}} {{issue_date}} {{business}}" />
      </section>
      <div className="flex justify-end sticky bottom-4"><Submit>Save settings</Submit></div>
    </form>
  );
}
