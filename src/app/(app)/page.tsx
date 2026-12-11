import type { Metadata } from 'next';
import Link from 'next/link';
import { getInvoices, getRecurrings } from '@/lib/data';
import { formatMoney, toMinor } from '@/lib/money';
import { addDays, fmtDate, nextPeriod, today } from '@/lib/dates';
import { nextRunDate } from '@/lib/recurring';
import { Icon } from '@/components/Icon';
import { KindPill, StatusPill } from '@/components/StatusPill';

export const metadata: Metadata = { title: 'Dashboard' };

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const RANGES = [['month', 'Month'], ['quarter', 'Quarter'], ['fy', 'Financial year'], ['all', 'All time']] as const;
type Range = (typeof RANGES)[number][0];

const prevPeriod = (p: string) => { const [y, m] = p.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
const lastDay = (p: string) => addDays(nextPeriod(p) + '-01', -1);
/** Start/end (inclusive) of the chosen range, and of the same-length range before it. */
function bounds(r: Range, t: string) {
  const y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7));
  if (r === 'month') { const p = t.slice(0, 7), pp = prevPeriod(p); return { from: p + '-01', to: lastDay(p), pFrom: pp + '-01', pTo: lastDay(pp), label: `${MON[m - 1]} ${y}` }; }
  if (r === 'quarter') { // Indian FY quarters: Apr–Jun, Jul–Sep, Oct–Dec, Jan–Mar
    const qs = Math.floor(((m + 8) % 12) / 3) * 3; const startM = ((qs + 3) % 12) + 1; const sy = startM > m ? y - 1 : y;
    const from = `${sy}-${String(startM).padStart(2, '0')}-01`; let end = from.slice(0, 7); for (let i = 0; i < 2; i++) end = nextPeriod(end);
    let ps = from.slice(0, 7); for (let i = 0; i < 3; i++) ps = prevPeriod(ps);
    let pe = ps; for (let i = 0; i < 2; i++) pe = nextPeriod(pe);
    return { from, to: lastDay(end), pFrom: ps + '-01', pTo: lastDay(pe), label: `${MON[startM - 1]} – ${MON[Number(end.slice(5)) - 1]} ${end.slice(0, 4)}` };
  }
  if (r === 'fy') { const fy = m >= 4 ? y : y - 1; return { from: `${fy}-04-01`, to: `${fy + 1}-03-31`, pFrom: `${fy - 1}-04-01`, pTo: `${fy}-03-31`, label: `FY ${String(fy).slice(2)}-${String(fy + 1).slice(2)}` }; }
  return { from: '0000-01-01', to: '9999-12-31', pFrom: '', pTo: '', label: 'All time' };
}
function delta(cur: number, prev: number | null) {
  if (prev === null) return null;
  if (!prev) return cur ? { cls: 'chip-up', txt: 'new' } : { cls: 'chip-flat', txt: '0%' };
  const d = ((cur - prev) / prev) * 100;
  return { cls: d > 0.5 ? 'chip-up' : d < -0.5 ? 'chip-down' : 'chip-flat', txt: `${d > 0 ? '↗' : d < 0 ? '↘' : ''} ${Math.abs(d).toFixed(1)}%` };
}
const short = (minor: number) => { const v = minor / 100; return v >= 1e7 ? `₹${(v / 1e7).toFixed(1)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : v >= 1e3 ? `₹${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}K` : `₹${Math.round(v)}`; };
const initials = (n: string) => n.replace(/^the\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const AV = ['#d4f56b', '#121212', '#e8e2d4', '#cfe3ff', '#ffd9cc'];

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ range?: string; week?: string }> }) {
  const sp = await searchParams;
  const range: Range = (RANGES.map(r => r[0]) as string[]).includes(sp.range ?? '') ? (sp.range as Range) : 'month';
  const [invoices, recs] = await Promise.all([getInvoices(), getRecurrings()]);
  const t = today(), b = bounds(range, t);
  const live = invoices.filter(i => i.status !== 'void');
  const inR = (d: string | null, f: string, to: string) => !!d && d >= f && d <= to;
  const sum = (l: typeof live) => l.reduce((a, i) => a + toMinor(i.total), 0);

  const collected = live.filter(i => i.status === 'paid' && inR(i.paid_at, b.from, b.to));
  const billed = live.filter(i => inR(i.issue_date, b.from, b.to));
  const prevCollected = b.pFrom ? sum(live.filter(i => i.status === 'paid' && inR(i.paid_at, b.pFrom, b.pTo))) : null;
  const prevBilled = b.pFrom ? sum(live.filter(i => inR(i.issue_date, b.pFrom, b.pTo))) : null;
  const awaiting = live.filter(i => i.status === 'sent');
  const overdue = awaiting.filter(i => i.due_date < t);
  const drafts = live.filter(i => i.status === 'draft');
  const rate = sum(billed) ? Math.min(100, Math.round((sum(billed.filter(i => i.status === 'paid')) / sum(billed)) * 100)) : 0;

  // Chart: last 6 months (12 for FY / all time) — billed in light grey behind, collected in black, current month in lime.
  const n = range === 'fy' || range === 'all' ? 12 : 6;
  const months: string[] = []; let p = t.slice(0, 7); for (let i = 0; i < n; i++) { months.unshift(p); p = prevPeriod(p); }
  const series = months.map(mo => ({
    mo, billed: sum(live.filter(i => i.issue_date.startsWith(mo))), got: sum(live.filter(i => i.status === 'paid' && (i.paid_at ?? '').startsWith(mo))),
  }));
  const max = Math.max(1, ...series.map(s => Math.max(s.billed, s.got)));
  const step = (() => { const raw = max / 4; const mag = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw)!; })();
  const top = step * 4;

  // Week strip with auto-invoice runs and due dates.
  const weekOffset = Number(sp.week) || 0;
  const start = addDays(t, -3 + weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const runs = recs.filter(r => r.active).map(r => ({ r, d: nextRunDate(r, start) })).filter(x => x.d && x.d <= days[6]);
  const dues = awaiting.filter(i => i.due_date >= days[0] && i.due_date <= days[6]);
  const events = [...runs.map(x => ({ d: x.d!, kind: 'run' as const, title: x.r.name, sub: `Auto invoice · ${x.r.client_name}`, href: `/recurring/${x.r.id}` })),
    ...dues.map(i => ({ d: i.due_date, kind: 'due' as const, title: `${i.number} due`, sub: `${i.client_company || i.client_name} · ${formatMoney(toMinor(i.total))}`, href: `/invoices/${i.id}` }))].sort((a, b) => a.d.localeCompare(b.d));
  const calMonth = new Date(days[3] + 'T00:00:00Z');

  // Client activity heatmap: top clients by billing over the chart months.
  const six = months.slice(-6);
  const byClient = new Map<string, { name: string; cells: number[]; total: number }>();
  for (const i of live) {
    const k = six.indexOf(i.issue_date.slice(0, 7)); if (k < 0) continue;
    const name = i.client_company || i.client_name; const e = byClient.get(name) ?? { name, cells: Array(6).fill(0), total: 0 };
    e.cells[k] += toMinor(i.total); e.total += toMinor(i.total); byClient.set(name, e);
  }
  const heat = [...byClient.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  const hmax = Math.max(1, ...heat.flatMap(h => h.cells));
  const shade = (v: number) => !v ? '#f1f1ee' : ['#eefbcf', '#e1f7a2', '#d4f56b', '#b9e43c'][Math.min(3, Math.floor((v / hmax) * 4 - 1e-9))];

  const kpis = [
    { label: 'Collected', value: formatMoney(sum(collected)), d: delta(sum(collected), prevCollected), sub: `${collected.length} received`, href: '/board', dark: true },
    { label: 'Billed', value: formatMoney(sum(billed)), d: delta(sum(billed), prevBilled), sub: `${billed.length} invoices`, href: '/invoices' },
    { label: 'Awaiting payment', value: formatMoney(sum(awaiting)), d: null, sub: `${awaiting.length} sent · ${drafts.length} not sent yet`, href: '/board' },
    { label: 'Overdue', value: formatMoney(sum(overdue)), d: null, sub: overdue.length ? `${overdue.length} past due date` : 'Nothing overdue', href: '/board', warn: overdue.length > 0 },
  ];
  const q = (o: Record<string, string | number>) => '/?' + new URLSearchParams(Object.entries({ range, ...o }).map(([k, v]) => [k, String(v)])).toString();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5 pt-1">
        <div>
          <h1 className="text-[34px] font-medium tracking-[-0.02em] leading-tight">Dashboard</h1>
          <div className="text-sm text-muted mt-1">{fmtDate(t)} · here’s how money is moving</div>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>a]:flex-1">
          <form action="/invoices" className="relative hidden lg:block"><Icon name="search" size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input name="q" placeholder="Search invoices…" className="input !rounded-full !pl-10 !py-2.5 w-60 !border-transparent shadow-[0_1px_0_#0000000d]" /></form>
          <Link href="/invoices/new?type=non_gst" className="btn">New bill</Link>
          <Link href="/invoices/new?type=gst" className="btn btn-primary"><Icon name="plus" size={16} /> New invoice</Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between md:justify-end gap-2 mb-5">
        <div className="seg">{RANGES.map(([k, l]) => <Link key={k} href={q({ range: k })} className={range === k ? 'on' : ''}>{k === 'fy' ? <><span className="md:hidden">FY</span><span className="max-md:hidden">{l}</span></> : l}</Link>)}</div>
        <div className="max-md:hidden"><div className="seg !px-4 !py-2 items-center text-[13px] gap-2"><Icon name="calendar" size={16} /> {b.label}</div></div>
      </div>

      <div className="grid gap-3 md:gap-4 grid-cols-2 xl:grid-cols-4 mb-4">
        {kpis.map(k => (
          <Link key={k.label} href={k.href} className={`card ${k.dark ? 'card-dark max-sm:col-span-2' : ''} ${k.warn !== undefined ? 'max-sm:col-span-2' : ''} group block min-w-0`}>
            <div className="relative flex items-start justify-between">
              <span className={`text-[13px] sm:text-[14px] leading-tight ${k.dark ? 'text-neutral-300' : 'text-neutral-500'}`}>{k.label}</span>
              <span className="icon-btn !w-8 !h-8 max-sm:!w-7 max-sm:!h-7"><Icon name="arrow" size={15} /></span>
            </div>
            <div className={`relative font-semibold tracking-tight mt-3 truncate ${k.dark ? 'text-[28px]' : 'text-[18px] sm:text-[28px]'} ${k.warn ? 'text-red-600' : ''}`}>{k.value}</div>
            <div className="relative flex items-center gap-2 mt-2 text-[12px] min-w-0 max-sm:flex-wrap max-sm:gap-1">
              {k.d && <span className={`chip whitespace-nowrap ${k.d.cls}`}>{k.d.txt}</span>}
              <span className={`truncate ${k.dark ? 'text-neutral-400' : 'text-muted'}`}>{k.d ? 'vs last period · ' : ''}{k.sub}</span>
            </div>
          </Link>))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr] mb-4">
        <section className="card">
          <div className="flex flex-wrap gap-y-2 items-center justify-between mb-1">
            <div><h2 className="text-[18px] font-medium">Collections</h2><div className="text-xs text-muted mt-0.5">Received vs billed, last {n} months</div></div>
            <div className="flex items-center gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-ink" /> Received</span>
              <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-[#e4e4e0]" /> Billed</span>
              <Link href="/board" className="icon-btn" aria-label="Open status board"><Icon name="arrow" size={16} /></Link>
            </div>
          </div>
          <div className="flex gap-2 md:gap-3 mt-6">
            <div className="flex flex-col justify-between text-[11px] text-muted h-[180px] md:h-[220px] -mt-1.5 pb-0 w-9 md:w-11 shrink-0 text-right">
              {[4, 3, 2, 1, 0].map(k => <span key={k}>{short(step * k)}</span>)}
            </div>
            <div className="flex-1 relative">
              <div className="absolute inset-0 h-[180px] md:h-[220px] flex flex-col justify-between pointer-events-none">{[0, 1, 2, 3, 4].map(k => <div key={k} className="border-t border-dashed border-[#ececea]" />)}</div>
              <div className="bars relative">
                {series.map(s => {
                  const hot = s.mo === t.slice(0, 7);
                  return (
                    <div key={s.mo} className="barwrap" title={`${MON[Number(s.mo.slice(5)) - 1]} ${s.mo.slice(0, 4)} — received ${formatMoney(s.got)}, billed ${formatMoney(s.billed)}`}>
                      <div className="bar ghost" style={{ height: `${(s.billed / top) * 100}%` }} />
                      <div className={`bar w-full ${hot ? 'hot' : ''}`} style={{ height: `${Math.max(s.got ? 3 : 0, (s.got / top) * 100)}%` }} />
                      {(hot || s.got > 0) && <span className={`bubble ${hot ? '' : 'tip'}`} style={{ bottom: `calc(${(Math.max(s.got, hot ? s.billed : 0) / top) * 100}% + 8px)` }}>{short(s.got)}</span>}
                    </div>);
                })}
              </div>
              <div className="grid grid-flow-col auto-cols-fr gap-[8px] md:gap-[14px] mt-3">
                {series.map(s => <div key={s.mo} className={`text-center text-[12px] ${s.mo === t.slice(0, 7) ? 'font-semibold text-ink' : 'text-muted'}`}>{MON[Number(s.mo.slice(5)) - 1]}</div>)}
              </div>
            </div>
          </div>
        </section>

        <section className="card flex flex-col">
          <div className="flex items-center justify-between">
            <Link href={q({ week: weekOffset - 1 })} className="icon-btn !bg-transparent hover:!bg-[#f1f1ee] !rotate-0" aria-label="Previous week"><Icon name="left" size={16} /></Link>
            <div className="text-[16px] font-medium">{calMonth.toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' })} {calMonth.getUTCFullYear()}</div>
            <Link href={q({ week: weekOffset + 1 })} className="icon-btn !bg-transparent hover:!bg-[#f1f1ee] !rotate-0" aria-label="Next week"><Icon name="right" size={16} /></Link>
          </div>
          <div className="grid grid-cols-7 gap-1 mt-5">
            {days.map(d => {
              const on = d === t, ev = events.filter(e => e.d === d);
              return (
                <div key={d} className={`flex flex-col items-center gap-2 md:gap-2.5 py-3 rounded-full transition-colors ${on ? 'bg-ink text-white shadow-[0_8px_20px_-8px_#0008]' : ''}`}>
                  <span className={`text-[12px] ${on ? 'text-neutral-300' : 'text-muted'}`}>{DOW[new Date(d + 'T00:00:00Z').getUTCDay()]}</span>
                  <span className="text-[15px] font-semibold">{Number(d.slice(8))}</span>
                  <span className="flex gap-0.5 h-1.5">{ev.slice(0, 3).map((e, k) => <i key={k} className={`w-1.5 h-1.5 rounded-full ${e.kind === 'run' ? 'bg-lime-deep' : on ? 'bg-white' : 'bg-ink'}`} />)}</span>
                </div>);
            })}
          </div>
          <div className="mt-4 space-y-2 flex-1">
            {!events.length ? <p className="text-sm text-muted text-center py-4">Nothing scheduled or due this week.</p> : events.slice(0, 3).map((e, k) => (
              <Link key={k} href={e.href} className="flex items-center gap-3 p-2.5 rounded-2xl hover:bg-[#f6f6f4] transition-colors">
                <span className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center text-[10px] leading-tight ${e.kind === 'run' ? 'bg-lime text-ink' : 'bg-ink text-white'}`}><b className="text-[13px]">{Number(e.d.slice(8))}</b>{MON[Number(e.d.slice(5, 7)) - 1]}</span>
                <span className="min-w-0"><span className="block text-[13.5px] font-medium truncate">{e.title}</span><span className="block text-xs text-muted truncate">{e.sub}</span></span>
              </Link>))}
          </div>
          <div className="mt-3 rounded-[20px] border border-line p-4 flex items-center justify-between">
            <div><div className="text-[15px] font-medium">Collection rate</div><div className="text-xs text-muted mt-0.5">Of {b.label.toLowerCase() === 'all time' ? 'everything' : b.label} billing, already received</div></div>
            <div className="relative w-[64px] h-[64px]">
              <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#efefec" strokeWidth="4" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#121212" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(rate / 100) * 97.4} 97.4`} /></svg>
              <span className="absolute inset-0 flex items-center justify-center text-[13px] font-semibold">{rate}%</span>
            </div>
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <section className="card overflow-x-auto max-md:overflow-visible">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[18px] font-medium">Recent invoices</h2>
            <Link href="/invoices" className="icon-btn" aria-label="All invoices"><Icon name="arrow" size={16} /></Link>
          </div>
          {!invoices.length ? <p className="text-sm text-muted py-10 text-center">No invoices yet. <Link className="underline" href="/invoices/new">Create your first one</Link>.</p> : (
            <table className="tbl rtbl min-w-[620px]">
              <thead><tr><th>Client</th><th>Number</th><th>Type</th><th className="num">Amount</th><th>Status</th></tr></thead>
              <tbody>{invoices.slice(0, 6).map(i => {
                const name = i.client_company || i.client_name; const bg = AV[(name.charCodeAt(0) + name.length) % AV.length];
                return (
                  <tr key={i.id}>
                    <td className="max-md:order-1"><Link href={`/invoices/${i.id}`} className="flex items-center gap-3"><span className="avatar" style={{ background: bg, color: bg === '#121212' ? '#d4f56b' : '#121212' }}>{initials(name)}</span>
                      <span><span className="block font-medium whitespace-nowrap">{name}</span><span className="block text-xs text-muted">{fmtDate(i.issue_date)}</span></span></Link></td>
                    <td className="whitespace-nowrap text-[13px] text-neutral-600 max-md:order-3 max-md:pl-[46px]">{i.number}</td><td className="m-hide"><KindPill kind={i.kind} /></td>
                    <td className="num r font-semibold max-md:order-2">{formatMoney(toMinor(i.total))}</td><td className="r max-md:order-4"><StatusPill inv={i} /></td>
                  </tr>);
              })}</tbody>
            </table>)}
        </section>

        <section className="card">
          <div className="flex items-center justify-between mb-1">
            <div><h2 className="text-[18px] font-medium">Client activity</h2><div className="text-xs text-muted mt-0.5">Billing by client, last 6 months</div></div>
            <Link href="/clients" className="icon-btn" aria-label="Clients"><Icon name="arrow" size={16} /></Link>
          </div>
          {!heat.length ? <p className="text-sm text-muted py-10 text-center">Bill a few clients and their activity shows up here.</p> : (
            <div className="mt-5 space-y-2">
              {heat.map(h => (
                <div key={h.name} className="grid grid-cols-[minmax(0,1fr)_repeat(6,24px)] sm:grid-cols-[minmax(0,1fr)_repeat(6,28px)] gap-1.5 items-center">
                  <span className="text-[12.5px] truncate pr-2" title={`${h.name} — ${formatMoney(h.total)}`}>{h.name}</span>
                  {h.cells.map((v, k) => <span key={k} className="h-7 rounded-[9px]" style={{ background: shade(v) }} title={`${h.name} · ${MON[Number(six[k].slice(5)) - 1]}: ${formatMoney(v)}`} />)}
                </div>))}
              <div className="grid grid-cols-[minmax(0,1fr)_repeat(6,24px)] sm:grid-cols-[minmax(0,1fr)_repeat(6,28px)] gap-1.5 pt-1">
                <span />{six.map(mo => <span key={mo} className="text-[10.5px] text-muted text-center">{MON[Number(mo.slice(5)) - 1]}</span>)}
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-2 text-[11px] text-muted">Less {['#f1f1ee', '#eefbcf', '#e1f7a2', '#d4f56b', '#b9e43c'].map(c => <i key={c} className="w-3.5 h-3.5 rounded-[4px]" style={{ background: c }} />)} More</div>
            </div>)}
        </section>
      </div>
    </>
  );
}
