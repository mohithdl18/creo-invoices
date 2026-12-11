import { getClients, getItems, getSettings } from '@/lib/data';
import { addDays, today } from '@/lib/dates';
import { emailConfigured } from '@/lib/email';
import { InvoiceForm } from '@/components/InvoiceForm';
import { PageHead } from '@/components/PageHead';

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const [s, clients, items] = await Promise.all([getSettings(), getClients(), getItems()]);
  const c = clients.find(x => String(x.id) === client);
  const t = today();
  return (
    <>
      <PageHead title="New invoice" sub="The invoice number is assigned when you save." />
      <InvoiceForm clients={clients} items={items} defaultTax={String(Number(s.default_tax_rate))} dueDays={s.default_due_days} taxLabel={s.tax_label} emailReady={emailConfigured()}
        inv={{ client_id: c?.id ?? null, issue_date: t, due_date: addDays(t, s.default_due_days), currency: c?.currency ?? s.currency, tax_mode: c?.tax_mode ?? 'cgst_sgst',
          discount: '0', notes: s.notes, terms: s.terms, lines: [] }} />
    </>
  );
}
