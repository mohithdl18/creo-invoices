/* eslint-disable @next/next/no-img-element -- logos are inline data URLs */
import Link from 'next/link';
import { requireAuth } from '@/lib/auth';
import { getRecurrings, getSettings } from '@/lib/data';
import { Nav } from '@/components/Nav';
import { MobileNav } from '@/components/MobileNav';
import { SessionTimer } from '@/components/SessionTimer';
import { Icon } from '@/components/Icon';
import { logout } from '@/app/actions';
import { emailConfigured } from '@/lib/email';
import { darkLogo, dataUrl } from '@/lib/brand';
import { nextRunDate } from '@/lib/recurring';
import { fmtDate, today } from '@/lib/dates';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAuth();
  const [s, recs] = await Promise.all([getSettings(), getRecurrings()]);
  const t = today();
  const next = recs.filter(r => r.active).map(r => ({ r, d: nextRunDate(r, t) })).filter(x => x.d).sort((a, b) => a.d!.localeCompare(b.d!))[0];
  const nextCard = (
    <div className="card-dark rounded-[22px] p-4">
      <div className="relative">
        <div className="flex items-center gap-2 text-[12px] text-neutral-400"><Icon name="bolt" size={14} className="text-lime" /> Next auto invoice</div>
        {next ? <><div className="font-semibold mt-2 leading-snug text-[15px]">{next.r.name}</div><div className="text-xs text-neutral-400 mt-0.5">{next.r.client_name} · {fmtDate(next.d)}</div></>
          : <div className="text-sm mt-2 text-neutral-300">No auto invoices set up yet.</div>}
        <Link href={next ? '/recurring' : '/recurring/new'} className="btn btn-lime btn-sm w-full mt-3">{next ? 'View schedule' : 'Set one up'}</Link>
      </div>
    </div>);
  const logoutBtn = <form action={logout}><button className="flex items-center gap-3 px-3.5 py-2 text-[14px] text-neutral-500 hover:text-ink w-full"><Icon name="logout" size={18} /> Log out</button></form>;
  return (
    <div className="md:flex min-h-screen">
      <SessionTimer expiresAt={session.expires_at.getTime()} />
      <MobileNav logo={dataUrl(darkLogo(s))} name={s.business_name}>
        <Nav vertical />
        <div className="mt-auto space-y-3">{nextCard}<Nav bottom vertical />{logoutBtn}</div>
      </MobileNav>
      <aside className="hidden md:block md:w-[248px] md:fixed md:inset-y-0 md:p-3 shrink-0">
        <div className="bg-white h-full rounded-[28px] flex flex-col gap-4 p-4">
          <Link href="/" className="px-2 pt-2 pb-4 shrink-0">
            <img src={dataUrl(darkLogo(s))} alt={s.business_name} className="h-10 w-auto max-w-[150px] object-contain object-left" />
          </Link>
          <Nav vertical />
          <div className="mt-auto space-y-3">{nextCard}<Nav bottom vertical />{logoutBtn}</div>
        </div>
      </aside>
      <main className="md:ml-[248px] flex-1 min-w-0 px-4 pt-2 pb-28 md:p-7 md:pl-5 max-w-[1320px]">
        {!emailConfigured() && <div className="alert alert-warn mb-5">Email isn’t set up yet — invoices can be created and downloaded, but not emailed. Add RESEND_API_KEY and EMAIL_FROM to your environment variables (see RESEND_SETUP.md).</div>}
        {children}
      </main>
    </div>
  );
}
