'use client';

import { useState } from 'react';

export default function ItemReturns({ rows, request, mutate, busy, onError }) {
  const [order, setOrder] = useState(null);
  const [query, setQuery] = useState('');
  const [refund, setRefund] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadOrder(id) {
    setLoading(true);
    try {
      const result = await request(
        '/api/admin/orders?id=' + encodeURIComponent(id),
      );
      setOrder(result);
    } catch (error) {
      setOrder(null);
      onError(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function preview(id) {
    try {
      const result = await request(
        '/api/admin/operations/returns?refund=' + encodeURIComponent(id),
      );
      setRefund({ id, amount: result.amount });
    } catch (error) {
      onError(error.message);
    }
  }
  return (
    <section className="dashboard-area">
      <h3>Item returns and refunds</h3>
      <form
        className="module-form"
        onSubmit={(e) => {
          e.preventDefault();
          loadOrder(query.trim());
        }}
      >
        <label>
          Delivered order number
          <input
            required
            inputMode="numeric"
            pattern="[0-9]{10,17}"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button disabled={loading}>Find order items</button>
      </form>
      {order && order.order.status !== 'delivered' && (
        <p role="status">Only delivered orders can start an item return.</p>
      )}
      {order?.order.status === 'delivered' && (
        <form
          className="module-form"
          key={order.order.id}
          onSubmit={async (e) => {
            e.preventDefault();
            const fields = Object.fromEntries(new FormData(e.currentTarget));
            if (
              await mutate({
                ...fields,
                quantity: Number(fields.quantity),
                action: 'request_item',
              })
            )
              await loadOrder(order.order.id);
          }}
        >
          <label>
            Order item
            <select name="line_key" required>
              {order.items
                .filter((line) => line.returnable > 0)
                .map((line) => (
                  <option key={line.line_key} value={line.line_key}>
                    {line.name} ·{' '}
                    {[line.size, line.color].filter(Boolean).join(' / ')} ·{' '}
                    {line.returnable} returnable
                  </option>
                ))}
            </select>
          </label>
          <label>
            Return quantity
            <input name="quantity" type="number" min="1" step="1" required />
          </label>
          <label>
            Return reason
            <input name="reason" maxLength={500} required />
          </label>
          <button
            disabled={busy || !order.items.some((line) => line.returnable > 0)}
          >
            Request item return
          </button>
        </form>
      )}
      {rows.length > 0 && (
        <div className="module-table">
          <table>
            <thead>
              <tr>
                <th>Order and item</th>
                <th>Return</th>
                <th>Status</th>
                <th>Refund</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    #{row.order_id}
                    <br />
                    {row.product}
                    <br />
                    {[row.size, row.color].filter(Boolean).join(' / ')}
                  </td>
                  <td>
                    {row.quantity} returned · {row.restocked} restocked
                    <br />
                    {row.reason}
                  </td>
                  <td>{row.status}</td>
                  <td>
                    {row.status === 'refunded' ? '৳' + row.refund_amount : '—'}
                  </td>
                  <td>
                    {row.status === 'requested' && (
                      <>
                        <form
                          className="item-restock"
                          onSubmit={(e) => {
                            e.preventDefault();
                            mutate({
                              id: row.id,
                              action: 'receive_item',
                              restocked: Number(
                                new FormData(e.currentTarget).get('restocked'),
                              ),
                            });
                          }}
                        >
                          <label>
                            Units to restock
                            <input
                              name="restocked"
                              type="number"
                              min="0"
                              max={row.quantity}
                              defaultValue={row.quantity}
                              required
                            />
                          </label>
                          <button disabled={busy}>Receive items</button>
                        </form>
                        <button
                          disabled={busy}
                          onClick={() =>
                            mutate({ id: row.id, action: 'reject_item' })
                          }
                        >
                          Reject request
                        </button>
                      </>
                    )}
                    {row.status === 'received' &&
                      (refund?.id === row.id ? (
                        <div>
                          <p>
                            Merchandise refund ৳{refund.amount}. Record it after
                            sending the money.
                          </p>
                          <button
                            disabled={busy}
                            onClick={async () => {
                              if (
                                await mutate({
                                  id: row.id,
                                  action: 'refund_item',
                                  expected_refund: refund.amount,
                                })
                              )
                                setRefund(null);
                            }}
                          >
                            Record item refund
                          </button>
                          <button onClick={() => setRefund(null)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button disabled={busy} onClick={() => preview(row.id)}>
                          Review refund
                        </button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
