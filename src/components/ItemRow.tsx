'use client';
import { useActionState } from 'react';
import { saveItem, deleteItem } from '@/app/actions';
import { Submit } from './Submit';
import type { Item } from '@/lib/types';

export function ItemRow({ item, defaultTax }: { item?: Item; defaultTax: string }) {
  const [state, action] = useActionState(saveItem, undefined);
  return (
    <div className="grid grid-cols-6 gap-2 md:grid-cols-[1.3fr_1.6fr_110px_80px_100px_auto] items-start py-3 border-b border-line last:border-0">
      <form action={action} id={`item-${item?.id ?? 'new'}`} className="contents">
        {item && <input type="hidden" name="id" value={item.id} />}
        <label className="col-span-6 md:col-span-1"><span className="md:hidden text-[11px] text-muted block mb-1">Name</span><input name="name" className="input" placeholder="Name, e.g. Reel edit" defaultValue={item?.name} required aria-label="Name" /></label>
        <label className="col-span-6 md:col-span-1"><span className="md:hidden text-[11px] text-muted block mb-1">Description</span><input name="description" className="input" placeholder="Description (optional)" defaultValue={item?.description ?? ''} aria-label="Description" /></label>
        <label className="col-span-2 md:col-span-1"><span className="md:hidden text-[11px] text-muted block mb-1">Price (₹)</span><input name="rate" className="input text-right" inputMode="decimal" placeholder="Price" defaultValue={item ? String(Number(item.rate)) : ''} aria-label="Price" /></label>
        <label className="col-span-2 md:col-span-1"><span className="md:hidden text-[11px] text-muted block mb-1">Tax %</span><input name="tax_rate" className="input text-right" inputMode="decimal" placeholder="Tax %" defaultValue={item ? String(Number(item.tax_rate)) : defaultTax} aria-label="Tax %" /></label>
        <label className="col-span-2 md:col-span-1"><span className="md:hidden text-[11px] text-muted block mb-1">Unit</span><input name="unit" className="input" placeholder="Unit" defaultValue={item?.unit ?? ''} aria-label="Unit" /></label>
        <div className="flex gap-2 items-center col-span-3 md:col-span-1 md:pt-0">
          <Submit className="btn btn-sm">{item ? 'Save' : 'Add'}</Submit>
          {state?.error && <span className="text-xs text-red-700">{state.error}</span>}
          {state?.ok && <span className="text-xs text-green-700">Saved</span>}
        </div>
      </form>
      {item && <form action={deleteItem} className="col-span-3 md:col-span-1 md:col-start-6 max-md:justify-self-end"><input type="hidden" name="id" value={item.id} /><Submit className="btn btn-sm btn-danger" confirm={`Remove "${item.name}" from the price list? Existing invoices are not affected.`}>Remove</Submit></form>}
    </div>
  );
}
