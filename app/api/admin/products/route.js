import { authorize, problem } from '../../../../lib/admin';
import { mergeDetails } from '../../../../lib/catalog';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const { db, error, identity } = await authorize(req, [
      'catalog',
      'operations',
      'finance',
    ]);
    if (error) return error;
    const id = new URL(req.url).searchParams.get('id');
    const headers = { 'Cache-Control': 'no-store' };
    if (id) {
      if (identity.role !== 'owner' && identity.role !== 'catalog')
        return problem('Access denied', 403);
      const row = await db
        .prepare(
          `SELECT p.*,d.data AS details FROM products p
        LEFT JOIN product_details d ON p.id=d.product_id WHERE p.id=?`,
        )
        .bind(id)
        .first();
      return row
        ? Response.json(mergeDetails(row), { headers })
        : problem('Product was not found', 404);
    }
    const { results } = await db
      .prepare(
        `SELECT p.id,p.name,p."group",p.category,p.price,p.stock,p.active,
      CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.sizes') END AS sizes
      FROM products p LEFT JOIN product_details d ON p.id=d.product_id
      WHERE (?<>'operations' OR p.active=1) ORDER BY p.id DESC LIMIT 500`,
      )
      .bind(identity.role)
      .all();
    return Response.json(results, { headers });
  } catch {
    return problem('Database unavailable', 503);
  }
}

export async function POST(req) {
  try {
    const { db, error } = await authorize(req, ['catalog']);
    if (error) return error;
    const p = await req.json();
    if (
      !p ||
      !['name', 'group', 'category'].every(
        (k) => typeof p[k] === 'string' && p[k].trim() && p[k].length <= 150,
      ) ||
      !Number.isSafeInteger(p.price) ||
      p.price < 0 ||
      p.price > 100000000 ||
      !Number.isSafeInteger(p.stock) ||
      p.stock < 0 ||
      p.stock > 100000000 ||
      ![0, 1].includes(p.active) ||
      typeof p.image !== 'string' ||
      (p.image &&
        !(
          (p.image.length <= 2048 && /^https:\/\//i.test(p.image)) ||
          (p.image.length <= 900000 &&
            /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(
              p.image,
            ))
        ))
    ) {
      return problem('Invalid product fields');
    }
    const extra = {};
    for (const k of [
      'description',
      'video',
      'brand',
      'tags',
      'sizes',
      'color',
      'fabric',
      'meta_title',
      'meta_description',
      'meta_image',
    ]) {
      const v = p[k] ?? '';
      if (typeof v !== 'string' || v.length > 4000)
        return problem('Invalid additional product information');
      extra[k] = v;
    }
    const details = JSON.stringify(extra);
    const values = [
      p.name.trim(),
      p.group.trim(),
      p.category.trim(),
      p.price,
      p.image,
      p.active,
    ];
    if (p.id) {
      if (!Number.isSafeInteger(p.id) || p.id < 1)
        return problem('Invalid product ID');
      const editStock =
        p.originalStock !== undefined && p.originalStock !== p.stock;
      if (editStock && !Number.isSafeInteger(p.originalStock))
        return problem('Invalid stock reference');
      const statements = [
        db
          .prepare(
            `UPDATE products SET name=?,"group"=?,category=?,price=?,image=?,active=?,
          stock=CASE WHEN ? THEN ? ELSE stock END WHERE id=? AND (?=0 OR stock=?)`,
          )
          .bind(
            ...values,
            Number(editStock),
            p.stock,
            p.id,
            Number(editStock),
            p.originalStock ?? null,
          ),
        db
          .prepare(
            `INSERT INTO product_details(product_id,data) SELECT ?,? WHERE changes()=1
          ON CONFLICT(product_id) DO UPDATE SET data=excluded.data`,
          )
          .bind(p.id, details),
      ];
      if (editStock)
        statements.push(
          db
            .prepare(
              `INSERT INTO stock_movements(product_id,delta,source)
        SELECT ?,?,'product editor' WHERE changes()=1`,
            )
            .bind(p.id, p.stock - p.originalStock),
        );
      const [update] = await db.batch(statements);
      if (!update.meta.changes)
        return problem(
          'Product or stock changed. Reopen the product before saving.',
          409,
        );
    } else {
      await db.batch([
        db
          .prepare(
            'INSERT INTO products(name,"group",category,price,image,active,stock) VALUES(?,?,?,?,?,?,?)',
          )
          .bind(...values, p.stock),
        db
          .prepare(
            'INSERT INTO product_details(product_id,data) VALUES(last_insert_rowid(),?)',
          )
          .bind(details),
      ]);
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof SyntaxError) return problem('Invalid request');
    return problem('Unable to save product', 500);
  }
}
