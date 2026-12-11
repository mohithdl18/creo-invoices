import type { Metadata } from 'next';
import { getClients, getItems, getSettings } from '@/lib/data';
import { addDays, today } from '@/lib/dates';
import { emailConfigured } from '@/lib/email';
import { InvoiceForm } from '@/components/InvoiceForm';
import { PageHead } from '@/components/PageHead';

export const metadata: Metadata = { title: 'New invoice' };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ client?: string; type?: string }> }) {
  const { client, type } = await searchParams;
  const [s, clients, items] = await Promise.all([getSettings(), getClients(), getItems()]);
  const c = clients.find(x => String(x.id) === client);
  const t = today();
  const kind = type === 'non_gst' ? 'non_gst' : type === 'gst' ? 'gst' : (c?.default_kind ?? 'gst');
  return (
    <>
      <PageHead title={kind === 'non_gst' ? 'New Non-GST bill' : 'New GST invoice'} sub="The number is assigned from the matching series when you save." />
      <InvoiceForm clients={clients} items={items} defaultTax={String(Number(s.default_tax_rate))} dueDays={s.default_due_days} taxLabel={s.tax_label} emailReady={emailConfigured()} kindFromLink={type === 'gst' || type === 'non_gst'} numbering={{ format: s.number_format, next: s.seq_next, padding: s.number_padding }}
        inv={{ kind, client_id: c?.id ?? null, issue_date: t, due_date: addDays(t, s.default_due_days), currency: 'INR', tax_mode: kind === 'non_gst' ? 'none' : (c?.tax_mode ?? 'cgst_sgst'),
          discount: '0', notes: s.notes, terms: s.terms, lines: [] }} />
    </>
  );
}
