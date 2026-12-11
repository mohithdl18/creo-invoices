'use client';
// Full-screen loader: greys the page, blocks clicks and shows a spinner whenever the app
// is waiting on the server — page changes, form submits, and any server action / refresh.
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

const SAFETY_MS = 15000; // never leave the screen locked if something unexpected happens

export function GlobalLoader() {
  const pathname = usePathname(), search = useSearchParams();
  const [inflight, setInflight] = useState(0);   // server requests running right now
  const [pending, setPending] = useState(false); // a click/submit is waiting for its request to start
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = pending || inflight > 0;

  const startPending = () => {
    setPending(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setPending(false), SAFETY_MS);
  };
  const stopPending = () => { setPending(false); if (timer.current) clearTimeout(timer.current); };

  // A new page has rendered → done.
  const route = `${pathname}?${search}`;
  const [seen, setSeen] = useState(route);
  if (seen !== route) { setSeen(route); if (pending) setPending(false); }

  // Track every request the app makes to the server (navigations, server actions, refreshes).
  // Background prefetches are ignored so the screen only locks for things the user did.
  useEffect(() => {
    const original = window.fetch;
    let count = 0;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const [input, init] = args;
      const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      const background = h.has('next-router-prefetch') || h.has('next-router-segment-prefetch') || h.get('purpose') === 'prefetch';
      if (background) return original(...args);
      count++; setInflight(count);
      try { return await original(...args); }
      finally { count = Math.max(0, count - 1); setInflight(count); if (count === 0) stopPending(); }
    };
    return () => { window.fetch = original; };
  }, []);

  // Start the loader the moment the user clicks a link or submits a form (before the request begins).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return; // files / PDFs open on their own
      if (url.pathname === location.pathname && url.search === location.search) return; // same page, nothing to load
      startPending();
    };
    const onSubmit = (e: SubmitEvent) => { if (!e.defaultPrevented) startPending(); };
    const onShow = () => { stopPending(); setInflight(0); }; // coming back with the browser's back button
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    window.addEventListener('pageshow', onShow);
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('submit', onSubmit); window.removeEventListener('pageshow', onShow); };
  }, []);

  // While busy, ignore keyboard "clicks" too (Enter / Space) so nothing is submitted twice.
  useEffect(() => {
    if (!busy) return;
    const block = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); } };
    window.addEventListener('keydown', block, true);
    document.body.setAttribute('aria-busy', 'true');
    return () => { window.removeEventListener('keydown', block, true); document.body.removeAttribute('aria-busy'); };
  }, [busy]);

  return (
    <div className={`loader-veil ${busy ? 'on' : ''}`} aria-hidden={!busy}>
      <div className="loader-chip" role="progressbar" aria-label="Loading">
        <svg viewBox="0 0 50 50" className="loader-ring"><circle cx="25" cy="25" r="19" className="loader-track" /><circle cx="25" cy="25" r="19" className="loader-arc" /></svg>
      </div>
    </div>
  );
}
