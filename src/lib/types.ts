export type TaxMode = 'cgst_sgst' | 'igst' | 'none';
export type Status = 'draft' | 'sent' | 'paid' | 'void';

export interface Settings {
  business_name: string; legal_name: string; address: string; gstin: string | null; pan: string | null;
  email: string; phone: string | null; website: string | null; logo_data: string | null; logo_mime: string | null;
  accent_color: string; currency: string; invoice_prefix: string; next_number: number; number_padding: number;
  tax_label: string; default_tax_rate: string; default_due_days: number; payment_details: string | null;
  notes: string | null; terms: string | null; email_subject: string; email_body: string;
}
export interface Client {
  id: number; name: string; company: string | null; email: string; cc_emails: string | null; phone: string | null;
  address: string | null; gstin: string | null; tax_mode: TaxMode; currency: string; notes: string | null;
}
export interface Item { id: number; name: string; description: string | null; rate: string; tax_rate: string; unit: string | null; active: boolean }
export interface Line { description: string; quantity: string; rate: string; tax_rate: string; amount?: string }
export interface Invoice {
  id: number; number: string; client_id: number; issue_date: string; due_date: string; currency: string; tax_mode: TaxMode;
  status: Status; discount: string; subtotal: string; tax_total: string; total: string; notes: string | null; terms: string | null;
  recurring_id: number | null; period: string | null; sent_at: Date | null; sent_to: string | null; email_error: string | null;
  paid_at: string | null; created_at: Date;
}
export interface Recurring {
  id: number; name: string; client_id: number; day_of_month: number; start_date: string; end_date: string | null;
  active: boolean; auto_send: boolean; due_days: number; discount: string; notes: string | null;
  last_period: string | null; last_run_at: Date | null; last_error: string | null;
}
