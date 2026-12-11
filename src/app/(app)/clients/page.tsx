import type { Metadata } from 'next';
import Link from 'next/link';
import { getClients, getInvoices } from '@/lib/data';
import { formatMoney, toMinor } from '@/lib/money';
import { PageHead } from '@/components/PageHead';

export const metadata: Metadata = { title: 'Clients' };

export default async function Clients() {
  const [clients, invoices] = await Promise.all([getClients(), getInvoices('sent')]);
  const due = (id: number) => { const m: Record<string, number> = {}; invoices.filter(i => i.client_id === id).forEach(i => { m[i.currency] = (m[i.currency] ?? 0) + toMinor(i.total); }); return Object.entries(m).map(([c, v]) => formatMoney(v, c)).join(' · ') || '—'; };
  return (
    <>
      <PageHead title="Clients" sub="Who you bill, and where their invoices are emailed"><Link href="/clients/new" className="btn btn-primary">Add client</Link></PageHead>
      <div className="card p-2 overflow-x-auto">
        {!clients.length ? <p className="text-sm text-muted py-10 text-center">No clients yet. <Link className="underline" href="/clients/new">Add your first client</Link>.</p> : (
          <table className="tbl rtbl min-w-[640px]"><thead><tr><th>Client</th><th>Email</th><th>Tax</th><th className="num">Unpaid</th><th /></tr></thead>
            <tbody>{clients.map(c => (
              <tr key={c.id}><td className="max-md:order-1"><Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.company || c.name}</Link>{c.company && <div className="text-xs text-muted">{c.name}</div>}</td>
                <td className="text-sm full max-md:order-3 max-md:text-muted truncate">{c.email}</td><td className="text-sm m-hide">{{ cgst_sgst: 'CGST+SGST', igst: 'IGST', none: 'No tax' }[c.tax_mode]}</td>
                <td className="num r max-md:order-2" data-label="Unpaid">{due(c.id)}</td><td className="num full max-md:order-4"><Link href={`/invoices/new?client=${c.id}`} className="btn btn-sm">New invoice</Link></td></tr>))}</tbody></table>)}
      </div>
    </>
  );
}
