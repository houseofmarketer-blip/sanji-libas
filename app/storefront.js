'use client';
import { useState, useEffect, useRef } from 'react';
import {
  measurements,
  productSizes,
  productColors,
  productVideoUrl,
  variantStock,
  productPath,
} from '../lib/catalog';
import ProductGallery from './product-gallery';
import RecentProducts from './recent-products';
import StoreFooter from './store-footer';
import { commerceEvent } from '../lib/conversions';
import MeasurementConsent from './measurement-consent';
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
function Art({ p, priority = false }) {
  return (
    <div
      className="productArt"
      style={{ backgroundColor: p.color || '#e9ddd2' }}
    >
      {p.image ? (
        <img
          src={p.image}
          alt={p.name}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
        />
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
  initialStore,
}) {
  const [group, G] = useState('All'),
    [cat, C] = useState('All'),
    [search, S] = useState(''),
    [cart, B] = useState([]),
    [saved, W] = useState([]),
    [panel, P] = useState(''),
    [selected, D] = useState(null),
    [size, Z] = useState('M'),
    [color, setColor] = useState(''),
    [ready, R] = useState(false),
    [sort, T] = useState('featured'),
    [notice, N] = useState(''),
    [maxPrice, X] = useState('');
  const [custom, setCustom] = useState({}),
    [store] = useState(initialStore || { settings: {}, campaigns: [] });
  const collections = Object.assign(Object.create(null), groups);
  for (const product of products)
    collections[product.group] = [
      ...new Set([...(collections[product.group] || []), product.category]),
    ];
  const previewSequence = useRef(0);
  const [loadingProduct, setLoadingProduct] = useState(false);
  const closeProduct = () => {
    previewSequence.current++;
    setLoadingProduct(false);
    D(null);
  };
  const selectProduct = async (p, id = p?.id) => {
    const requestId = ++previewSequence.current;
    N('');
    if (!p || p.variant_tracked) {
      D(p || null);
      setLoadingProduct(true);
      try {
        const response = await fetch(
          '/api/products?id=' + encodeURIComponent(id),
        );
        if (!response.ok)
          throw new Error(
            'Product availability could not be checked. Please try again.',
          );
        p = await response.json();
      } catch (error) {
        if (requestId === previewSequence.current) {
          setLoadingProduct(false);
          N(error.message);
        }
        return;
      }
      if (requestId !== previewSequence.current) return;
    }
    const colors = productColors(p);
    const available = productSizes(p)
      .flatMap((size) =>
        (colors.length ? colors : ['']).map((color) => ({ size, color })),
      )
      .find((row) => variantStock(p, row.size, row.color) > 0);
    D(p);
    Z(
      p.variant_tracked && available
        ? available.size
        : productSizes(p).includes('M')
          ? 'M'
          : productSizes(p)[0],
    );
    setCustom({});
    setColor(
      p.variant_tracked && available ? available.color : colors[0] || '',
    );
    setLoadingProduct(false);
  };
  useEffect(() => {
    try {
      B(JSON.parse(localStorage.getItem('sl-cart') || '[]'));
      W(JSON.parse(localStorage.getItem('sl-saved') || '[]'));
    } catch {}
    R(true);
    const id = new URLSearchParams(window.location.search).get('product');
    const p = products.find((x) => String(x.id) === id);
    if (id) selectProduct(p, id);
  }, [products]);
  useEffect(() => {
    if (ready) {
      try {
        const snapshot = JSON.stringify(cart);
        if (localStorage.getItem('sl-cart') !== snapshot) {
          localStorage.setItem('sl-cart', snapshot);
          localStorage.setItem('sl-cart-generation', crypto.randomUUID());
        }
        localStorage.setItem('sl-saved', JSON.stringify(saved));
      } catch {}
    }
  }, [cart, saved, ready]);
  const choose = (g, category = 'All') => {
    G(g);
    C(category);
    document.getElementById('shop')?.scrollIntoView();
  };
  const shown = products
    .filter(
      (p) =>
        (group === 'All' || p.group === group) &&
        (cat === 'All' || (p.category || p.name) === cat) &&
        [p.name, p.category, p.brand, p.tags].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search.toLowerCase()),
        ) &&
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
    const available = variantStock(p, size, color);
    if (!available) return;
    if (
      cart
        .filter(
          (line) =>
            line.id === p.id &&
            (!p.variant_tracked ||
              (line.size === size && line.color === color)),
        )
        .reduce((sum, line) => sum + (line.quantity || 1), 1) > available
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
        stock: available,
        image: p.image,
        color,
        size,
        measurements: size === 'Custom' ? custom : undefined,
        quantity: 1,
      },
    ]);
    commerceEvent(store.settings, 'add_to_cart', {
      value: p.price,
      items: [{ item_id: String(p.id), price: p.price, quantity: 1 }],
    });
    D(null);
    P('bag');
    N('');
  };
  const wish = (p) =>
    W((old) =>
      old.includes(p.id) ? old.filter((x) => x !== p.id) : [...old, p.id],
    );
  return (
    <div
      className="storefront-shell"
      style={{ '--store-accent': store.settings.brand_color || '#ff5000' }}
    >
      <div className="announcement">
        CUSTOM MADE, JUST FOR YOU · SANJI LIBAS
      </div>
      <header>
        <a className="brand" href="/">
          {store.settings.logo_url ? (
            <img
              className="store-logo"
              src={store.settings.logo_url}
              alt={store.settings.store_name || 'Sanji Libas'}
            />
          ) : (
            store.settings.store_name || (
              <>
                <span>Sanji</span>Libas
              </>
            )
          )}
        </a>
        <nav aria-label="Collections">
          {Object.entries(collections).map(([group, categories]) => (
            <details key={group}>
              <summary>{group}</summary>
              <div className="collection-menu">
                <button
                  onClick={(e) => {
                    choose(group);
                    e.currentTarget.closest('details').open = false;
                  }}
                >
                  Shop all {group}
                </button>
                {categories.map((category) => (
                  <button
                    key={category}
                    onClick={(e) => {
                      choose(group, category);
                      e.currentTarget.closest('details').open = false;
                    }}
                  >
                    {category}
                  </button>
                ))}
              </div>
            </details>
          ))}
        </nav>
        <div className="actions">
          <a href="/account">Account</a>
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
              {store.settings.banner_title || (
                <>
                  Made for you.
                  <br />
                  Better together.
                </>
              )}
            </h1>
            <p>
              {store.settings.banner_copy ||
                'Everyday elegance, custom fits and matching moments for the whole family.'}
            </p>
            <button
              className="cta"
              onClick={() => choose('Matching', 'Mother & Daughter')}
            >
              Explore matching outfits
            </button>
          </div>
          {(store.settings.banner_image ||
            products.find((p) => p.group === 'Matching' && p.image)) && (
            <div className="heroArt">
              <Art
                priority
                p={
                  store.settings.banner_image
                    ? {
                        name:
                          store.settings.banner_title ||
                          'Sanji Libas collection',
                        image: store.settings.banner_image,
                      }
                    : products.find((p) => p.group === 'Matching' && p.image)
                }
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
        {[
          ['New arrivals', products.slice(0, 4)],
          [
            'Best sellers',
            products
              .filter((p) => p.sold_units > 0)
              .sort((a, b) => b.sold_units - a.sold_units)
              .slice(0, 4),
          ],
          [
            'Mother & daughter',
            products
              .filter((p) => p.category === 'Mother & Daughter')
              .slice(0, 4),
          ],
        ]
          .filter(([, list]) => list.length)
          .map(([title, list]) => (
            <section key={title} className="section featured-shelf">
              <h2>{title}</h2>
              <div className="products">
                {list.map((p) => (
                  <article key={p.id}>
                    <a href={productPath(p)}>
                      <Art p={p} />
                      <h3>{p.name}</h3>
                    </a>
                    <p>৳{p.price.toLocaleString('en-BD')}</p>
                  </article>
                ))}
              </div>
            </section>
          ))}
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
                  <a href={productPath(p)}>{p.name}</a>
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
          <button onClick={closeProduct}>Close ×</button>
          {selected.image || selected.gallery_count ? (
            <ProductGallery product={selected} />
          ) : (
            <Art p={selected} />
          )}
          <h2>{selected.name}</h2>
          <p>৳{selected.price}</p>
          {productVideoUrl(selected.video) && (
            <p>
              <a
                className="product-video"
                href={productVideoUrl(selected.video)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Watch product video on YouTube
              </a>
            </p>
          )}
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
              <select
                value={size}
                disabled={loadingProduct}
                onChange={(e) => Z(e.target.value)}
              >
                {productSizes(selected).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {productColors(selected).length > 0 && (
              <label>
                Color
                <select
                  value={color}
                  disabled={loadingProduct}
                  onChange={(e) => setColor(e.target.value)}
                >
                  {productColors(selected).map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            )}
            {selected.size_guide && (
              <details>
                <summary>Size guide</summary>
                <p>{selected.size_guide}</p>
              </details>
            )}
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
            <p>
              {loadingProduct
                ? 'Checking stock…'
                : variantStock(selected, size, color) > 0
                  ? 'In stock'
                  : 'Out of stock for this selection'}
            </p>
            <button
              className="cta"
              disabled={loadingProduct || !variantStock(selected, size, color)}
            >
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
              {cart.length > 0 && (
                <a className="cta" href="/checkout">
                  Checkout
                </a>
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
      <RecentProducts />
      <StoreFooter settings={store.settings}>
        <MeasurementConsent settings={store.settings} />
      </StoreFooter>
    </div>
  );
}
