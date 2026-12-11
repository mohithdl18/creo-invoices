import type { Metadata, Viewport } from 'next';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/great-vibes/400.css';
import './globals.css';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { GlobalLoader } from '@/components/GlobalLoader';

const SITE = (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')).replace(/\/+$/, '');
const TITLE = 'CREO Invoices — CREO CREATORS';
const DESCRIPTION = 'The private billing workspace of CREO CREATORS LLP: GST invoices and Non-GST bills, sent to clients in one click, with auto invoices and a live view of money collected.';

// Link previews (WhatsApp, iMessage, LinkedIn, X, Slack, Telegram…) use the Open Graph tags below.
// The preview image is src/app/opengraph-image.jpg (1200×630) — Next.js adds it to every page automatically.
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITLE, template: '%s · CREO Invoices' },
  description: DESCRIPTION,
  applicationName: 'CREO Invoices',
  authors: [{ name: 'CREO CREATORS LLP', url: 'https://creocreators.in' }],
  creator: 'CREO CREATORS LLP',
  publisher: 'CREO CREATORS LLP',
  category: 'business',
  keywords: ['CREO CREATORS', 'invoices', 'GST invoice', 'billing', 'Bengaluru'],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website', url: '/', siteName: 'CREO Invoices', locale: 'en_IN',
    title: TITLE, description: DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, creator: '@creocreators_' },
  appleWebApp: { capable: true, title: 'CREO Invoices', statusBarStyle: 'default' },
  formatDetection: { telephone: false, email: false, address: false },
  // Private app: keep it out of search results (link previews still work).
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#e8e8e5' }, { media: '(prefers-color-scheme: dark)', color: '#121212' }] };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers(); // every page is rendered per request, so each one gets its own CSP nonce
  return (<html lang="en"><body>{children}<Suspense fallback={null}><GlobalLoader /></Suspense></body></html>);
}
