import { getSettings } from '@/lib/data';
import { formatNumber } from '@/lib/invoices';
import { today } from '@/lib/dates';
import { emailConfigured } from '@/lib/email';
import { PageHead } from '@/components/PageHead';
import { SettingsForm } from '@/components/SettingsForm';

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <>
      <PageHead title="Settings" sub="Everything printed on invoices and in emails can be changed here." />
      <div className="card mb-5 text-sm"><b>Email sending:</b> {emailConfigured() ? <span className="text-green-700">connected via {process.env.SMTP_HOST} as {process.env.EMAIL_FROM || process.env.SMTP_USER}</span> : <span className="text-red-700">not set up — add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and EMAIL_FROM to your environment variables.</span>}</div>
      <SettingsForm s={s} preview={formatNumber(s.invoice_prefix, s.next_number, s.number_padding, today())} />
    </>
  );
}
