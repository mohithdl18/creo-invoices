import 'server-only';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { amountInWords, computeTotals, formatMoneyPlain } from './money';
import { fmtDate } from './dates';
import type { Client, Invoice, Line, Settings } from './types';

const W = 595.28, H = 841.89, M = 44;
const INK = rgb(0.11, 0.11, 0.11), MUTED = rgb(0.45, 0.45, 0.45), RULE = rgb(0.87, 0.87, 0.87), BAND = rgb(0.96, 0.96, 0.95);
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
/** Standard PDF fonts only cover Latin-1; replace anything else so a PDF never fails to render. */
const clean = (s: string | null | undefined) => String(s ?? '').replace(/₹/g, 'INR ').replace(/\t/g, ' ')
  .split('').map(c => (c.charCodeAt(0) <= 0xff || WINANSI_EXTRA.includes(c) ? c : '?')).join('').replace(/\r/g, '');
function hex(c: string) { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); const n = m ? parseInt(m[1], 16) : 0x1d1d1d; return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = [];
  for (const para of clean(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(t, size) <= width) { line = t; continue; }
      if (line) out.push(line);
      line = word;
      while (font.widthOfTextAtSize(line, size) > width) { let i = line.length; while (i > 1 && font.widthOfTextAtSize(line.slice(0, i), size) > width) i--; out.push(line.slice(0, i)); line = line.slice(i); }
    }
    out.push(line);
  }
  return out;
}

