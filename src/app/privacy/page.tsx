import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy', description: 'Privacy Policy of CREO CREATORS LLP, Bengaluru.', robots: { index: true, follow: true }, alternates: { canonical: '/privacy' }, openGraph: { title: 'Privacy Policy — CREO CREATORS', url: '/privacy' } };
export default function Page() { return <LegalPage kind="privacy" />; }
