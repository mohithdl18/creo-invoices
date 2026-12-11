'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { moveInvoice } from '@/app/actions';
import { formatMoney, toMinor } from '@/lib/money';
import { fmtDate } from '@/lib/dates';

export type Card = { id: number; number: string; kind: string; status: 'draft' | 'sent' | 'paid'; client: string; total: string; currency: string;
  issue_date: string; due_date: string; paid_at: string | null; sent_at: string | null; payment_ref: string | null; email_status: string | null };
type Col = 'draft' | 'sent' | 'paid';
const COLS: { key: Col; title: string; hint: string }[] = [
  { key: 'draft', title: 'Generated', hint: 'Not sent to the client yet' },
  { key: 'sent', title: 'Sent', hint: 'Waiting for payment' },
  { key: 'paid', title: 'Received', hint: 'Money collected' },
];

function sumBy(cards: Card[]) {
  const m: Record<string, number> = {};
  for (const c of cards) m[c.currency] = (m[c.currency] ?? 0) + toMinor(c.total);
  return Object.entries(m).map(([cur, v]) => formatMoney(v, cur)).join(' · ') || formatMoney(0);
}

export function Board({ initial, today, monthLabel }: { initial: Card[]; today: string; monthLabel: string }) {
  const [cards, setCards] = useState(initial);
  const [over, setOver] = useState<Col | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [ask, setAsk] = useState<{ id: number; from: Col; date: string; ref: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const router = useRouter();
  // Sync with fresh server data after router.refresh() (React's recommended pattern instead of an effect)
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) { setSeen(initial); setCards(initial); }

  function commit(id: number, to: Col, date?: string, ref?: string) {
    const prev = cards;
    setCards(cs => cs.map(c => (c.id === id ? { ...c, status: to, paid_at: to === 'paid' ? (date ?? today) : null, payment_ref: to === 'paid' ? (ref || null) : null } : c)));
    start(async () => {
      const r = await moveInvoice(id, to, date, ref);
      if (r?.error) { setCards(prev); setError(r.error); } else { setError(null); router.refresh(); }
    });
  }
  function move(id: number, to: Col) {
    const c = cards.find(x => x.id === id);
    if (!c || c.status === to) return;
    if (to === 'paid') setAsk({ id, from: c.status, date: today, ref: '' }); // confirm received date first
    else commit(id, to);
  }

  return (
    <>
      {error && <div className="alert alert-err mb-4">{error}</div>}
      <div className="board">
        {COLS.map(col => {
          const list = cards.filter(c => c.status === col.key);
          return (
            <section key={col.key} className={`col ${over === col.key ? 'over' : ''}`} aria-label={col.title}
              onDragOver={e => { e.preventDefault(); setOver(col.key); }} onDragLeave={() => setOver(o => (o === col.key ? null : o))}
              onDrop={e => { e.preventDefault(); setOver(null); const id = Number(e.dataTransfer.getData('text/plain')); if (id) move(id, col.key); }}>
              <header className="px-1 pb-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold">{col.title} <span className="text-muted font-normal">· {list.length}</span></h2>
                  {col.key === 'draft' && <Link href="/invoices/new" className="btn btn-sm">+ New</Link>}
                </div>
                <div className="text-xs text-muted">{col.key === 'paid' ? `Received in ${monthLabel}` : col.hint}</div>
                <div className={`mt-1 font-semibold ${col.key === 'paid' ? 'text-green-800' : ''}`}>{sumBy(list)}</div>
              </header>
              <div className="space-y-2.5">
                {list.length === 0 && <div className="text-xs text-muted text-center py-8 border border-dashed border-neutral-300 rounded-xl">{col.key === 'paid' ? 'Drag an invoice here when the money arrives' : 'Nothing here'}</div>}
                {list.map(c => {
                  const overdue = c.status === 'sent' && c.due_date < today;
                  return (
                    <article key={c.id} draggable className={`kcard ${dragId === c.id ? 'dragging' : ''}`}
                      onDragStart={e => { e.dataTransfer.setData('text/plain', String(c.id)); e.dataTransfer.effectAllowed = 'move'; setDragId(c.id); }}
                      onDragEnd={() => setDragId(null)}>
                      <div className="flex justify-between gap-2 items-start">
                        <Link href={`/invoices/${c.id}`} className="font-medium text-sm hover:underline">{c.number}</Link>
                        <span className={`pill ${c.kind === 'non_gst' ? 'pill-ng' : 'pill-gst'}`}>{c.kind === 'non_gst' ? 'Non-GST' : 'GST'}</span>
                      </div>
                      <div className="text-sm mt-1 truncate">{c.client}</div>
                      <div className="flex justify-between items-end mt-2">
                        <div className="text-[11.5px] text-muted leading-tight">
                          {c.status === 'paid' ? <>Received {fmtDate(c.paid_at)}{c.payment_ref && <div className="font-mono text-[10.5px] truncate max-w-40" title={c.payment_ref}>Ref {c.payment_ref}</div>}</> : <span className={overdue ? 'text-red-700 font-medium' : ''}>{overdue ? 'Overdue · ' : 'Due '}{fmtDate(c.due_date)}</span>}
                          {c.status === 'draft' && <div>Not sent yet</div>}
                          {c.status === 'sent' && c.email_status && (
                            <div className={['bounced', 'complained', 'failed', 'canceled'].includes(c.email_status) ? 'text-red-700 font-medium' : c.email_status === 'delivered' || c.email_status === 'opened' || c.email_status === 'clicked' ? 'text-green-800' : ''}>
                              {{ delivered: '✓ Email delivered', opened: '✓ Email opened', clicked: '✓ Email opened', bounced: '✕ Email bounced', complained: '✕ Marked as spam', failed: '✕ Email failed', canceled: '✕ Email canceled', delivery_delayed: 'Email delayed' }[c.email_status] ?? 'Email sent'}
                            </div>)}
                        </div>
                        <div className="font-semibold text-sm">{formatMoney(toMinor(c.total), c.currency)}</div>
                      </div>
                      <div className="flex gap-1.5 mt-2.5 flex-wrap">
                        {c.status !== 'draft' && <button type="button" className="btn btn-sm" onClick={() => move(c.id, c.status === 'paid' ? 'sent' : 'draft')}>← {c.status === 'paid' ? 'Sent' : 'Generated'}</button>}
                        {c.status === 'draft' && <button type="button" className="btn btn-sm" onClick={() => move(c.id, 'sent')}>Sent →</button>}
                        {c.status !== 'paid' && <button type="button" className="btn btn-sm btn-primary" onClick={() => move(c.id, 'paid')}>Received ✓</button>}
                      </div>
                    </article>);
                })}
              </div>
            </section>);
        })}
      </div>
      {ask && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50" role="dialog" aria-modal="true" onClick={() => setAsk(null)}>
          <div className="card w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <h2 className="font-semibold">Mark as received</h2>
            <p className="text-sm text-muted mt-1">{cards.find(c => c.id === ask.id)?.number} · {(() => { const c = cards.find(x => x.id === ask.id); return c ? formatMoney(toMinor(c.total), c.currency) : ''; })()}</p>
            <label className="label mt-4" htmlFor="recv">Date the money was received</label>
            <input id="recv" type="date" className="input" value={ask.date} max={today} onChange={e => setAsk({ ...ask, date: e.target.value })} />
            <label className="label mt-3" htmlFor="ref">UTR / reference number <span className="text-muted font-normal">(optional)</span></label>
            <input id="ref" className="input" value={ask.ref} maxLength={120} placeholder="e.g. HDFCN52026121012345" onChange={e => setAsk({ ...ask, ref: e.target.value })} />
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" className="btn" onClick={() => setAsk(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={() => { commit(ask.id, 'paid', ask.date || today, ask.ref.trim()); setAsk(null); }}>Confirm received</button>
            </div>
          </div>
        </div>)}
    </>
  );
}
