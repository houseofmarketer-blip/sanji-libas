'use client';

import { useEffect, useState } from 'react';

export default function Tracker({ order }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    const details = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  const status = (text) => text.replaceAll('_', ' ');
  return (
    <>
      <form method="post" onSubmit={submit}>
        <label>
          Order number
          <input
            name="id"
            defaultValue={order}
            inputMode="numeric"
            pattern="[0-9]{10,17}"
            required
          />
        </label>
        <label>
          Checkout phone number
          <input name="phone" type="tel" pattern="01[0-9]{9}" required />
        </label>
        <button className="cta" disabled={!ready || busy}>
          {busy ? 'Checking…' : 'Track order'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <section role="status">
          <h2>Order #{result.id}</h2>
          <p>Order status · {status(result.status)}</p>
          <p>Total · ৳{result.total}</p>
          {result.tracking && (
            <p>
              {result.provider} · Tracking code {result.tracking} ·{' '}
              {status(result.shipment_status)}
            </p>
          )}
          {result.return_status && <p>Return · {result.return_status}</p>}
          {!!result.items_returned && (
            <p>Items returned · {result.items_returned}</p>
          )}
          {!!result.item_refunds && (
            <p>Item refunds recorded · ৳{result.item_refunds}</p>
          )}
        </section>
      )}
    </>
  );
}
