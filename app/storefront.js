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
import { ListImpression, useViewItem } from './tracking-events';
import { commerceEvent, commerceItem } from '../lib/conversions';
import { groups } from '../lib/collections';
import SiteHeader from './site-header';
import StoreHero from './store-hero';
import { ProductCard, ProductMedia, Price } from './product-card';
import {
  Drawer,
  BagContents,
  addBagLine,
  readBag,
  saveBag,
} from './shopping-drawer';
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
      B(readBag());
      W(JSON.parse(localStorage.getItem('sl-saved') || '[]'));
    } catch {}
    R(true);
    const params = new URLSearchParams(window.location.search);
    const id = params.get('product');
    const p = products.find((x) => String(x.id) === id);
    const group = params.get('collection');
    if (group) {
      G(group);
      C(params.get('category') || 'All');
    }
    if (params.get('bag') === '1') P('bag');
    if (id) selectProduct(p, id);
  }, [products]);
  useEffect(() => {
    if (ready) {
      try {
        saveBag(cart);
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
  const listName =
    cat !== 'All' ? cat : group !== 'All' ? group : 'Discover your favorites';
  useViewItem(loadingProduct ? null : selected);
  useEffect(() => {
    const term = search.trim().slice(0, 80);
    if (!term) return;
    const timer = setTimeout(() => {
      // Only report terms that appear in public catalog metadata.
      const publicTerm =
        !/[@\d]{5,}|@/.test(term) &&
        products.some((row) =>
          [row.name, row.category, row.brand, row.tags].some((value) =>
            String(value || '')
              .toLowerCase()
              .includes(term.toLowerCase()),
          ),
        );
      commerceEvent('search', {
        search_term: publicTerm ? term : '(no catalog match)',
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [search, products]);
  const add = (p) => {
    try {
      B(addBagLine(cart, p, size, color, custom));
    } catch (error) {
      N(error.message);
      return;
    }
    commerceEvent('add_to_cart', {
      value: p.price,
      items: [commerceItem(p, { size, color })],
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
      <SiteHeader
        settings={store.settings}
        collections={collections}
        onChoose={choose}
        onSearch={() => {
          document.getElementById('shop')?.scrollIntoView();
          document
            .getElementById('catalog-search')
            ?.focus({ preventScroll: true });
        }}
        onBag={() => P('bag')}
        onWishlist={() => P('saved')}
        bagCount={cart.reduce((sum, row) => sum + (row.quantity || 1), 0)}
        wishlistCount={saved.length}
      />
      <main>
        <StoreHero
          settings={store.settings}
          campaigns={store.campaigns}
          products={products}
          choose={choose}
        />
        {store.campaigns
          .filter((c) => !c.image_url)
          .map((c) => (
            <section
              key={c.slug || c.title + c.collection}
              className="section promotion storefront-width"
            >
              <h2>{c.title}</h2>
              <p>{c.copy}</p>
              <button className="cta" onClick={() => choose(c.collection)}>
                Shop {c.collection}
              </button>
            </section>
          ))}
        <section className="section" id="collections">
          <h2>Shop by collection</h2>
          <div className="categoryGrid fashion-collections">
            {Object.keys(collections).map((g) => (
              <button key={g} onClick={() => choose(g)}>
                <ProductMedia
                  product={{
                    name: g,
                    image: products.find((p) => p.group === g && p.image)
                      ?.image,
                  }}
                />
                <span>{g}</span>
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
                <ListImpression products={list} name={title} />
                {list.map((p, index) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    listName={title}
                    index={index}
                    saved={saved.includes(p.id)}
                    onWish={() => wish(p)}
                    onQuick={() => selectProduct(p)}
                  />
                ))}
              </div>
            </section>
          ))}
        <section className="section" id="shop">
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
              id="catalog-search"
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
            <ListImpression products={shown} name={listName} />
            {shown.map((p, index) => (
              <ProductCard
                key={p.id}
                product={p}
                listName={listName}
                index={index}
                saved={saved.includes(p.id)}
                onWish={() => wish(p)}
                onQuick={() => selectProduct(p)}
              />
            ))}
          </div>
        </section>
      </main>
      {selected && (
        <Drawer
          label="Product details"
          title={selected.name}
          close={closeProduct}
        >
          {selected.image || selected.gallery_count ? (
            <ProductGallery product={selected} />
          ) : (
            <ProductMedia product={selected} />
          )}
          <Price product={selected} />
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
        </Drawer>
      )}
      {panel && (
        <Drawer
          label={panel}
          title={panel === 'bag' ? 'Your bag' : 'Your wishlist'}
          close={() => P('')}
        >
          {panel === 'bag' ? (
            <BagContents cart={cart} update={B} close={() => P('')} />
          ) : products.filter((p) => saved.includes(p.id)).length ? (
            products
              .filter((p) => saved.includes(p.id))
              .map((p) => (
                <div className="wishlist-row" key={p.id}>
                  <ProductMedia product={p} />
                  <div>
                    <strong>{p.name}</strong>
                    <Price product={p} />
                  </div>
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
          ) : (
            <p>Your wishlist is empty.</p>
          )}
        </Drawer>
      )}
      <RecentProducts />
      <StoreFooter settings={store.settings}></StoreFooter>
    </div>
  );
}