export async function renderInvoicePdf(inv: Invoice & { lines: Line[] }, client: Client, s: Settings): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${inv.number}`); doc.setAuthor(s.legal_name); doc.setProducer('CREO Invoices');
  const R = await doc.embedFont(StandardFonts.Helvetica), B = await doc.embedFont(StandardFonts.HelveticaBold);
  const accent = hex(s.accent_color);
  let page: PDFPage = doc.addPage([W, H]);
  const text = (t: string, x: number, y: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; right?: boolean } = {}) => {
    const size = o.size ?? 9, font = o.font ?? R, c = clean(t);
    page.drawText(c, { x: o.right ? x - font.widthOfTextAtSize(c, size) : x, y, size, font, color: o.color ?? INK });
  };
  const money = (m: number) => formatMoneyPlain(m, inv.currency);
  const t = computeTotals(inv.lines, inv.discount, inv.tax_mode);

  // Header band + logo / name
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: accent });
  const top = H - 40;
  if (s.logo_data) {
    try {
      const bytes = Buffer.from(s.logo_data, 'base64');
      const img = s.logo_mime === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const sc = Math.min(170 / img.width, 60 / img.height, 1);
      page.drawImage(img, { x: M, y: top - img.height * sc + 8, width: img.width * sc, height: img.height * sc });
    } catch { text(s.business_name, M, top - 14, { size: 20, font: B }); }
  } else text(s.business_name, M, top - 14, { size: 20, font: B });
  const title = inv.tax_mode === 'none' ? 'INVOICE' : 'TAX INVOICE';
  text(title, W - M, top - 10, { size: 18, font: B, right: true, color: accent });
  const meta: [string, string][] = [['Invoice no.', inv.number], ['Invoice date', fmtDate(inv.issue_date)], ['Due date', fmtDate(inv.due_date)]];
  let y = top - 30;
  for (const [k, v] of meta) { text(k, W - M - 200, y, { color: MUTED }); text(v, W - M, y, { font: B, right: true }); y -= 13; }
  if (inv.status === 'paid') { text('PAID', W - M, y - 4, { size: 12, font: B, right: true, color: rgb(0.12, 0.48, 0.3) }); y -= 14; }
  if (inv.status === 'void') { text('VOID', W - M, y - 4, { size: 12, font: B, right: true, color: rgb(0.7, 0.15, 0.12) }); y -= 14; }

  // From / Bill to
  y = Math.min(y, top - 74) - 12;
  page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 0.6, color: RULE });
  const block = (label: string, lines: (string | null | undefined)[], x: number, yy: number) => {
    text(label.toUpperCase(), x, yy, { size: 7.5, font: B, color: MUTED }); yy -= 14;
    lines.filter(Boolean).forEach((l, i) => wrap(l!, i ? R : B, i ? 9 : 10.5, 230).forEach(w => { text(w, x, yy, { size: i ? 9 : 10.5, font: i ? R : B }); yy -= i ? 12 : 14; }));
    return yy;
  };
  const y1 = block('From', [s.legal_name, s.address, s.gstin ? `GSTIN: ${s.gstin}` : null, s.pan ? `PAN: ${s.pan}` : null, [s.email, s.phone].filter(Boolean).join('  |  ')], M, y - 6);
  const y2 = block('Bill to', [client.company || client.name, client.company ? client.name : null, client.address, client.gstin ? `GSTIN: ${client.gstin}` : null, client.email], W / 2 + 10, y - 6);
  y = Math.min(y1, y2) - 10;

  // Items table
  const cols = [{ k: '#', x: M + 6, w: 18 }, { k: 'Description', x: M + 26, w: 230 }, { k: 'Qty', x: M + 300, w: 40, r: true }, { k: 'Rate', x: M + 375, w: 75, r: true },
    ...(inv.tax_mode === 'none' ? [] : [{ k: `${s.tax_label} %`, x: M + 420, w: 40, r: true }]), { k: 'Amount', x: W - M - 6, w: 80, r: true }];
  const head = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: accent });
    cols.forEach(c => text(c.k, c.r ? c.x : c.x, y, { size: 8, font: B, color: rgb(1, 1, 1), right: !!c.r }));
    y -= 22;
  };
  head();
  t.lines.forEach((l, i) => {
    const d = wrap(l.description, R, 9, 250);
    const h = d.length * 11 + 8;
    if (y - h < 150) { page = doc.addPage([W, H]); y = H - M; head(); }
    if (i % 2) page.drawRectangle({ x: M, y: y - h + 10, width: W - 2 * M, height: h, color: BAND });
    text(String(i + 1), cols[0].x, y);
    d.forEach((ln, k) => text(ln, cols[1].x, y - k * 11));
    text(String(Number(l.quantity)), cols[2].x, y, { right: true });
    text(money(Math.round(Number(l.rate) * 100)).replace(`${inv.currency} `, ''), cols[3].x, y, { right: true });
    if (inv.tax_mode !== 'none') text(`${Number(l.tax_rate)}%`, cols[4].x, y, { right: true });
    text(money(l.amountMinor).replace(`${inv.currency} `, ''), cols[cols.length - 1].x, y, { right: true });
    y -= h;
  });
  page.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 0.6, color: RULE });

  // Totals
  y -= 8;
  const totals: [string, string, boolean?][] = [['Subtotal', money(t.subtotal)]];
  if (t.discount) totals.push(['Discount', '- ' + money(t.discount)]);
  if (inv.tax_mode === 'cgst_sgst') { totals.push([`CGST`, money(t.cgst)], [`SGST`, money(t.sgst)]); }
  if (inv.tax_mode === 'igst') totals.push([`IGST`, money(t.igst)]);
  totals.push(['Total', money(t.total), true]);
  const ty0 = y;
  for (const [k, v, strong] of totals) {
    if (strong) { page.drawRectangle({ x: W - M - 210, y: y - 7, width: 210, height: 22, color: BAND }); }
    text(k, W - M - 200, y, { font: strong ? B : R, size: strong ? 11 : 9 });
    text(v, W - M - 8, y, { font: strong ? B : R, size: strong ? 11 : 9, right: true });
    y -= strong ? 24 : 15;
  }
  let ly = ty0;
  text('AMOUNT IN WORDS', M, ly, { size: 7.5, font: B, color: MUTED }); ly -= 12;
  wrap(amountInWords(t.total, inv.currency), R, 9, 270).forEach(w => { text(w, M, ly); ly -= 11; });
  if (inv.tax_mode !== 'none' && t.taxByRate.length) {
    ly -= 6; text('TAX SUMMARY', M, ly, { size: 7.5, font: B, color: MUTED }); ly -= 12;
    for (const r of t.taxByRate) {
      const parts = inv.tax_mode === 'cgst_sgst' ? `CGST ${r.rate / 2}% + SGST ${r.rate / 2}%` : `IGST ${r.rate}%`;
      text(`${parts} on ${money(r.taxable)} = ${money(r.tax)}`, M, ly, { size: 8.5 }); ly -= 11;
    }
  }
  y = Math.min(y, ly) - 14;

  // Payment details, notes, terms
  const section = (label: string, body: string | null | undefined) => {
    if (!body?.trim()) return;
    const lines = wrap(body, R, 9, W - 2 * M);
    if (y - lines.length * 12 - 20 < 50) { page = doc.addPage([W, H]); y = H - M; }
    text(label.toUpperCase(), M, y, { size: 7.5, font: B, color: MUTED }); y -= 13;
    lines.forEach(l => { text(l, M, y); y -= 12; }); y -= 8;
  };
  section('Payment details', s.payment_details);
  section('Notes', inv.notes);
  section('Terms', inv.terms);

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const f = clean(`${s.legal_name}${s.website ? '  |  ' + s.website : ''}  |  Page ${i + 1} of ${pages.length}`);
    p.drawText(f, { x: (W - R.widthOfTextAtSize(f, 7.5)) / 2, y: 24, size: 7.5, font: R, color: MUTED });
  });
  return doc.save();
}
