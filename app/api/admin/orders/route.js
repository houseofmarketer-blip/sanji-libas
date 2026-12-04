import { authorize, problem } from '../../../../lib/admin';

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
    const id = new URL(req.url).searchParams.get('id');
    const headers = { 'Cache-Control': 'no-store' };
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
          'SELECT o.*,c.channel,c.payment_method,c.payment_status,c.shipping,c.discount,c.delivery_zone FROM orders o LEFT JOIN order_commerce c ON o.id=c.order_id WHERE o.id=?',
        )
        .bind(id),
      db
        .prepare(
          'SELECT oi.*,p.name FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? ORDER BY oi.rowid',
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
