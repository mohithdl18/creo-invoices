// Triggers the daily auto-invoice job on a running app (for servers without Vercel Cron).
// Usage: APP_URL=https://invoices.example.com npm run cron:run
try { process.loadEnvFile('.env.local'); } catch {}
try { process.loadEnvFile('.env'); } catch {}
const url = (process.env.APP_URL || 'http://localhost:3000') + '/api/cron';
const res = await fetch(url, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
console.log(res.status, await res.text());
process.exit(res.ok ? 0 : 1);
