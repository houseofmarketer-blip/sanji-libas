import { authorize, problem } from '../../../../lib/admin';

import { csvText } from '../../../../lib/csv';

export const dynamic = 'force-dynamic';

const transitions = {
  pending: ['confirmed', 'canceled'],
  confirmed: ['processing', 'canceled'],
  processing: ['courier', 'canceled'],
  courier: ['on_the_way', 'delivered'],
  on_the_way: ['delivered'],
  delivered: ['refunded'],
};

export async function GET(req) {
  try {
    const { db, error } = await authorize(req, ['operations']);
    if (error) return error;
    const params = new URL(req.url).searchParams;
    const id = params.get('id');
    const headers = { 'Cache-Control': 'no-store' };
    if (!id && (params.has('page') || params.get('download') === 'csv')) {
      const status = params.get('status') || 'all';
      const channel = params.get('channel') || 'all';
      const term = (params.get('q') || '').trim();
      const page = Number(params.get('page') || 0);
      if (
        !Number.isSafeInteger(page) ||
        page < 0 ||
        page > 100000 ||
        term.length > 100 ||
        ![
          'all',
          'pending',
          'confirmed',
          'processing',
          'courier',
          'on_the_way',
          'delivered',
          'canceled',
          'refunded',
        ].includes(status) ||
        !['all', 'web', 'manual', 'pos'].includes(channel)
      )
        return problem('Invalid orders filter');
      const search = '%' + term.replace(/[!%_]/g, (char) => '!' + char) + '%';
      const conditions =
        "FROM orders o LEFT JOIN order_commerce c ON c.order_id=o.id WHERE (?='all' OR o.status=?) AND (?='all' OR COALESCE(c.channel,'web')=?) AND (o.id LIKE ? ESCAPE '!' OR o.customer_name LIKE ? ESCAPE '!' OR o.phone LIKE ? ESCAPE '!')";
      const filters = [
        status,
        status,
        channel,
        channel,
        search,
        search,
        search,
      ];
      const columns = [
        'id',
        'created_at',
        'customer_name',
        'phone',
        'total',
        'status',
        'channel',
      ];
      const selection =
        "SELECT o.id,o.created_at,o.customer_name,o.phone,o.total,o.status,COALESCE(c.channel,'web') AS channel ";
      const bound = (sql, ...extra) =>
        db.prepare(sql).bind(...filters, ...extra);
      if (params.get('download') === 'csv') {
        const { results } = await bound(
          selection +
            conditions +
            ' ORDER BY o.created_at DESC,o.id DESC LIMIT 5001',
        ).all();
        if (results.length > 5000)
          return problem(
            'Narrow your filters to export at most 5,000 orders',
            409,
          );
        return new Response(csvText(results, columns), {
          headers: {
            ...headers,
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition':
              'attachment; filename="sanji-libas-orders.csv"',
          },
        });
      }
      const [orders, tally, states] = await db.batch([
        bound(
          selection +
            conditions +
            ' ORDER BY o.created_at DESC,o.id DESC LIMIT 50 OFFSET ?',
          page * 50,
        ),
        bound('SELECT COUNT(*) AS total ' + conditions),
        db.prepare(
          'SELECT status,COUNT(*) AS count FROM orders GROUP BY status',
        ),
      ]);
      const counts = Object.fromEntries(
        states.results.map((row) => [row.status, row.count]),
      );
      return Response.json(
        {
          rows: orders.results,
          total: tally.results[0].total,
          pageSize: 50,
          counts,
        },
        {
          headers,
        },
      );
    }
    if (!id) {
      const { results } = await db
        .prepare(
          'SELECT * FROM orders ORDER BY created_at DESC,id DESC LIMIT 500',
        )
        .all();
      return Response.json(results, { headers });
    }
    const [orders, items, custom, shipments] = await db.batch([
      db
        .prepare(
          `SELECT o.*,c.channel,c.payment_method,c.payment_status,c.shipping,c.discount,c.delivery_zone,
            COALESCE((SELECT SUM(r.refund_amount) FROM item_returns r JOIN order_items i ON i.line_key=r.line_key
                      WHERE i.order_id=o.id AND r.status='refunded'),0) AS item_refunds FROM orders o LEFT JOIN order_commerce c ON o.id=c.order_id WHERE o.id=?`,
        )
        .bind(id),
      db
        .prepare(
          `SELECT oi.*,p.name,CASE WHEN EXISTS(SELECT 1 FROM returns WHERE order_id=oi.order_id AND status<>'rejected')
            THEN 0 ELSE oi.quantity-COALESCE((SELECT SUM(quantity) FROM item_returns WHERE line_key=oi.line_key AND status<>'rejected'),0) END AS returnable
            FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? ORDER BY oi.rowid`,
        )
        .bind(id),
      db.prepare('SELECT * FROM order_measurements WHERE order_id=?').bind(id),
      db.prepare('SELECT * FROM shipments WHERE order_id=?').bind(id),
    ]);
    const order = orders.results[0];
    if (!order) return problem('Order was not found', 404);
    return Response.json(
      {
        order,
        items: items.results,
        measurements: custom.results,
        shipment: shipments.results[0],
        transitions: transitions[order.status] || [],
      },
      { headers },
    );
  } catch {
    return problem('Orders unavailable', 503);
  }
}

function auditOrder(db, identity, id, action) {
  return db
    .prepare(
      'INSERT INTO activity_log(actor,action,resource) SELECT ?,?,? WHERE changes()>0',
    )
    .bind(identity.email, action, 'order:' + id);
}

export async function PATCH(req) {
  try {
    const { db, error, identity } = await authorize(req, ['operations']);
    if (error) return error;
    const { id, status, action } = await req.json();
    if (action === 'collect' && /^\d{10,17}$/.test(String(id))) {
      const statement = db
        .prepare(
          `UPDATE order_commerce SET payment_status='paid'
        WHERE order_id=? AND payment_method='cod' AND payment_status='unpaid'
        AND EXISTS(SELECT 1 FROM orders WHERE id=? AND status='delivered')`,
        )
        .bind(String(id), String(id));
      const [update] = await db.batch([
        statement,
        auditOrder(db, identity, id, 'recorded COD collection'),
      ]);
      return update.meta.changes
        ? Response.json({ ok: true })
        : problem('COD can be recorded once the order is delivered', 409);
    }
    if (!/^\d{10,17}$/.test(String(id)) || typeof status !== 'string')
      return problem('Invalid order update');
    const order = await db
      .prepare('SELECT status FROM orders WHERE id=?')
      .bind(String(id))
      .first();
    if (!order) return problem('Order was not found', 404);
    if (!transitions[order.status]?.includes(status))
      return problem('Order status transition is unavailable', 409);
    const statement = db
      .prepare(
        `UPDATE orders SET status=? WHERE id=? AND status=?
      AND (?<>'canceled' OR NOT EXISTS(SELECT 1 FROM shipments WHERE order_id=?))
      AND (?<>'refunded' OR EXISTS(SELECT 1 FROM returns WHERE order_id=? AND status='received'))`,
      )
      .bind(
        status,
        String(id),
        order.status,
        status,
        String(id),
        status,
        String(id),
      );
    const [result] = await db.batch([
      statement,
      auditOrder(db, identity, id, 'changed status to ' + status),
    ]);
    return result.meta.changes
      ? Response.json({ ok: true })
      : problem('Order changed or the return has not been received', 409);
  } catch {
    return problem('Update failed', 500);
  }
}
