'use client';

import { useEffect, useState } from 'react';
import { measurements, productSizes } from '../../lib/catalog';

const statusOptions = ['booked', 'in transit', 'delivered', 'returned'];

export const modules = {
  Sales: { path: 'sales', roles: ['operations', 'finance'] },
  Returns: {
    path: 'returns',
    roles: ['operations'],
    fields: [
      ['order_id', 'Order number'],
      ['reason', 'Return reason'],
    ],
  },
  Shipments: {
    path: 'shipments',
    roles: ['operations'],
    fields: [
      ['order_id', 'Order number'],
      ['provider', 'Courier'],
      ['tracking', 'Tracking code'],
      ['status', 'Status', statusOptions],
    ],
  },
  'Point of Sale': { path: 'pos', roles: ['operations'] },
  Categories: {
    path: 'categories',
    roles: ['catalog'],
    fields: [
      ['name', 'Category'],
      ['collection', 'Collection'],
    ],
  },
  Brands: {
    path: 'brands',
    roles: ['catalog'],
    fields: [['name', 'Brand name']],
  },
  Variants: {
    path: 'variants',
    roles: ['catalog'],
    fields: [
      ['product_id', 'Product', 'product'],
      ['sizes', 'Sizes (comma separated)'],
    ],
  },
  Inventory: {
    path: 'inventory',
    roles: ['catalog'],
    fields: [
      ['product_id', 'Product', 'product'],
      ['delta', 'Quantity adjustment', 'number'],
      ['reason', 'Reason'],
    ],
  },
  Purchases: {
    path: 'purchases',
    roles: ['catalog', 'finance'],
    fields: [
      ['supplier', 'Supplier'],
      ['product_id', 'Product', 'product'],
      ['quantity', 'Quantity', 'number'],
      ['unit_cost', 'Unit cost (৳)', 'number'],
    ],
  },
  Finance: {
    path: 'finance',
    roles: ['finance'],
    fields: [
      ['kind', 'Type', ['income', 'expense']],
      ['amount', 'Amount (৳)', 'number'],
      ['description', 'Description'],
    ],
  },
  Reports: { path: 'reports', roles: ['operations', 'finance', 'catalog'] },
  Customers: { path: 'customers', roles: ['operations'] },
  Coupons: {
    path: 'coupons',
    roles: ['operations'],
    fields: [
      ['code', 'Code'],
      ['amount', 'Discount (৳)', 'number'],
      ['minimum', 'Minimum spend (৳)', 'number'],
      ['expires', 'Expires', 'date'],
      ['enabled', 'Enabled', ['1', '0']],
    ],
  },
  Marketing: {
    path: 'marketing',
    roles: ['operations'],
    fields: [
      ['slug', 'Campaign slug'],
      ['title', 'Title'],
      ['copy', 'Storefront message'],
      ['collection', 'Collection'],
      ['enabled', 'Published', ['1', '0']],
    ],
  },
  'Store Setup': {
    path: 'setup',
    roles: [],
    fields: [
      ['key', 'Setting', ['store_name', 'support_email', 'delivery_fee']],
      ['value', 'Value'],
    ],
  },
  Organization: {
    path: 'organization',
    roles: [],
    fields: [
      ['name', 'Name'],
      ['email', 'Email', 'email'],
      ['role', 'Role', ['operations', 'catalog', 'finance']],
    ],
  },
};

function SalesForm({ products, onSubmit, busy, onError }) {
  const [lines, setLines] = useState([]);
  const [productId, setProductId] = useState('');
  const [key, setKey] = useState('');
  const product = products.find((p) => String(p.id) === productId);
  const [size, setSize] = useState('');
  const options = product ? productSizes(product) : [];

  function add(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const quantity = Number(data.quantity);
    if (
      lines
        .filter((line) => line.id === product.id)
        .reduce((sum, line) => sum + line.quantity, quantity) > product.stock
    ) {
      onError('Requested quantity exceeds stock');
      return;
    }
    setLines([
      ...lines,
      {
        id: product.id,
        size: size || options[0],
        quantity,
        measurements: Object.fromEntries(
          measurements.map((field) => [field, data[field]]),
        ),
      },
    ]);
    setKey(crypto.randomUUID());
  }

  function submit(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const order = { ...body, items: lines, requestKey: key };
    onSubmit(order).then((ok) => {
      if (ok) setLines([]);
    });
  }

  return (
    <>
      <form className="module-form" onSubmit={add}>
        <label>
          Product
          <select
            required
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              setSize('');
            }}
          >
            <option value="">Choose product</option>
            {products
              .filter((p) => p.active && p.stock > 0)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · ৳{p.price} · {p.stock} available
                </option>
              ))}
          </select>
        </label>
        {product && (
          <>
            <label>
              Size
              <select
                value={size || options[0]}
                onChange={(e) => setSize(e.target.value)}
              >
                {options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
            {(size || options[0]) === 'Custom' &&
              measurements.map((field) => (
                <label key={field}>
                  {field} (inches)
                  <input
                    required
                    type="number"
                    name={field}
                    min="5"
                    max="120"
                    step=".1"
                  />
                </label>
              ))}
            <label>
              Quantity
              <input
                name="quantity"
                type="number"
                min="1"
                max={Math.min(product.stock, 20)}
                defaultValue="1"
                required
              />
            </label>
          </>
        )}
        <button disabled={!product || lines.length >= 20 || busy}>
          Add item
        </button>
      </form>
      {lines.map((line, index) => (
        <p key={index}>
          {products.find((p) => p.id === line.id)?.name} · {line.size} ×{' '}
          {line.quantity}{' '}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setLines(lines.filter((_, i) => i !== index));
              setKey(crypto.randomUUID());
            }}
          >
            Remove
          </button>
        </p>
      ))}
      <strong>
        Total ৳
        {lines.reduce(
          (sum, line) =>
            sum +
            line.quantity *
              (products.find((p) => p.id === line.id)?.price || 0),
          0,
        )}
      </strong>
      <form className="module-form" onSubmit={submit}>
        <label>
          Customer name
          <input name="name" required maxLength={120} />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" required pattern="01[0-9]{9}" />
        </label>
        <button disabled={!lines.length || busy}>Record cash sale</button>
      </form>
    </>
  );
}

