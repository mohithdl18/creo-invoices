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
  email_subject TEXT NOT NULL DEFAULT '{{number}} from {{business}}',
  email_body TEXT NOT NULL DEFAULT E'Hi {{client}},\n\nPlease find attached {{doc}} {{number}} for {{total}}, due on {{due_date}}.\n\nThank you,\n{{business}}',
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

-- v2: GST invoices + Non-GST bills (separate numbering), received date for the status board.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS ng_prefix TEXT NOT NULL DEFAULT 'CREO/NG/{FY}/';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS ng_next_number INT NOT NULL DEFAULT 1 CHECK (ng_next_number > 0);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS default_kind TEXT NOT NULL DEFAULT 'gst' CHECK (default_kind IN ('gst','non_gst'));
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'gst' CHECK (kind IN ('gst','non_gst'));
ALTER TABLE recurring_invoices ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'gst' CHECK (kind IN ('gst','non_gst'));
CREATE INDEX IF NOT EXISTS invoices_kind_idx ON invoices(kind);
CREATE INDEX IF NOT EXISTS invoices_paid_idx ON invoices(paid_at);

-- v3: optional UTR / payment reference recorded when an invoice is moved to Received. INR only.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_ref TEXT;

-- v4: brand logos (white one for the black PDF header + dark one for light backgrounds) and legal links in the PDF footer.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS logo_white_data TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS logo_white_mime TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS terms_url TEXT DEFAULT 'https://creocreators.in/terms-and-conditions';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS privacy_url TEXT DEFAULT 'https://creocreators.in/privacy-policy';

-- v5: email via Resend — delivery tracking per invoice, optional BCC copy to yourself.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS email_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS email_status TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS email_status_at TIMESTAMPTZ;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS bcc_email TEXT;

-- v6: one numbering format for every invoice and bill: CREO-{CLIENT}-{CN}{N}
--   {CLIENT} = client code (e.g. SC), {CN} = that client's invoice count, {N} = invoice count for the whole business.
ALTER TABLE clients ADD COLUMN IF NOT EXISTS code TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'settings' AND column_name = 'number_format') THEN
    ALTER TABLE settings ADD COLUMN number_format TEXT NOT NULL DEFAULT 'CREO-{CLIENT}-{CN}{N}';
    ALTER TABLE settings ADD COLUMN seq_next INT NOT NULL DEFAULT 1 CHECK (seq_next > 0);
    UPDATE settings SET number_padding = 3, seq_next = (SELECT count(*) + 1 FROM invoices) WHERE id = 1;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clients' AND column_name = 'next_number') THEN
    ALTER TABLE clients ADD COLUMN next_number INT NOT NULL DEFAULT 1 CHECK (next_number > 0);
    UPDATE clients c SET next_number = (SELECT count(*) + 1 FROM invoices i WHERE i.client_id = c.id);
  END IF;
END $$;

-- v6: structured payment details (printed in a box with a UPI QR code), Thank You line, seal & signature.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS account_name TEXT DEFAULT 'CREO CREATORS LLP';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS account_number TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS ifsc TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS branch TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS upi_id TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS qr_data TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS qr_mime TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS thank_you_text TEXT DEFAULT 'Thank You';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS thank_you_sub TEXT DEFAULT 'for choosing CREO CREATORS — it''s a pleasure creating with you.';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS signature_data TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS signature_mime TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS signatory_name TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seal_data TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seal_mime TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seal_top_text TEXT DEFAULT 'CREO CREATORS LLP';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seal_bottom_text TEXT DEFAULT 'BENGALURU';
ALTER TABLE settings ADD COLUMN IF NOT EXISTS seal_color TEXT DEFAULT '#1f3c88';
-- Bring over anything typed in the old free-text "Payment details" box (once).
UPDATE settings SET
  bank_name = COALESCE(bank_name, NULLIF(substring(payment_details from '(?im)^\s*bank(?: name)?\s*:\s*(.+)$'), '<your bank>')),
  account_number = COALESCE(account_number, NULLIF(substring(payment_details from '(?im)^\s*a/?c\.? ?no\.?\s*:\s*(.+)$'), '<account number>')),
  ifsc = COALESCE(ifsc, NULLIF(substring(payment_details from '(?im)^\s*ifsc\s*:\s*(.+)$'), '<IFSC>')),
  upi_id = COALESCE(upi_id, NULLIF(substring(payment_details from '(?im)^\s*upi(?: id)?\s*:\s*(.+)$'), '<upi id>'))
WHERE id = 1 AND payment_details IS NOT NULL;
-- "Thank you" now prints on its own, so the old default note is no longer needed (a Note only appears when you write one).
UPDATE settings SET notes = NULL WHERE id = 1 AND notes = 'Thank you for your business!';
ALTER TABLE settings ALTER COLUMN notes DROP DEFAULT;

-- v6: built-in Terms & Conditions and Privacy Policy pages (/terms and /privacy). Empty = built-in text.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS terms_content TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS privacy_content TEXT;
ALTER TABLE settings ALTER COLUMN terms_url DROP DEFAULT;
ALTER TABLE settings ALTER COLUMN privacy_url DROP DEFAULT;
UPDATE settings SET terms_url = NULL WHERE id = 1 AND terms_url = 'https://creocreators.in/terms-and-conditions';
UPDATE settings SET privacy_url = NULL WHERE id = 1 AND privacy_url = 'https://creocreators.in/privacy-policy';

-- v7: security — server-side sessions (8 hours), per-device / per-IP login blocking, security log.
CREATE TABLE IF NOT EXISTS sessions (
  id           TEXT PRIMARY KEY,               -- SHA-256 of the session token (the token itself is never stored)
  device_id    TEXT NOT NULL,
  ip           TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sessions_active_idx ON sessions (expires_at) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS login_guard (
  key              TEXT PRIMARY KEY,           -- 'device:<id>' or 'ip:<address>'
  failures         INT NOT NULL DEFAULT 0,
  first_failure_at TIMESTAMPTZ,
  last_failure_at  TIMESTAMPTZ,
  blocked_until    TIMESTAMPTZ,
  label            TEXT                        -- browser / IP shown in Settings → Security
);
CREATE TABLE IF NOT EXISTS security_events (
  id         BIGSERIAL PRIMARY KEY,
  at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  kind       TEXT NOT NULL,                    -- login_ok, login_failed, blocked, blocked_attempt, logout, session_revoked, unblocked, lockdown
  ip         TEXT,
  device_id  TEXT,
  user_agent TEXT,
  detail     TEXT
);
CREATE INDEX IF NOT EXISTS security_events_at_idx ON security_events (at DESC);
CREATE INDEX IF NOT EXISTS security_events_kind_idx ON security_events (kind, at DESC);
CREATE TABLE IF NOT EXISTS security_state (k TEXT PRIMARY KEY, v TEXT NOT NULL);
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_guard ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE security_state ENABLE ROW LEVEL SECURITY;
