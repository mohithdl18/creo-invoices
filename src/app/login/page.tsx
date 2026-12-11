/* eslint-disable @next/next/no-img-element -- logos are inline data URLs */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isAuthed } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { LoginForm } from '@/components/LoginForm';
import { darkLogo, dataUrl } from '@/lib/brand';
import { SECURITY, passwordProblem, totpEnabled } from '@/lib/security';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false, follow: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (await isAuthed()) redirect('/');
  const { expired } = await searchParams;
  let name = 'CREO CREATORS', logo: string | null = null;
  try { const s = await getSettings(); name = s.business_name; logo = dataUrl(darkLogo(s)); } catch { /* db not ready */ }
  const problem = passwordProblem();
  return (
    <main className="min-h-screen flex items-center justify-center p-5">
      <div className="card w-full max-w-sm !p-8">
        {logo ? <img src={logo} alt={name} className="h-14 w-auto mb-5" /> : <div className="font-semibold tracking-[.15em] mb-1">{name}</div>}
        <p className="text-sm text-muted mb-6">Sign in to manage invoices</p>
        {expired && <div className="alert alert-warn mb-4">Your session ended — sessions last {SECURITY.sessionHours} hours. Please sign in again.</div>}
        {problem ? <div className="alert alert-err">{problem}</div> : <LoginForm twoStep={totpEnabled()} />}
        <p className="text-[11px] text-muted mt-6 text-center">Protected area · {SECURITY.maxTries} wrong tries blocks this device</p>
      </div>
    </main>
  );
}
