// Creates / updates the database tables. Usage: npm run db:setup
// Uses DIRECT_URL if set (Supabase "Session pooler", port 5432), otherwise DATABASE_URL.
import fs from 'node:fs';
import postgres from 'postgres';
try { process.loadEnvFile('.env.local'); } catch {}
try { process.loadEnvFile('.env'); } catch {}
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set. Add it to .env.local (see SUPABASE_SETUP.md).'); process.exit(1); }
const local = /localhost|127\.0\.0\.1/.test(url);
const sql = postgres(url, { ssl: local ? false : 'require', max: 1, prepare: false, onnotice: () => {} });
try {
  await sql.unsafe(fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('settings','clients','items','invoices','invoice_lines','recurring_invoices','recurring_lines','sessions','login_guard','security_events','security_state')`;
  console.log(`Database ready — ${n} of 11 tables present.`);
} catch (e) {
  console.error('Database setup failed:', e.message);
  if (/password authentication failed/i.test(e.message)) console.error('→ Check the database password in your connection string (special characters must be URL-encoded).');
  if (/ENOTFOUND|getaddrinfo/i.test(e.message)) console.error('→ Check the host in your connection string. On networks without IPv6, use the Session pooler string, not the Direct connection.');
  process.exitCode = 1;
} finally { await sql.end(); }
