'use client';

import { useEffect, useState } from 'react';

export default function ProductReviews({ id }) {
  const [reviews, setReviews] = useState([]);
  const [account, setAccount] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/reviews?product=' + id, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then(setReviews)
      .catch(() => {});
    fetch('/api/account', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => setAccount(Boolean(r?.account)))
      .catch(() => {});
    return () => controller.abort();
  }, [id]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const form = event.currentTarget;
    const { rating, body } = Object.fromEntries(new FormData(form));
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: id, rating: Number(rating), body }),
      });
      if (!res.ok) throw Error((await res.json()).error);
      form.reset();
      setMessage('Review submitted for moderation.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="product-review-section">
      <h2>Customer reviews</h2>
      {reviews.length ? (
        reviews.map((row) => (
          <article key={row.id}>
            <strong>{row.rating} / 5 · Verified purchase</strong>
            <p className="product-description">{row.body}</p>
          </article>
        ))
      ) : (
        <p>No reviews yet.</p>
      )}
      {account ? (
        <form onSubmit={submit}>
          <label>
            Rating
            <select name="rating" defaultValue="5">
              {[5, 4, 3, 2, 1].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Your review
            <textarea name="body" required minLength={10} maxLength={1000} />
          </label>
          <button disabled={busy}>Submit review</button>
          <p role="status">{message}</p>
        </form>
      ) : (
        <a href="/account">Sign in to review a delivered purchase</a>
      )}
    </section>
  );
}
