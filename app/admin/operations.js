'use client';

import { useEffect, useRef, useState } from 'react';
import {
  measurements,
  productSizes,
  productColors,
  variantStock,
} from '../../lib/catalog';

import { dateInDhaka } from '../../lib/dates';
import { storeFields } from '../../lib/store-settings';
import VariantInventory from './variant-inventory';
import ItemReturns from './item-returns';
import { exportCsv } from '../../lib/csv';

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
  Reviews: { path: 'reviews', roles: ['operations', 'catalog'] },
  'Customer Groups': {
    path: 'groups',
    roles: ['operations'],
    fields: [
      ['name', 'Group name'],
      ['phone', 'Customer phone (optional)', 'tel'],
      ['action', 'Membership action', ['add', 'remove']],
    ],
  },
  'Money Accounts': {
    path: 'money',
    roles: ['finance'],
    fields: [
      ['name', 'Account name'],
      ['opening', 'Opening balance (৳)', 'number'],
    ],
  },
  Transfers: {
    path: 'transfers',
    roles: ['finance'],
    fields: [
      ['from_account', 'From account'],
      ['to_account', 'To account'],
      ['amount', 'Amount (৳)', 'number'],
    ],
  },
  'Manual Orders': { path: 'manual', roles: ['operations'] },
  'Courier Receivables': { path: 'receivables', roles: ['finance'] },
  'Activity Log': { path: 'activity', roles: [] },
  Suppliers: {
    path: 'suppliers',
    roles: ['catalog', 'finance'],
    fields: [
      ['name', 'Supplier name'],
      ['phone', 'Phone', 'tel'],
      ['email', 'Email', 'email'],
      ['notes', 'Notes'],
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
      ['account', 'Money account (optional)'],
    ],
  },
  Reports: { path: 'reports', roles: ['operations', 'finance', 'catalog'] },
  Customers: { path: 'customers', roles: ['operations'] },
  Coupons: {
    path: 'coupons',
    roles: ['operations'],
    fields: [
      ['code', 'Code'],
      ['kind', 'Discount type', ['fixed', 'percent']],
      ['amount', 'Discount amount or percentage', 'number'],
      ['usage_limit', 'Maximum uses (optional)', 'number'],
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
      ['image_url', 'Campaign image URL (optional)', 'url'],
      ['collection', 'Collection'],
      ['enabled', 'Published', ['1', '0']],
    ],
  },
  'Store Setup': {
    path: 'setup',
    roles: [],
    fields: [
      ['key', 'Setting', Object.keys(storeFields)],
      ['value', 'Value (clear the field to remove a setting)', 'textarea'],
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

function SalesForm({ products, onSubmit, busy, onError, manual }) {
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
    const chosenSize = size || options[0];
    const chosenColor = data.color || '';
    const available = variantStock(product, chosenSize, chosenColor);
    if (
      lines
        .filter(
          (line) =>
            line.id === product.id &&
            (!product.variant_tracked ||
              (line.size === chosenSize && (line.color || '') === chosenColor)),
        )
        .reduce((sum, line) => sum + line.quantity, quantity) > available
    ) {
      onError('Requested quantity exceeds stock');
      return;
    }
    setLines([
      ...lines,
      {
        id: product.id,
        size: size || options[0],
        color: data.color,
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
            {productColors(product).length > 0 && (
              <label>
                Color
                <select name="color">
                  {productColors(product).map((color) => (
                    <option key={color}>{color}</option>
                  ))}
                </select>
              </label>
            )}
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
        {manual && (
          <label>
            Complete delivery address
            <input name="address" required minLength={8} maxLength={500} />
          </label>
        )}
        <button disabled={!lines.length || busy}>
          {manual ? 'Create COD order' : 'Record cash sale'}
        </button>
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
  const mutating = useRef(false);
  const [selected, setSelected] = useState(null);
  const [purchaseProduct, setPurchaseProduct] = useState('');
  const [history, setHistory] = useState(null);
  const [groupMembers, setGroupMembers] = useState(null);
  const [term, setTerm] = useState('');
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
    if (mutating.current) return false;
    mutating.current = true;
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
          [
            'categories',
            'inventory',
            'purchases',
            'variants',
            'pos',
            'returns',
          ].includes(config.path)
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
      mutating.current = false;
      setBusy(false);
    }
  }

  async function viewMembers(name) {
    try {
      setGroupMembers(
        await request(endpoint + '?group=' + encodeURIComponent(name)),
      );
    } catch (error) {
      setError(error.message);
    }
  }
  const action =
    config.path === 'shipments'
      ? (row) => (
          <>
            <button disabled={busy} onClick={() => setSelected(row)}>
              Edit
            </button>
            {data?.steadfast &&
              row.provider === 'Steadfast' &&
              row.tracking && (
                <button
                  disabled={busy}
                  onClick={() =>
                    mutate({ action: 'sync', order_id: row.order_id })
                  }
                >
                  Refresh courier status
                </button>
              )}
          </>
        )
      : config.path === 'groups'
        ? (row) => (
            <button type="button" onClick={() => viewMembers(row.name)}>
              View members
            </button>
          )
        : config.path === 'finance'
          ? (row) =>
              !row.account &&
              data?.accounts?.length > 0 && (
                <form
                  className="ledger-assign"
                  onSubmit={(event) => {
                    event.preventDefault();
                    mutate({
                      action: 'assign',
                      id: row.id,
                      account: new FormData(event.currentTarget).get('account'),
                    });
                  }}
                >
                  <select
                    name="account"
                    aria-label={'Account for ledger record ' + row.id}
                    required
                  >
                    <option value="">Choose account</option>
                    {data.accounts.map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                  <button disabled={busy}>Assign</button>
                </form>
              )
          : config.path === 'reviews'
            ? (row) => (
                <>
                  <button
                    disabled={busy || row.status === 'published'}
                    onClick={() => mutate({ id: row.id, status: 'published' })}
                  >
                    Publish review
                  </button>
                  <button
                    disabled={busy || row.status === 'hidden'}
                    onClick={() => mutate({ id: row.id, status: 'hidden' })}
                  >
                    Hide review
                  </button>
                </>
              )
            : config.path === 'returns'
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
                        onClick={() =>
                          mutate({ action: 'receive', id: row.id })
                        }
                      >
                        Receive stock
                      </button>
                    )
                : config.path === 'organization'
                  ? (row) => (
                      <button
                        disabled={busy}
                        onClick={() =>
                          mutate({ action: 'revoke', email: row.email })
                        }
                      >
                        Revoke access
                      </button>
                    )
                  : [
                        'coupons',
                        'marketing',
                        'setup',
                        'variants',
                        'shipments',
                        'suppliers',
                      ].includes(config.path)
                    ? (row) => (
                        <button
                          disabled={busy}
                          onClick={() =>
                            setSelected({ ...row, product_id: row.id })
                          }
                        >
                          Edit
                        </button>
                      )
                    : config.path === 'categories'
                      ? (row) => (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setSelected(row)}
                            >
                              {row.managed ? 'Edit' : 'Manage'}
                            </button>
                            {row.managed ? (
                              <button
                                type="button"
                                disabled={busy || row.products > 0}
                                onClick={() =>
                                  mutate({
                                    action: 'remove',
                                    name: row.name,
                                    collection: row.collection,
                                  })
                                }
                              >
                                Remove
                              </button>
                            ) : null}
                          </>
                        )
                      : null;
  const visible = (data?.rows || []).filter((row) =>
    Object.values(row).some((value) =>
      String(value ?? '')
        .toLowerCase()
        .includes(term.toLowerCase()),
    ),
  );
  const columns = Object.keys(data?.rows[0] || {}).filter(
    (key) => key !== 'managed',
  );
  async function customerHistory(phone) {
    try {
      setHistory(
        await request(endpoint + '?phone=' + encodeURIComponent(phone)),
      );
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <section className="sl-form-card module">
      {message && (
        <p role="status" className="module-message">
          {message}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {config.path === 'setup' && data && (
        <details className="store-integration-status">
          <summary>Payments and courier</summary>
          <dl>
            <dt>Cash on Delivery</dt>
            <dd>Enabled</dd>
            <dt>bKash and online payments</dt>
            <dd>Disabled</dd>
            <dt>Steadfast</dt>
            <dd>
              {data.steadfast
                ? 'Configured on this Worker'
                : 'Requires merchant API credentials on this Worker'}
            </dd>
            <dt>Manual courier tracking</dt>
            <dd>Enabled</dd>
          </dl>
        </details>
      )}
      {config.path === 'shipments' && data?.steadfast && (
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
      {['pos', 'manual'].includes(config.path) && (
        <SalesForm
          products={products}
          onSubmit={mutate}
          busy={busy}
          onError={setError}
          manual={config.path === 'manual'}
        />
      )}
      {config.path === 'inventory' && (
        <VariantInventory products={products} mutate={mutate} busy={busy} />
      )}
      {config.path === 'returns' && (
        <ItemReturns
          rows={data?.items || []}
          request={request}
          mutate={mutate}
          busy={busy}
          onError={setError}
        />
      )}
      {config.path === 'categories' && (
        <p>
          Use Collection for the parent category and Category for its
          subcategory. Existing products follow a saved category when it is
          renamed or moved.
        </p>
      )}
      {config.fields && (
        <form
          className="module-form"
          key={JSON.stringify(selected)}
          onSubmit={(event) => {
            event.preventDefault();
            const body = Object.fromEntries(new FormData(event.currentTarget));
            if (config.path === 'categories' && selected?.managed) {
              Object.assign(body, {
                action: 'edit',
                original_name: selected.name,
                original_collection: selected.collection,
              });
            }
            mutate(body);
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
                  onChange={(e) => {
                    if (config.path === 'purchases')
                      setPurchaseProduct(e.target.value);
                  }}
                >
                  <option value="">Choose product</option>
                  {products
                    .filter(
                      (p) => config.path !== 'inventory' || !p.variant_tracked,
                    )
                    .map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name} (#{p.id})
                      </option>
                    ))}
                </select>
              ) : Array.isArray(type) ? (
                <select name={name} defaultValue={selected?.[name] ?? type[0]}>
                  {[
                    ...new Set([
                      ...(selected?.[name] != null
                        ? [String(selected[name])]
                        : []),
                      ...type,
                    ]),
                  ].map((option) => (
                    <option key={option} value={option}>
                      {name === 'key' ? storeFields[option] : option}
                    </option>
                  ))}
                </select>
              ) : type === 'textarea' ? (
                <textarea
                  name={name}
                  defaultValue={selected?.[name] ?? ''}
                  rows={4}
                  maxLength={8000}
                />
              ) : (
                <input
                  name={name}
                  type={type || 'text'}
                  required={
                    ![
                      'sizes',
                      'usage_limit',
                      'notes',
                      'phone',
                      ...(config.path === 'organization' ? [] : ['email']),
                      'account',
                      'image_url',
                    ].includes(name)
                  }
                  defaultValue={selected?.[name] ?? ''}
                />
              )}
            </label>
          ))}
          {config.path === 'purchases' &&
            products.find((p) => String(p.id) === purchaseProduct)
              ?.variant_tracked === 1 && (
              <label>
                Purchase variant
                <select name="variant_id" required>
                  <option value="">Choose size and color</option>
                  {products
                    .find((p) => String(p.id) === purchaseProduct)
                    .variants.map((row) => (
                      <option key={row.id} value={row.id}>
                        {[row.size, row.color].filter(Boolean).join(' / ')}
                      </option>
                    ))}
                </select>
              </label>
            )}
          <button disabled={busy}>
            {config.path === 'organization'
              ? 'Issue access key'
              : config.path === 'returns'
                ? 'Request whole-order return'
                : 'Save'}
          </button>
          {selected && (
            <button type="button" onClick={() => setSelected(null)}>
              Cancel edit
            </button>
          )}
        </form>
      )}
      {data?.rows.length > 0 && (
        <div className="module-form">
          <label>
            Search {tab.toLowerCase()}
            <input
              value={term}
              onChange={(event) => setTerm(event.target.value)}
            />
          </label>
          {[
            'finance',
            'receivables',
            'reports',
            'sales',
            'purchases',
            'returns',
            'money',
            'transfers',
          ].includes(config.path) && (
            <button
              type="button"
              disabled={!visible.length}
              onClick={() => exportCsv('sanji-libas-' + config.path, visible)}
            >
              Export CSV
            </button>
          )}
        </div>
      )}
      {groupMembers && (
        <section className="sl-form-card">
          <h3>{groupMembers.group} members</h3>
          <button type="button" onClick={() => setGroupMembers(null)}>
            Close members
          </button>
          {groupMembers.rows.length ? (
            <ul>
              {groupMembers.rows.map((row) => (
                <li key={row.phone}>
                  {row.name} · {row.phone} · {row.orders} orders
                </li>
              ))}
            </ul>
          ) : (
            <p>No customers in this group.</p>
          )}
        </section>
      )}
      {history && (
        <section className="sl-form-card">
          <h3>Purchase history · {history.phone}</h3>
          <button type="button" onClick={() => setHistory(null)}>
            Close history
          </button>
          <ul>
            {history.rows.map((order) => (
              <li key={order.id}>
                #{order.id} · ৳{order.total} · {order.status}
              </li>
            ))}
          </ul>
        </section>
      )}
      {data?.rows.length > 0 && !visible.length && (
        <p role="status">No records match this search.</p>
      )}
      {data?.rows.length ? (
        <div className="module-table">
          <table>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col}>{col.replaceAll('_', ' ')}</th>
                ))}
                {(action || config.path === 'customers') && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, index) => (
                <tr key={index}>
                  {columns.map((col) => (
                    <td key={col}>
                      {col.endsWith('_at')
                        ? dateInDhaka(row[col])
                        : (row[col] ?? '—')}
                    </td>
                  ))}
                  {action && <td>{action(row)}</td>}
                  {config.path === 'customers' && (
                    <td>
                      <button onClick={() => customerHistory(row.phone)}>
                        Purchase history
                      </button>
                    </td>
                  )}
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
