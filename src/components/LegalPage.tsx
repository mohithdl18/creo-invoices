/* eslint-disable @next/next/no-img-element -- logo is an inline data URL */
import Link from 'next/link';
import { connection } from 'next/server';
import { getSettings } from '@/lib/data';
import { dataUrl, whiteLogo } from '@/lib/brand';
import { defaultPrivacy, defaultTerms, parseLegal } from '@/lib/legal';

export async function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  await connection(); // always read the latest text from the database
  const s = await getSettings();
  const title = kind === 'terms' ? 'Terms & Conditions' : 'Privacy Policy';
  const src = (kind === 'terms' ? s.terms_content : s.privacy_content)?.trim() || (kind === 'terms' ? defaultTerms(s) : defaultPrivacy(s));
  const blocks = parseLegal(src);
  const updated = new Date(s.updated_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const site = s.website ? (/^https?:\/\//.test(s.website) ? s.website : `https://${s.website}`) : null;
  return (
    <div className="min-h-screen bg-canvas">
      <header className="bg-black text-white">
        <div className="max-w-3xl mx-auto px-6 pt-10 pb-24">
          <div className="flex items-center justify-between gap-4">
            {site ? <a href={site}><img src={dataUrl(whiteLogo(s))} alt={s.business_name} className="h-10 w-auto" /></a> : <img src={dataUrl(whiteLogo(s))} alt={s.business_name} className="h-10 w-auto" />}
            <nav className="flex gap-1 text-sm bg-white/10 rounded-full p-1">
              <Link href="/terms" className={`px-4 py-1.5 rounded-full ${kind === 'terms' ? 'bg-white text-black font-medium' : 'text-neutral-300 hover:text-white'}`}>Terms</Link>
              <Link href="/privacy" className={`px-4 py-1.5 rounded-full ${kind === 'privacy' ? 'bg-white text-black font-medium' : 'text-neutral-300 hover:text-white'}`}>Privacy</Link>
            </nav>
          </div>
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight mt-14">{title}</h1>
          <p className="text-neutral-400 mt-3 text-sm">{s.legal_name} · Last updated {updated}</p>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-6 -mt-14 pb-16">
        <article className="bg-white rounded-[28px] p-7 md:p-12 shadow-[0_20px_60px_-30px_rgba(0,0,0,.35)] legal">
          {blocks.map((b, i) => b.t === 'h' ? <h2 key={i}>{b.text}</h2>
            : b.t === 'ul' ? <ul key={i}>{b.items.map((x, k) => <li key={k}>{x}</li>)}</ul>
            : <p key={i}>{b.lines.map((l, k) => <span key={k}>{k > 0 && <br />}{l}</span>)}</p>)}
        </article>
        <footer className="text-center text-xs text-muted mt-8">© {new Date().getFullYear()} {s.legal_name}{site && <> · <a className="underline" href={site}>{s.website!.replace(/^https?:\/\//, '')}</a></>} · <a className="underline" href={`mailto:${s.email}`}>{s.email}</a></footer>
      </main>
    </div>
  );
}
