import { problem } from './admin';

export const returnRows = `SELECT r.id,i.order_id,p.name AS product,i.size,i.color,r.quantity,r.restocked,r.status,
  r.refund_amount,r.reason,r.created_at
  FROM item_returns r JOIN order_items i ON i.line_key=r.line_key JOIN products p ON p.id=i.product_id`;

export function refundValue(items, lineKey, discount, previous, quantity) {
  const total = items.reduce(
    (sum, row) => sum + BigInt(row.quantity) * BigInt(row.unit_price),
    0n,
  );
  if (!total) return 0;
  let grossBefore = 0n;
  for (const row of items) {
    const gross = BigInt(row.quantity) * BigInt(row.unit_price);
    const grossAfter = grossBefore + gross;
    if (row.line_key === lineKey) {
      const reduction =
        (BigInt(discount) * grossAfter) / total -
        (BigInt(discount) * grossBefore) / total;
      const net = gross - reduction,
        units = BigInt(row.quantity);
      return Number(
        (net * BigInt(previous + quantity)) / units -
          (net * BigInt(previous)) / units,
      );
    }
    grossBefore = grossAfter;
  }
  return 0;
}

export async function itemReturn(db, identity, body) {
  const action = body.action;
  let statement;
  if (action === 'request_item') {
    const { line_key, quantity } = body;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (
      !/^[a-f0-9-]{32,36}$/i.test(line_key || '') ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      !reason ||
      reason.length > 500
    ) {
      return problem('Choose an order item, quantity, and reason');
    }
    statement = db
      .prepare(
        'INSERT INTO item_returns(id,line_key,quantity,reason) VALUES(?,?,?,?)',
      )
      .bind(crypto.randomUUID(), line_key, quantity, reason);
  } else {
    const { id } = body;
    if (!/^[a-f0-9-]{36}$/i.test(id || ''))
      return problem('Choose an item return');
    if (action === 'receive_item') {
      const restocked = body.restocked;
      if (!Number.isSafeInteger(restocked) || restocked < 0)
        return problem('Enter the sellable quantity');
      statement = db
        .prepare(
          `UPDATE item_returns SET status='received',restocked=?,received_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='requested' AND quantity>=?`,
        )
        .bind(restocked, id, restocked);
    } else if (action === 'reject_item') {
      statement = db
        .prepare(
          "UPDATE item_returns SET status='rejected' WHERE id=? AND status='requested'",
        )
        .bind(id);
    } else if (action === 'refund_item') {
      const row = await db
        .prepare(
          `SELECT r.line_key,r.quantity,i.order_id,c.discount,c.payment_status,
        COALESCE((SELECT SUM(quantity) FROM item_returns WHERE line_key=r.line_key AND status='refunded'),0) AS previous
        FROM item_returns r JOIN order_items i ON i.line_key=r.line_key
        LEFT JOIN order_commerce c ON c.order_id=i.order_id WHERE r.id=? AND r.status='received'`,
        )
        .bind(id)
        .first();
      if (!row || row.payment_status !== 'paid')
        return problem(
          'Receive the return and record payment collection before refunding',
          409,
        );
      const { results } = await db
        .prepare(
          'SELECT line_key,quantity,unit_price FROM order_items WHERE order_id=? ORDER BY line_key',
        )
        .bind(row.order_id)
        .all();
      const amount = refundValue(
        results,
        row.line_key,
        row.discount,
        row.previous,
        row.quantity,
      );
      if (
        !Number.isSafeInteger(body.expected_refund) ||
        body.expected_refund !== amount
      ) {
        return problem(
          'Refund amount changed. Review the latest amount before recording it',
          409,
        );
      }
      statement = db
        .prepare(
          `UPDATE item_returns SET status='refunded',refund_amount=?,refunded_at=CURRENT_TIMESTAMP
        WHERE id=? AND status='received' AND
        (SELECT COALESCE(SUM(quantity),0) FROM item_returns WHERE line_key=? AND status='refunded')=?
        AND EXISTS(SELECT 1 FROM order_commerce WHERE order_id=? AND payment_status='paid')`,
        )
        .bind(amount, id, row.line_key, row.previous, row.order_id);
    } else return problem('Invalid return action');
  }
  const [result] = await db.batch([
    statement,
    db
      .prepare(
        'INSERT INTO activity_log(actor,action,resource) SELECT ?,?,? WHERE changes()=1',
      )
      .bind(identity.email, action, 'item returns'),
  ]);
  return result.meta.changes
    ? Response.json({ ok: true })
    : problem('Return status or available quantity changed', 409);
}

export async function refundQuote(db, id) {
  const row = await db
    .prepare(
      `SELECT r.line_key,r.quantity,i.order_id,c.discount,c.payment_status,
    COALESCE((SELECT SUM(quantity) FROM item_returns WHERE line_key=r.line_key AND status='refunded'),0) AS previous
    FROM item_returns r JOIN order_items i ON i.line_key=r.line_key
    LEFT JOIN order_commerce c ON c.order_id=i.order_id WHERE r.id=? AND r.status='received'`,
    )
    .bind(id)
    .first();
  if (!row || row.payment_status !== 'paid')
    return problem(
      'Receive the return and record payment collection before refunding',
      409,
    );
  const { results } = await db
    .prepare(
      'SELECT line_key,quantity,unit_price FROM order_items WHERE order_id=? ORDER BY line_key',
    )
    .bind(row.order_id)
    .all();
  return Response.json(
    {
      amount: refundValue(
        results,
        row.line_key,
        row.discount,
        row.previous,
        row.quantity,
      ),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
