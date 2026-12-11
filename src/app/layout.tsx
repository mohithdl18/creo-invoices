import type { Metadata } from 'next';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/great-vibes/400.css';
import './globals.css';

export const metadata: Metadata = { title: 'CREO Invoices', description: 'Create, email and automate invoices' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
