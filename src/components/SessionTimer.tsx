'use client';
import { useEffect } from 'react';

/** Sends the user to the sign-in page the moment their session's time is up (even if the tab was asleep). */
export function SessionTimer({ expiresAt }: { expiresAt: number }) {
  useEffect(() => {
    const out = () => { window.location.replace('/login?expired=1'); };
    const check = () => { if (Date.now() >= expiresAt) out(); };
    const t = setTimeout(out, Math.max(0, expiresAt - Date.now()) + 1000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [expiresAt]);
  return null;
}
