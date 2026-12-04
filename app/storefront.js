'use client';
import { useState, useEffect, useRef } from 'react';
import { measurements, productSizes } from '../lib/catalog';
const groups = {
  Women: [
    'Three Piece',
    'Two Piece',
    'Co-ord Sets',
    'Kurti',
    'Saree',
    'Gown',
    'Tops',
    'Shirts',
    'Pants',
    'Abaya',
    'Hijab',
  ],
  Kids: ['Frock', 'Baby Girl Dress', 'Kids Co-ord', 'Party Dress'],
  Matching: [
    'Mother & Daughter',
    'Sister Matching',
    'Couple Matching',
    'Family Matching',
  ],
  'Combo Offers': ['Dress Combo', 'Best Friend Combo', 'Mother-Daughter Combo'],
  'Custom Made': ['Custom Size', 'Custom Design'],
};
function Art({ p }) {
  return (
    <div
      className="productArt"
      style={{ backgroundColor: p.color || '#e9ddd2' }}
    >
      {p.image ? (
        <img src={p.image} alt={p.name} />
      ) : (
        <svg viewBox="0 0 160 180" aria-hidden="true">
          <path
            d="M57 20 L37 28 12 65 35 81 48 62 35 151 125 151 112 62 125 81 148 65 123 28 103 20 Q80 50 57 20Z"
            fill="#fff"
            opacity=".7"
          />
        </svg>
      )}
    </div>
  );
}
export default function Storefront({
  initialProducts: products,
  catalogUnavailable,
}) {
  const [group, G] = useState('All'),
    [cat, C] = useState('All'),
    [search, S] = useState(''),
    [cart, B] = useState([]),
    [saved, W] = useState([]),
    [panel, P] = useState(''),
    [selected, D] = useState(null),
    [size, Z] = useState('M'),
    [ready, R] = useState(false),
    [sort, T] = useState('featured'),
    [checkout, K] = useState(false),
    [busy, V] = useState(false),
    [notice, N] = useState(''),
    [receipt, H] = useState(null),
    [maxPrice, X] = useState('');
  const [custom, setCustom] = useState({}),
    [store, setStore] = useState({ settings: {}, campaigns: [] });
  const request = useRef(null);
  const collections = { ...groups };
  for (const product of products)
    collections[product.group] = [
      ...new Set([...(collections[product.group] || []), product.category]),
    ];
  const selectProduct = (p) => {
    D(p);
    Z(productSizes(p).includes('M') ? 'M' : productSizes(p)[0]);
    setCustom({});
    N('');
  };
  useEffect(() => {
    try {
      B(JSON.parse(localStorage.getItem('sl-cart') || '[]'));
      W(JSON.parse(localStorage.getItem('sl-saved') || '[]'));
    } catch {}
    R(true);
    const id = new URLSearchParams(window.location.search).get('product');
    const p = products.find((x) => String(x.id) === id);
    if (p) selectProduct(p);
    fetch('/api/store')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStore(data);
      })
      .catch(() => {});
  }, [products]);
  useEffect(() => {
    if (ready) {
      try {
        localStorage.setItem('sl-cart', JSON.stringify(cart));
        localStorage.setItem('sl-saved', JSON.stringify(saved));
      } catch {}
    }
  }, [cart, saved, ready]);
  const choose = (g) => {
    G(g);
    C('All');
    document.getElementById('shop')?.scrollIntoView();
  };
  const shown = products
    .filter(
      (p) =>
        (group === 'All' || p.group === group) &&
        (cat === 'All' || (p.category || p.name) === cat) &&
        p.name.toLowerCase().includes(search.toLowerCase()) &&
        (!maxPrice || p.price <= Number(maxPrice)),
    )
    .sort((a, b) =>
      sort === 'low'
        ? a.price - b.price
        : sort === 'high'
          ? b.price - a.price
          : sort === 'new'
            ? b.id - a.id
            : 0,
    );
  const add = (p) => {
    if (!p.stock) return;
    if (
      cart
        .filter((line) => line.id === p.id)
        .reduce((sum, line) => sum + (line.quantity || 1), 1) > p.stock
    ) {
      N('There is no more stock of this product');
      return;
    }
    if (cart.length >= 20) {
      N('Your bag can have up to 20 lines');
      return;
    }
    B((old) => [
      ...old,
      {
        id: p.id,
        name: p.name,
        price: p.price,
        stock: p.stock,
        size,
        measurements: size === 'Custom' ? custom : undefined,
        quantity: 1,
      },
    ]);
    D(null);
    H(null);
    P('bag');
    N('');
  };
  async function submitOrder(e) {
    e.preventDefault();
    if (busy) return;
    V(true);
    N('');
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const order = {
      ...fields,
      items: cart.map((p) => ({
        id: p.id,
        size: p.size,
        quantity: p.quantity || 1,
        measurements: p.measurements,
      })),
    };
    const signature = JSON.stringify(order);
    if (request.current?.signature !== signature)
      request.current = { signature, key: crypto.randomUUID() };
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...order, requestKey: request.current.key }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      H(data);
      B([]);
      K(false);
      request.current = null;
    } catch (error) {
      N(error.message || 'Checkout failed');
    } finally {
      V(false);
    }
  }
  const wish = (p) =>
    W((old) =>
      old.includes(p.id) ? old.filter((x) => x !== p.id) : [...old, p.id],
    );
  return (
    <>
      <div className="announcement">
        CUSTOM MADE, JUST FOR YOU · SANJI LIBAS
      </div>
      <header>
        <a className="brand" href="/">
          {store.settings.store_name || (
            <>
              <span>Sanji</span>Libas
            </>
          )}
        </a>
        <nav aria-label="Collections">
          {Object.keys(collections).map((g) => (
            <button key={g} onClick={() => choose(g)}>
              {g}
            </button>
          ))}
        </nav>
        <div className="actions">
          <a href="/track">Track order</a>
          <button aria-label="Wishlist" onClick={() => P('saved')}>
            ♡ {saved.length}
          </button>
          <button onClick={() => P('bag')}>Bag ({cart.length})</button>
        </div>
      </header>
      <main>
        <section className="hero">
          <div>
            <small>THE MATCHING EDIT</small>
            <h1>
              Made for you.
              <br />
              Better together.
            </h1>
            <p>
              Everyday elegance, custom fits and matching moments for the whole
              family.
            </p>
            <button className="cta" onClick={() => choose('Matching')}>
              Explore matching outfits
            </button>
          </div>
          {products.find((p) => p.group === 'Matching' && p.image) && (
            <div className="heroArt">
              <Art
                p={products.find((p) => p.group === 'Matching' && p.image)}
              />
            </div>
          )}
        </section>
        {store.campaigns.map((c) => (
          <section key={c.title + c.collection} className="section promotion">
            <h2>{c.title}</h2>
            <p>{c.copy}</p>
            <button className="cta" onClick={() => choose(c.collection)}>
              Shop {c.collection}
            </button>
          </section>
        ))}
        <section className="section" id="collections">
          <small>FIND YOUR STYLE</small>
          <h2>Shop by collection</h2>
          <div className="categoryGrid">
            {Object.keys(collections).map((g, i) => (
              <button key={g} onClick={() => choose(g)}>
                <Art
                  p={{
                    name: g,
                    image: products.find((p) => p.group === g && p.image)
                      ?.image,
                    color: [
                      '#d8b7a4',
                      '#d9c9af',
                      '#c2c9b8',
                      '#e2c1c5',
                      '#ddd0c1',
                    ][i],
                  }}
                />
                <b>{g}</b>
              </button>
            ))}
          </div>
        </section>
        <section className="section" id="shop">
          <small>THE SANJI LIBAS EDIT</small>
          <h2>Discover your favorites</h2>
          <div className="filters">
            {['All', ...Object.keys(collections)].map((g) => (
              <button
                key={g}
                className={group === g ? 'active' : ''}
                onClick={() => {
                  G(g);
                  C('All');
                }}
              >
                {g}
              </button>
            ))}
          </div>
          {group !== 'All' && (
            <div className="filters">
              {['All', ...(collections[group] || [])].map((c) => (
                <button
                  key={c}
                  className={cat === c ? 'active' : ''}
                  onClick={() => C(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <div className="toolbar">
            <input
              placeholder="Search products"
              aria-label="Search products"
              value={search}
              onChange={(e) => S(e.target.value)}
            />
            <select
              aria-label="Sort products"
              value={sort}
              onChange={(e) => T(e.target.value)}
            >
              <option value="featured">Featured</option>
              <option value="new">New arrivals</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select>
            <input
              aria-label="Maximum price"
              type="number"
              min="0"
              placeholder="Maximum price"
              value={maxPrice}
              onChange={(e) => X(e.target.value)}
            />
          </div>
          <p className="muted">
            {catalogUnavailable
              ? 'The catalog is temporarily unavailable. Please try again shortly.'
              : shown.length
                ? shown.length + ' styles'
                : 'No products match these filters.'}
          </p>
          <div className="products">
            {shown.map((p) => (
              <article key={p.id}>
                <div className="tile">
                  <button
                    className="imageButton"
                    onClick={() => selectProduct(p)}
                  >
                    <Art p={p} />
                  </button>
                  <button
                    className="heart"
                    aria-label="Toggle wishlist"
                    onClick={() => wish(p)}
                  >
                    {saved.includes(p.id) ? '♥' : '♡'}
                  </button>
                </div>
                <small>{p.group}</small>
                <h3>
                  <a href={'/products/' + p.id}>{p.name}</a>
                </h3>
                <p>৳{p.price.toLocaleString()}</p>
                <button onClick={() => selectProduct(p)}>Choose size</button>
              </article>
            ))}
          </div>
        </section>
        <section className="section">
          <h2>Made to fit you</h2>
          <p>Explore custom sizing and personalized outfits.</p>
          <button className="cta" onClick={() => choose('Custom Made')}>
            Explore custom made
          </button>
        </section>
      </main>
      {selected && (
        <aside role="dialog" aria-label="Product details">
          <button onClick={() => D(null)}>Close ×</button>
          <Art p={selected} />
          <h2>{selected.name}</h2>
          <p>৳{selected.price}</p>
          {selected.description && (
            <p className="product-description">{selected.description}</p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add(selected);
            }}
          >
            <label>
              Size{' '}
              <select value={size} onChange={(e) => Z(e.target.value)}>
                {productSizes(selected).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {size === 'Custom' &&
              measurements.map((field) => (
                <label key={field}>
                  {field} (inches)
                  <input
                    required
                    type="number"
                    min="5"
                    max="120"
                    step=".1"
                    value={custom[field] || ''}
                    onChange={(event) =>
                      setCustom({ ...custom, [field]: event.target.value })
                    }
                  />
                </label>
              ))}
            <p>{selected.stock > 0 ? 'In stock' : 'Out of stock'}</p>
            <button className="cta" disabled={!selected.stock}>
              Add to bag
            </button>
            {notice && <p role="alert">{notice}</p>}
          </form>
        </aside>
      )}
      {panel && (
        <aside role="dialog" aria-label={panel}>
          <button onClick={() => P('')}>Close ×</button>
          <h2>{panel === 'bag' ? 'Your bag' : 'Your wishlist'}</h2>
          {panel === 'bag' ? (
            <>
              {cart.map((p, i) => (
                <div className="cartrow" key={i}>
                  {p.name} · {p.size} · ৳{p.price}
                  <label>
                    Quantity{' '}
                    <input
                      type="number"
                      min="1"
                      max={Math.min(20, p.stock || 20)}
                      value={p.quantity || 1}
                      onChange={(e) =>
                        B((old) =>
                          old.map((x, j) =>
                            i === j
                              ? {
                                  ...x,
                                  quantity: Math.max(
                                    1,
                                    Math.min(
                                      20,
                                      p.stock || 20,
                                      Number(e.target.value) || 1,
                                    ),
                                  ),
                                }
                              : x,
                          ),
                        )
                      }
                    />
                  </label>
                  <button onClick={() => B(cart.filter((_, j) => i !== j))}>
                    Remove
                  </button>
                </div>
              ))}
              <strong>
                Subtotal: ৳
                {cart.reduce((a, p) => a + p.price * (p.quantity || 1), 0)}
              </strong>
              {receipt ? (
                <div role="status">
                  <h3>Order received</h3>
                  <p>Order #{receipt.id}</p>
                  <p>
                    Total ৳{receipt.total} · Delivery ৳{receipt.shipping} ·
                    Discount ৳{receipt.discount}
                  </p>
                  <a href={'/track?order=' + receipt.id}>Track your order</a>
                  <p>Cash on delivery</p>
                </div>
              ) : checkout ? (
                <form
                  onSubmit={submitOrder}
                  style={{ display: 'grid', gap: 12 }}
                >
                  <label>
                    Full name
                    <input name="name" required maxLength={120} />
                  </label>
                  <label>
                    Phone
                    <input
                      name="phone"
                      type="tel"
                      pattern="01[0-9]{9}"
                      required
                    />
                  </label>
                  <label>
                    Delivery address
                    <textarea
                      name="address"
                      required
                      minLength={8}
                      maxLength={500}
                    />
                  </label>
                  <label>
                    Coupon code <input name="coupon" maxLength={24} />
                  </label>
                  <p>
                    Cash on delivery · Delivery ৳
                    {store.settings.delivery_fee || 0}
                  </p>
                  <button className="cta" disabled={busy}>
                    {busy ? 'Placing order...' : 'Place order'}
                  </button>
                  <p role="alert">{notice}</p>
                </form>
              ) : (
                <button
                  className="cta"
                  disabled={!cart.length}
                  onClick={() => {
                    K(true);
                    H(null);
                  }}
                >
                  Checkout
                </button>
              )}
            </>
          ) : (
            products
              .filter((p) => saved.includes(p.id))
              .map((p) => (
                <div className="cartrow" key={p.id}>
                  {p.name}
                  <button
                    onClick={() => {
                      P('');
                      selectProduct(p);
                    }}
                  >
                    View
                  </button>
                </div>
              ))
          )}
        </aside>
      )}
      <footer>
        <b>Sanji Libas</b>
        <p>Custom Made, Just for You</p>
        <small>Sanji Libas · Cash on delivery in Bangladesh</small>
        {store.settings.support_email && (
          <p>
            <a href={'mailto:' + store.settings.support_email}>
              Contact support
            </a>
          </p>
        )}
        <p>
          <a href="/track">Track an order</a>
        </p>
      </footer>
    </>
  );
}
