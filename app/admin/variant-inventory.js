'use client';

import { useState } from 'react';
import { variantOptions } from '../../lib/catalog';

export default function VariantInventory({ products, mutate, busy }) {
  const [id, setId] = useState('');
  const [allocation, setAllocation] = useState({});
  const product = products.find((row) => String(row.id) === id);
  const options = product ? variantOptions(product) : [];
  const key = (row) => JSON.stringify([row.size, row.color]);
  const rows = options.map((row) => ({
    ...row,
    stock: Number(allocation[key(row)] || 0),
  }));
  const total = rows.reduce((sum, row) => sum + row.stock, 0);
  const known = new Map(
    (product?.variants || []).map((row) => [key(row), row]),
  );
  const choices = new Map([...options.map((row) => [key(row), row]), ...known]);
  const label = (row) => row.size + (row.color ? ' / ' + row.color : '');
  return (
    <section className="dashboard-area">
      <h3>Inventory by size and color</h3>
      <label>
        Variant inventory product
        <select
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setAllocation({});
          }}
        >
          <option value="">Choose product</option>
          {products
            .filter((row) => !row.archived_at)
            .map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
        </select>
      </label>
      {product && !product.variant_tracked && (
        <form
          className="variant-stock-form"
          onSubmit={(e) => {
            e.preventDefault();
            mutate({ action: 'allocate', product_id: product.id, rows });
          }}
        >
          <p>
            Allocate all {product.stock} pooled units to enable variant
            inventory. Receive any open pooled purchases first.
          </p>
          {rows.length > 60 ? (
            <p>Use at most 60 configured size and color combinations.</p>
          ) : (
            <>
              <div className="variant-stock-grid">
                {rows.map((row) => (
                  <label key={key(row)}>
                    {label(row)}
                    <input
                      type="number"
                      min="0"
                      max={product.stock}
                      step="1"
                      value={allocation[key(row)] ?? '0'}
                      onChange={(e) =>
                        setAllocation({
                          ...allocation,
                          [key(row)]: e.target.value,
                        })
                      }
                      required
                    />
                  </label>
                ))}
              </div>
              <p aria-live="polite">
                {total} of {product.stock} allocated
              </p>
              <button disabled={busy || total !== product.stock}>
                Enable variant inventory
              </button>
            </>
          )}
        </form>
      )}
      {product?.variant_tracked === 1 && (
        <>
          <div className="module-table">
            <table>
              <thead>
                <tr>
                  <th>Size</th>
                  <th>Color</th>
                  <th>On hand</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(choices.entries()).map(([id, row]) => (
                  <tr key={id}>
                    <td>{row.size}</td>
                    <td>{row.color || '—'}</td>
                    <td>{row.stock || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form
            className="module-form"
            key={id}
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              const row = choices.get(values.variant);
              mutate({
                action: 'adjust_variant',
                product_id: product.id,
                size: row.size,
                color: row.color,
                delta: Number(values.delta),
                reason: values.reason,
              });
            }}
          >
            <label>
              Stock variant
              <select name="variant" required>
                {Array.from(choices.entries()).map(([id, row]) => (
                  <option key={id} value={id}>
                    {label(row)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantity adjustment
              <input name="delta" type="number" step="1" required />
            </label>
            <label>
              Reason
              <input name="reason" maxLength={150} required />
            </label>
            <button disabled={busy || !choices.size}>
              Adjust variant stock
            </button>
          </form>
        </>
      )}
    </section>
  );
}
