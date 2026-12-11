'use client';
import { useActionState } from 'react';
import { login, type LoginState } from '@/app/actions';
import { Submit } from './Submit';

export function LoginForm({ twoStep }: { twoStep: boolean }) {
  const [state, action] = useActionState<LoginState, FormData>(login, undefined);
  return (
    <form action={action} className="space-y-4" autoComplete="on">
      {state?.error && <div className={`alert ${state.left !== undefined && state.left > 1 ? 'alert-warn' : 'alert-err'}`} role="alert">{state.error}</div>}
      <div><label className="label" htmlFor="pw">Password</label>
        <input id="pw" name="password" type="password" className="input" autoFocus required maxLength={256} autoComplete="current-password" /></div>
      {twoStep && (
        <div><label className="label" htmlFor="code">6-digit code from your authenticator app</label>
          <input id="code" name="code" className="input tracking-[.4em] text-center font-medium" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} required autoComplete="one-time-code" placeholder="••••••" /></div>)}
      <Submit className="btn btn-primary w-full">Sign in</Submit>
    </form>
  );
}
