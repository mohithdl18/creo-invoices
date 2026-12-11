import type { Metadata, Viewport } from 'next';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/great-vibes/400.css';
import './globals.css';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { GlobalLoader } from '@/components/GlobalLoader';

export const metadata: Metadata = { title: 'CREO Invoices', description: 'Create, email and automate invoices', robots: { index: false, follow: false } };

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#e8e8e5' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers(); // every page is rendered per request, so each one gets its own CSP nonce
  return (<html lang="en"><body>{children}<Suspense fallback={null}><GlobalLoader /></Suspense></body></html>);
}
