'use client';

import { useEffect, useState } from 'react';
import { productPath } from '../lib/catalog';

export default function RecentProducts({ product }) {
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem('sl-recent-products') || '[]',
      );
      const others = Array.isArray(saved)
        ? saved.filter((row) => row?.id !== product?.id).slice(0, 4)
        : [];
      setRecent(others);
      if (product) {
        const { id, name, image, price } = product;
        localStorage.setItem(
          'sl-recent-products',
          JSON.stringify([{ id, name, image, price }, ...others].slice(0, 5)),
        );
      }
    } catch {}
  }, [product]);
  return (
    recent.length > 0 && (
      <section className="section product-recent">
        <h2>Recently viewed</h2>
        <div className="product-links">
          {recent.map((row) => (
            <a key={row.id} href={productPath(row)}>
              {row.name} · ৳{row.price}
            </a>
          ))}
        </div>
      </section>
    )
  );
}
