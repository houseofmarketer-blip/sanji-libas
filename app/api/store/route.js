import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../lib/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const [settings, campaigns] = await env.DB.batch([
      env.DB.prepare(
        "SELECT key,value FROM store_settings WHERE key IN ('delivery_fee','support_email','store_name')",
      ),
      env.DB.prepare(
        'SELECT title,copy,collection FROM campaigns WHERE enabled=1 ORDER BY slug LIMIT 20',
      ),
    ]);
    return Response.json(
      {
        settings: Object.fromEntries(
          settings.results.map((row) => [row.key, row.value]),
        ),
        campaigns: campaigns.results,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return problem('Store settings unavailable', 503);
  }
}
