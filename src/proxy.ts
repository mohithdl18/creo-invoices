import { NextResponse, type NextRequest } from 'next/server';

/*
 * Runs before every page:
 *  1. Strict Content-Security-Policy with a fresh nonce, so only this app's own scripts can run (blocks injected scripts).
 *  2. Quick gate: no session cookie → straight to the sign-in page. (Every page and action still checks the
 *     session in the database — this just stops anonymous visitors early.)
 */
const PUBLIC = ['/login', '/terms', '/privacy', '/terms-and-conditions', '/privacy-policy'];
const SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-creo_session' : 'creo_session';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC.some(p => pathname === p || pathname.startsWith(`${p}/`));
  if (!isPublic && !request.cookies.get(SESSION_COOKIE)?.value) {
    const url = request.nextUrl.clone(); url.pathname = '/login'; url.search = '';
    return NextResponse.redirect(url);
  }

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const https = request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",           // inline style attributes only; no scripts
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'self'",                           // the invoice PDF preview
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",                     // nobody can put this app inside their site
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy', csp);
  if (!isPublic || pathname === '/login') res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

export const config = {
  matcher: [{
    source: '/((?!api|_next/static|_next/image|.*\\.[A-Za-z0-9]+$).*)', // skip files: link-preview image, icons, manifest, robots.txt
    missing: [{ type: 'header', key: 'next-router-prefetch' }, { type: 'header', key: 'purpose', value: 'prefetch' }],
  }],
};
