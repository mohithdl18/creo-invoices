import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getClients, getInvoice, getItems, getSettings } from '@/lib/data';
import { emailConfigured } from '@/lib/email';
import { InvoiceForm } from '@/components/InvoiceForm';
import { PageHead } from '@/components/PageHead';

export const metadata: Metadata = { title: 'Edit invoice' };

export default async function EditInvoice({ params }: { params: Promise<{ id: string }> }) {
  const inv = await getInvoice(Number((await params).id));
  if (!inv) notFound();
  const [s, clients, items] = await Promise.all([getSettings(), getClients(), getItems()]);
  return (
    <>
      <PageHead title={`Edit ${inv.number}`} sub={inv.status !== 'draft' ? 'This invoice was already sent — after editing, send it again so the client has the latest copy.' : undefined} />
      <InvoiceForm clients={clients} items={items} defaultTax={String(Number(s.default_tax_rate))} dueDays={s.default_due_days} taxLabel={s.tax_label} emailReady={emailConfigured()}
        inv={{ ...inv, discount: String(Number(inv.discount)) }} />
    </>
  );
}
