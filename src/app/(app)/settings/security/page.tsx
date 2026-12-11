import type { Metadata } from 'next';
import { sql } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { SECURITY, deviceLabel, fmtUntil, inLockdown, totpEnabled } from '@/lib/security';
import { revokeSession, unblock } from '@/app/actions';
import { PageHead } from '@/components/PageHead';
import { Submit } from '@/components/Submit';
import { Icon } from '@/components/Icon';

export const metadata: Metadata = { title: 'Security' };

type SessionRow = { id: string; device_id: string; ip: string | null; user_agent: string | null; created_at: Date; expires_at: Date; last_seen_at: Date };
type GuardRow = { key: string; failures: number; last_failure_at: Date | null; blocked_until: Date | null; label: string | null; active: boolean };
type EventRow = { id: number; at: Date; kind: string; ip: string | null; user_agent: string | null; detail: string | null };

const when = (d: Date) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const KIND: Record<string, [string, string]> = {
  login_ok: ['Signed in', 'pill-paid'], login_failed: ['Wrong password / code', 'pill-overdue'], blocked: ['Blocked', 'pill-overdue'],
  blocked_attempt: ['Try while blocked', 'pill-overdue'], lockdown: ['Refused (lockdown)', 'pill-overdue'], logout: ['Logged out', 'pill-draft'],
  session_revoked: ['Signed out a device', 'pill-draft'], unblocked: ['Unblocked', 'pill-draft'],
};

