// Invoice numbers: CREO-{CLIENT}-{CN}{N}  →  CREO-SC-002006
//   {CLIENT} client code · {CN} this client's invoice count · {N} invoice count for the whole business.
//   Also available: {FY} (26-27), {YYYY}, {YY}, {MM}.
const SKIP = new Set(['the', 'and', 'of', 'pvt', 'private', 'ltd', 'limited', 'llp', 'inc', 'co', 'company', 'by', 'a', 'an', 'llc', 'opc']);

/** "The Soya Chaap Co." → SC · "Haddocks" → HA · "Miraya by Prateek Farms" → MPF */
export function clientCode(name: string) {
  const words = name.replace(/&/g, ' ').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const main = words.filter(w => !SKIP.has(w.toLowerCase()));
  const use = main.length ? main : words;
  if (!use.length) return 'CL';
  if (use.length === 1) return use[0].slice(0, 2).toUpperCase();
  return use.map(w => w[0]).join('').slice(0, 4).toUpperCase();
}
export const cleanCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

function fy(iso: string) { const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `${String(s).slice(2)}-${String(s + 1).slice(2)}`; }

export function formatNumber(format: string, o: { client: string; clientCount: number; count: number; padding: number; issueDate: string }) {
  const pad = (n: number) => String(n).padStart(o.padding, '0');
  return format
    .replace(/\{CLIENT\}/g, o.client).replace(/\{CN\}/g, pad(o.clientCount)).replace(/\{N\}/g, pad(o.count))
    .replace(/\{YYYY\}/g, o.issueDate.slice(0, 4)).replace(/\{YY\}/g, o.issueDate.slice(2, 4)).replace(/\{MM\}/g, o.issueDate.slice(5, 7)).replace(/\{FY\}/g, fy(o.issueDate));
}
