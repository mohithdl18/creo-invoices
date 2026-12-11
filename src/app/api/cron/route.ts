import { safeEqual } from '@/lib/security';
import { runDue } from '@/lib/recurring';
import { refreshRecentStatuses } from '@/lib/email';

export const maxDuration = 60;

/**
 * Called once a day (Vercel Cron, or any scheduler) with: Authorization: Bearer <CRON_SECRET>.
 * Creates and emails every auto invoice whose day has arrived this month. Safe to call repeatedly.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16 || !safeEqual(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return new Response('Unauthorized', { status: 401 });
  const results = await runDue();
  const statuses_checked = await refreshRecentStatuses();
  return Response.json({ ok: true, ran_at: new Date().toISOString(), results, statuses_checked });
}
