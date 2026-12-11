-- CREO Invoices schema. Safe to run repeatedly (npm run db:setup).
CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name TEXT NOT NULL DEFAULT 'CREO CREATORS',
  legal_name TEXT NOT NULL DEFAULT 'CREO CREATORS LLP',
  address TEXT NOT NULL DEFAULT 'Bengaluru, Karnataka, India',
  gstin TEXT, pan TEXT,
  email TEXT NOT NULL DEFAULT 'admin@creocreators.in',
  phone TEXT DEFAULT '+91 91483 86949',
  website TEXT DEFAULT 'creocreators.in',
  logo_data TEXT, logo_mime TEXT,
  accent_color TEXT NOT NULL DEFAULT '#1d1d1d',
  currency TEXT NOT NULL DEFAULT 'INR',
  invoice_prefix TEXT NOT NULL DEFAULT 'CREO/',
  next_number INT NOT NULL DEFAULT 1 CHECK (next_number > 0),
  number_padding INT NOT NULL DEFAULT 4,
  tax_label TEXT NOT NULL DEFAULT 'GST',
  default_tax_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  default_due_days INT NOT NULL DEFAULT 15,
  payment_details TEXT DEFAULT E'Bank: <your bank>\nA/c name: CREO CREATORS LLP\nA/c no: <account number>\nIFSC: <IFSC>\nUPI: <upi id>',
  notes TEXT DEFAULT 'Thank you for your business!',
  terms TEXT DEFAULT 'Payment due by the due date shown above.',
  email_subject TEXT NOT NULL DEFAULT 'Invoice {{number}} from {{business}}',
  email_body TEXT NOT NULL DEFAULT E'Hi {{client}},\n\nPlease find attached invoice {{number}} for {{total}}, due on {{due_date}}.\n\nThank you,\n{{business}}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT NOT NULL,
  cc_emails TEXT,
  phone TEXT,
  address TEXT,
  gstin TEXT,
  tax_mode TEXT NOT NULL DEFAULT 'cgst_sgst' CHECK (tax_mode IN ('cgst_sgst','igst','none')),
  currency TEXT NOT NULL DEFAULT 'INR',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS items (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  rate NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 18,
  unit TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS recurring_invoices (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  day_of_month INT NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  auto_send BOOLEAN NOT NULL DEFAULT TRUE,
  due_days INT NOT NULL DEFAULT 15,
  discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  last_period TEXT,
  last_run_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS recurring_lines (
  id SERIAL PRIMARY KEY,
  recurring_id INT NOT NULL REFERENCES recurring_invoices(id) ON DELETE CASCADE,
  position INT NOT NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 1,
  rate NUMERIC(14,2) NOT NULL,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  client_id INT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  tax_mode TEXT NOT NULL DEFAULT 'cgst_sgst',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','paid','void')),
  discount NUMERIC(14,2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  total NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT, terms TEXT,
  recurring_id INT REFERENCES recurring_invoices(id) ON DELETE SET NULL,
  period TEXT,
  sent_at TIMESTAMPTZ, sent_to TEXT, email_error TEXT,
  paid_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (recurring_id, period)
);
CREATE TABLE IF NOT EXISTS invoice_lines (
  id SERIAL PRIMARY KEY,
  invoice_id INT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  position INT NOT NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 1,
  rate NUMERIC(14,2) NOT NULL,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0,
  amount NUMERIC(14,2) NOT NULL
);
CREATE INDEX IF NOT EXISTS invoices_client_idx ON invoices(client_id);
CREATE INDEX IF NOT EXISTS invoices_status_idx ON invoices(status);

-- Supabase exposes the public schema through its web (Data) API. This app talks to Postgres directly
-- with the database password, so lock every table against that API. Row Level Security with no policies
-- = no access via the anon/authenticated API keys. The app's own connection (table owner) is unaffected.
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE recurring_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_lines ENABLE ROW LEVEL SECURITY;
