'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './Icon';

const LINKS = [['/', 'Dashboard', 'home'], ['/board', 'Status board', 'board'], ['/invoices', 'Invoices', 'invoice'], ['/recurring', 'Auto invoices', 'repeat'],
  ['/clients', 'Clients', 'users'], ['/items', 'Price list', 'tag']];

export function Nav({ bottom, vertical }: { bottom?: boolean; vertical?: boolean }) {
  const p = usePathname();
  const list = bottom ? [['/settings/security', 'Security', 'shield'], ['/settings', 'Settings', 'settings']] : LINKS;
  return (
    <nav className={`flex gap-1 ${vertical ? 'flex-col' : 'md:flex-col overflow-x-auto'}`}>
      {list.map(([href, label, icon]) => {
        const on = href === '/' ? p === '/' : href === '/settings' ? p === '/settings' : p.startsWith(href);
        return (
          <Link key={href} href={href} className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-full text-[14px] whitespace-nowrap transition-colors ${on ? 'bg-ink text-white' : 'text-neutral-600 hover:bg-neutral-100 hover:text-ink'}`}>
            <Icon name={icon} size={18} className={on ? 'text-lime' : ''} />
            <span className={on ? 'font-medium' : ''}>{label}</span>
            {on && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-lime" />}
          </Link>);
      })}
    </nav>
  );
}
