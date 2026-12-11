'use client';
import { useFormStatus } from 'react-dom';
export function Submit({ children, className = 'btn btn-primary', name, value, confirm: ask }: { children: React.ReactNode; className?: string; name?: string; value?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return <button type="submit" name={name} value={value} disabled={pending} className={className}
    onClick={e => { if (ask && !window.confirm(ask)) e.preventDefault(); }}>{pending ? 'Working…' : children}</button>;
}
export function Message({ state }: { state?: { error?: string; ok?: string } }) {
  if (!state) return null;
  if (state.error) return <div className="alert alert-err">{state.error}</div>;
  if (state.ok) return <div className="alert alert-ok">{state.ok}</div>;
  return null;
}
