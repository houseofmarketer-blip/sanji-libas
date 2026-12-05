'use client';

import { useEffect, useState } from 'react';

const currency = (amount) => '৳' + Number(amount).toLocaleString('en-BD');

export default function Dashboard({ request }) {
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState(null);

  useEffect(() => {
    let active = true;
    const query = filter ? '?' + new URLSearchParams(filter) : '';
    setError('');
    request('/api/admin/dashboard' + query)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [filter, request]);

  const metrics = summary
    ? [
        ...(summary.orders
          ? [
              ['Orders', summary.orders.orders],
              ['Delivered sales', currency(summary.orders.delivered_sales)],
            ]
          : []),
        ...(summary.cash
          ? [
              ['Cash income', currency(summary.cash.income)],
              ['Cash expenses', currency(summary.cash.expenses)],
              [
                'Net cash',
                currency(summary.cash.income - summary.cash.expenses),
              ],
              [
                'Gross merchandise profit',
                summary.margin.orders
                  ? currency(summary.margin.gross_profit)
                  : '—',
              ],
            ]
          : []),
      ]
    : [];
  const high = Math.max(1, ...(summary?.trend || []).map((day) => day.sales));

  return (
    <section>
      <form
        className="module-form dashboard-dates"
        key={summary?.from + '-' + summary?.to}
        onSubmit={(event) => {
          event.preventDefault();
          setFilter(Object.fromEntries(new FormData(event.currentTarget)));
        }}
      >
        <label>
          From
          <input
            type="date"
            name="from"
            defaultValue={summary?.from}
            required
          />
        </label>
        <label>
          To
          <input type="date" name="to" defaultValue={summary?.to} required />
        </label>
        <button>Apply dates</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {!summary && !error && <p role="status">Loading dashboard…</p>}
      {!!metrics.length && (
        <div className="sl-stats">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <h2>{value}</h2>
            </div>
          ))}
        </div>
      )}
      {summary?.margin && (
        <p className="dashboard-note">
          Gross profit covers {summary.margin.orders} delivered orders with
          recorded cost for every item. Cash totals reflect recorded payments
          and expenses.
        </p>
      )}
      {summary?.trend && (
        <section className="sl-form-card dashboard-area">
          <h3>Delivered sales by day</h3>
          {summary.trend.length ? (
            <div className="sales-chart" aria-label="Delivered sales chart">
              {summary.trend.slice(-60).map((day) => (
                <div className="sales-chart-row" key={day.day}>
                  <time dateTime={day.day}>{day.day}</time>
                  <meter
                    min="0"
                    max={high}
                    value={day.sales}
                    aria-label={day.day + ' delivered sales'}
                  />
                  <strong>{currency(day.sales)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p>No orders in this period.</p>
          )}
          {summary.trend.length > 60 && (
            <p>Showing the most recent 60 days with order activity.</p>
          )}
        </section>
      )}
      {(summary?.pending != null || summary?.lowStock) && (
        <section className="sl-form-card dashboard-area">
          <h3>Notifications</h3>
          {summary.pending != null && (
            <p>
              {summary.pending} pending{' '}
              {summary.pending === 1 ? 'order' : 'orders'}
            </p>
          )}
          {summary.lowStock && (
            <>
              <h4>Low stock</h4>
              {summary.lowStock.length ? (
                <ul>
                  {summary.lowStock.map((row) => (
                    <li key={row.id + ':' + (row.variant_id || 'pooled')}>
                      {[row.name, row.size, row.color]
                        .filter(Boolean)
                        .join(' · ')}{' '}
                      · {row.stock} remaining
                    </li>
                  ))}
                </ul>
              ) : (
                <p>All published products are above the low-stock threshold.</p>
              )}
            </>
          )}
        </section>
      )}
    </section>
  );
}
