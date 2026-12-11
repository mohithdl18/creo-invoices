import { isAuthed } from '@/lib/auth';
import { getClient, getInvoice, getSettings } from '@/lib/data';
import { renderInvoicePdf } from '@/lib/pdf';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) return new Response('Unauthorized', { status: 401 });
  const inv = await getInvoice(Number((await params).id));
  if (!inv) return new Response('Not found', { status: 404 });
  const [client, s] = await Promise.all([getClient(inv.client_id), getSettings()]);
  const pdf = await renderInvoicePdf(inv, client!, s);
  const name = `${inv.number.replace(/[^\w.-]+/g, '-')}.pdf`;
  const download = new URL(req.url).searchParams.has('download');
  return new Response(Buffer.from(pdf), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${name}"`, 'Cache-Control': 'no-store' } });
}
