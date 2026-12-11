import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import type { Settings } from './types';

// Built-in CREO CREATORS logos (used until different ones are uploaded in Settings).
const DIR = path.join(process.cwd(), 'src', 'brand');
const cache = new Map<string, Buffer>();
const file = (name: string) => { if (!cache.has(name)) cache.set(name, fs.readFileSync(path.join(DIR, name))); return cache.get(name)!; };

export type Logo = { bytes: Buffer; mime: string };
/** White logo — for the black PDF header and the app sidebar. */
export function whiteLogo(s: Settings): Logo {
  return s.logo_white_data ? { bytes: Buffer.from(s.logo_white_data, 'base64'), mime: s.logo_white_mime || 'image/png' } : { bytes: file('logo-white.png'), mime: 'image/png' };
}
/** Dark logo — for light backgrounds (sign-in page). */
export function darkLogo(s: Settings): Logo {
  return s.logo_data ? { bytes: Buffer.from(s.logo_data, 'base64'), mime: s.logo_mime || 'image/png' } : { bytes: file('logo-dark.png'), mime: 'image/png' };
}
export const dataUrl = (l: Logo) => `data:${l.mime};base64,${l.bytes.toString('base64')}`;
