import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../lib/admin';
import { publicStore } from '../../../lib/store-settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return Response.json(await publicStore(env.DB), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return problem('Store settings unavailable', 503);
  }
}
