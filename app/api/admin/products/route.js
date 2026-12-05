import { meetsProductImageMinimum } from '../../../../lib/product-images';
import { activity, authorize, problem } from '../../../../lib/admin';
import { variantRows } from '../../../../lib/inventory';
import { mergeDetails, productVideoUrl } from '../../../../lib/catalog';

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
          `SELECT p.*,${variantRows},d.data AS details FROM products p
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
        `SELECT p.id,p.name,p."group",p.category,COALESCE(p.sale_price,p.price) AS price,p.stock,p.active,p.archived_at,p.sku,p.variant_tracked,${variantRows},
      CASE WHEN json_valid(d.data) THEN COALESCE(NULLIF(json_extract(d.data,'$.color'),''),p.color) ELSE p.color END AS color,
      CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.sizes') END AS sizes
      FROM products p LEFT JOIN product_details d ON p.id=d.product_id
      WHERE (?<>'operations' OR (p.active=1 AND p.archived_at IS NULL)) ORDER BY p.id DESC LIMIT 500`,
      )
      .bind(identity.role)
      .all();
    return Response.json(results.map(mergeDetails), { headers });
  } catch {
    return problem('Database unavailable', 503);
  }
}

export async function POST(req) {
  try {
    const { db, error, identity } = await authorize(req, ['catalog']);
    if (error) return error;
    const p = await req.json();
    if (p && ['archive', 'restore'].includes(p.action)) {
      if (!Number.isSafeInteger(p.id) || p.id < 1)
        return problem('Invalid product ID');
      const archival =
        p.action === 'archive'
          ? 'UPDATE products SET active=0,archived_at=CURRENT_TIMESTAMP WHERE id=? AND archived_at IS NULL'
          : 'UPDATE products SET archived_at=NULL WHERE id=? AND archived_at IS NOT NULL';
      const [changed] = await db.batch([
        db.prepare(archival).bind(p.id),
        db
          .prepare(
            'INSERT INTO activity_log(actor,action,resource) SELECT ?,?,? WHERE changes()>0',
          )
          .bind(identity.email, p.action, 'product:' + p.id),
      ]);

      return changed.meta.changes
        ? Response.json({ ok: true })
        : problem('Product is already in that state or was not found', 409);
    }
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
      'size_guide',
    ]) {
      const v = p[k] ?? '';
      if (typeof v !== 'string' || v.length > 4000)
        return problem('Invalid additional product information');
      extra[k] = v;
    }
    if (p.video && !productVideoUrl(p.video)) {
      const prior =
        p.id &&
        (await db
          .prepare(
            `SELECT CASE WHEN json_valid(data) THEN json_extract(data,'$.video') END AS video
        FROM product_details WHERE product_id=?`,
          )
          .bind(p.id)
          .first());
      if (prior?.video !== p.video)
        return problem('Enter a valid HTTPS YouTube video URL');
    } else extra.video = productVideoUrl(p.video) || '';
    const gallery = p.galleryImages ?? [];
    if (
      !Array.isArray(gallery) ||
      gallery.length > 6 ||
      gallery.some(
        (image) =>
          typeof image !== 'string' ||
          image.length > 200000 ||
          !/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(
            image,
          ),
      )
    ) {
      return problem('Upload up to six compressed gallery images');
    }
    const coverTooSmall =
      p.image.startsWith('data:') && !meetsProductImageMinimum(p.image);
    const smallGallery = gallery.filter(
      (image) => !meetsProductImageMinimum(image),
    );
    if (coverTooSmall || smallGallery.length) {
      const prior =
        p.id &&
        (await db
          .prepare(
            `SELECT p.image,CASE WHEN json_valid(d.data) THEN json_extract(d.data,'$.galleryImages') END AS gallery
        FROM products p LEFT JOIN product_details d ON d.product_id=p.id WHERE p.id=?`,
          )
          .bind(p.id)
          .first());
      const oldGallery = prior?.gallery ? JSON.parse(prior.gallery) : [];
      if (
        (coverTooSmall && prior?.image !== p.image) ||
        smallGallery.some((image) => !oldGallery.includes(image))
      ) {
        return problem('Upload product photos at least 500 × 500 pixels.');
      }
    }
    const optionalPrice = (value) =>
      value == null ||
      (Number.isSafeInteger(value) && value >= 0 && value <= 100000000);
    if (
      !optionalPrice(p.sale_price) ||
      (p.sale_price != null && p.sale_price > p.price) ||
      !optionalPrice(p.purchase_cost) ||
      ['sku', 'barcode'].some(
        (key) =>
          p[key] != null && (typeof p[key] !== 'string' || p[key].length > 80),
      )
    )
      return problem('Invalid pricing, SKU or barcode');
    extra.galleryImages = gallery;
    const details = JSON.stringify(extra);
    const values = [
      p.name.trim(),
      p.group.trim(),
      p.category.trim(),
      p.price,
      p.image,
      p.active,
      p.sale_price ?? null,
      p.purchase_cost ?? null,
      p.sku?.trim() || null,
      p.barcode?.trim() || null,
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
            `UPDATE products SET name=?,"group"=?,category=?,price=?,image=?,active=?,sale_price=?,purchase_cost=?,sku=?,barcode=?,
          stock=CASE WHEN ? THEN ? ELSE stock END WHERE id=? AND archived_at IS NULL AND (?=0 OR (stock=? AND variant_tracked=0))`,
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
      statements.push(
        db
          .prepare(
            'INSERT INTO activity_log(actor,action,resource) SELECT ?,?,? WHERE changes()>0',
          )
          .bind(
            identity.email,
            p.active ? 'saved published product' : 'saved draft product',
            'product:' + p.id,
          ),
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
            'INSERT INTO products(name,"group",category,price,image,active,sale_price,purchase_cost,sku,barcode,stock) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          )
          .bind(...values, p.stock),
        db
          .prepare(
            'INSERT INTO product_details(product_id,data) VALUES(last_insert_rowid(),?)',
          )
          .bind(details),
        activity(
          db,
          identity,
          p.active ? 'published product' : 'created draft',
          p.name.trim(),
        ),
      ]);
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof SyntaxError) return problem('Invalid request');
    if (String(error).includes('UNIQUE constraint failed'))
      return problem('That SKU or barcode is already used', 409);
    return problem('Unable to save product', 500);
  }
}
