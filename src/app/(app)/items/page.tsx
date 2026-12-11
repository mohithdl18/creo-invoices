import type { Metadata } from 'next';
import { getItems, getSettings } from '@/lib/data';
import { PageHead } from '@/components/PageHead';
import { ItemRow } from '@/components/ItemRow';

export const metadata: Metadata = { title: 'Price list' };

export default async function Items() {
  const [items, s] = await Promise.all([getItems(true), getSettings()]);
  const dt = String(Number(s.default_tax_rate));
  return (
    <>
      <PageHead title="Price list" sub="Your services and prices. Pick them on any invoice — every price can still be changed per invoice, and editing here never changes past invoices." />
      <div className="card">
        <div className="hidden md:grid md:grid-cols-[1.3fr_1.6fr_110px_80px_100px_auto] gap-2 text-[11px] uppercase tracking-wider text-muted pb-2 border-b border-line">
          <span>Name</span><span>Description</span><span className="text-right">Price</span><span className="text-right">Tax %</span><span>Unit</span><span />
        </div>
        {items.map(i => <ItemRow key={i.id} item={i} defaultTax={dt} />)}
        <div className="pt-2"><div className="text-xs font-medium text-muted mt-2">Add a new item</div><ItemRow key={`new-${items.length}`} defaultTax={dt} /></div>
      </div>
    </>
  );
}
