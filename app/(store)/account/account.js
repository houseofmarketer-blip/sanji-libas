'use client';

import { useEffect, useState } from 'react';

export default function Account() {
  const [data, setData] = useState(null);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load() {
    const response = await fetch('/api/account');
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    setData(result);
  }
  useEffect(() => {
    load().catch((err) => {
      setError(err.message);
      setData({ account: null });
    });
  }, []);
  async function change(action, fields = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...fields }),
      });
      if (!response.ok) throw Error((await response.json()).error);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!data ? (
        <p role="status">Loading account…</p>
      ) : data.account ? (
        <>
          <p>
            {data.account.name} · {data.account.email}
          </p>
          <button disabled={busy} onClick={() => change('logout')}>
            Sign out
          </button>
          <h2>Order history</h2>
          {data.orders.length ? (
            <ul className="account-orders">
              {data.orders.map((order) => (
                <li key={order.id}>
                  <a href={'/track?order=' + order.id}>#{order.id}</a>
                  <span>
                    {order.status.replaceAll('_', ' ')} · ৳
                    {order.total.toLocaleString('en-BD')}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Orders placed while signed in appear here.</p>
          )}
          <a href="/track">Track a guest order</a>
        </>
      ) : (
        <>
          <form
            method="post"
            onSubmit={(event) => {
              event.preventDefault();
              change(
                register ? 'register' : 'login',
                Object.fromEntries(new FormData(event.currentTarget)),
              );
            }}
          >
            {register && (
              <label>
                Full name
                <input
                  name="name"
                  required
                  maxLength={120}
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={register ? 'new-password' : 'current-password'}
                minLength={12}
                maxLength={128}
                required
              />
            </label>
            <button className="cta" disabled={busy}>
              {register ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setError('');
              }}
            >
              {register ? 'I have an account' : 'Create an account'}
            </button>
          </p>
          <a href="/track">Track a guest order</a>
        </>
      )}
    </>
  );
}
