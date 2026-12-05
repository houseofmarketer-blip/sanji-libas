import { stockOperation } from '../../../../../lib/inventory';
import {
  itemReturn,
  returnRows,
  refundQuote,
} from '../../../../../lib/returns';
import { activity, authorize, digest, problem } from '../../../../../lib/admin';
import { validStoreSetting } from '../../../../../lib/store-settings';
import { placeOrder } from '../../../../../lib/checkout';

export const dynamic = 'force-dynamic';

const resources = {
  reviews: {
    roles: ['operations', 'catalog'],
    sql: `SELECT r.id,p.name AS product,r.rating,r.body,r.status,r.created_at FROM product_reviews r
    JOIN products p ON p.id=r.product_id ORDER BY (r.status='pending') DESC,r.id DESC LIMIT 500`,
  },
  groups: {
    roles: ['operations'],
    sql: `SELECT g.name,COUNT(m.phone) AS members FROM customer_groups g
    LEFT JOIN customer_group_members m ON m.group_name=g.name GROUP BY g.name ORDER BY g.name LIMIT 500`,
  },
  money: {
    roles: ['finance'],
    sql: 'SELECT name,opening,balance FROM money_account_balances ORDER BY name LIMIT 500',
  },
  transfers: {
    roles: ['finance'],
    sql: 'SELECT * FROM money_transfers ORDER BY id DESC LIMIT 500',
  },
  manual: {
    roles: ['operations'],
    sql: `SELECT o.id,o.customer_name,o.total,o.status,o.created_at FROM orders o
    JOIN order_commerce c ON o.id=c.order_id WHERE c.channel='manual' ORDER BY o.created_at DESC LIMIT 500`,
  },
  suppliers: {
    roles: ['catalog', 'finance'],
    sql: 'SELECT name,phone,email,notes FROM suppliers ORDER BY name LIMIT 500',
  },
  activity: {
    roles: [],
    owner: true,
    sql: 'SELECT actor,action,resource,created_at FROM activity_log ORDER BY id DESC LIMIT 500',
  },
  receivables: {
    roles: ['finance'],
    sql: `SELECT s.provider,COUNT(*) AS awaiting_payment,SUM(o.total) AS receivable
    FROM shipments s JOIN orders o ON s.order_id=o.id JOIN order_commerce c ON c.order_id=o.id
    WHERE o.status='delivered' AND c.payment_method='cod' AND c.payment_status='unpaid'
    GROUP BY s.provider ORDER BY receivable DESC`,
  },
  sales: {
    roles: ['operations', 'finance'],
    sql: `SELECT date(o.created_at,'+6 hours') AS day,
    COALESCE(c.channel,'web') AS channel, COUNT(*) AS orders,
    SUM(CASE WHEN o.status='delivered' THEN o.total-COALESCE((SELECT SUM(ir.refund_amount) FROM order_items oi JOIN item_returns ir ON ir.line_key=oi.line_key WHERE oi.order_id=o.id AND ir.status='refunded'),0) ELSE 0 END) AS delivered_value
    FROM orders o LEFT JOIN order_commerce c ON c.order_id=o.id GROUP BY day,channel ORDER BY day DESC LIMIT 180`,
  },
  reports: {
    roles: ['operations', 'finance', 'catalog'],
    sql: `SELECT p.id,p.name,p.stock,
    COALESCE(SUM(CASE WHEN o.status='delivered' THEN i.quantity-COALESCE((SELECT SUM(ir.quantity) FROM item_returns ir WHERE ir.line_key=i.line_key AND ir.status='refunded'),0) ELSE 0 END),0) AS delivered_units,
    COALESCE(SUM(CASE WHEN o.status='delivered' THEN i.unit_price*i.quantity-COALESCE((SELECT SUM(ir.refund_amount) FROM item_returns ir WHERE ir.line_key=i.line_key AND ir.status='refunded'),0) ELSE 0 END),0) AS delivered_item_value
    FROM products p LEFT JOIN order_items i ON p.id=i.product_id LEFT JOIN orders o ON o.id=i.order_id
    GROUP BY p.id ORDER BY delivered_units DESC,p.id LIMIT 500`,
  },
  returns: {
    roles: ['operations'],
    sql: 'SELECT * FROM returns ORDER BY created_at DESC LIMIT 500',
  },
  shipments: {
    roles: ['operations'],
    sql: 'SELECT * FROM shipments ORDER BY updated_at DESC LIMIT 500',
  },
  categories: {
    roles: ['catalog'],
    sql: `WITH paths AS (
      SELECT name,collection FROM categories
      UNION SELECT category,"group" FROM products
    )
    SELECT paths.name,paths.collection,COUNT(p.id) AS products,
      EXISTS(SELECT 1 FROM categories c WHERE c.name=paths.name AND c.collection=paths.collection) AS managed
    FROM paths LEFT JOIN products p ON p.category=paths.name AND p."group"=paths.collection
    GROUP BY paths.name,paths.collection ORDER BY paths.collection,paths.name LIMIT 500`,
  },
  brands: {
    roles: ['catalog'],
    sql: `SELECT name FROM brands UNION SELECT json_extract(data,'$.brand') AS name
    FROM product_details WHERE json_valid(data) AND length(json_extract(data,'$.brand'))>0 ORDER BY name LIMIT 500`,
  },
  variants: {
    roles: ['catalog'],
    sql: `SELECT p.id,p.name,p."group" AS collection,CASE WHEN json_valid(d.data)
    THEN json_extract(d.data,'$.sizes') END AS sizes FROM products p LEFT JOIN product_details d ON d.product_id=p.id ORDER BY p.id DESC LIMIT 500`,
  },
  inventory: {
    roles: ['catalog'],
    sql: `SELECT m.id,p.name,m.delta,m.source,m.created_at,v.size,v.color
    FROM stock_movements m JOIN products p ON p.id=m.product_id LEFT JOIN product_variants v ON v.id=m.variant_id ORDER BY m.id DESC LIMIT 500`,
  },
  purchases: {
    roles: ['catalog', 'finance'],
    sql: `SELECT a.id,a.supplier,p.name,a.quantity,a.unit_cost,a.status,a.created_at,v.size,v.color
    FROM purchases a JOIN products p ON p.id=a.product_id LEFT JOIN product_variants v ON v.id=a.variant_id ORDER BY a.id DESC LIMIT 500`,
  },
  finance: {
    roles: ['finance'],
    sql: 'SELECT id,kind,amount,description,account,created_at FROM ledger ORDER BY id DESC LIMIT 500',
  },
  customers: {
    roles: ['operations'],
    sql: 'SELECT * FROM customer_summary ORDER BY last_order DESC LIMIT 500',
  },
  coupons: {
    roles: ['operations'],
    sql: 'SELECT * FROM coupons ORDER BY code LIMIT 500',
  },
  marketing: {
    roles: ['operations'],
    sql: 'SELECT * FROM campaigns ORDER BY slug LIMIT 500',
  },
  setup: {
    roles: [],
    owner: true,
    sql: "SELECT * FROM store_settings WHERE key NOT IN ('gtm_id','gtm_enabled','ga4_id','facebook_pixel') ORDER BY key",
  },
  organization: {
    roles: [],
    owner: true,
    sql: 'SELECT name,email,role FROM staff WHERE revoked_at IS NULL ORDER BY email LIMIT 500',
  },
  pos: {
    roles: ['operations'],
    sql: `SELECT o.id,o.customer_name,o.total,o.created_at FROM orders o
    JOIN order_commerce c ON o.id=c.order_id WHERE c.channel='pos' ORDER BY o.created_at DESC LIMIT 500`,
  },
};

