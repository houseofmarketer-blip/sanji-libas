import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../../lib/admin';

export async function GET(_req, { params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return problem('Image not found', 404);
  try {
    const { env } = await getCloudflareContext({ async: true });
    const product = await env.DB.prepare(
      'SELECT image FROM products WHERE id=? AND active=1',
    )
      .bind(id)
      .first();
    const match =
      /^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
        product?.image || '',
      );
    if (!match) return problem('Image not found', 404);
    const bytes = Uint8Array.from(atob(match[2]), (char) => char.charCodeAt(0));
    return new Response(bytes, {
      headers: {
        'Content-Type': match[1],
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public,max-age=300',
      },
    });
  } catch {
    return problem('Image unavailable', 503);
  }
}
