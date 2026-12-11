import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getClient } from '@/lib/data';
import { deleteClient } from '@/app/actions';
import { ClientForm } from '@/components/ClientForm';
import { PageHead } from '@/components/PageHead';
import { Submit } from '@/components/Submit';

export const metadata: Metadata = { title: 'Client' };

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params; const { error } = await searchParams;
  if (id === 'new') return (<><PageHead title="Add client" /><ClientForm c={{}} /></>);
  const c = await getClient(Number(id));
  if (!c) notFound();
  return (
    <>
      <PageHead title={c.company || c.name}>
        <a href={`/invoices/new?client=${c.id}`} className="btn btn-primary">New invoice</a>
        <form action={deleteClient}><input type="hidden" name="id" value={c.id} /><Submit className="btn btn-danger" confirm="Delete this client?">Delete</Submit></form>
      </PageHead>
      {error && <div className="alert alert-err mb-4">{error}</div>}
      <ClientForm c={c} />
    </>
  );
}
