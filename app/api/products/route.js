import { catalogProducts } from '../../../lib/products';
import { problem } from '../../../lib/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return Response.json(await catalogProducts(), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return problem('Catalog unavailable', 503);
  }
}
