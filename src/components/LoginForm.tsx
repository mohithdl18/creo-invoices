'use client';
import { useActionState } from 'react';
import { login } from '@/app/actions';
import { Message, Submit } from './Submit';
export function LoginForm() {
  const [state, action] = useActionState(login, undefined);
  return (<form action={action} className="space-y-4"><Message state={state} />
    <div><label className="label" htmlFor="pw">Password</label><input id="pw" name="password" type="password" className="input" autoFocus required autoComplete="current-password" /></div>
    <Submit className="btn btn-primary w-full">Sign in</Submit></form>);
}
