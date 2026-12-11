export type TaxMode = 'cgst_sgst' | 'igst' | 'none';
export type Status = 'draft' | 'sent' | 'paid' | 'void';
/** 'gst' = GST tax invoice, 'non_gst' = Non-GST bill (own number series, never charges GST). */
export type Kind = 'gst' | 'non_gst';
export const KIND_LABEL: Record<Kind, string> = { gst: 'GST invoice', non_gst: 'Non-GST bill' };
/** How each status is shown to people ("paid" is shown as "Received"). */
export const STATUS_LABEL: Record<Status, string> = { draft: 'Generated', sent: 'Sent', paid: 'Received', void: 'Void' };

export interface Settings {
  business_name: string; legal_name: string; address: string; gstin: string | null; pan: string | null;
  email: string; phone: string | null; website: string | null; logo_data: string | null; logo_mime: string | null; logo_white_data: string | null; logo_white_mime: string | null;
  terms_url: string | null; privacy_url: string | null; bcc_email: string | null;
  accent_color: string; currency: string; invoice_prefix: string; next_number: number; number_padding: number;
  ng_prefix: string; ng_next_number: number; number_format: string; seq_next: number;
  bank_name: string | null; account_name: string | null; account_number: string | null; ifsc: string | null; branch: string | null; upi_id: string | null;
  qr_data: string | null; qr_mime: string | null; thank_you_text: string | null; thank_you_sub: string | null;
  signature_data: string | null; signature_mime: string | null; signatory_name: string | null; seal_data: string | null; seal_mime: string | null;
  seal_top_text: string | null; seal_bottom_text: string | null; seal_color: string | null; terms_content: string | null; privacy_content: string | null;
  tax_label: string; default_tax_rate: string; default_due_days: number; payment_details: string | null;
  notes: string | null; terms: string | null; email_subject: string; email_body: string; updated_at: Date;
}
export interface Client {
  id: number; name: string; company: string | null; email: string; cc_emails: string | null; phone: string | null;
  address: string | null; gstin: string | null; tax_mode: TaxMode; default_kind: Kind; currency: string; notes: string | null;
  code: string | null; next_number: number;
}
export interface Item { id: number; name: string; description: string | null; rate: string; tax_rate: string; unit: string | null; active: boolean }
export interface Line { description: string; quantity: string; rate: string; tax_rate: string; amount?: string }
export interface Invoice {
  id: number; number: string; kind: Kind; client_id: number; issue_date: string; due_date: string; currency: string; tax_mode: TaxMode;
  status: Status; discount: string; subtotal: string; tax_total: string; total: string; notes: string | null; terms: string | null;
  recurring_id: number | null; period: string | null; sent_at: Date | null; sent_to: string | null; email_error: string | null;
  email_id: string | null; email_status: string | null; email_status_at: Date | null;
  paid_at: string | null; payment_ref: string | null; created_at: Date;
}
export interface Recurring {
  id: number; name: string; kind: Kind; client_id: number; day_of_month: number; start_date: string; end_date: string | null;
  active: boolean; auto_send: boolean; due_days: number; discount: string; notes: string | null;
  last_period: string | null; last_run_at: Date | null; last_error: string | null;
}
