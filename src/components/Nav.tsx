'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [['/', 'Dashboard'], ['/invoices', 'Invoices'], ['/recurring', 'Auto invoices'], ['/clients', 'Clients'], ['/items', 'Price list'], ['/settings', 'Settings']];

export function Nav() {
  const p = usePathname();
  return (
    <nav className="flex md:flex-col gap-1 overflow-x-auto">
      {LINKS.map(([href, label]) => {
        const on = href === '/' ? p === '/' : p.startsWith(href);
        return <Link key={href} href={href} className={`px-3 py-2 rounded-lg text-sm whitespace-nowrap ${on ? 'bg-white text-ink font-medium' : 'text-neutral-300 hover:bg-white/10 hover:text-white'}`}>{label}</Link>;
      })}
    </nav>
  );
}
