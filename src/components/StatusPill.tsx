import { today } from '@/lib/dates';
export function StatusPill({ inv }: { inv: { status: string; due_date: string; email_error?: string | null } }) {
  const overdue = inv.status === 'sent' && inv.due_date < today();
  return <span className={`pill pill-${overdue ? 'overdue' : inv.status}`}>{overdue ? 'Overdue' : inv.status === 'sent' ? 'Sent · unpaid' : inv.status}</span>;
}