export default function Operations({
  tab,
  products,
  request,
  refreshProducts,
}) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(null);
  const config = modules[tab];
  const endpoint = '/api/admin/operations/' + config.path;
  useEffect(() => {
    let active = true;
    request(endpoint)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [endpoint, request]);

  async function mutate(body) {
    if (busy) return false;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request(endpoint, 'POST', body);
      setMessage(
        result.key
          ? 'Copy this access key now. It is displayed once. ' + result.key
          : result.id
            ? 'Sale #' + result.id + ' recorded. Total ৳' + result.total
            : 'Saved',
      );
      setSelected(null);
      try {
        setData(await request(endpoint));
        if (
          ['inventory', 'purchases', 'variants', 'pos', 'returns'].includes(
            config.path,
          )
        )
          await refreshProducts();
      } catch (err) {
        setError('Saved successfully. Refresh failed: ' + err.message);
      }
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const action =
    config.path === 'returns'
      ? (row) =>
          row.status === 'requested' && (
            <>
              <button
                disabled={busy}
                onClick={() =>
                  mutate({ action: 'received', order_id: row.order_id })
                }
              >
                Receive and restock
              </button>{' '}
              <button
                disabled={busy}
                onClick={() =>
                  mutate({ action: 'rejected', order_id: row.order_id })
                }
              >
                Reject
              </button>
            </>
          )
      : config.path === 'purchases'
        ? (row) =>
            row.status === 'ordered' && (
              <button
                disabled={busy}
                onClick={() => mutate({ action: 'receive', id: row.id })}
              >
                Receive stock
              </button>
            )
        : config.path === 'organization'
          ? (row) => (
              <button
                disabled={busy}
                onClick={() => mutate({ action: 'revoke', email: row.email })}
              >
                Revoke access
              </button>
            )
          : ['coupons', 'marketing', 'setup', 'variants', 'shipments'].includes(
                config.path,
              )
            ? (row) => (
                <button
                  disabled={busy}
                  onClick={() => setSelected({ ...row, product_id: row.id })}
                >
                  Edit
                </button>
              )
            : null;
  const columns = Object.keys(data?.rows[0] || {});
  return (
    <section className="sl-form-card module">
      {message && (
        <p role="status" className="module-message">
          {message}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {data?.steadfast && (
        <form
          className="module-form"
          onSubmit={(event) => {
            event.preventDefault();
            mutate({
              action: 'book',
              ...Object.fromEntries(new FormData(event.currentTarget)),
            });
          }}
        >
          <label>
            Order number
            <input name="order_id" inputMode="numeric" required />
          </label>
          <button disabled={busy}>Book with Steadfast</button>
        </form>
      )}
      {config.path === 'pos' && (
        <SalesForm
          products={products}
          onSubmit={mutate}
          busy={busy}
          onError={setError}
        />
      )}
      {config.fields && (
        <form
          className="module-form"
          key={JSON.stringify(selected)}
          onSubmit={(event) => {
            event.preventDefault();
            mutate(Object.fromEntries(new FormData(event.currentTarget)));
          }}
        >
          {config.fields.map(([name, label, type]) => (
            <label key={name}>
              {label}
              {type === 'product' ? (
                <select
                  name={name}
                  required
                  defaultValue={selected?.[name] || ''}
                >
                  <option value="">Choose product</option>
                  {products.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name} (#{p.id})
                    </option>
                  ))}
                </select>
              ) : Array.isArray(type) ? (
                <select name={name} defaultValue={selected?.[name] ?? type[0]}>
                  {type.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              ) : (
                <input
                  name={name}
                  type={type || 'text'}
                  required={name !== 'sizes'}
                  defaultValue={selected?.[name] ?? ''}
                />
              )}
            </label>
          ))}
          <button disabled={busy}>
            {config.path === 'organization'
              ? 'Issue access key'
              : config.path === 'returns'
                ? 'Request return'
                : 'Save'}
          </button>
          {selected && (
            <button type="button" onClick={() => setSelected(null)}>
              Cancel edit
            </button>
          )}
        </form>
      )}
      {data?.rows.length ? (
        <div className="module-table">
          <table>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col}>{col.replaceAll('_', ' ')}</th>
                ))}
                {action && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, index) => (
                <tr key={index}>
                  {columns.map((col) => (
                    <td key={col}>{row[col] ?? '—'}</td>
                  ))}
                  {action && <td>{action(row)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : data ? (
        <p>No records yet.</p>
      ) : (
        !error && <p role="status">Loading…</p>
      )}
    </section>
  );
}