export default async function SecurityPage() {
  const me = await requireAuth();
  const [sessions, guards, events, lockdown] = await Promise.all([
    sql<SessionRow[]>`SELECT id, device_id, ip, user_agent, created_at, expires_at, last_seen_at FROM sessions WHERE revoked_at IS NULL AND expires_at > now() ORDER BY last_seen_at DESC`,
    sql<GuardRow[]>`SELECT key, failures, last_failure_at, blocked_until, label, COALESCE(blocked_until > now(), false) AS active FROM login_guard ORDER BY blocked_until DESC NULLS LAST, last_failure_at DESC LIMIT 50`,
    sql<EventRow[]>`SELECT id, at, kind, ip, user_agent, detail FROM security_events ORDER BY at DESC LIMIT 40`,
    inLockdown(),
  ]);
  const blocked = guards.filter(g => g.active);
  const watching = guards.filter(g => !blocked.includes(g) && g.failures > 0);
  const hashed = !!process.env.ADMIN_PASSWORD_HASH;
  const checks: [boolean, string, string][] = [
    [hashed, 'Password stored as a hash', hashed ? 'ADMIN_PASSWORD_HASH is used — the real password is never stored.' : 'Using ADMIN_PASSWORD. Switch to ADMIN_PASSWORD_HASH (see SECURITY.md).'],
    [totpEnabled(), 'Two-step login', totpEnabled() ? 'A 6-digit code from your authenticator app is required.' : 'Off. Turn it on with TOTP_SECRET (see SECURITY.md).'],
    [true, `${SECURITY.sessionHours}-hour sessions`, `You’re signed out ${SECURITY.sessionHours} hours after signing in.`],
    [true, 'Device blocking', `${SECURITY.maxTries} wrong tries block a device${SECURITY.blockHours ? ` for ${SECURITY.blockHours} h` : ' until unblocked'}; ${SECURITY.maxTriesPerIp} block a whole network.`],
  ];

  return (
    <>
      <PageHead title="Security" sub="Who is signed in, blocked devices, and every sign-in attempt." />
      {lockdown && <div className="alert alert-err mb-4">Lockdown is on: there were many wrong sign-in tries in the last hour, so only devices that signed in before can sign in.</div>}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 mb-4">
        {checks.map(([ok, title, text]) => (
          <div key={title} className={`card ${ok ? '' : 'ring-1 ring-amber-300'}`}>
            <div className="flex items-center gap-2"><span className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] ${ok ? 'bg-lime text-ink' : 'bg-amber-100 text-amber-800'}`}>{ok ? '✓' : '!'}</span><span className="font-medium text-[14px]">{title}</span></div>
            <p className="text-xs text-muted mt-2 leading-relaxed">{text}</p>
          </div>))}
      </div>

      <section className="card mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div><h2 className="text-[18px] font-medium">Signed-in devices</h2><div className="text-xs text-muted">Each session ends on its own after {SECURITY.sessionHours} hours.</div></div>
          {sessions.length > 1 && <form action={revokeSession}><input type="hidden" name="id" value="others" /><Submit className="btn btn-sm" confirm="Sign out every other device?">Sign out all other devices</Submit></form>}
        </div>
        <div className="divide-y divide-line">
          {sessions.map(s => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="avatar bg-[#f1f1ee]"><Icon name="shield" size={16} /></span>
              <div className="min-w-0 flex-1">
                <div className="font-medium text-[14px]">{deviceLabel(s.user_agent)} {s.id === me.id && <span className="pill pill-paid ml-1 !text-[11px] !py-0.5">This device</span>}</div>
                <div className="text-xs text-muted">IP {s.ip} · signed in {when(s.created_at)} · ends {when(s.expires_at)}</div>
              </div>
              <form action={revokeSession}><input type="hidden" name="id" value={s.id} /><Submit className="btn btn-sm btn-danger" confirm={s.id === me.id ? 'Sign out of this device?' : 'Sign out this device?'}>Sign out</Submit></form>
            </div>))}
        </div>
      </section>

      <section className="card mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
          <div><h2 className="text-[18px] font-medium">Blocked devices &amp; networks</h2><div className="text-xs text-muted">Blocked after too many wrong tries. Wrong tries are forgotten after 24 hours.</div></div>
          {blocked.length > 1 && <form action={unblock}><input type="hidden" name="key" value="all" /><Submit className="btn btn-sm" confirm="Unblock everything?">Unblock all</Submit></form>}
        </div>
        {!blocked.length && !watching.length ? <p className="text-sm text-muted py-4">Nothing is blocked.</p> : (
          <div className="divide-y divide-line">
            {[...blocked, ...watching].map(g => {
              const isBlocked = blocked.includes(g);
              return (
                <div key={g.key} className="flex flex-wrap items-center gap-3 py-3">
                  <span className={`pill ${isBlocked ? 'pill-overdue' : 'pill-draft'}`}>{isBlocked ? 'Blocked' : `${g.failures} wrong ${g.failures === 1 ? 'try' : 'tries'}`}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-[14px]">{g.key.startsWith('ip:') ? `Network ${g.key.slice(3)}` : g.label || 'Device'}</div>
                    <div className="text-xs text-muted">{isBlocked ? `Blocked ${fmtUntil(g.blocked_until!)}` : `Last try ${g.last_failure_at ? when(g.last_failure_at) : '—'}`}</div>
                  </div>
                  <form action={unblock}><input type="hidden" name="key" value={g.key} /><Submit className="btn btn-sm">{isBlocked ? 'Unblock' : 'Reset'}</Submit></form>
                </div>);
            })}
          </div>)}
      </section>

      <section className="card">
        <h2 className="text-[18px] font-medium mb-2">Recent activity</h2>
        {!events.length ? <p className="text-sm text-muted py-4">No activity yet.</p> : (
          <table className="tbl rtbl">
            <thead><tr><th>When</th><th>What</th><th>Device</th><th>IP address</th></tr></thead>
            <tbody>{events.map(e => (
              <tr key={e.id}>
                <td className="max-md:order-2 r text-xs text-muted whitespace-nowrap">{when(e.at)}</td>
                <td className="max-md:order-1"><span className={`pill ${KIND[e.kind]?.[1] ?? 'pill-draft'}`}>{KIND[e.kind]?.[0] ?? e.kind}</span>{e.detail && <span className="text-xs text-muted ml-2">{e.detail}</span>}</td>
                <td className="max-md:order-3 text-[13px]">{deviceLabel(e.user_agent)}</td>
                <td className="max-md:order-4 r text-[13px] text-muted">{e.ip}</td>
              </tr>))}</tbody>
          </table>)}
      </section>
    </>
  );
}
