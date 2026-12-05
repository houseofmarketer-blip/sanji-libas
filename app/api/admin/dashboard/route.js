import { authorize, problem } from '../../../../lib/admin';

export const dynamic = 'force-dynamic';

function isoDate(date) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}

export async function GET(req) {
  try {
    const { db, error, identity } = await authorize(req);
    if (error) return error;
    const query = new URL(req.url).searchParams;
    const day = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10);
    const start =
      query.get('from') ||
      new Date(Date.now() - 29 * 86400000 + 6 * 3600000)
        .toISOString()
        .slice(0, 10);
    const end = query.get('to') || day;
    if (
      !isoDate(start) ||
      !isoDate(end) ||
      start > end ||
      Date.parse(end) - Date.parse(start) > 366 * 86400000
    ) {
      return problem('Choose a date range of up to one year');
    }
    const sales = ['owner', 'operations', 'finance'].includes(identity.role);
    const finance = ['owner', 'finance'].includes(identity.role);
    const catalog = ['owner', 'catalog', 'operations'].includes(identity.role);
    const dateRange =
      "created_at>=datetime(?,'-6 hours') AND created_at<datetime(?,'+18 hours')";
    const data = { from: start, to: end };
    if (sales) {
      const [orders, trend, pending] = await db.batch([
        db
          .prepare(
            `SELECT COUNT(*) AS orders,
          COALESCE(SUM(CASE WHEN status='delivered' THEN total-COALESCE((SELECT SUM(ir.refund_amount) FROM order_items oi JOIN item_returns ir ON ir.line_key=oi.line_key WHERE oi.order_id=orders.id AND ir.status='refunded'),0) END),0) AS delivered_sales
          FROM orders WHERE ` + dateRange,
          )
          .bind(start, end),
        db
          .prepare(
            `SELECT date(created_at,'+6 hours') AS day,
          SUM(CASE WHEN status='delivered' THEN total-COALESCE((SELECT SUM(ir.refund_amount) FROM order_items oi JOIN item_returns ir ON ir.line_key=oi.line_key WHERE oi.order_id=orders.id AND ir.status='refunded'),0) ELSE 0 END) AS sales,COUNT(*) AS orders
          FROM orders WHERE ` +
              dateRange +
              ' GROUP BY day ORDER BY day',
          )
          .bind(start, end),
        db.prepare(
          "SELECT COUNT(*) AS pending FROM orders WHERE status='pending'",
        ),
      ]);
      data.orders = orders.results[0];
      data.trend = trend.results;
      data.pending = pending.results[0].pending;
    }
    if (catalog) {
      data.lowStock = (
        await db
          .prepare(
            `WITH alert_threshold AS (
                SELECT COALESCE((SELECT CAST(NULLIF(value,'') AS INTEGER) FROM store_settings WHERE key='low_stock_threshold'),5) AS quantity
              )
              SELECT p.id,p.name,p.stock,NULL AS variant_id,NULL AS size,NULL AS color FROM products p,alert_threshold t
              WHERE p.active=1 AND p.archived_at IS NULL AND p.variant_tracked=0 AND p.stock<=t.quantity
              UNION ALL
              SELECT p.id,p.name,v.stock,v.id,v.size,v.color FROM products p JOIN product_variants v ON v.product_id=p.id
              CROSS JOIN alert_threshold t
              WHERE p.active=1 AND p.archived_at IS NULL AND p.variant_tracked=1 AND v.stock<=t.quantity
              ORDER BY stock,id,variant_id LIMIT 20`,
          )
          .all()
      ).results;
    }
    if (finance) {
      const [cash, margin] = await db.batch([
        db
          .prepare(
            `SELECT COALESCE(SUM(CASE WHEN kind='income' THEN amount END),0) AS income,
          COALESCE(SUM(CASE WHEN kind='expense' THEN amount END),0) AS expenses
          FROM ledger WHERE ` + dateRange,
          )
          .bind(start, end),
        db
          .prepare(
            `SELECT COUNT(*) AS orders,
          COALESCE(SUM(merchandise-discount-cost),0) AS gross_profit
          FROM (SELECT o.id,SUM(i.unit_price*i.quantity) AS merchandise,
            COALESCE(c.discount,0)+SUM(COALESCE((SELECT SUM(ir.refund_amount) FROM item_returns ir WHERE ir.line_key=i.line_key AND ir.status='refunded'),0)) AS discount,SUM(i.unit_cost*(i.quantity-COALESCE((SELECT SUM(ir.restocked) FROM item_returns ir WHERE ir.line_key=i.line_key AND ir.status='refunded'),0))) AS cost
            FROM orders o JOIN order_items i ON o.id=i.order_id LEFT JOIN order_commerce c ON c.order_id=o.id
            WHERE o.status='delivered' AND o.` +
              dateRange.replace(' AND created_at', ' AND o.created_at') +
              ' GROUP BY o.id HAVING COUNT(i.unit_cost)=COUNT(*))',
          )
          .bind(start, end),
      ]);
      data.cash = cash.results[0];
      data.margin = margin.results[0];
    }
    return Response.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return problem('Dashboard data unavailable', 503);
  }
}
