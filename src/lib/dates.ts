export const TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';
/** Today's date (YYYY-MM-DD) in the business time zone. */
export function today(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function addDays(iso: string, n: number) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
export function daysInMonth(period: string) { const [y, m] = period.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
/** The date a schedule fires in a given month (day 31 → last day of short months). */
export function scheduledDate(period: string, day: number) { return `${period}-${String(Math.min(day, daysInMonth(period))).padStart(2, '0')}`; }
export function nextPeriod(period: string) { const [y, m] = period.split('-').map(Number); const d = new Date(Date.UTC(y, m, 1)); return d.toISOString().slice(0, 7); }
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fmtDate(iso: string | null | undefined) { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${d} ${M[Number(m) - 1]} ${y}`; }
export function fmtPeriod(p: string) { const [y, m] = p.split('-'); return `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(m) - 1]} ${y}`; }
