'use client';
/* eslint-disable @next/next/no-img-element -- logo is an inline data URL */
// Phone navigation: a slim top bar with a menu sheet, and a bottom tab bar for the screens used most.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from './Icon';

const TABS = [['/', 'Home', 'home'], ['/board', 'Board', 'board'], ['/invoices', 'Invoices', 'invoice'], ['/recurring', 'Auto', 'repeat']] as const;

export function MobileNav({ logo, name, children }: { logo: string; name: string; children: React.ReactNode }) {
  const p = usePathname();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(p);
  if (seen !== p) { setSeen(p); setOpen(false); } // close the menu after navigating
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);
  const on = (href: string) => (href === '/' ? p === '/' : p.startsWith(href));
  return (
    <div className="md:hidden">
      <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 flex items-center justify-between">
        <Link href="/"><img src={logo} alt={name} className="h-8 w-auto max-w-[130px] object-contain object-left" /></Link>
        <div className="flex items-center gap-2">
          <Link href="/invoices/new?type=gst" className="icon-btn !bg-ink !text-white hover:!bg-ink !rotate-0" aria-label="New invoice"><Icon name="plus" size={18} /></Link>
          <button type="button" onClick={() => setOpen(true)} className="icon-btn !bg-white !rotate-0" aria-label="Open menu" aria-expanded={open}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
          </button>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
          <button type="button" className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute right-2 top-2 bottom-2 w-[min(320px,88vw)] bg-white rounded-[26px] p-4 flex flex-col gap-4 overflow-y-auto shadow-2xl animate-[sheet_.22s_ease-out]">
            <div className="flex items-center justify-between">
              <img src={logo} alt={name} className="h-8 w-auto max-w-[130px] object-contain object-left" />
              <button type="button" onClick={() => setOpen(false)} className="icon-btn !rotate-0" aria-label="Close menu">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            {children}
          </div>
        </div>)}

      <nav className="fixed bottom-0 inset-x-0 z-40 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pointer-events-none">
        <div className="pointer-events-auto mx-auto max-w-md bg-ink text-white rounded-full p-1.5 flex justify-between shadow-[0_12px_30px_-10px_#000a]">
          {TABS.map(([href, label, icon]) => (
            <Link key={href} href={href} className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded-full text-[10.5px] transition-colors ${on(href) ? 'bg-lime text-ink font-medium' : 'text-neutral-400'}`}>
              <Icon name={icon} size={19} />{label}
            </Link>))}
          <button type="button" onClick={() => setOpen(true)} className="flex-1 flex flex-col items-center gap-0.5 py-1.5 rounded-full text-[10.5px] text-neutral-400">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>More
          </button>
        </div>
      </nav>
    </div>
  );
}
