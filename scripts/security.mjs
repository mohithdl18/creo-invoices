// Security helper. Run:  npm run security -- <command>
//   secret       make a new random SESSION_SECRET / CRON_SECRET
//   hash         turn your password into ADMIN_PASSWORD_HASH (the password itself is then never stored)
//   2fa          set up two-step login (authenticator app) → TOTP_SECRET
//   unblock      unblock every blocked device and network          (needs DATABASE_URL / DIRECT_URL)
//   signout-all  sign out every device right now                   (needs DATABASE_URL / DIRECT_URL)
import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';

for (const f of ['.env.local', '.env']) {
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
  }
}
const cmd = process.argv[2];

function askHidden(q) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) rl.output.write(s); else if (!s.includes('\n')) rl.output.write('*'); };
    rl.question(q, a => { rl.output.write('\n'); rl.close(); resolve(a); });
  });
}
async function db(fn) {
  const { default: postgres } = await import('postgres');
  const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!url) { console.error('Set DATABASE_URL (or DIRECT_URL) first — in .env.local or in front of the command.'); process.exit(1); }
  const sql = postgres(url, { ssl: /localhost|127\.0\.0\.1/.test(url) ? false : 'require', max: 1, prepare: false, onnotice: () => {} });
  try { await fn(sql); } finally { await sql.end(); }
}

if (cmd === 'secret') {
  console.log('\nSESSION_SECRET=' + crypto.randomBytes(48).toString('base64url'));
  console.log('CRON_SECRET=' + crypto.randomBytes(32).toString('base64url') + '\n');
} else if (cmd === 'hash') {
  const a = await askHidden('New password (at least 12 characters): ');
  if (a.length < 12) { console.error('Too short — use at least 12 characters (a short sentence works well).'); process.exit(1); }
  const b = await askHidden('Type it again: ');
  if (a !== b) { console.error('The two passwords don’t match.'); process.exit(1); }
  const N = 32768, r = 8, p = 1, salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(a, salt, 32, { N, r, p, maxmem: 256 * 1024 * 1024 });
  console.log(`\nADMIN_PASSWORD_HASH=scrypt:${N}:${r}:${p}:${salt.toString('base64')}:${key.toString('base64')}\n`);
  console.log('Put this in .env.local and in Vercel, and delete ADMIN_PASSWORD.\n');
} else if (cmd === '2fa') {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const secret = [...crypto.randomBytes(20)].map(b => b.toString(2).padStart(8, '0')).join('').match(/.{5}/g).map(b => A[parseInt(b, 2)]).join('');
  const label = encodeURIComponent('CREO Invoices');
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${label}&algorithm=SHA1&digits=6&period=30`;
  const { default: QRCode } = await import('qrcode');
  console.log('\nScan this with Google Authenticator, Microsoft Authenticator, 1Password, Authy…\n');
  console.log(await QRCode.toString(uri, { type: 'terminal', small: true }));
  console.log(`Can’t scan? Add it by hand with this key: ${secret.match(/.{4}/g).join(' ')}\n`);
  console.log(`TOTP_SECRET=${secret}\n`);
  console.log('Put TOTP_SECRET in .env.local and in Vercel. From then on, sign-in asks for the 6-digit code.\n');
} else if (cmd === 'unblock') {
  await db(async sql => { const r = await sql`DELETE FROM login_guard`; await sql`INSERT INTO security_events (kind, detail) VALUES ('unblocked', 'everything (command line)')`; console.log(`Unblocked — ${r.count} entr${r.count === 1 ? 'y' : 'ies'} cleared.`); });
} else if (cmd === 'signout-all') {
  await db(async sql => { const r = await sql`UPDATE sessions SET revoked_at = now() WHERE revoked_at IS NULL`; await sql`INSERT INTO security_events (kind, detail) VALUES ('session_revoked', 'all devices (command line)')`; console.log(`Signed out ${r.count} session(s).`); });
} else {
  console.log('Usage: npm run security -- secret | hash | 2fa | unblock | signout-all');
}
