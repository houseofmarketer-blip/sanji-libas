import { getCloudflareContext } from '@opennextjs/cloudflare';
import { problem } from '../../../../lib/admin';

export async function GET(req, { params }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) return problem('Image not found', 404);
  try {
    const { env } = await getCloudflareContext({ async: true });
    const photo = new URL(req.url).searchParams.get('photo');
    if (photo !== null && !/^[0-5]$/.test(photo))
      return problem('Image not found', 404);
    const product =
      photo === null
        ? await env.DB.prepare(
            'SELECT image FROM products WHERE id=? AND active=1 AND archived_at IS NULL',
          )
            .bind(id)
            .first()
        : await env.DB.prepare(
            `SELECT CASE WHEN json_valid(d.data) THEN json_extract(d.data,?) END AS image
          FROM products p JOIN product_details d ON p.id=d.product_id
          WHERE p.id=? AND p.active=1 AND p.archived_at IS NULL`,
          )
            .bind('$.galleryImages[' + photo + ']', id)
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
