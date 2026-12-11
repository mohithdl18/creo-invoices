import type { Line, TaxMode } from './types';

/** Convert a decimal amount (string or number) to integer paise/cents — all maths is done in integers. */
export function toMinor(v: string | number | null | undefined): number {
  const n = Number(String(v ?? '0').replace(/,/g, ''));
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${v}`);
  return Math.round(n * 100);
}
export const fromMinor = (m: number) => (m / 100).toFixed(2);

export interface Totals {
  lines: (Line & { amountMinor: number })[];
  subtotal: number; discount: number; tax: number; cgst: number; sgst: number; igst: number; total: number;
  taxByRate: { rate: number; taxable: number; tax: number }[];
}

/** Line amount = qty × rate. A flat invoice discount is shared across lines before tax. */
export function computeTotals(lines: Line[], discountIn: string | number, taxMode: TaxMode): Totals {
  const ls = lines.map(l => {
    const qty = Number(l.quantity || 0), rate = toMinor(l.rate);
    return { ...l, amountMinor: Math.round(qty * rate) };
  });
  const subtotal = ls.reduce((s, l) => s + l.amountMinor, 0);
  const discount = Math.min(Math.max(toMinor(discountIn), 0), subtotal);
  const byRate = new Map<number, { taxable: number; tax: number }>();
  let tax = 0;
  ls.forEach(l => {
    const share = subtotal ? Math.round((discount * l.amountMinor) / subtotal) : 0;
    const taxable = l.amountMinor - share;
    const rate = taxMode === 'none' ? 0 : Number(l.tax_rate || 0);
    const t = Math.round((taxable * rate) / 100);
    tax += t;
    const r = byRate.get(rate) ?? { taxable: 0, tax: 0 };
    r.taxable += taxable; r.tax += t; byRate.set(rate, r);
  });
  const cgst = taxMode === 'cgst_sgst' ? Math.round(tax / 2) : 0;
  const sgst = taxMode === 'cgst_sgst' ? tax - cgst : 0;
  const igst = taxMode === 'igst' ? tax : 0;
  return { lines: ls, subtotal, discount, tax, cgst, sgst, igst, total: subtotal - discount + tax,
    taxByRate: [...byRate.entries()].filter(([r]) => r > 0).map(([rate, v]) => ({ rate, ...v })) };
}

export function formatMoney(minor: number, currency = 'INR') {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency }).format(minor / 100);
  } catch { return `${currency} ${(minor / 100).toFixed(2)}`; }
}
/** PDF-safe money (standard PDF fonts have no ₹ glyph): "INR 1,23,456.00" */
export function formatMoneyPlain(minor: number, currency = 'INR') {
  const n = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100);
  return `${currency} ${n}`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n: number) => n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
const three = (n: number) => (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : '');
/** Indian-system amount in words for INR, international system otherwise. */
export function amountInWords(minor: number, currency = 'INR') {
  const whole = Math.floor(Math.abs(minor) / 100), frac = Math.abs(minor) % 100;
  let w = '';
  if (whole === 0) w = 'Zero';
  else if (currency === 'INR') {
    const cr = Math.floor(whole / 1e7), lk = Math.floor((whole % 1e7) / 1e5), th = Math.floor((whole % 1e5) / 1000), rest = whole % 1000;
    w = [cr && three(cr) + ' Crore', lk && two(lk) + ' Lakh', th && two(th) + ' Thousand', rest && three(rest)].filter(Boolean).join(' ');
  } else {
    const parts: string[] = []; let n = whole;
    for (const [v, s] of [[1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']] as [number, string][]) if (n >= v) { parts.push(three(Math.floor(n / v)) + ' ' + s); n %= v; }
    if (n) parts.push(three(n)); w = parts.join(' ');
  }
  const names: Record<string, [string, string]> = { INR: ['Rupees', 'Paise'], USD: ['US Dollars', 'Cents'], AED: ['Dirhams', 'Fils'], EUR: ['Euros', 'Cents'], GBP: ['Pounds', 'Pence'] };
  const [maj, min] = names[currency] ?? [currency, 'Cents'];
  return `${maj} ${w}${frac ? ` and ${two(frac)} ${min}` : ''} Only`;
}
