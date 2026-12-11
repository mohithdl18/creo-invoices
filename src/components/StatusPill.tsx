import { today } from '@/lib/dates';
const LABEL: Record<string, string> = { draft: 'Generated', sent: 'Sent', paid: 'Received', void: 'Void' };
export function StatusPill({ inv }: { inv: { status: string; due_date: string; email_error?: string | null } }) {
  const overdue = inv.status === 'sent' && inv.due_date < today();
  return <span className={`pill pill-${overdue ? 'overdue' : inv.status}`}>{overdue ? 'Overdue' : inv.status === 'sent' ? 'Sent · awaiting payment' : LABEL[inv.status] ?? inv.status}</span>;
}
export function KindPill({ kind }: { kind: string }) {
  return <span className={`pill ${kind === 'non_gst' ? 'pill-ng' : 'pill-gst'}`}>{kind === 'non_gst' ? 'Non-GST' : 'GST'}</span>;
}
