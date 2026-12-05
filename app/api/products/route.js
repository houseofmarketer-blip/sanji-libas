import { catalogProduct, catalogProducts } from '../../../lib/products';
import { problem } from '../../../lib/admin';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const id = new URL(req.url).searchParams.get('id');
    if (id !== null) {
      const product = await catalogProduct(id);
      return product
        ? Response.json(product, { headers: { 'Cache-Control': 'no-store' } })
        : problem('Product not available', 404);
    }
    return Response.json(await catalogProducts(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return problem('Catalog unavailable', 503);
  }
}
