import { authorize, problem } from '../../../../lib/admin';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const { db, error, identity } = await authorize(req);
    if (error) return error;
    const term = (new URL(req.url).searchParams.get('q') || '').trim();
    if (term.length < 2 || term.length > 100)
      return problem('Enter 2 to 100 characters');
    const match = '%' + term.replace(/[!%_]/g, (char) => '!' + char) + '%';
    const catalog = ['owner', 'catalog'].includes(identity.role);
    const sales = ['owner', 'operations'].includes(identity.role);
    const [products, orders, customers] = await Promise.all([
      catalog
        ? db
            .prepare(
              `SELECT id,name,sku,stock FROM products WHERE archived_at IS NULL
        AND (name LIKE ? ESCAPE '!' OR sku LIKE ? ESCAPE '!' OR barcode=?) ORDER BY id DESC LIMIT 8`,
            )
            .bind(match, match, term)
            .all()
        : null,
      sales
        ? db
            .prepare(
              `SELECT id,customer_name,status FROM orders WHERE id LIKE ? ESCAPE '!'
        OR customer_name LIKE ? ESCAPE '!' OR phone=? ORDER BY created_at DESC LIMIT 8`,
            )
            .bind(match, match, term)
            .all()
        : null,
      sales
        ? db
            .prepare(
              `SELECT phone,name,orders FROM customer_summary WHERE name LIKE ? ESCAPE '!'
        OR phone LIKE ? ESCAPE '!' LIMIT 8`,
            )
            .bind(match, match)
            .all()
        : null,
    ]);
    return Response.json(
      {
        products: products?.results || [],
        orders: orders?.results || [],
        customers: customers?.results || [],
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return problem('Global search unavailable', 503);
  }
}
