'use client';
import { useState } from 'react';
import { computeTotals, formatMoney } from '@/lib/money';
import type { Item, Line, TaxMode } from '@/lib/types';

export function LineItems({ initial, items, defaultTax, taxMode, discount, taxLabel }:
  { initial: Line[]; items: Item[]; defaultTax: string; taxMode: TaxMode; currency?: string; discount: string; taxLabel: string }) {
  const blank = (): Line => ({ description: '', quantity: '1', rate: '', tax_rate: defaultTax });
  const [lines, setLines] = useState<Line[]>(initial.length ? initial.map(l => ({ ...l, quantity: String(Number(l.quantity)), rate: String(l.rate), tax_rate: String(Number(l.tax_rate)) })) : [blank()]);
  const set = (i: number, k: keyof Line, v: string) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const pick = (i: number, id: string) => {
    const it = items.find(x => String(x.id) === id); if (!it) return;
    setLines(ls => ls.map((l, j) => (j === i ? { ...l, description: it.description ? `${it.name} — ${it.description}` : it.name, rate: String(Number(it.rate)), tax_rate: String(Number(it.tax_rate)) } : l)));
  };
  let t = null;
  try { t = computeTotals(lines.filter(l => l.description.trim()), discount || '0', taxMode); } catch { /* typing */ }
  const fm = (m: number) => formatMoney(m);
  return (
    <div>
      <input type="hidden" name="lines" value={JSON.stringify(lines.filter(l => l.description.trim()))} />
      <div className="overflow-x-auto">
        <table className="tbl li-tbl min-w-[720px]">
          <thead><tr><th style={{ width: '44%' }}>Item / description</th><th className="num">Qty</th><th className="num">Price (₹)</th>{taxMode !== 'none' && <th className="num">{taxLabel} %</th>}<th className="num">Amount</th><th /></tr></thead>
          <tbody>
            {lines.map((l, i) => {
              const amt = Math.round(Number(l.quantity || 0) * Math.round(Number(l.rate || 0) * 100));
              return (
                <tr key={i}>
                  <td>
                    {items.length > 0 && (
                      <select className="input mb-1.5 text-[13px]" value="" onChange={e => pick(i, e.target.value)} aria-label="Pick from price list">
                        <option value="">Pick from price list…</option>
                        {items.map(it => <option key={it.id} value={it.id}>{it.name} — {fm(Math.round(Number(it.rate) * 100))}{it.unit ? ` / ${it.unit}` : ''}</option>)}
                      </select>)}
                    <textarea className="input" rows={2} placeholder="What are you billing for?" value={l.description} onChange={e => set(i, 'description', e.target.value)} />
                  </td>
                  <td className="num" data-label="Qty"><input className="input text-right w-20" inputMode="decimal" value={l.quantity} onChange={e => set(i, 'quantity', e.target.value)} /></td>
                  <td className="num" data-label="Price (₹)"><input className="input text-right w-32" inputMode="decimal" placeholder="0.00" value={l.rate} onChange={e => set(i, 'rate', e.target.value)} /></td>
                  {taxMode !== 'none' && <td className="num" data-label={`${taxLabel} %`}><input className="input text-right w-20" inputMode="decimal" value={l.tax_rate} onChange={e => set(i, 'tax_rate', e.target.value)} /></td>}
                  <td className="num font-medium li-amt" data-label="Amount">{fm(amt)}</td>
                  <td className="li-del"><button type="button" className="btn btn-sm" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(ls => ls.filter((_, j) => j !== i))}>✕</button></td>
                </tr>);
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap justify-between items-start gap-4 mt-3">
        <button type="button" className="btn btn-sm" onClick={() => setLines(ls => [...ls, blank()])}>+ Add line</button>
        {t && (
          <dl className="text-sm grid grid-cols-[auto_auto] gap-x-8 gap-y-1 min-w-64 max-md:w-full max-md:grid-cols-[1fr_auto]">
            <dt className="text-muted">Subtotal</dt><dd className="text-right">{fm(t.subtotal)}</dd>
            {t.discount > 0 && <><dt className="text-muted">Discount</dt><dd className="text-right">− {fm(t.discount)}</dd></>}
            {taxMode === 'cgst_sgst' && <><dt className="text-muted">CGST</dt><dd className="text-right">{fm(t.cgst)}</dd><dt className="text-muted">SGST</dt><dd className="text-right">{fm(t.sgst)}</dd></>}
            {taxMode === 'igst' && <><dt className="text-muted">IGST</dt><dd className="text-right">{fm(t.igst)}</dd></>}
            <dt className="font-semibold pt-1 border-t border-line">Total</dt><dd className="text-right font-semibold pt-1 border-t border-line">{fm(t.total)}</dd>
          </dl>)}
      </div>
    </div>
  );
}
