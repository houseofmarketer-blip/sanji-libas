import { problem } from './admin';
import { mergeDetails, variantOptions } from './catalog';

export const variantRows = `CASE WHEN p.variant_tracked=1 THEN (
  SELECT json_group_array(json_object('id',v.id,'size',v.size,'color',v.color,'stock',v.stock))
  FROM product_variants v WHERE v.product_id=p.id
) ELSE '[]' END AS variants_json`;

function units(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000000;
}

export async function stockOperation(db, identity, body) {
  const id = Number(body.product_id);
  if (!Number.isSafeInteger(id) || id < 1) return problem('Choose a product');
  const record = await db
    .prepare(
      `SELECT p.id,p.stock,p."group",p.color,p.variant_tracked,d.data AS details
    FROM products p LEFT JOIN product_details d ON d.product_id=p.id WHERE p.id=? AND p.archived_at IS NULL`,
    )
    .bind(id)
    .first();
  if (!record) return problem('Product unavailable', 404);
  const options = variantOptions(mergeDetails(record));
  const allowed = (size, color) =>
    options.some((row) => row.size === size && row.color === color);

  if (body.action === 'allocate') {
    if (record.variant_tracked)
      return problem('Variant inventory is already active', 409);
    const rows = body.rows;
    if (
      !Array.isArray(rows) ||
      rows.length !== options.length ||
      rows.length > 60 ||
      rows.some(
        (row) => !row || !allowed(row.size, row.color) || !units(row.stock),
      ) ||
      new Set(rows.map((row) => JSON.stringify([row.size, row.color]))).size !==
        rows.length ||
      rows.reduce((sum, row) => sum + row.stock, 0) !== record.stock
    ) {
      return problem(
        'Allocate all existing units across the configured sizes and colors (up to 60 combinations)',
      );
    }
    await db.batch([
      db
        .prepare(
          `UPDATE products SET variant_tracked=CASE WHEN variant_tracked=0 AND stock=? AND archived_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM purchases WHERE product_id=? AND status='ordered') THEN 1 ELSE NULL END,stock=0 WHERE id=?`,
        )
        .bind(record.stock, id, id),
      ...rows.map((row) =>
        db
          .prepare(
            'INSERT INTO product_variants(product_id,size,color,stock) VALUES(?,?,?,?)',
          )
          .bind(id, row.size, row.color, row.stock),
      ),
      db
        .prepare(
          'INSERT INTO activity_log(actor,action,resource) VALUES(?,?,?)',
        )
        .bind(identity.email, 'allocated variant stock', 'product:' + id),
    ]);
    return Response.json({ ok: true });
  }

  if (body.action === 'adjust_variant' && record.variant_tracked) {
    const { size, color, delta } = body;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (
      !Number.isSafeInteger(delta) ||
      !delta ||
      Math.abs(delta) > 1000000 ||
      !reason ||
      reason.length > 150 ||
      typeof size !== 'string' ||
      size.length > 300 ||
      typeof color !== 'string' ||
      color.length > 300
    )
      return problem('Enter a quantity adjustment and reason');
    const row = await db
      .prepare(
        'SELECT id FROM product_variants WHERE product_id=? AND size=? AND color=?',
      )
      .bind(id, size, color)
      .first();
    if (!row && (!allowed(size, color) || delta < 0))
      return problem('Variant unavailable', 409);
    const update = row
      ? db
          .prepare(
            'UPDATE product_variants SET stock=stock+? WHERE id=? AND stock+?>=0',
          )
          .bind(delta, row.id, delta)
      : db
          .prepare(
            `INSERT INTO product_variants(product_id,size,color,stock) VALUES(?,?,?,?)
          ON CONFLICT(product_id,size,color) DO UPDATE SET stock=stock+excluded.stock`,
          )
          .bind(id, size, color, delta);
    const [result] = await db.batch([
      update,
      db
        .prepare(
          `INSERT INTO stock_movements(product_id,variant_id,delta,source)
        SELECT product_id,id,?,? FROM product_variants WHERE product_id=? AND size=? AND color=? AND changes()=1`,
        )
        .bind(delta, 'adjustment: ' + reason, id, size, color),
      db
        .prepare(
          'INSERT INTO activity_log(actor,action,resource) SELECT ?,?,? WHERE changes()=1',
        )
        .bind(identity.email, 'adjusted variant stock', 'product:' + id),
    ]);
    return result.meta.changes
      ? Response.json({ ok: true })
      : problem('Adjustment exceeds available variant stock', 409);
  }
  return problem('Invalid stock change');
}
