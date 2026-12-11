/* eslint-disable @next/next/no-img-element -- logos are inline data URLs */
import { requireAuth } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { Nav } from '@/components/Nav';
import { logout } from '@/app/actions';
import { emailConfigured } from '@/lib/email';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  const s = await getSettings();
  return (
    <div className="md:flex min-h-screen">
      <aside className="md:w-56 bg-ink text-white md:fixed md:inset-y-0 flex md:flex-col gap-4 p-4">
        <div className="px-2 md:py-3 shrink-0">
          {s.logo_data
            ? <img src={`data:${s.logo_mime};base64,${s.logo_data}`} alt={s.business_name} className="max-h-10 max-w-[150px] bg-white rounded-md p-1.5" />
            : <div className="font-semibold tracking-[.15em] text-sm">{s.business_name}</div>}
          <div className="text-[11px] text-neutral-400 mt-1 hidden md:block">Invoices</div>
        </div>
        <Nav />
        <form action={logout} className="md:mt-auto px-2 hidden md:block"><button className="text-xs text-neutral-400 hover:text-white underline">Sign out</button></form>
      </aside>
      <main className="md:ml-56 flex-1 p-5 md:p-8 max-w-6xl">
        {!emailConfigured() && <div className="alert alert-warn mb-5">Email isn’t set up yet — invoices can be created and downloaded, but not emailed. Add the SMTP settings in your environment (see README).</div>}
        {children}
      </main>
    </div>
  );
}
