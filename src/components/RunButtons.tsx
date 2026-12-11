'use client';
import { useActionState } from 'react';
import { runAllDue, runRecurringNow } from '@/app/actions';
import { Message, Submit } from './Submit';

export function RunNow({ id, label = 'Create this month’s invoice now' }: { id: number; label?: string }) {
  const [state, action] = useActionState(runRecurringNow, undefined);
  return (<form action={action} className="space-y-2"><input type="hidden" name="id" value={id} /><Submit className="btn btn-sm" confirm="Create (and email, if auto-send is on) this month's invoice now? It will not be sent again on the scheduled day.">{label}</Submit><Message state={state} /></form>);
}
export function RunAllDue() {
  const [state, action] = useActionState(runAllDue, undefined);
  return (<form action={action} className="space-y-2"><Submit className="btn">Run everything due today</Submit><Message state={state} /></form>);
}
