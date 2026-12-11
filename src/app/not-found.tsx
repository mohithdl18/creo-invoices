import Link from 'next/link';
export default function NotFound() { return <main className="p-10 text-center"><h1 className="text-xl font-semibold">Not found</h1><p className="text-muted mt-2"><Link className="underline" href="/">Go to dashboard</Link></p></main>; }
