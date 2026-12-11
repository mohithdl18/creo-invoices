import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Terms & Conditions', description: 'Terms & Conditions of CREO CREATORS LLP, Bengaluru.', robots: { index: true, follow: true }, alternates: { canonical: '/terms' }, openGraph: { title: 'Terms & Conditions — CREO CREATORS', url: '/terms' } };
export default function Page() { return <LegalPage kind="terms" />; }
