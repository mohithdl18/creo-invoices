// Built-in Terms & Conditions and Privacy Policy (shown at /terms and /privacy).
// Edit them any time in Settings → Legal pages. Simple formatting: "## Heading", "- bullet", blank line = new paragraph.
// These are a sensible starting point for a creative agency in India — have them reviewed before relying on them.
import type { Settings } from './types';

type S = Pick<Settings, 'legal_name' | 'business_name' | 'email' | 'phone' | 'address' | 'website'>;

export function defaultTerms(s: S) {
  return `These Terms & Conditions apply to every quotation, invoice, bill and service provided by ${s.legal_name} ("${s.business_name}", "we", "us") to a client ("you"). By approving a quotation, making a payment, or using our deliverables you agree to these terms.

## 1. Scope of work
- The services, deliverables, timelines and fees are those set out in the approved quotation, proposal or invoice.
- Anything not listed there (extra shoots, additional edits, new formats, extra revisions) is outside the scope and will be quoted separately.

## 2. Quotations & pricing
- Quotations are valid for 15 days from the date issued unless stated otherwise.
- All prices are in Indian Rupees (₹). GST is charged extra at the applicable rate on GST invoices. Non-GST bills do not include GST.
- Third-party costs (locations, talent, props, travel, stay, equipment rental, paid media / ad spend, stock assets, software licences) are billed at actuals unless included in the quotation.

## 3. Payments
- Invoices are payable by the due date shown on the invoice, by bank transfer or UPI to the account printed on it.
- Projects may require an advance before work starts; monthly retainers are billed in advance on the billing date each month.
- Please quote the invoice number as the payment reference. Payments are confirmed only once received in our account.
- If payment is late we may pause work, deliveries and posting until the account is cleared.
- Ad spend for paid campaigns is paid by you directly to the platform or in advance to us, and is non-refundable once spent.

## 4. Revisions & approvals
- Each deliverable includes the number of revision rounds stated in the quotation (two rounds if not stated).
- Feedback should be shared in one consolidated round. Changes to an approved concept, script or edit count as new work.
- Approval by email, WhatsApp or our project channel counts as written approval.

## 5. Shoots & scheduling
- Shoot dates are confirmed once the advance (if any) is received.
- Cancelling or rescheduling a confirmed shoot with less than 48 hours’ notice may be charged for crew, equipment and costs already committed.
- Delays caused by weather, location access or missing inputs from your side may move delivery dates.

## 6. Your materials
- You confirm that you own or have permission to use any logos, images, music, product information and other material you give us, and that it may be used for your project.
- You are responsible for the accuracy of claims, prices and offers in content you approve.

## 7. Ownership & usage rights
- Once the invoice is paid in full, you own the final approved deliverables and may use them for your business.
- Raw footage, project files, unused takes and working files remain with us unless their handover is agreed in the quotation.
- Licensed music, fonts, stock and talent are used under their own licence terms and durations.
- We may show the work in our portfolio and on our social channels unless you ask us not to in writing.

## 8. Monthly retainers
- Retainers (such as social media management) run month to month unless a minimum term is stated.
- Either side may end a retainer with 30 days’ written notice. Work already done and the notice period are billable.

## 9. Confidentiality
Both sides will keep each other’s non-public business information confidential and use it only for the project.

## 10. Liability
- We take care with every deliverable but do not guarantee specific results such as reach, followers, leads or sales, as these depend on platforms and markets we do not control.
- Our total liability for any claim is limited to the fees paid to us for the service concerned.
- We are not responsible for platform policy changes, account restrictions or outages of third-party services.

## 11. Governing law
These terms are governed by the laws of India. Courts in Bengaluru, Karnataka have exclusive jurisdiction.

## 12. Contact
${s.legal_name}
${s.address}
Email: ${s.email}${s.phone ? `\nPhone: ${s.phone}` : ''}`;
}

export function defaultPrivacy(s: S) {
  return `This Privacy Policy explains how ${s.legal_name} ("${s.business_name}", "we", "us") collects and uses personal data of our clients and their contacts, in line with India’s Digital Personal Data Protection Act, 2023.

## 1. What we collect
- Contact details: name, company, email addresses, phone number and billing address.
- Business and tax details: GSTIN, PAN and billing records.
- Payment information: amounts, dates and transaction / UTR references. We do not collect or store card numbers or banking passwords.
- Project material you share with us, such as brand assets, briefs and feedback.
- Email delivery information for the invoices we send you (for example, whether an email was delivered).

## 2. Why we use it
- To prepare quotations, invoices and bills, and to email them to you.
- To record payments, maintain accounts and meet our tax and legal obligations (including GST).
- To deliver the services you have engaged us for and to communicate with you about them.

## 3. Who we share it with
We do not sell your data. We share it only with service providers that help us run our business, such as our email delivery provider, our cloud hosting and database providers, banks and payment providers, and our accountants and auditors — and with authorities where the law requires it.

## 4. How long we keep it
We keep billing and tax records for as long as Indian tax law requires (generally at least eight years). Other information is kept while we work together and deleted or anonymised when no longer needed.

## 5. Security
Access to our billing system is password protected, data is sent over encrypted connections, and only people who need the information can see it.

## 6. Your rights
You may ask to see, correct or update your personal data, or ask us to delete data we no longer need to keep by law. You may also withdraw consent for optional communication at any time.

## 7. Changes
We may update this policy from time to time. The latest version is always available on this page.

## 8. Contact / Grievance officer
${s.legal_name}
${s.address}
Email: ${s.email}${s.phone ? `\nPhone: ${s.phone}` : ''}`;
}

/** Turns the simple text format into blocks for rendering. */
export type Block = { t: 'h'; text: string } | { t: 'p'; lines: string[] } | { t: 'ul'; items: string[] };
export function parseLegal(src: string): Block[] {
  const out: Block[] = [];
  for (const chunk of src.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map(l => l.trimEnd()).filter(l => l.trim());
    let para: string[] = [], list: string[] = [];
    const flush = () => { if (para.length) out.push({ t: 'p', lines: para }); if (list.length) out.push({ t: 'ul', items: list }); para = []; list = []; };
    for (const l of lines) {
      if (/^#{1,3}\s+/.test(l)) { flush(); out.push({ t: 'h', text: l.replace(/^#{1,3}\s+/, '') }); }
      else if (/^\s*[-*•]\s+/.test(l)) { if (para.length) { out.push({ t: 'p', lines: para }); para = []; } list.push(l.replace(/^\s*[-*•]\s+/, '')); }
      else { if (list.length) { out.push({ t: 'ul', items: list }); list = []; } para.push(l.trim()); }
    }
    flush();
  }
  return out;
}

/** Public address of this app, used for the Terms / Privacy links printed in PDFs. */
export function appUrl() {
  const u = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000');
  return u.replace(/\/+$/, '');
}
export const termsLink = (s: Pick<Settings, 'terms_url'>) => s.terms_url || `${appUrl()}/terms`;
export const privacyLink = (s: Pick<Settings, 'privacy_url'>) => s.privacy_url || `${appUrl()}/privacy`;
