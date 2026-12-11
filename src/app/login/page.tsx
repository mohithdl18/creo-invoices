/* eslint-disable @next/next/no-img-element -- logos are inline data URLs */
import { redirect } from 'next/navigation';
import { isAuthed } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { LoginForm } from '@/components/LoginForm';

export default async function Login() {
  if (await isAuthed()) redirect('/');
  let name = 'CREO CREATORS', logo: string | null = null;
  try { const s = await getSettings(); name = s.business_name; logo = s.logo_data ? `data:${s.logo_mime};base64,${s.logo_data}` : null; } catch { /* db not ready */ }
  return (
    <main className="min-h-screen flex items-center justify-center p-5">
      <div className="card w-full max-w-sm p-8">
        {logo ? <img src={logo} alt={name} className="max-h-12 mb-4" /> : <div className="font-semibold tracking-[.15em] mb-1">{name}</div>}
        <p className="text-sm text-muted mb-6">Sign in to manage invoices</p>
        <LoginForm />
      </div>
    </main>
  );
}
