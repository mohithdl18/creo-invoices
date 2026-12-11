import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, PDFName, PDFString, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { amountInWords, computeTotals, formatAmount, formatMoney } from './money';
import { fmtDate } from './dates';
import type { Client, Invoice, Line, Settings } from './types';
import { whiteLogo } from './brand';
import { privacyLink, termsLink } from './legal';
import QRCode from 'qrcode';

const W = 595.28, H = 841.89, M = 44;
// Black brand bands: top 15% and bottom 5% of the page.
const HB = Math.round(H * 0.15), FB = Math.round(H * 0.05);
const BLACK = rgb(0, 0, 0), WHITE = rgb(1, 1, 1), ON_BLACK_MUTED = rgb(0.66, 0.66, 0.66);
const INK = rgb(0.11, 0.11, 0.11), MUTED = rgb(0.45, 0.45, 0.45), RULE = rgb(0.87, 0.87, 0.87), BAND = rgb(0.96, 0.96, 0.95);
// Poppins (SIL Open Font License) is embedded so the ₹ symbol prints correctly.
const FONT_DIR = path.join(process.cwd(), 'src', 'fonts');
let fontCache: { regular: Buffer; bold: Buffer; script: Buffer } | null = null;
function fontBytes() {
  fontCache ??= { regular: fs.readFileSync(path.join(FONT_DIR, 'Poppins-Regular.ttf')), bold: fs.readFileSync(path.join(FONT_DIR, 'Poppins-SemiBold.ttf')), script: fs.readFileSync(path.join(FONT_DIR, 'GreatVibes-Regular.ttf')) };
  return fontCache;
}
const clean = (s: string | null | undefined) => String(s ?? '').replace(/\t/g, ' ').replace(/\r/g, '');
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
  doc.registerFontkit(fontkit);
  const fb = fontBytes();
  const R = await doc.embedFont(fb.regular, { subset: true }), B = await doc.embedFont(fb.bold, { subset: true }), SCRIPT = await doc.embedFont(fb.script, { subset: true });
  const accent = hex(s.accent_color);
  const text = (t: string, x: number, y: number, o: { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; right?: boolean; center?: boolean } = {}) => {
    const size = o.size ?? 9, font = o.font ?? R, c = clean(t), w = font.widthOfTextAtSize(c, size);
    page.drawText(c, { x: o.right ? x - w : o.center ? x - w / 2 : x, y, size, font, color: o.color ?? INK });
  };
  const money = (m: number) => formatMoney(m);
  const t = computeTotals(inv.lines, inv.discount, inv.tax_mode);
  const ng = inv.kind === 'non_gst';
  const title = ng ? 'BILL' : inv.tax_mode === 'none' ? 'INVOICE' : 'TAX INVOICE';
  const subtitle = ng ? 'Non-GST Bill' : inv.tax_mode === 'none' ? 'Zero-rated / no GST charged' : null;

  let logo: PDFImage | null = null;
  try { const l = whiteLogo(s); logo = l.mime === 'image/png' ? await doc.embedPng(l.bytes) : await doc.embedJpg(l.bytes); } catch { logo = null; }

  /** Black header band (top 15%) with the white logo, document title, number and dates. Drawn on every page. */
  const newPage = () => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - HB, width: W, height: HB, color: BLACK });
    if (logo) {
      const sc = Math.min(200 / logo.width, 64 / logo.height);
      const lw = logo.width * sc, lh = logo.height * sc;
      page.drawImage(logo, { x: M, y: H - HB / 2 - lh / 2, width: lw, height: lh });
    } else text(s.business_name, M, H - HB / 2 - 7, { size: 20, font: B, color: WHITE });
    let hy = H - 42;
    text(title, W - M, hy, { size: 19, font: B, right: true, color: WHITE });
    hy -= 15;
    if (subtitle) { text(subtitle, W - M, hy, { size: 8.5, right: true, color: ON_BLACK_MUTED }); hy -= 14; } else hy -= 3;
    const meta: [string, string][] = [[ng ? 'Bill no.' : 'Invoice no.', inv.number], [ng ? 'Bill date' : 'Invoice date', fmtDate(inv.issue_date)], ['Due date', fmtDate(inv.due_date)]];
    for (const [k, v] of meta) { text(k, W - M - 190, hy, { size: 8.5, color: ON_BLACK_MUTED }); text(v, W - M, hy, { size: 8.5, font: B, right: true, color: WHITE }); hy -= 12.5; }
    return H - HB - 26;
  };
  let page: PDFPage = undefined as unknown as PDFPage;
  let y = newPage();
  if (inv.status === 'void') { text('VOID', W - M, y, { size: 14, font: B, right: true, color: rgb(0.7, 0.15, 0.12) }); y -= 8; }

  // From / Bill to
  const block = (label: string, lines: (string | null | undefined)[], x: number, yy: number) => {
    text(label.toUpperCase(), x, yy, { size: 7.5, font: B, color: MUTED }); yy -= 14;
    lines.filter(Boolean).forEach((l, i) => wrap(l!, i ? R : B, i ? 9 : 10.5, 230).forEach(w => { text(w, x, yy, { size: i ? 9 : 10.5, font: i ? R : B }); yy -= i ? 12 : 14; }));
    return yy;
  };
  const y1 = block('From', [s.legal_name, s.address, s.gstin && !ng ? `GSTIN: ${s.gstin}` : null, s.pan ? `PAN: ${s.pan}` : null, [s.email, s.phone].filter(Boolean).join('  |  ')], M, y - 6);
  const y2 = block('Bill to', [client.company || client.name, client.company ? client.name : null, client.address, client.gstin && !ng ? `GSTIN: ${client.gstin}` : null, client.email], W / 2 + 10, y - 6);
  y = Math.min(y1, y2) - 30; // breathing room between the details and the items table

  // Items table
  const cols = [{ k: '#', x: M + 6, w: 18 }, { k: 'Description', x: M + 26, w: 230 }, { k: 'Qty', x: M + 300, w: 40, r: true }, { k: 'Rate (₹)', x: M + 375, w: 75, r: true },
    ...(inv.tax_mode === 'none' ? [] : [{ k: `${s.tax_label} %`, x: M + 420, w: 40, r: true }]), { k: 'Amount (₹)', x: W - M - 6, w: 80, r: true }];
  const head = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 20, color: accent });
    cols.forEach(c => text(c.k, c.r ? c.x : c.x, y, { size: 8, font: B, color: rgb(1, 1, 1), right: !!c.r }));
    y -= 22;
  };
  head();
  t.lines.forEach((l, i) => {
    const d = wrap(l.description, R, 9, 250);
    const h = d.length * 11 + 8;
    if (y - h < FB + 120) { y = newPage(); head(); }
    if (i % 2) page.drawRectangle({ x: M, y: y - h + 10, width: W - 2 * M, height: h, color: BAND });
    text(String(i + 1), cols[0].x, y);
    d.forEach((ln, k) => text(ln, cols[1].x, y - k * 11));
    text(String(Number(l.quantity)), cols[2].x, y, { right: true });
    text(formatAmount(Math.round(Number(l.rate) * 100)), cols[3].x, y, { right: true });
    if (inv.tax_mode !== 'none') text(`${Number(l.tax_rate)}%`, cols[4].x, y, { right: true });
    text(formatAmount(l.amountMinor), cols[cols.length - 1].x, y, { right: true });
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
    if (strong) y -= 5;
    if (strong) { page.drawRectangle({ x: W - M - 210, y: y - 7, width: 210, height: 22, color: BAND }); }
    text(k, W - M - 200, y, { font: strong ? B : R, size: strong ? 11 : 9 });
    text(v, W - M - 8, y, { font: strong ? B : R, size: strong ? 11 : 9, right: true });
    y -= strong ? 24 : 15;
  }
  if (inv.status === 'paid') {
    text(`PAID${inv.paid_at ? ' · received ' + fmtDate(inv.paid_at) : ''}${inv.payment_ref ? ' · Ref ' + inv.payment_ref : ''}`, W - M - 8, y + 4, { size: 8.5, font: B, right: true, color: rgb(0.12, 0.48, 0.3) });
    y -= 14;
  }
  let ly = ty0;
  text('AMOUNT IN WORDS', M, ly, { size: 7.5, font: B, color: MUTED }); ly -= 12;
  wrap(amountInWords(t.total, 'INR'), R, 9, 270).forEach(w => { text(w, M, ly); ly -= 11; });
  if (inv.tax_mode !== 'none' && t.taxByRate.length) {
    ly -= 6; text('TAX SUMMARY', M, ly, { size: 7.5, font: B, color: MUTED }); ly -= 12;
    for (const r of t.taxByRate) {
      const parts = inv.tax_mode === 'cgst_sgst' ? `CGST ${r.rate / 2}% + SGST ${r.rate / 2}%` : `IGST ${r.rate}%`;
      text(`${parts} on ${money(r.taxable)} = ${money(r.tax)}`, M, ly, { size: 8.5 }); ly -= 11;
    }
  }
  y = Math.min(y, ly) - 14;

  // ---- Payment details + QR, in one boxed row ----
  const pay: [string, string][] = ([
    ['Bank', [s.bank_name, s.branch].filter(Boolean).join(', ')], ['Account name', s.account_name], ['Account no.', s.account_number],
    ['IFSC', s.ifsc], ['UPI ID', s.upi_id],
  ] as [string, string | null][]).filter((r): r is [string, string] => !!r[1]?.trim());
  let qrImg: PDFImage | null = null;
  if (s.qr_data) { try { const bytes = Buffer.from(s.qr_data, 'base64'); qrImg = s.qr_mime === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes); } catch { qrImg = null; } }
  const upi = !qrImg && s.upi_id ? upiLink(s.upi_id, s.account_name || s.legal_name, inv.status === 'paid' ? 0 : t.total, inv.number) : null;
  const hasQr = !!(qrImg || upi);
  if (pay.length || hasQr) {
    const QR = 66, PAD = 14, CAP = 16;
    const qrW = hasQr ? QR + 34 : 0;
    const avail = W - 2 * M - 2 * PAD - qrW - 8;
    // Fields sit in a tidy grid (3 per row) to the left; the QR sits on the same line at the right.
    const nat = pay.map(([k, v]) => Math.max(B.widthOfTextAtSize(clean(v), 9), R.widthOfTextAtSize(k.toUpperCase(), 6.5)));
    const GAP = 22;
    // One line if everything fits; otherwise a neat grid of up to 3 columns sized to their content (long values wrap).
    let perRow = pay.length || 1, colWs: number[] = [];
    for (; perRow >= 1; perRow--) {
      colWs = Array.from({ length: perRow }, (_, c) => Math.max(0, ...nat.filter((_, i) => i % perRow === c)));
      if (perRow <= 3 || colWs.reduce((a, b) => a + b, 0) + GAP * (perRow - 1) <= avail) break;
    }
    const totalW = colWs.reduce((a, b) => a + b, 0) + GAP * (perRow - 1);
    if (totalW > avail) { const k = (avail - GAP * (perRow - 1)) / (totalW - GAP * (perRow - 1)); colWs = colWs.map(w => w * k); }
    const colX = colWs.map((_, c) => colWs.slice(0, c).reduce((a, b) => a + b, 0) + GAP * c);
    const cells = pay.map(([k, v], i) => ({ k, v: wrap(v, B, 9, colWs[i % perRow] + 2).slice(0, 2), c: i % perRow }));
    const rows: (typeof cells)[] = [];
    for (let i = 0; i < cells.length; i += perRow) rows.push(cells.slice(i, i + perRow));
    const rowH = rows.map(r => 14 + Math.max(...r.map(c => c.v.length)) * 11 + 8);
    const fieldsH = 24 + rowH.reduce((a, h) => a + h, 0) + PAD - 8;
    const boxH = Math.max(hasQr ? QR + CAP + 2 * PAD : 0, fieldsH);
    y -= 6;
    if (y - boxH < FB + 30) y = newPage();
    const top = y, bx = M, bw = W - 2 * M;
    roundRect(page, bx, top - boxH, bw, boxH, 10, { fill: rgb(0.975, 0.975, 0.97), stroke: RULE });
    page.drawRectangle({ x: bx, y: top - boxH + 12, width: 3, height: boxH - 24, color: accent });
    text('PAYMENT DETAILS', bx + PAD + 2, top - PAD - 6, { size: 7.5, font: B, color: MUTED });
    let ry = top - PAD - 30;
    rows.forEach((row, ri) => {
      row.forEach((c, k) => {
        const x = bx + PAD + 2 + colX[c.c];
        if (k) page.drawLine({ start: { x: x - GAP / 2, y: ry - (c.v.length - 1) * 11 - 4 }, end: { x: x - GAP / 2, y: ry + 16 }, thickness: 0.5, color: RULE });
        text(c.k.toUpperCase(), x, ry + 8, { size: 6.5, color: MUTED });
        c.v.forEach((l, li) => text(l, x, ry - 4 - li * 11, { size: 9, font: B }));
      });
      ry -= rowH[ri];
    });
    if (hasQr) {
      const qx = bx + bw - PAD - QR - 8, qy = top - PAD - QR;
      page.drawLine({ start: { x: qx - 18, y: top - PAD }, end: { x: qx - 18, y: top - boxH + PAD }, thickness: 0.5, color: RULE, dashArray: [2, 2] });
      page.drawRectangle({ x: qx - 3, y: qy - 3, width: QR + 6, height: QR + 6, color: WHITE });
      if (qrImg) page.drawImage(qrImg, { x: qx, y: qy, width: QR, height: QR });
      else drawQr(page, upi!, qx, qy, QR);
      text(inv.status === 'paid' ? 'Scan to pay · UPI' : `Scan to pay ${money(t.total)}`, qx + QR / 2, qy - 13, { size: 6.8, font: B, center: true });
    }
    y = top - boxH - 18;
  }

  // ---- Note (only when there is one) ----
  if (inv.notes?.trim()) {
    const lines = wrap(inv.notes, R, 9, W - 2 * M - 20);
    if (y - lines.length * 12 - 24 < FB + 30) y = newPage();
    text('NOTE', M, y, { size: 7.5, font: B, color: MUTED }); y -= 13;
    lines.forEach(l => { text(l, M, y); y -= 12; }); y -= 6;
  }

  // ---- Thank you + round seal with signature (sits just above the footer) ----
  const SEAL_R = 46, blockH = SEAL_R * 2 + 46;
  if (y - blockH < FB + 14) y = newPage();
  const by = Math.min(y - 8, FB + 20 + blockH) - blockH; // bottom of the block
  const ty = by + blockH - 50;
  if (s.thank_you_text?.trim()) {
    text(s.thank_you_text, M, ty, { size: 30, font: SCRIPT, color: INK });
    if (s.thank_you_sub?.trim()) wrap(s.thank_you_sub, R, 8.5, 280).forEach((l, i) => text(l, M + 2, ty - 18 - i * 11, { size: 8.5, color: MUTED }));
  }
  const cx = W - M - 70, cy = by + 26 + SEAL_R;
  text(`For ${s.legal_name}`, cx, cy + SEAL_R + 10, { size: 7.5, font: B, color: MUTED, center: true });
  let sealImg: PDFImage | null = null;
  if (s.seal_data) { try { const bytes = Buffer.from(s.seal_data, 'base64'); sealImg = s.seal_mime === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes); } catch { sealImg = null; } }
  if (sealImg) { const sc = (SEAL_R * 2) / Math.max(sealImg.width, sealImg.height); page.drawImage(sealImg, { x: cx - sealImg.width * sc / 2, y: cy - sealImg.height * sc / 2, width: sealImg.width * sc, height: sealImg.height * sc, opacity: 0.92 }); }
  else drawSeal(page, cx, cy, SEAL_R, hex(s.seal_color || '#1f3c88'), B, clean(s.seal_top_text || s.legal_name).toUpperCase(), clean(s.seal_bottom_text || '').toUpperCase());
  // Signature inside the seal: uploaded image, or the signatory's name in a handwriting font.
  let sig: PDFImage | null = null;
  if (s.signature_data) { try { const bytes = Buffer.from(s.signature_data, 'base64'); sig = s.signature_mime === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes); } catch { sig = null; } }
  if (sig) { const sc = Math.min(96 / sig.width, 44 / sig.height); page.drawImage(sig, { x: cx - sig.width * sc / 2 + 4, y: cy - sig.height * sc / 2 - 2, width: sig.width * sc, height: sig.height * sc }); }
  else {
    const name = clean(s.signatory_name || s.business_name);
    const size = Math.min(21, 60 / Math.max(1, SCRIPT.widthOfTextAtSize(name, 1)));
    const w = SCRIPT.widthOfTextAtSize(name, size), ang = (8 * Math.PI) / 180;
    page.drawText(name, { x: cx - (w / 2) * Math.cos(ang), y: cy - 4 - (w / 2) * Math.sin(ang), size, font: SCRIPT, color: rgb(0.05, 0.08, 0.25), rotate: degrees(8) });
  }
  page.drawLine({ start: { x: cx - 60, y: by + 14 }, end: { x: cx + 60, y: by + 14 }, thickness: 0.5, color: RULE });
  text('Authorised Signatory', cx, by + 3, { size: 8, font: B, center: true });
  if (s.signatory_name && s.signature_data) text(s.signatory_name, cx, by - 8, { size: 7, color: MUTED, center: true });

  // Black footer band (bottom 5%): business, website, Terms & Conditions and Privacy Policy links, page number.
  const pages = doc.getPages();
  const site = s.website ? (/^https?:\/\//.test(s.website) ? s.website : `https://${s.website}`) : null;
  pages.forEach((p, i) => {
    p.drawRectangle({ x: 0, y: 0, width: W, height: FB, color: BLACK });
    const parts: { t: string; url?: string | null; strong?: boolean }[] = [{ t: s.legal_name }];
    if (s.website) parts.push({ t: s.website.replace(/^https?:\/\//, ''), url: site });
    parts.push({ t: 'Terms & Conditions', url: termsLink(s), strong: true });
    parts.push({ t: 'Privacy Policy', url: privacyLink(s), strong: true });
    parts.push({ t: `Page ${i + 1} of ${pages.length}` });
    const size = 7.5, sep = '   |   ';
    const widths = parts.map(x => (x.strong ? B : R).widthOfTextAtSize(clean(x.t), size));
    const sepW = R.widthOfTextAtSize(sep, size);
    let x = (W - (widths.reduce((a, b) => a + b, 0) + sepW * (parts.length - 1))) / 2;
    const fy = FB / 2 - 2.5;
    parts.forEach((part, k) => {
      const font = part.strong ? B : R, w = widths[k];
      p.drawText(clean(part.t), { x, y: fy, size, font, color: part.url ? WHITE : ON_BLACK_MUTED });
      if (part.url) {
        p.drawLine({ start: { x, y: fy - 1.6 }, end: { x: x + w, y: fy - 1.6 }, thickness: 0.4, color: ON_BLACK_MUTED });
        const annot = doc.context.register(doc.context.obj({
          Type: 'Annot', Subtype: 'Link', Rect: [x, fy - 4, x + w, fy + size + 2], Border: [0, 0, 0],
          A: { Type: 'Action', S: 'URI', URI: PDFString.of(part.url) },
        }));
        const existing = p.node.lookup(PDFName.of('Annots'));
        if (existing) (existing as unknown as { push: (r: unknown) => void }).push(annot); else p.node.set(PDFName.of('Annots'), doc.context.obj([annot]));
      }
      x += w;
      if (k < parts.length - 1) { p.drawText(sep, { x, y: fy, size, font: R, color: rgb(0.4, 0.4, 0.4) }); x += sepW; }
    });
  });
  return doc.save();
}

/** UPI deep link — any UPI app opens it with the amount and invoice number filled in. */
function upiLink(vpa: string, name: string, amountMinor: number, ref: string) {
  const q = new URLSearchParams({ pa: vpa.trim(), pn: name.slice(0, 50), cu: 'INR', tn: `Payment for ${ref}`.slice(0, 80) });
  if (amountMinor > 0) q.set('am', (amountMinor / 100).toFixed(2));
  return `upi://pay?${q.toString()}`;
}
/** Draws a crisp vector QR code. */
function drawQr(page: PDFPage, data: string, x: number, y: number, size: number) {
  const qr = QRCode.create(data, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size, cell = size / n;
  for (let r = 0; r < n; r++) {
    let run = -1;
    for (let c = 0; c <= n; c++) {
      const dark = c < n && qr.modules.get(r, c);
      if (dark && run < 0) run = c;
      if (!dark && run >= 0) { page.drawRectangle({ x: x + run * cell, y: y + size - (r + 1) * cell, width: (c - run) * cell + 0.05, height: cell + 0.05, color: rgb(0, 0, 0) }); run = -1; }
    }
  }
}
function roundRect(page: PDFPage, x: number, y: number, w: number, h: number, r: number, o: { fill?: ReturnType<typeof rgb>; stroke?: ReturnType<typeof rgb> }) {
  const p = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  // SVG paths are drawn with y pointing down from the given origin, so anchor at the top-left corner.
  page.drawSvgPath(p, { x, y: y + h, color: o.fill, borderColor: o.stroke, borderWidth: o.stroke ? 0.6 : 0 });
}
/** Round company seal: double ring, name curved along the top, place along the bottom, stars between. */
function drawSeal(page: PDFPage, cx: number, cy: number, r: number, color: ReturnType<typeof rgb>, font: PDFFont, top: string, bottom: string) {
  const op = 0.9;
  page.drawCircle({ x: cx, y: cy, size: r, borderColor: color, borderWidth: 1.8, borderOpacity: op });
  page.drawCircle({ x: cx, y: cy, size: r - 3.2, borderColor: color, borderWidth: 0.5, borderOpacity: op });
  page.drawCircle({ x: cx, y: cy, size: r - 14, borderColor: color, borderWidth: 0.9, borderOpacity: op });
  const ringMid = r - 8.6;
  const curved = (str: string, upper: boolean) => {
    if (!str) return;
    let size = 7.2;
    const maxArc = (upper ? 138 : 84) * Math.PI / 180;
    const spacing = 0.9;
    const arcLen = (sz: number) => [...str].reduce((a, ch) => a + font.widthOfTextAtSize(ch, sz) + spacing, -spacing);
    while (size > 4.5 && arcLen(size) / ringMid > maxArc) size -= 0.2;
    const rad = upper ? ringMid - size * 0.35 : ringMid + size * 0.35;
    const total = arcLen(size) / rad;
    let ang = upper ? Math.PI / 2 + total / 2 : (3 * Math.PI) / 2 - total / 2;
    for (const ch of str) {
      const cw = font.widthOfTextAtSize(ch, size), half = cw / 2 / rad;
      ang += upper ? -half : half;
      const px = cx + rad * Math.cos(ang), py = cy + rad * Math.sin(ang);
      const rot = upper ? ang - Math.PI / 2 : ang + Math.PI / 2;
      // place the glyph so its centre sits on the circle
      const ox = px - (cw / 2) * Math.cos(rot), oy = py - (cw / 2) * Math.sin(rot);
      page.drawText(ch, { x: ox, y: oy, size, font, color, opacity: op, rotate: degrees((rot * 180) / Math.PI) });
      ang += upper ? -(half + spacing / rad) : half + spacing / rad;
    }
  };
  curved(top, true);
  curved(bottom, false);
  for (const a of [0, Math.PI]) { // little stars where the two texts meet
    const sx = cx + ringMid * Math.cos(a), sy = cy + ringMid * Math.sin(a);
    star(page, sx, sy, 2.6, color, op);
  }
}
function star(page: PDFPage, x: number, y: number, r: number, color: ReturnType<typeof rgb>, opacity: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r; const a = -Math.PI / 2 + (i * Math.PI) / 5; pts.push(`${(rr * Math.cos(a)).toFixed(2)} ${(rr * Math.sin(a)).toFixed(2)}`); }
  page.drawSvgPath(`M ${pts.join(' L ')} Z`, { x, y, color, opacity });
}