function lookup(module) {
  return Object.hasOwn(resources, module) ? resources[module] : null;
}

async function access(req, params) {
  const { module } = await params;
  const resource = lookup(module);
  if (!resource) return { error: problem('Unknown module', 404) };
  const auth = await authorize(req, resource.roles);
  if (resource.owner && auth.identity && auth.identity.role !== 'owner')
    return { error: problem('Access denied', 403) };
  return { ...auth, module, resource };
}

export async function GET(req, { params }) {
  try {
    const { db, error, resource, module, env } = await access(req, params);
    if (error) return error;
    const phone = new URL(req.url).searchParams.get('phone');
    if (module === 'customers' && phone !== null) {
      if (!/^01[0-9]{9}$/.test(phone)) return problem('Invalid phone number');
      const { results } = await db
        .prepare(
          'SELECT id,total,status,created_at FROM orders WHERE phone=? ORDER BY created_at DESC LIMIT 100',
        )
        .bind(phone)
        .all();
      return Response.json(
        { phone, rows: results },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const group = new URL(req.url).searchParams.get('group');
    if (module === 'groups' && group !== null) {
      if (!group || group.length > 150)
        return problem('Invalid customer group');
      const { results } = await db
        .prepare(
          `SELECT c.phone,c.name,c.orders FROM customer_group_members m
        LEFT JOIN customer_summary c ON c.phone=m.phone WHERE m.group_name=? ORDER BY c.name LIMIT 500`,
        )
        .bind(group)
        .all();
      return Response.json(
        { group, rows: results },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const refund = new URL(req.url).searchParams.get('refund');
    if (module === 'returns' && refund !== null)
      return await refundQuote(db, refund);
    const items =
      module === 'returns'
        ? (
            await db
              .prepare(
                returnRows + ' ORDER BY r.created_at DESC,r.id DESC LIMIT 500',
              )
              .all()
          ).results
        : null;
    const { results } = await db.prepare(resource.sql).all();
    return Response.json(
      {
        rows: results,
        ...(items ? { items } : {}),
        ...(['shipments', 'setup'].includes(module)
          ? { steadfast: !!(env.STEADFAST_API_KEY && env.STEADFAST_SECRET_KEY) }
          : {}),
        ...(module === 'finance'
          ? {
              accounts: (
                await db
                  .prepare(
                    'SELECT name FROM money_accounts ORDER BY name LIMIT 500',
                  )
                  .all()
              ).results,
            }
          : {}),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return problem('Module data unavailable', 503);
  }
}

function value(input, max = 150) {
  return typeof input === 'string' && input.trim().length <= max
    ? input.trim()
    : '';
}

function integer(input, min = 0, max = 100000000) {
  return (
    ((typeof input === 'string' && /^-?\d+$/.test(input)) ||
      typeof input === 'number') &&
    Number.isSafeInteger(Number(input)) &&
    Number(input) >= min &&
    Number(input) <= max
  );
}

async function shipment(db, env, b) {
  const orderId = String(b.order_id);
  const tracking = value(b.tracking, 100);
  const provider = value(b.provider, 60);
  const order = await db
    .prepare('SELECT * FROM orders WHERE id=?')
    .bind(orderId)
    .first();
  if (!order) return problem('Order was not found', 404);

  if (b.action === 'sync') {
    if (!env.STEADFAST_API_KEY || !env.STEADFAST_SECRET_KEY)
      return problem('Steadfast credentials are missing', 503);
    const shipment = await db
      .prepare(
        "SELECT tracking FROM shipments WHERE order_id=? AND provider='Steadfast' AND tracking<>''",
      )
      .bind(orderId)
      .first();
    if (!shipment)
      return problem('This order has no Steadfast tracking reference', 404);
    let status;
    try {
      const result = await fetch(
        'https://portal.packzy.com/api/v1/status_by_trackingcode/' +
          encodeURIComponent(shipment.tracking),
        {
          headers: {
            'Api-Key': env.STEADFAST_API_KEY,
            'Secret-Key': env.STEADFAST_SECRET_KEY,
          },
          signal: AbortSignal.timeout(10000),
        },
      );
      const data = await result.json();
      if (
        result.ok &&
        Number(data.status) === 200 &&
        /^[a-z_]{1,50}$/.test(data.delivery_status || '')
      ) {
        status = data.delivery_status.replaceAll('_', ' ');
      }
    } catch {}
    if (!status)
      return problem('The courier could not confirm this shipment status', 502);
    const change = await db
      .prepare(
        "UPDATE shipments SET status=?,updated_at=CURRENT_TIMESTAMP WHERE order_id=? AND provider='Steadfast' AND tracking=?",
      )
      .bind(status, orderId, shipment.tracking)
      .run();
    return change.meta.changes
      ? Response.json({ ok: true })
      : problem('Shipment changed while checking its status', 409);
  }

  if (b.action === 'book') {
    if (!env.STEADFAST_API_KEY || !env.STEADFAST_SECRET_KEY)
      return problem('Steadfast credentials are missing', 503);
    const claim = await db
      .prepare(
        `INSERT OR IGNORE INTO shipments(order_id,provider,tracking,status)
      SELECT id,'Steadfast','','booking' FROM orders WHERE id=? AND status IN ('confirmed','processing')`,
      )
      .bind(orderId)
      .run();
    if (!claim.meta.changes)
      return problem('Order is already assigned or cannot be booked', 409);
    let booking;
    try {
      const res = await fetch('https://portal.packzy.com/api/v1/create_order', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Api-Key': env.STEADFAST_API_KEY,
          'Secret-Key': env.STEADFAST_SECRET_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          invoice: orderId,
          recipient_name: order.customer_name,
          recipient_phone: order.phone,
          recipient_address: order.address,
          cod_amount: order.total,
        }),
      });
      const data = await res.json();
      if (res.ok && Number(data.status) === 200)
        booking = value(String(data.consignment?.tracking_code || ''), 100);
    } catch {
      // The courier may have accepted the booking before the connection failed.
    }
    await db
      .prepare(
        `UPDATE shipments SET tracking=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE order_id=? AND status='booking'`,
      )
      .bind(booking || '', booking ? 'booked' : 'verify booking', orderId)
      .run();
    return booking
      ? Response.json({ ok: true })
      : problem(
          'Check the invoice in Steadfast before booking again. Record its tracking code here after verification.',
          502,
        );
  }

  if (
    !provider ||
    !tracking ||
    typeof b.status !== 'string' ||
    b.status.length > 50
  ) {
    return problem('Enter a courier, tracking code and shipment status');
  }
  const result = await db
    .prepare(
      `INSERT INTO shipments(order_id,provider,tracking,status)
    SELECT id,?,?,? FROM orders WHERE id=? AND status IN ('confirmed','processing','courier','on_the_way','delivered','refunded')
    AND (? IN ('booked','in transit','delivered','returned') OR
         EXISTS(SELECT 1 FROM shipments WHERE order_id=orders.id AND status=? AND provider=? AND tracking=?))
    ON CONFLICT(order_id) DO UPDATE SET provider=excluded.provider,tracking=excluded.tracking,
    status=excluded.status,updated_at=CURRENT_TIMESTAMP WHERE shipments.status<>'booking' OR shipments.updated_at<datetime('now','-2 minutes')`,
    )
    .bind(
      provider,
      tracking,
      b.status,
      orderId,
      b.status,
      b.status,
      provider,
      tracking,
    )
    .run();
  return result.meta.changes
    ? Response.json({ ok: true })
    : problem('Shipment cannot be updated in its current state', 409);
}

export async function POST(req, { params }) {
  try {
    const { db, error, module, env, identity } = await access(req, params);
    if (error) return error;
    const b = await req.json();
    if (!b || typeof b !== 'object') return problem('Invalid request');
    let stmt;
    let payload = { ok: true };

    switch (module) {
      case 'reviews':
        if (integer(b.id, 1) && ['published', 'hidden'].includes(b.status)) {
          stmt = db
            .prepare('UPDATE product_reviews SET status=? WHERE id=?')
            .bind(b.status, Number(b.id));
        }
        break;
      case 'groups': {
        const name = value(b.name);
        const phone = typeof b.phone === 'string' ? b.phone.trim() : '';
        if (!name || (phone && !/^01\d{9}$/.test(phone))) break;
        if (!phone) {
          stmt = db
            .prepare('INSERT OR IGNORE INTO customer_groups VALUES(?)')
            .bind(name);
        } else if (b.action === 'remove') {
          stmt = db
            .prepare(
              'DELETE FROM customer_group_members WHERE phone=? AND group_name=?',
            )
            .bind(phone, name);
        } else {
          stmt = db
            .prepare(
              `INSERT OR IGNORE INTO customer_group_members(phone,group_name)
            SELECT ?,g.name FROM customer_groups g WHERE g.name=? AND EXISTS(SELECT 1 FROM orders WHERE phone=?)`,
            )
            .bind(phone, name, phone);
        }
        break;
      }
      case 'money':
        if (value(b.name) && integer(b.opening, 0)) {
          stmt = db
            .prepare(
              'INSERT OR IGNORE INTO money_accounts(name,opening) VALUES(?,?)',
            )
            .bind(value(b.name), Number(b.opening));
        }
        break;
      case 'transfers':
        if (
          value(b.from_account) &&
          value(b.to_account) &&
          value(b.from_account) !== value(b.to_account) &&
          integer(b.amount, 1)
        ) {
          stmt = db
            .prepare(
              `INSERT INTO money_transfers(from_account,to_account,amount)
            SELECT name,?,? FROM money_account_balances WHERE name=? AND balance>=?
            AND EXISTS(SELECT 1 FROM money_accounts WHERE name=?)`,
            )
            .bind(
              value(b.to_account),
              Number(b.amount),
              value(b.from_account),
              Number(b.amount),
              value(b.to_account),
            );
        }
        break;
      case 'pos':
      case 'manual':
        return await placeOrder(db, b, module, null, identity);
      case 'suppliers': {
        const name = value(b.name),
          phone = value(b.phone, 40),
          email = value(b.email),
          notes = value(b.notes, 500);
        if (name && (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
          stmt = db
            .prepare(
              `INSERT INTO suppliers VALUES(?,?,?,?) ON CONFLICT(name) DO UPDATE SET
            phone=excluded.phone,email=excluded.email,notes=excluded.notes`,
            )
            .bind(name, phone || null, email || null, notes || null);
        }
        break;
      }
      case 'shipments': {
        const response = await shipment(db, env, b);
        if (response.ok)
          await activity(db, identity, 'updated', 'shipments').run();
        return response;
      }
      case 'returns':
        if (
          [
            'request_item',
            'receive_item',
            'reject_item',
            'refund_item',
          ].includes(b.action)
        )
          return await itemReturn(db, identity, b);
        if (
          (b.action == null || b.action === 'request') &&
          value(b.reason, 500)
        ) {
          stmt = db
            .prepare(
              `INSERT OR IGNORE INTO returns(order_id,reason,status)
            SELECT id,?,'requested' FROM orders WHERE id=? AND status='delivered'`,
            )
            .bind(value(b.reason, 500), String(b.order_id));
        } else if (['received', 'rejected'].includes(b.action)) {
          stmt = db
            .prepare(
              "UPDATE returns SET status=? WHERE order_id=? AND status='requested'",
            )
            .bind(b.action, String(b.order_id));
        }
        break;
      case 'categories': {
        const { action = 'create' } = b;
        const name = value(b.name);
        const collection = value(b.collection);
        if (!name || !collection)
          return problem('Enter a category and collection');
        if (action === 'create') {
          stmt = db
            .prepare(
              'INSERT INTO categories(name,collection) VALUES(?,?) ON CONFLICT(name) DO NOTHING',
            )
            .bind(name, collection);
          break;
        }
        if (action === 'remove') {
          stmt = db
            .prepare(
              `DELETE FROM categories WHERE name=? AND collection=?
            AND NOT EXISTS (SELECT 1 FROM products WHERE category=? AND "group"=?)`,
            )
            .bind(name, collection, name, collection);
          break;
        }
        const originalName = value(b.original_name);
        const originalCollection = value(b.original_collection);
        if (action !== 'edit' || !originalName || !originalCollection)
          return problem('Choose a saved category to edit');

        const [updated] = await db.batch([
          db
            .prepare(
              `UPDATE OR IGNORE categories SET name=?,collection=?
            WHERE name=? AND collection=?`,
            )
            .bind(name, collection, originalName, originalCollection),
          db
            .prepare(
              `INSERT INTO activity_log(actor,action,resource)
            SELECT ?,?,? WHERE changes()>0`,
            )
            .bind(identity.email, 'updated', 'categories'),
          db
            .prepare(
              `UPDATE products SET category=?,"group"=?
            WHERE category=? AND "group"=? AND changes()>0`,
            )
            .bind(name, collection, originalName, originalCollection),
        ]);
        return updated.meta.changes
          ? Response.json(payload, { headers: { 'Cache-Control': 'no-store' } })
          : problem('Category changed or the name is already in use', 409);
      }
      case 'brands':
        if (value(b.name))
          stmt = db
            .prepare('INSERT OR IGNORE INTO brands VALUES(?)')
            .bind(value(b.name));
        break;
      case 'variants':
        if (
          integer(b.product_id, 1) &&
          typeof b.sizes === 'string' &&
          b.sizes.length <= 300 &&
          b.sizes.split(',').every((size) => size.trim().length <= 30)
        ) {
          stmt = db
            .prepare(
              `INSERT INTO product_details(product_id,data)
            SELECT id,json_object('sizes',?) FROM products WHERE id=?
            ON CONFLICT(product_id) DO UPDATE SET data=json_set(CASE WHEN json_valid(data) THEN data ELSE '{}' END,'$.sizes',?)`,
            )
            .bind(b.sizes, Number(b.product_id), b.sizes);
        }
        break;
      case 'inventory':
        if (['allocate', 'adjust_variant'].includes(b.action))
          return await stockOperation(db, identity, b);
        if (
          integer(b.product_id, 1) &&
          integer(b.delta, -1000000, 1000000) &&
          Number(b.delta) &&
          value(b.reason)
        ) {
          const pid = Number(b.product_id);
          const delta = Number(b.delta);
          const [update] = await db.batch([
            db
              .prepare(
                'UPDATE products SET stock=stock+? WHERE id=? AND variant_tracked=0 AND stock+?>=0',
              )
              .bind(delta, pid, delta),
            db
              .prepare(
                'INSERT INTO stock_movements(product_id,delta,source) SELECT ?,?,? WHERE changes()=1',
              )
              .bind(pid, delta, 'adjustment: ' + value(b.reason)),
            db
              .prepare(
                'INSERT INTO activity_log(actor,action,resource) SELECT ?,?,? WHERE changes()>0',
              )
              .bind(identity.email, 'adjusted stock', 'product:' + pid),
          ]);
          return update.meta.changes
            ? Response.json(payload)
            : problem('Product unavailable or adjustment exceeds stock', 409);
        }
        break;
      case 'purchases':
        if (b.action === 'receive' && integer(b.id, 1)) {
          stmt = db
            .prepare(
              "UPDATE purchases SET status='received' WHERE id=? AND status='ordered'",
            )
            .bind(Number(b.id));
        } else if (
          value(b.supplier) &&
          integer(b.product_id, 1) &&
          integer(b.quantity, 1, 100000) &&
          integer(b.unit_cost)
        ) {
          stmt = db
            .prepare(
              `INSERT INTO purchases(supplier,product_id,quantity,unit_cost,variant_id)
            SELECT ?,id,?,?,? FROM products WHERE id=? AND
            ((variant_tracked=0 AND ? IS NULL) OR EXISTS(SELECT 1 FROM product_variants WHERE id=? AND product_id=products.id))`,
            )
            .bind(
              value(b.supplier),
              Number(b.quantity),
              Number(b.unit_cost),
              b.variant_id ? Number(b.variant_id) : null,
              Number(b.product_id),
              b.variant_id ? Number(b.variant_id) : null,
              b.variant_id ? Number(b.variant_id) : null,
            );
        }
        break;
      case 'finance': {
        const account = value(b.account);
        if (b.action === 'assign' && integer(b.id, 1) && account) {
          stmt = db
            .prepare(
              `UPDATE ledger SET account=? WHERE id=? AND account IS NULL
            AND EXISTS(SELECT 1 FROM money_accounts WHERE name=?)`,
            )
            .bind(account, Number(b.id), account);
        } else if (
          ['income', 'expense'].includes(b.kind) &&
          integer(b.amount, 1) &&
          value(b.description, 500)
        ) {
          stmt = db
            .prepare(
              `INSERT INTO ledger(kind,amount,description,account) SELECT ?,?,?,?
            WHERE ? IS NULL OR EXISTS(SELECT 1 FROM money_accounts WHERE name=?)`,
            )
            .bind(
              b.kind,
              Number(b.amount),
              value(b.description, 500),
              account || null,
              account || null,
              account || null,
            );
        }
        break;
      }
      case 'coupons': {
        const code = value(b.code, 24).toUpperCase();
        const kind = b.kind || 'fixed';
        const cap =
          b.usage_limit === '' || b.usage_limit == null ? null : b.usage_limit;
        if (
          /^[A-Z0-9-]{2,24}$/.test(code) &&
          ['fixed', 'percent'].includes(kind) &&
          integer(b.amount, 1, kind === 'percent' ? 100 : 100000000) &&
          (cap === null || integer(cap, 1)) &&
          integer(b.minimum) &&
          /^\d{4}-\d{2}-\d{2}$/.test(b.expires) &&
          Number.isFinite(Date.parse(b.expires)) &&
          new Date(b.expires).toISOString().slice(0, 10) === b.expires &&
          integer(b.enabled, 0, 1)
        ) {
          stmt = db
            .prepare(
              `INSERT INTO coupons(code,amount,minimum,expires,enabled,kind,usage_limit)
            VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET amount=excluded.amount,minimum=excluded.minimum,
            expires=excluded.expires,enabled=excluded.enabled,kind=excluded.kind,usage_limit=excluded.usage_limit`,
            )
            .bind(
              code,
              Number(b.amount),
              Number(b.minimum),
              b.expires,
              Number(b.enabled),
              kind,
              cap === null ? null : Number(cap),
            );
        }
        break;
      }
      case 'marketing':
        if (
          /^[a-z0-9-]{2,60}$/.test(b.slug) &&
          value(b.title) &&
          value(b.copy, 500) &&
          value(b.collection) &&
          (b.image_url == null ||
            validStoreSetting('banner_image', b.image_url.trim?.())) &&
          integer(b.enabled, 0, 1)
        ) {
          stmt = db
            .prepare(
              `INSERT INTO campaigns(slug,title,copy,collection,enabled,image_url) VALUES(?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET
            title=excluded.title,copy=excluded.copy,collection=excluded.collection,enabled=excluded.enabled,image_url=excluded.image_url`,
            )
            .bind(
              b.slug,
              value(b.title),
              value(b.copy, 500),
              value(b.collection),
              Number(b.enabled),
              b.image_url?.trim() || null,
            );
        }
        break;
      case 'setup': {
        const setting = typeof b.value === 'string' ? b.value.trim() : null;
        if (validStoreSetting(b.key, setting)) {
          stmt = db
            .prepare(
              'INSERT INTO store_settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
            )
            .bind(b.key, setting);
        }
        break;
      }
      case 'organization': {
        const email = value(b.email, 150).toLowerCase();
        if (
          !/^[\x21-\x7e]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ||
          email === identity.email
        )
          break;
        if (b.action === 'revoke') {
          stmt = db
            .prepare(
              'UPDATE staff SET revoked_at=CURRENT_TIMESTAMP WHERE email=? AND revoked_at IS NULL',
            )
            .bind(email);
        } else if (
          value(b.name) &&
          ['operations', 'catalog', 'finance'].includes(b.role)
        ) {
          const key =
            crypto.randomUUID().replaceAll('-', '') +
            crypto.randomUUID().replaceAll('-', '');
          stmt = db
            .prepare(
              `INSERT INTO staff(email,name,role,key_hash) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET
            name=excluded.name,role=excluded.role,key_hash=excluded.key_hash,revoked_at=NULL`,
            )
            .bind(email, value(b.name), b.role, await digest(key));
          payload = { ...payload, key };
        }
        break;
      }
      default:
        return problem('This resource is read-only', 405);
    }

    if (!stmt) return problem('Check the required fields');
    const [result] = await db.batch([
      stmt,
      db
        .prepare(
          `INSERT INTO activity_log(actor,action,resource)
      SELECT ?,?,? WHERE changes()>0`,
        )
        .bind(identity.email, 'updated', module),
    ]);
    return result.meta.changes
      ? Response.json(payload, { headers: { 'Cache-Control': 'no-store' } })
      : problem('No eligible record was changed', 409);
  } catch (error) {
    if (error instanceof SyntaxError) return problem('Invalid request');
    if (/return quantity constraint|item return constraint/.test(String(error)))
      return problem(
        'Return exceeds the available items or conflicts with a whole-order return',
        409,
      );
    if (String(error).includes('constraint'))
      return problem(
        'Stock changed or an open pooled purchase must be received first',
        409,
      );
    return problem('Operation could not be completed', 503);
  }
}
