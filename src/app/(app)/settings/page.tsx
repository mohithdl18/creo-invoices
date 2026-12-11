import type { Metadata } from 'next';
import QRCode from 'qrcode';
import { getSettings } from '@/lib/data';
import { formatNumber } from '@/lib/numbering';
import { today } from '@/lib/dates';
import { emailConfigured, emailFrom } from '@/lib/email';
import { darkLogo, dataUrl, whiteLogo } from '@/lib/brand';
import { defaultPrivacy, defaultTerms } from '@/lib/legal';
import { PageHead } from '@/components/PageHead';
import { SettingsForm } from '@/components/SettingsForm';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const s = await getSettings();
  const preview = formatNumber(s.number_format, { client: 'SC', clientCount: 2, count: s.seq_next, padding: s.number_padding, issueDate: today() });
  const qr = s.qr_data ? `data:${s.qr_mime};base64,${s.qr_data}` : s.upi_id ? await QRCode.toDataURL(`upi://pay?pa=${encodeURIComponent(s.upi_id)}&cu=INR`, { margin: 1, width: 240 }) : null;
  return (
    <>
      <PageHead title="Settings" sub="Everything printed on invoices and in emails can be changed here." />
      <div className="card mb-5 text-sm"><b>Email sending:</b> {emailConfigured() ? <span className="text-green-700">connected to Resend · sending as {emailFrom()}</span> : <span className="text-red-700">not set up — add RESEND_API_KEY and EMAIL_FROM to your environment variables (see RESEND_SETUP.md).</span>}</div>
      <SettingsForm s={s} preview={preview} whiteSrc={dataUrl(whiteLogo(s))} darkSrc={dataUrl(darkLogo(s))} qrSrc={qr}
        sigSrc={s.signature_data ? `data:${s.signature_mime};base64,${s.signature_data}` : null}
        termsText={s.terms_content?.trim() || defaultTerms(s)} privacyText={s.privacy_content?.trim() || defaultPrivacy(s)} />
    </>
  );
}
