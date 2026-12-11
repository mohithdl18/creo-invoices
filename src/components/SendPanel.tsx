'use client';
import { useActionState } from 'react';
import { sendInvoiceAction } from '@/app/actions';
import { Message, Submit } from './Submit';

export function SendPanel({ id, to, cc, subject, body, sentAt, ready }: { id: number; to: string; cc: string; subject: string; body: string; sentAt: string | null; ready: boolean }) {
  const [state, action] = useActionState(sendInvoiceAction, undefined);
  return (
    <form action={action} className="card space-y-3">
      <input type="hidden" name="id" value={id} />
      <h2 className="font-semibold">{sentAt ? 'Send again' : 'Email details'}</h2>
      {!sentAt && <p className="text-xs text-muted">Nothing is sent until you press Send. Sending moves it to <b>Sent</b> on the status board.</p>}
      {sentAt && <p className="text-xs text-muted">Last sent {sentAt}</p>}
      <Message state={state} />
      <div><label className="label" htmlFor="to">To</label><input id="to" name="to" className="input" defaultValue={to} required /></div>
      <div><label className="label" htmlFor="cc">Cc</label><input id="cc" name="cc" className="input" defaultValue={cc} placeholder="Optional, comma separated" /></div>
      <div><label className="label" htmlFor="subject">Subject</label><input id="subject" name="subject" className="input" defaultValue={subject} required /></div>
      <div><label className="label" htmlFor="body">Message</label><textarea id="body" name="body" rows={7} className="input" defaultValue={body} /></div>
      <p className="hint">The invoice PDF is attached automatically.</p>
      <Submit className="btn btn-primary w-full" confirm={`Email this to ${to}?`}>{ready ? (sentAt ? 'Send again' : 'Send') : 'Email not set up'}</Submit>
    </form>
  );
}
