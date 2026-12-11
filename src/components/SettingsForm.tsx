/* eslint-disable @next/next/no-img-element -- logos are inline data URLs */
'use client';
import { useActionState, useState } from 'react';
import { saveSettings } from '@/app/actions';
import { Message, Submit } from './Submit';
import { SealPreview } from './SealPreview';
import type { Settings } from '@/lib/types';

const F = ({ label, name, v, hint, type = 'text', area }: { label: string; name: string; v: string | number | null; hint?: string; type?: string; area?: number }) => (
  <div className={area ? 'md:col-span-2' : ''}><label className="label" htmlFor={name}>{label}</label>
    {area ? <textarea id={name} name={name} rows={area} className="input" defaultValue={v ?? ''} /> : <input id={name} name={name} type={type} className="input" defaultValue={v ?? ''} />}
    {hint && <div className="hint">{hint}</div>}</div>);

export function SettingsForm({ s, preview, whiteSrc, darkSrc, qrSrc, sigSrc, termsText, privacyText }: { s: Settings; preview: string; whiteSrc: string; darkSrc: string; qrSrc: string | null; sigSrc: string | null; termsText: string; privacyText: string }) {
  const [state, action] = useActionState(saveSettings, undefined);
  const [white, setWhite] = useState(whiteSrc);
  const [dark, setDark] = useState(darkSrc);
  const [qr, setQr] = useState(qrSrc);
  const [sig, setSig] = useState(sigSrc);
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
      <section className="card grid gap-5 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Logos</h2>
        <div className="space-y-2">
          <div className="label">White logo — printed in the black header of every PDF, and in the sidebar</div>
          <div className="h-28 rounded-xl flex items-center justify-center bg-black p-4">{white ? <img src={white} alt="White logo preview" className="max-h-20 max-w-[85%] object-contain" /> : null}</div>
          <input type="file" name="logo_white" accept="image/png,image/jpeg" className="text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) setWhite(URL.createObjectURL(f)); }} />
          {s.logo_white_data && <label className="flex gap-2 items-center text-sm"><input type="checkbox" name="reset_logo_white" /> Go back to the built-in CREO logo</label>}
        </div>
        <div className="space-y-2">
          <div className="label">Dark logo — for light backgrounds (sign-in page)</div>
          <div className="h-28 rounded-xl flex items-center justify-center bg-white border border-line p-4">{dark ? <img src={dark} alt="Dark logo preview" className="max-h-20 max-w-[85%] object-contain" /> : null}</div>
          <input type="file" name="logo" accept="image/png,image/jpeg" className="text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) setDark(URL.createObjectURL(f)); }} />
          {s.logo_data && <label className="flex gap-2 items-center text-sm"><input type="checkbox" name="reset_logo" /> Go back to the built-in CREO logo</label>}
        </div>
        <p className="hint md:col-span-2">PNG with a transparent background works best, under 1 MB each. The CREO CREATORS logos are built in, so you only need to upload if they change.</p>
      </section>
      <section className="card grid gap-4 md:grid-cols-3"><h2 className="font-semibold md:col-span-3">Invoice numbering &amp; defaults</h2>
        <F label="Number format" name="number_format" v={s.number_format} hint="{CLIENT} client code · {CN} client’s invoice count · {N} total invoice count. Also {FY} {YYYY} {MM}" />
        <F label="Next total invoice count" name="seq_next" v={s.seq_next} type="number" hint={`Example: ${preview}`} />
        <F label="Digits per count" name="number_padding" v={s.number_padding} type="number" hint="3 → 002 and 006 → CREO-SC-002006" />
        <F label="Tax name" name="tax_label" v={s.tax_label} hint="e.g. GST" />
        <F label="Default tax %" name="default_tax_rate" v={Number(s.default_tax_rate)} />
        <F label="Payment due after (days)" name="default_due_days" v={s.default_due_days} type="number" />
        <p className="hint md:col-span-3">GST invoices and Non-GST bills share the same counts. Each client’s code and count can be changed on the client’s page.</p>
      </section>
      <section className="card grid gap-4 md:grid-cols-3"><h2 className="font-semibold md:col-span-3">Payment details <span className="text-muted font-normal text-sm">— printed in a box with a QR code</span></h2>
        <F label="Bank name" name="bank_name" v={s.bank_name} /><F label="Branch (optional)" name="branch" v={s.branch} /><F label="Account name" name="account_name" v={s.account_name} />
        <F label="Account number" name="account_number" v={s.account_number} /><F label="IFSC" name="ifsc" v={s.ifsc} />
        <F label="UPI ID" name="upi_id" v={s.upi_id} hint="The QR is made from this, with the invoice amount filled in" />
        <div className="md:col-span-3 flex flex-wrap items-center gap-4">
          {qr && <img src={qr} alt="QR preview" className="h-20 w-20 rounded-lg border border-line bg-white p-1" />}
          <div><label className="label">Or upload your own QR image (optional)</label>
            <input type="file" name="qr" accept="image/png,image/jpeg" className="text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) setQr(URL.createObjectURL(f)); }} />
            <div className="hint">Use this if your bank gave you a merchant QR. It replaces the automatic UPI QR (which includes the amount).</div>
            {s.qr_data && <label className="flex gap-2 items-center text-sm mt-1"><input type="checkbox" name="reset_qr" /> Remove the uploaded QR and use the automatic UPI QR</label>}</div>
        </div>
      </section>
      <section className="card grid gap-5 md:grid-cols-[1fr_220px]"><h2 className="font-semibold md:col-span-2">Thank you, seal &amp; signature</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <F label="Thank-you line" name="thank_you_text" v={s.thank_you_text} hint="Printed large on every invoice. Clear it to hide." />
          <F label="Line under it" name="thank_you_sub" v={s.thank_you_sub} />
          <F label="Seal — text around the top" name="seal_top_text" v={s.seal_top_text} />
          <F label="Seal — text around the bottom" name="seal_bottom_text" v={s.seal_bottom_text} />
          <div><label className="label" htmlFor="seal_color">Seal ink colour</label><input id="seal_color" name="seal_color" type="color" className="h-10 w-20 rounded-lg border border-line" defaultValue={s.seal_color || '#1f3c88'} /></div>
          <F label="Signatory name" name="signatory_name" v={s.signatory_name} hint="Written as the signature until you upload one" />
          <div className="md:col-span-2"><label className="label">Signature image (PNG with transparent background)</label>
            <input type="file" name="signature" accept="image/png,image/jpeg" className="text-sm" onChange={e => { const f = e.target.files?.[0]; if (f) setSig(URL.createObjectURL(f)); }} />
            {s.signature_data && <label className="flex gap-2 items-center text-sm mt-1"><input type="checkbox" name="reset_signature" /> Remove uploaded signature</label>}</div>
          <div className="md:col-span-2"><label className="label">Your own seal image instead (optional)</label>
            <input type="file" name="seal" accept="image/png,image/jpeg" className="text-sm" />
            <div className="hint">Leave empty to use the round seal drawn from the text above.</div>
            {s.seal_data && <label className="flex gap-2 items-center text-sm mt-1"><input type="checkbox" name="reset_seal" /> Remove uploaded seal</label>}</div>
        </div>
        <div className="rounded-2xl bg-canvas flex flex-col items-center justify-center p-4 gap-2">
          <div className="text-[11px] text-muted">Preview</div>
          <SealPreview top={s.seal_top_text || s.legal_name} bottom={s.seal_bottom_text || ''} color={s.seal_color || '#1f3c88'} sig={sig} name={s.signatory_name || s.business_name} />
          <div className="text-xs font-medium">Authorised Signatory</div>
        </div>
      </section>
      <section className="card grid gap-4 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Default note</h2>
        <F label="Note pre-filled on new invoices (optional)" name="notes" v={s.notes} area={2} hint="Leave empty — the Note section only prints when an invoice has one." />
      </section>
      <section className="card grid gap-4 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Legal pages <span className="text-muted font-normal text-sm">— <a className="underline" href="/terms" target="_blank">/terms</a> and <a className="underline" href="/privacy" target="_blank">/privacy</a>, linked in every PDF footer</span></h2>
        <F label="Terms & Conditions" name="terms_content" v={termsText} area={14} hint="## Heading · - bullet · blank line = new paragraph" />
        <F label="Privacy Policy" name="privacy_content" v={privacyText} area={14} />
        <F label="Use a different Terms link instead (optional)" name="terms_url" v={s.terms_url} hint="Leave blank to link the page above" />
        <F label="Use a different Privacy link instead (optional)" name="privacy_url" v={s.privacy_url} />
      </section>
      <section className="card grid gap-4 md:grid-cols-2"><h2 className="font-semibold md:col-span-2">Email to clients</h2>
        <F label="Subject" name="email_subject" v={s.email_subject} />
        <F label="Always BCC a copy to (optional)" name="bcc_email" v={s.bcc_email} hint="e.g. accounts@creocreators.in — so every sent invoice is also in your own inbox. Counts as one extra email on Resend." />
        <F label="Message" name="email_body" v={s.email_body} area={7} hint="Placeholders: {{doc}} (invoice / bill) {{client}} {{company}} {{number}} {{total}} {{due_date}} {{issue_date}} {{business}}" />
      </section>
      <div className="flex justify-end sticky bottom-4"><Submit>Save settings</Submit></div>
    </form>
  );
}
