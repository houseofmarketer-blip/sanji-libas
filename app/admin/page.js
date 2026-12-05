'use client';
import { useState, useCallback, useEffect, useRef } from 'react';
import TrackingSettings from './tracking-settings';
import Operations, { modules } from './operations';
import { dateInDhaka } from '../../lib/dates';
import Dashboard from './dashboard';
import { minimumProductSide } from '../../lib/product-images';
const catalog = {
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
const navigation = [
  [
    'Orders',
    [
      'Orders',
      'Sales',
      'Manual Orders',
      'Returns',
      'Shipments',
      'Point of Sale',
    ],
  ],
  ['Products', ['Products', 'Add Product', 'Categories', 'Brands', 'Variants']],
  ['Inventory', ['Inventory', 'Purchases', 'Suppliers']],
  ['Customers', ['Customers', 'Customer Groups', 'Reviews']],
  ['Offers & Coupons', ['Coupons']],
  [
    'Accounts & Reports',
    [
      'Finance',
      'Money Accounts',
      'Transfers',
      'Courier Receivables',
      'Reports',
    ],
  ],
  ['Marketing & SEO', ['Marketing', 'Marketing & Tracking']],
  ['Website Customization', ['Store Setup']],
  ['Settings', ['Settings', 'Organization', 'Activity Log']],
];
const navLabel = {
  Products: 'All Products',
  Inventory: 'Inventory list',
  Orders: 'All Orders',
  Customers: 'All Customers',
  Settings: 'Profile',
};
const empty = {
  name: '',
  group: 'Women',
  category: 'Three Piece',
  price: 0,
  stock: 0,
  image: '',
  active: 0,
  description: '',
  video: '',
  brand: '',
  tags: '',
  sizes: '',
  color: '',
  galleryImages: [],
  sale_price: null,
  purchase_cost: null,
  sku: '',
  barcode: '',
  size_guide: '',
  fabric: '',
  meta_title: '',
  meta_description: '',
  meta_image: '',
};
export default function Admin() {
  const [email, E] = useState(''),
    [show, H] = useState(false),
    [token, T] = useState(''),
    [items, I] = useState([]),
    [form, F] = useState(empty),
    [msg, M] = useState(''),
    [logged, L] = useState(false),
    [tab, S] = useState('Dashboard'),
    [search, Q] = useState(''),
    [orders, O] = useState([]),
    [filter, B] = useState('all'),
    [term, U] = useState(''),
    [channel, setChannel] = useState('all'),
    [orderPage, setOrderPage] = useState(0),
    [orderMeta, setOrderMeta] = useState({
      total: 0,
      pageSize: 50,
      counts: {},
    }),
    [detail, D] = useState(null),
    [orderError, J] = useState(''),
    [step, Step] = useState(0),
    [busy, Busy] = useState(false),
    [expanded, Expand] = useState([]),
    [collapsed, Collapse] = useState(false),
    [profile, Profile] = useState(false),
    [identity, setIdentity] = useState(null),
    [categories, setCategories] = useState([]),
    [brands, setBrands] = useState([]),
    [global, setGlobal] = useState(null),
    [loadingProduct, setLoadingProduct] = useState(false),
    [productEditor, setProductEditor] = useState(false),
    [productSearch, setProductSearch] = useState(''),
    [productStatus, setProductStatus] = useState('all');
  const visibleProducts = items.filter(p => (!productSearch || [p.name,p.brand,p.sku,p.category].some(v => String(v || '').toLowerCase().includes(productSearch.toLowerCase()))) && (productStatus === 'all' || (productStatus === 'archived' ? !!p.archived_at : !p.archived_at && (productStatus === 'active' ? !!p.active : productStatus === 'draft' ? !p.active : Number(p.stock) === 0))));
  const steps = [
    'Basics',
    'Pricing',
    'Inventory',
    'Variants',
    'Shipping & SEO',
    'Review',
  ];
  const adminRequest = useCallback(
    async (path, method = 'GET', body, credentials) => {
      const r = await fetch(path, {
        method,
        headers: {
          ...(credentials ? { Authorization: credentials } : {}),
          'Content-Type': 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || 'Request failed');
      return data;
    },
    [],
  );
  const request = (method = 'GET', body) =>
    adminRequest('/api/admin/products', method, body);
  const orderRequest = (method = 'GET', body, id) =>
    adminRequest(
      '/api/admin/orders' + (id ? '?id=' + encodeURIComponent(id) : ''),
      method,
      body,
    );
  const canSee = (name) =>
    identity?.role === 'owner' ||
    (name === 'Settings' && Boolean(identity)) ||
    (name === 'Orders'
      ? identity?.role === 'operations'
      : ['Products', 'Add Product'].includes(name)
        ? identity?.role === 'catalog'
        : modules[name]?.roles.includes(identity?.role));
  const querySequence = useRef(0);
  const orderFilters = new URLSearchParams({
    status: filter,
    channel,
    q: term,
  });
  const orderQuery = new URLSearchParams({
    ...Object.fromEntries(orderFilters),
    page: orderPage,
  }).toString();
  const collections = Object.assign(Object.create(null), catalog);
  for (const row of categories)
    collections[row.collection] = [
      ...new Set([...(collections[row.collection] || []), row.name]),
    ];
  async function globalSearch(event) {
    event.preventDefault();
    M('');
    try {
      const q = new FormData(event.currentTarget).get('q');
      setGlobal(
        await adminRequest('/api/admin/search?q=' + encodeURIComponent(q)),
      );
    } catch (error) {
      setGlobal(null);
      M(error.message);
    }
  }
  async function editProduct(id) {
    if (loadingProduct) return;
    setGlobal(null);
    S('Products');
    setLoadingProduct(true);
    M('');
    try {
      const product = await adminRequest('/api/admin/products?id=' + id);
      if (product.archived_at) {
        M('Restore this product to edit it');
        return;
      }
      F({
        ...product,
        originalStock: product.stock,
        originalImage: product.image,
      });
      Step(0);
      setProductEditor(true);
      window.scrollTo(0, 0);
    } catch (error) {
      M(error.message);
    } finally {
      setLoadingProduct(false);
    }
  }
  async function refreshProducts() {
    I(await request());
  }
  async function loadTaxonomy() {
    const [categoryData, brandData] = await Promise.all([
      adminRequest('/api/admin/operations/categories'),
      adminRequest('/api/admin/operations/brands'),
    ]);
    setCategories(categoryData.rows);
    setBrands(brandData.rows);
  }
  const refreshOrders = useCallback(async () => {
    const current = ++querySequence.current;
    try {
      J('');
      const data = await adminRequest('/api/admin/orders?' + orderQuery);
      if (current !== querySequence.current) return;
      O(data.rows);
      setOrderMeta(data);
    } catch (error) {
      if (current === querySequence.current) J(error.message);
    }
  }, [orderQuery, adminRequest]);
  useEffect(() => {
    if (!logged || tab !== 'Orders') return;
    const timer = setTimeout(refreshOrders, 100);
    return () => clearTimeout(timer);
  }, [tab, logged, refreshOrders]);
  async function openOrder(id) {
    try {
      D(await orderRequest('GET', null, id));
    } catch (e) {
      J(e.message);
    }
  }
  async function changeStatus(id, status) {
    try {
      await orderRequest('PATCH', { id, status });
      await refreshOrders();
      await openOrder(id);
    } catch (e) {
      J(e.message);
    }
  }
  async function collectPayment(id) {
    try {
      await orderRequest('PATCH', { id, action: 'collect' });
      await openOrder(id);
    } catch (error) {
      J(error.message);
    }
  }
  const states = [
    'all',
    'pending',
    'confirmed',
    'processing',
    'courier',
    'on_the_way',
    'delivered',
    'canceled',
    'refunded',
  ];
  const label = (s) =>
    s.replaceAll('_', ' ').replace(/^./, (x) => x.toUpperCase());
  async function start(account) {
    setIdentity(account);
    L(true);
    M('');
    await refreshProducts();
    if (['owner', 'catalog'].includes(account.role)) await loadTaxonomy();
    if (['owner', 'operations'].includes(account.role)) await refreshOrders();
  }
  async function load() {
    try {
      const account = await adminRequest(
        '/api/admin/session',
        'POST',
        null,
        'Basic ' + btoa(email.trim().toLowerCase() + ':' + token),
      );
      T('');
      await start(account);
    } catch (error) {
      M(error.message);
    }
  }
  useEffect(() => {
    let active = true;
    adminRequest('/api/admin/session')
      .then((account) => {
        if (active) return start(account);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [adminRequest]);
  async function signOut() {
    try {
      await adminRequest('/api/admin/session', 'DELETE');
      T('');
      E('');
      H(false);
      L(false);
      I([]);
      O([]);
      D(null);
      F(empty);
      S('Dashboard');
      Profile(false);
      setIdentity(null);
      setGlobal(null);
      querySequence.current++;
      setOrderPage(0);
      B('all');
      U('');
      setChannel('all');
    } catch (error) {
      M(error.message);
    }
  }
  async function compressImage(file, gallery = false) {
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 10000000
    )
      throw Error('Choose a JPG, PNG or WebP under 10 MB');
    const bitmap = await createImageBitmap(file);
    const shortest = Math.min(bitmap.width, bitmap.height);
    const longest = Math.max(bitmap.width, bitmap.height);
    if (shortest < minimumProductSide || longest / shortest > 4) {
      bitmap.close();
      throw Error(
        'Choose a product photo at least 500 × 500 pixels with a portrait, square or landscape crop',
      );
    }
    const scale = Math.min(
      1,
      Math.max(minimumProductSide / shortest, (gallery ? 900 : 1200) / longest),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas
      .getContext('2d')
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const data = canvas.toDataURL('image/webp', gallery ? 0.64 : 0.75);
    if (data.length > (gallery ? 200000 : 900000))
      throw Error('Image too large after compression');
    return data;
  }
  async function uploadImage(file) {
    if (!file) return;
    try {
      const image = await compressImage(file);
      F((old) => ({ ...old, image }));
      M('Image selected. Save product to publish it.');
    } catch (error) {
      M(error.message);
    }
  }
  async function uploadGallery(files) {
    if (!files?.length) return;
    Busy(true);
    try {
      const existing = form.galleryImages || [];
      if (existing.length + files.length > 6)
        throw Error('Choose up to six gallery images');
      const gallery = [];
      for (const file of files) gallery.push(await compressImage(file, true));
      F((old) => ({
        ...old,
        galleryImages: [...(old.galleryImages || []), ...gallery],
      }));
      M('Gallery images added. Save product to publish them.');
    } catch (error) {
      M(error.message);
    } finally {
      Busy(false);
    }
  }
  async function save(e, active = form.active) {
    e.preventDefault();
    if (busy || loadingProduct) return;
    if (!form.name.trim()) {
      Step(0);
      M('Enter a product name');
      return;
    }
    Busy(true);
    try {
      if (
        form.image?.startsWith('https://') &&
        form.image !== form.originalImage
      ) {
        const image = new Image();
        image.src = form.image;
        try {
          await image.decode();
        } catch {
          throw Error('The product image URL could not be loaded');
        }
        if (
          Math.min(image.naturalWidth, image.naturalHeight) < minimumProductSide
        )
          throw Error('Use an image URL at least 500 × 500 pixels');
      }
      await request('POST', { ...form, active });
      F(empty);
      Step(0);
      await refreshProducts();
      setProductEditor(false);
      M('Product saved successfully');
    } catch (e) {
      M(e.message);
    } finally {
      Busy(false);
    }
  }
  return (
    <main
      style={{
        maxWidth: logged ? 'none' : 1100,
        margin: 'auto',
        padding: logged ? 0 : 24,
      }}
    >
      <p
        role="status"
        style={{ margin: msg && msg !== 'Catalog loaded' ? '8px 0' : 0 }}
      >
        {msg === 'Catalog loaded' ? '' : msg}
      </p>
      {!logged ? (
        <section className="sl-login">
          <aside className="sl-brand">
            <div className="sl-mark">SL</div>
            <div className="sl-wordmark">SANJI LIBAS</div>
            <h2>
              Manage your store.
              <br />
              <em>Beautifully.</em>
            </h2>
            <p>Your fashion business, all in one place.</p>
            <small>CATALOG MANAGEMENT · ADMIN PORTAL</small>
          </aside>
          <div className="sl-panel">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                load();
              }}
            >
              <span className="sl-kicker">SANJI LIBAS / ADMIN</span>
              <h2>Welcome back</h2>
              <p>Sign in to manage your store.</p>
              <label htmlFor="admin-email">Email address</label>
              <input
                id="admin-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => E(e.target.value)}
                placeholder="Enter your email"
              />
              <label htmlFor="admin-key">Password</label>
              <input
                id="admin-key"
                type={show ? 'text' : 'password'}
                autoComplete="current-password"
                required
                minLength={6}
                value={token}
                onChange={(e) => T(e.target.value)}
                placeholder="Enter your password"
              />
              <label>
                <input
                  style={{ width: 'auto' }}
                  type="checkbox"
                  checked={show}
                  onChange={(e) => H(e.target.checked)}
                />{' '}
                Show password
              </label>
              <button type="submit">Sign in</button>
              <p className="sl-note">
                Restricted to authorized administrators.
              </p>
            </form>
          </div>
          <style jsx>{`
            .sl-login {
              display: grid;
              grid-template-columns: 1.1fr 1fr;
              min-height: 80vh;
              border: 1px solid #e9e2dc;
              border-radius: 20px;
              overflow: hidden;
              background: #fff;
              color: #242322;
            }
            .sl-brand {
              padding: clamp(32px, 6vw, 90px);
              display: flex;
              flex-direction: column;
              justify-content: center;
              background:
                radial-gradient(ellipse at top right, #f4d9c8, transparent 65%),
                linear-gradient(145deg, #f9f3ed, #e8d9cf);
              color: #3e302b;
            }
            .sl-mark {
              width: 64px;
              height: 64px;
              border: 1px solid #77584b;
              border-radius: 50%;
              display: grid;
              place-items: center;
              font:
                28px Georgia,
                serif;
            }
            .sl-wordmark {
              letter-spacing: 0.24em;
              font-size: 13px;
              margin: 20px 0 36px;
            }
            .sl-brand h2 {
              font:
                clamp(36px, 5vw, 62px)/1.12 Georgia,
                serif;
              margin: 0;
            }
            .sl-brand em {
              color: #08747a;
              font-weight: normal;
            }
            .sl-brand p {
              line-height: 1.6;
              margin: 24px 0;
            }
            .sl-brand small {
              letter-spacing: 0.12em;
              font-size: 10px;
            }
            .sl-panel {
              display: flex;
              align-items: center;
              justify-content: center;
              padding: clamp(24px, 5vw, 64px);
            }
            .sl-panel form {
              width: 100%;
              max-width: 420px;
              display: flex;
              flex-direction: column;
              gap: 16px;
            }
            .sl-kicker {
              font-size: 11px;
              letter-spacing: 0.16em;
              color: #08747a;
            }
            .sl-panel h2 {
              font-size: 36px;
              margin: 0;
              line-height: 1.15;
            }
            .sl-panel p {
              color: #716966;
              margin: 0 0 16px;
              line-height: 1.5;
            }
            .sl-panel label {
              font-size: 14px;
              font-weight: 600;
            }
            .sl-panel input {
              box-sizing: border-box;
              width: 100%;
              padding: 16px;
              border: 1px solid #ded5cf;
              border-radius: 8px;
              background: #faf8f6;
              color: #242322;
              font-size: 16px;
            }
            .sl-panel button {
              background: #08747a;
              color: white;
              border: 0;
              border-radius: 8px;
              padding: 16px;
              font-weight: 600;
              cursor: pointer;
            }
            .sl-panel button:hover {
              background: #064b50;
            }
            .sl-panel .sl-note {
              font-size: 12px;
              text-align: center;
              margin: 0;
            }
            @media (max-width: 720px) {
              .sl-login {
                grid-template-columns: 1fr;
                min-height: auto;
              }
              .sl-brand {
                padding: 32px;
              }
              .sl-wordmark {
                margin: 12px 0 20px;
              }
              .sl-panel {
                padding: 32px 24px;
              }
            }
          `}</style>
        </section>
      ) : (
        <section className={'sl-shell ' + (collapsed ? 'compact' : '')}>
          <div className="sl-side" id="admin-sidebar">
            <div className="storebrand">
              <span>SL</span>
              <div>
                <b>Sanji Libas</b>
                <small>Store administration</small>
              </div>
            </div>
            <input
              aria-label="Search menu"
              placeholder="Search menu..."
              value={search}
              onChange={(e) => Q(e.target.value)}
            />
            <button
              className={tab === 'Dashboard' ? 'selected' : ''}
              onClick={() => S('Dashboard')}
            >
              Dashboard
            </button>
            {navigation
              .filter(([, names]) => names.some(canSee))
              .map(([group, names]) => (
                <div key={group}>
                  <button
                    className="navgroup"
                    aria-expanded={expanded.includes(group)}
                    onClick={() =>
                      Expand((old) =>
                        old.includes(group)
                          ? old.filter((x) => x !== group)
                          : [...old, group],
                      )
                    }
                  >
                    {group}
                    <span>{expanded.includes(group) ? '⌃' : '⌄'}</span>
                  </button>
                  {(expanded.includes(group) || search) &&
                    names
                      .filter(canSee)
                      .filter((n) =>
                        (navLabel[n] || n)
                          .toLowerCase()
                          .includes(search.toLowerCase()),
                      )
                      .map((n) => (
                        <button
                          key={n}
                          className={
                            'navchild ' +
                            (tab === n && !(n === 'Products' && productEditor)
                              ? 'selected'
                              : '')
                          }
                          onClick={() => {
                            S(n === 'Add Product' ? 'Products' : n);
                            D(null);
                            if (n === 'Add Product') {
                              F(empty);
                              Step(0);
                              M('');
                              setProductEditor(true);
                              loadTaxonomy().catch((e) => M(e.message));
                            } else if (n === 'Products') {
                              setProductEditor(false);
                              refreshProducts().catch((e) => M(e.message));
                              loadTaxonomy().catch((e) => M(e.message));
                            }
                          }}
                        >
                          {navLabel[n] || n}
                        </button>
                      ))}
                  {group === 'Orders' &&
                    tab === 'Orders' &&
                    expanded.includes(group) &&
                    states.map((s) => (
                      <button
                        key={s}
                        className={
                          'navchild orderfilter ' +
                          (filter === s ? 'selected' : '')
                        }
                        onClick={() => {
                          B(s);
                          setOrderPage(0);
                          D(null);
                        }}
                      >
                        {label(s)}{' '}
                        <span>
                          {s === 'all'
                            ? Object.values(orderMeta.counts).reduce(
                                (sum, n) => sum + n,
                                0,
                              )
                            : orderMeta.counts[s] || 0}
                        </span>
                      </button>
                    ))}
                </div>
              ))}
            <div className="owner">
              <button onClick={() => Profile(!profile)}>
                {identity?.name}　⌄
              </button>
              {profile && (
                <>
                  <p>{identity?.email}</p>
                  <button
                    onClick={() => {
                      S('Settings');
                      Profile(false);
                    }}
                  >
                    Profile
                  </button>
                  <button onClick={signOut}>Sign out</button>
                </>
              )}
            </div>
          </div>
          <div className="sl-work">
            <div className="sl-top">
              <div className="crumb">
                <button
                  aria-label="Toggle sidebar"
                  aria-expanded={!collapsed}
                  aria-controls="admin-sidebar"
                  onClick={() => Collapse(!collapsed)}
                >
                  ☰
                </button>
                <span>
                  Sanji Libas / <b>{tab}</b>
                </span>
              </div>
              {(canSee('Products') || canSee('Orders')) && (
                <form className="global-search" onSubmit={globalSearch}>
                  <input
                    name="q"
                    aria-label="Search products, orders or customers"
                    placeholder="Search store records"
                    required
                    minLength={2}
                    maxLength={100}
                  />
                  <button>Search</button>
                </form>
              )}
              <button onClick={signOut}>Sign out</button>
            </div>
            <div className="sl-content">
              {global && (
                <section className="sl-form-card admin-search-results">
                  <h3>Search results</h3>
                  <button type="button" onClick={() => setGlobal(null)}>
                    Close search
                  </button>
                  {!global.products.length &&
                    !global.orders.length &&
                    !global.customers.length && <p>No matching records.</p>}
                  {global.products.map((row) => (
                    <p key={row.id}>
                      <button onClick={() => editProduct(row.id)}>
                        {row.name} · {row.stock} in stock
                      </button>
                    </p>
                  ))}
                  {global.orders.map((row) => (
                    <p key={row.id}>
                      <button
                        onClick={() => {
                          S('Orders');
                          setGlobal(null);
                          openOrder(row.id);
                        }}
                      >
                        Order #{row.id} · {row.customer_name}
                      </button>
                    </p>
                  ))}
                  {global.customers.map((row) => (
                    <p key={row.phone}>
                      <button
                        onClick={() => {
                          S('Orders');
                          B('all');
                          U(row.phone);
                          setChannel('all');
                          setOrderPage(0);
                          D(null);
                          setGlobal(null);
                        }}
                      >
                        {row.name} · {row.orders} orders
                      </button>
                    </p>
                  ))}
                </section>
              )}
              <h2>{tab}</h2>
              {tab === 'Dashboard' ? (
                <>
                  <Dashboard request={adminRequest} />
                  {canSee('Products') && (
                    <button onClick={() => { setProductEditor(false); S('Products'); }}>
                      Manage products
                    </button>
                  )}
                </>
              ) : tab === 'Products' ? (
                <>
                  {loadingProduct ? (
                    <p role="status">Loading product…</p>
                  ) : productEditor ? (
                    <>
                      <div className="editorbar">
                        <div>
                          <small>
                            Products / {form.id ? 'Edit' : 'New product'}
                          </small>
                          <h2>{form.name || 'Untitled product'}</h2>
                        </div>
                        <div className="editoractions">
                          <button
                            type="button"
                            onClick={() => {
                              F(empty);
                              Step(0);
                              setProductEditor(false);
                            }}
                          >
                            Cancel
                          </button>
                          <button disabled={busy} onClick={(e) => save(e, 0)}>
                            Save as draft
                          </button>
                          <button disabled={busy} onClick={(e) => save(e, 1)}>
                            Publish
                          </button>
                        </div>
                      </div>
                      <div className="steps">
                        {steps.map((s, i) => (
                          <button
                            key={s}
                            className={step === i ? 'current' : ''}
                            onClick={() => Step(i)}
                          >
                            <span>{i + 1}</span>
                            {s}
                          </button>
                        ))}
                      </div>
                      <div className="editorlayout">
                        <form
                          onSubmit={(e) => save(e)}
                          className="sl-form-card editorform"
                        >
                          <h3>{steps[step]}</h3>
                          {step === 0 ? (
                            <>
                              <p>What customers see first</p>
                              <label>
                                Product name *
                                <input
                                  required
                                  maxLength={150}
                                  value={form.name}
                                  onChange={(e) =>
                                    F({ ...form, name: e.target.value })
                                  }
                                />
                              </label>
                              <div className="sl-fields">
                                <label>
                                  Category
                                  <select
                                    value={form.group}
                                    onChange={(e) =>
                                      F({
                                        ...form,
                                        group: e.target.value,
                                        category:
                                          collections[e.target.value][0],
                                      })
                                    }
                                  >
                                    {[
                                      ...new Set([
                                        ...Object.keys(collections),
                                        form.group,
                                      ]),
                                    ].map((g) => (
                                      <option key={g}>{g}</option>
                                    ))}
                                  </select>
                                </label>
                                <label>
                                  Subcategory
                                  <select
                                    value={form.category}
                                    onChange={(e) =>
                                      F({ ...form, category: e.target.value })
                                    }
                                  >
                                    {[
                                      ...new Set([
                                        ...(collections[form.group] || []),
                                        form.category,
                                      ]),
                                    ].map((g) => (
                                      <option key={g}>{g}</option>
                                    ))}
                                  </select>
                                </label>
                              </div>
                              <label>
                                Brand
                                <input
                                  list="admin-brands"
                                  value={form.brand || ''}
                                  onChange={(e) =>
                                    F({ ...form, brand: e.target.value })
                                  }
                                />
                                <datalist id="admin-brands">
                                  {brands.map((b) => (
                                    <option key={b.name} value={b.name} />
                                  ))}
                                </datalist>
                              </label>
                              <label>
                                Detailed description
                                <textarea
                                  rows={7}
                                  value={form.description || ''}
                                  onChange={(e) =>
                                    F({ ...form, description: e.target.value })
                                  }
                                />
                              </label>
                              <label>Media</label>
                              <label className="uploadbox">
                                {form.image ? (
                                  <img src={form.image} alt="Product preview" />
                                ) : (
                                  <span>＋ Add media · Browse images</span>
                                )}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(e) =>
                                    uploadImage(e.target.files?.[0])
                                  }
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => F({ ...form, image: '' })}
                              >
                                Remove image
                              </button>
                              <label>
                                Image URL (optional)
                                <input
                                  value={
                                    form.image?.startsWith('data:')
                                      ? ''
                                      : form.image || ''
                                  }
                                  onChange={(e) =>
                                    F({ ...form, image: e.target.value })
                                  }
                                />
                              </label>
                              <label>
                                Gallery images
                                <input
                                  aria-label="Gallery images"
                                  type="file"
                                  multiple
                                  accept="image/jpeg,image/png,image/webp"
                                  disabled={busy}
                                  onChange={(event) =>
                                    uploadGallery(
                                      Array.from(event.target.files || []),
                                    )
                                  }
                                />
                              </label>
                              <div className="admin-gallery">
                                {(form.galleryImages || []).map(
                                  (image, index) => (
                                    <div key={index}>
                                      <img
                                        src={image}
                                        alt={'Gallery image ' + (index + 1)}
                                      />
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                          F((old) => ({
                                            ...old,
                                            galleryImages:
                                              old.galleryImages.filter(
                                                (_, i) => i !== index,
                                              ),
                                          }))
                                        }
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  ),
                                )}
                              </div>
                              <label>
                                YouTube video URL
                                <input
                                  value={form.video || ''}
                                  onChange={(e) =>
                                    F({ ...form, video: e.target.value })
                                  }
                                />
                              </label>
                            </>
                          ) : step === 1 ? (
                            <>
                              {[
                                ['price', 'Regular price (৳)'],
                                ['sale_price', 'Sale price (৳)'],
                                ['purchase_cost', 'Purchase cost (৳)'],
                              ].map(([key, label]) => (
                                <label key={key}>
                                  {label}
                                  <input
                                    type="number"
                                    min="0"
                                    required={key === 'price'}
                                    value={form[key] ?? ''}
                                    onChange={(e) =>
                                      F({
                                        ...form,
                                        [key]:
                                          e.target.value === '' &&
                                          key !== 'price'
                                            ? null
                                            : Number(e.target.value),
                                      })
                                    }
                                  />
                                </label>
                              ))}
                              {[
                                ['sku', 'SKU'],
                                ['barcode', 'Barcode'],
                              ].map(([key, label]) => (
                                <label key={key}>
                                  {label}
                                  <input
                                    maxLength={80}
                                    value={form[key] || ''}
                                    onChange={(e) =>
                                      F({ ...form, [key]: e.target.value })
                                    }
                                  />
                                </label>
                              ))}
                            </>
                          ) : step === 2 ? (
                            <label>
                              Stock quantity
                              <input
                                type="number"
                                min="0"
                                disabled={!!form.variant_tracked}
                                value={form.stock}
                                onChange={(e) =>
                                  F({ ...form, stock: Number(e.target.value) })
                                }
                              />
                            </label>
                          ) : step === 3 ? (
                            <>
                              {[
                                ['sizes', 'Sizes'],
                                ['color', 'Colors (comma separated)'],
                                ['size_guide', 'Size guide'],
                                ['fabric', 'Fabric'],
                              ].map(([k, v]) => (
                                <label key={k}>
                                  {v}
                                  <input
                                    value={form[k] || ''}
                                    onChange={(e) =>
                                      F({ ...form, [k]: e.target.value })
                                    }
                                  />
                                </label>
                              ))}
                            </>
                          ) : step === 4 ? (
                            <>
                              <p>
                                Delivery fees are configured separately at
                                checkout.
                              </p>
                              {[
                                ['tags', 'Search tags'],
                                ['meta_title', 'SEO title'],
                                ['meta_description', 'SEO description'],
                                ['meta_image', 'Meta image URL'],
                              ].map(([k, v]) => (
                                <label key={k}>
                                  {v}
                                  <input
                                    value={form[k] || ''}
                                    onChange={(e) =>
                                      F({ ...form, [k]: e.target.value })
                                    }
                                  />
                                </label>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  F({
                                    ...form,
                                    meta_title: form.name,
                                    meta_description: (
                                      form.description ||
                                      form.name + ' — ' + form.category
                                    ).slice(0, 160),
                                  })
                                }
                              >
                                Suggest SEO metadata
                              </button>
                            </>
                          ) : (
                            <>
                              <h3>{form.name || 'Untitled'}</h3>
                              <p>
                                {form.group} / {form.category} · ৳{form.price} ·{' '}
                                {form.stock} in stock
                              </p>
                              <p>{form.description}</p>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={(e) => save(e, 1)}
                              >
                                Publish product
                              </button>
                            </>
                          )}
                          <div className="editoractions">
                            <button
                              type="button"
                              disabled={step === 0}
                              onClick={() => Step(step - 1)}
                            >
                              Back
                            </button>
                            {step < 5 && (
                              <button
                                type="button"
                                onClick={() => Step(step + 1)}
                              >
                                Continue to {steps[step + 1]} →
                              </button>
                            )}
                          </div>
                        </form>
                        <aside className="previewpanel">
                          <div className="sl-form-card">
                            <h3>Status</h3>
                            <p>{form.active ? 'Active' : 'Draft'}</p>
                            <small>
                              Publish to make visible on your website.
                            </small>
                          </div>
                          <div className="sl-form-card">
                            <div className="previewimage">
                              {form.image ? (
                                <img src={form.image} alt="Cover preview" />
                              ) : (
                                'Your cover photo shows here'
                              )}
                            </div>
                            <small>STOREFRONT PREVIEW</small>
                            <b>{form.name || 'Product name'}</b>
                            <span>৳{form.price}</span>
                          </div>
                        </aside>
                      </div>
                    </>
                  ) : (
                  <div className="sl-form-card" style={{ overflowX: 'auto' }}>
                    <div className="editorbar"><h3>All Products</h3><button type="button" onClick={() => { F(empty); Step(0); M(''); setProductEditor(true); }}>+ Add Product</button></div>
                    <div className="sl-tools"><input aria-label="Search products" placeholder="Search products..." value={productSearch} onChange={e => setProductSearch(e.target.value)} /><select aria-label="Product status" value={productStatus} onChange={e => setProductStatus(e.target.value)}>{['all','active','draft','out of stock','archived'].map(v => <option key={v} value={v}>{v}</option>)}</select></div>
                    <table
                      style={{
                        width: '100%',
                        marginTop: 24,
                        textAlign: 'left',
                      }}
                    >
                      <thead>
                        <tr>
                          {['Name', 'Price', 'Stock', 'Status', 'Action'].map(
                            (x) => (
                              <th key={x}>{x}</th>
                            ),
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {!visibleProducts.length && <tr><td colSpan={5}>No matching products. Add a product to get started.</td></tr>}
                        {visibleProducts.map((p) => (
                          <tr key={p.id}>
                            <td><div style={{display:'flex',alignItems:'center',gap:10}}>{p.image && <img src={p.image} alt="" style={{width:48,height:48,objectFit:'cover',borderRadius:6}}/>}{p.name}</div></td>
                            <td>{p.price}</td>
                            <td>{p.stock}</td>
                            <td>
                              {p.archived_at
                                ? 'Archived'
                                : p.active
                                  ? 'Published'
                                  : 'Draft'}
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await request('POST', {
                                      id: p.id,
                                      action: p.archived_at
                                        ? 'restore'
                                        : 'archive',
                                    });
                                    await refreshProducts();
                                  } catch (error) {
                                    M(error.message);
                                  }
                                }}
                              >
                                {p.archived_at ? 'Restore draft' : 'Archive'}
                              </button>
                              <button
                                type="button"
                                disabled={!!p.archived_at || loadingProduct}
                                onClick={() => editProduct(p.id)}
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  )}
                </>
              ) : tab === 'Orders' ? (
                <div className="sl-orders">
                  {orderError && <p role="alert">{orderError}</p>}
                  {detail ? (
                    <>
                      <button onClick={() => D(null)}>Back to orders</button>
                      <h2>Order #{detail.order.id}</h2>
                      <button type="button" onClick={() => window.print()}>
                        Print invoice
                      </button>
                      <section className="admin-invoice">
                        <h1>Sanji Libas · Invoice</h1>
                        <p>
                          Order #{detail.order.id} ·{' '}
                          {dateInDhaka(detail.order.created_at)}
                        </p>
                        <p>
                          {detail.order.customer_name} · {detail.order.phone}
                        </p>
                        <p>{detail.order.address}</p>
                        <table>
                          <thead>
                            <tr>
                              <th>Item</th>
                              <th>Size / Color</th>
                              <th>Qty</th>
                              <th>Unit price</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.items.map((item, index) => (
                              <tr key={index}>
                                <td>{item.name}</td>
                                <td>
                                  {[item.size, item.color]
                                    .filter(Boolean)
                                    .join(' / ')}
                                </td>
                                <td>{item.quantity}</td>
                                <td>৳{item.unit_price}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <p>
                          Delivery ৳{detail.order.shipping ?? 0} · Discount ৳
                          {detail.order.discount ?? 0}
                        </p>
                        <h2>Total ৳{detail.order.total}</h2>
                      </section>
                      <div className="sl-ordergrid">
                        <div>
                          <h3>Customer information</h3>
                          <p>{detail.order.customer_name}</p>
                          <p>{detail.order.phone}</p>
                          <p>{detail.order.address}</p>
                          <h3>Items</h3>
                          <table>
                            <thead>
                              <tr>
                                <th>Product</th>
                                <th>Size</th>
                                <th>Qty</th>
                                <th>Unit price</th>
                              </tr>
                            </thead>
                            <tbody>
                              {detail.items.map((i, k) => (
                                <tr key={k}>
                                  <td>
                                    {i.name || 'Product #' + i.product_id}
                                  </td>
                                  <td>
                                    {[i.size, i.color]
                                      .filter(Boolean)
                                      .join(' / ')}
                                  </td>
                                  <td>{i.quantity}</td>
                                  <td>৳{i.unit_price}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <h3>Total: ৳{detail.order.total}</h3>
                          {!!detail.order.item_refunds && (
                            <p>
                              Item refunds recorded · ৳
                              {detail.order.item_refunds}
                            </p>
                          )}
                        </div>
                        <div>
                          <h3>Order status</h3>
                          <select
                            value={detail.order.status}
                            onChange={(e) =>
                              changeStatus(detail.order.id, e.target.value)
                            }
                          >
                            {[detail.order.status, ...detail.transitions].map(
                              (s) => (
                                <option key={s} value={s}>
                                  {s === 'refunded'
                                    ? 'Record refund'
                                    : label(s)}
                                </option>
                              ),
                            )}
                          </select>
                          <h3>Courier & payment</h3>
                          {detail.order.delivery_zone && (
                            <p>
                              {detail.order.delivery_zone === 'inside_dhaka'
                                ? 'Inside Dhaka'
                                : 'Outside Dhaka'}{' '}
                              · ৳{detail.order.shipping}
                            </p>
                          )}
                          <p>
                            {detail.shipment
                              ? detail.shipment.provider +
                                ' · ' +
                                detail.shipment.tracking +
                                ' · ' +
                                detail.shipment.status
                              : 'No shipment recorded'}
                          </p>
                          <p>
                            {detail.order.payment_method || 'COD'} ·{' '}
                            {detail.order.payment_status || 'Legacy order'}
                          </p>
                          {detail.order.status === 'delivered' &&
                            detail.order.payment_status === 'unpaid' && (
                              <button
                                onClick={() => collectPayment(detail.order.id)}
                              >
                                Record COD collected
                              </button>
                            )}
                          {detail.measurements.map((row) => (
                            <p key={row.line}>
                              Item {row.line + 1} ·{' '}
                              {Object.entries(JSON.parse(row.measurements))
                                .map(
                                  ([name, value]) => name + ' ' + value + ' in',
                                )
                                .join(', ')}
                            </p>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="sl-tools">
                        <h3>{label(filter)} orders</h3>
                        <input
                          placeholder="Search order ID, name or phone"
                          value={term}
                          onChange={(e) => {
                            U(e.target.value);
                            setOrderPage(0);
                          }}
                          maxLength={100}
                          aria-label="Search orders"
                        />
                        <button onClick={refreshOrders}>Refresh</button>
                        <select
                          aria-label="Order status filter"
                          value={filter}
                          onChange={(event) => {
                            B(event.target.value);
                            setOrderPage(0);
                          }}
                        >
                          {states.map((value) => (
                            <option key={value} value={value}>
                              {label(value)}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Sales channel"
                          value={channel}
                          onChange={(event) => {
                            setChannel(event.target.value);
                            setOrderPage(0);
                          }}
                        >
                          <option value="all">All channels</option>
                          <option value="web">Website</option>
                          <option value="manual">Manual COD</option>
                          <option value="pos">Point of Sale</option>
                        </select>
                        {!!orderMeta.total && (
                          <a
                            className="admin-export"
                            href={
                              '/api/admin/orders?' +
                              orderFilters +
                              '&download=csv'
                            }
                          >
                            Export CSV
                          </a>
                        )}
                      </div>
                      <div style={{ overflowX: 'auto' }}>
                        <table>
                          <thead>
                            <tr>
                              {[
                                'Order ID',
                                'Date',
                                'Customer',
                                'Channel',
                                'Phone',
                                'Total',
                                'Status',
                                'Action',
                              ].map((x) => (
                                <th key={x}>{x}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {orders.map((o) => (
                              <tr key={o.id}>
                                <td>#{o.id}</td>
                                <td>{dateInDhaka(o.created_at)}</td>
                                <td>{o.customer_name}</td>
                                <td>{o.channel}</td>
                                <td>{o.phone}</td>
                                <td>৳{o.total}</td>
                                <td>{label(String(o.status || 'pending'))}</td>
                                <td>
                                  <button onClick={() => openOrder(o.id)}>
                                    View
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!orders.length && <p>No orders match this view.</p>}
                        {orderMeta.total > orderMeta.pageSize && (
                          <div className="admin-pagination">
                            <button
                              disabled={!orderPage}
                              onClick={() => setOrderPage((page) => page - 1)}
                            >
                              Previous page
                            </button>
                            <span>
                              Page {orderPage + 1} of{' '}
                              {Math.ceil(orderMeta.total / orderMeta.pageSize)}
                            </span>
                            <button
                              disabled={
                                (orderPage + 1) * orderMeta.pageSize >=
                                orderMeta.total
                              }
                              onClick={() => setOrderPage((page) => page + 1)}
                            >
                              Next page
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : tab === 'Settings' ? (
                <div className="sl-form-card">
                  <h3>{identity?.name}</h3>
                  <p>{identity?.email}</p>
                  <p>Role: {identity?.role}</p>
                  {identity?.role === 'owner' && (
                    <button onClick={() => S('Store Setup')}>
                      Store settings
                    </button>
                  )}
                </div>
              ) : tab === 'Marketing & Tracking' &&
                identity?.role === 'owner' ? (
                <TrackingSettings request={adminRequest} />
              ) : canSee(tab) && modules[tab] ? (
                <>
                  <Operations
                    key={tab}
                    tab={tab}
                    products={items}
                    request={adminRequest}
                    refreshProducts={refreshProducts}
                  />
                  {tab === 'Inventory' && (
                    <div className="sl-form-card module-table">
                      <h3>Current stock</h3>
                      <table>
                        <thead>
                          <tr>
                            <th>Product</th>
                            <th>Stock</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((p) => (
                            <tr key={p.id}>
                              <td>{p.name}</td>
                              <td>{p.stock}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}
            </div>
            <div className="sl-footer">Sanji Libas · Administration</div>
          </div>
          <style jsx>{`
            .storebrand {
              display: flex;
              align-items: center;
              gap: 10px;
              border: 1px solid #eee;
              border-radius: 9px;
              padding: 10px;
              margin-bottom: 16px;
            }
            .storebrand > span {
              background: #222;
              color: #ff561c;
              border-radius: 50%;
              padding: 10px;
              font-weight: bold;
            }
            .storebrand small {
              margin: 4px 0 !important;
              letter-spacing: 0 !important;
            }
            .sl-side .navgroup {
              display: flex;
              justify-content: space-between;
              font-weight: 600;
            }
            .sl-side .navchild {
              padding: 8px 12px 8px 28px;
              font-size: 13px;
            }
            .sl-side .orderfilter {
              padding-left: 40px;
              display: flex;
              justify-content: space-between;
            }
            .owner {
              border-top: 1px solid #eee;
              margin-top: 20px;
              padding-top: 10px;
              overflow-wrap: anywhere;
            }
            .owner p {
              font-size: 12px;
            }
            .crumb {
              display: flex;
              align-items: center;
              gap: 14px;
            }
            .sl-shell.compact {
              grid-template-columns: 0 minmax(0, 1fr);
            }
            .compact .sl-side {
              visibility: hidden;
              padding: 0;
            }
            .sl-side button {
              font-family: Arial, sans-serif;
              font-size: 14px;
            }
            .sl-side input {
              border: 1px solid #eee !important;
            }
            .editorbar,
            .editoractions {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 10px;
              flex-wrap: wrap;
            }
            .editorbar h2 {
              margin: 6px 0;
            }
            .editoractions button:not(:last-child) {
              background: white;
              color: #333;
              border: 1px solid #ddd;
            }
            .steps {
              min-width: 0;
              max-width: 100%;
              box-sizing: border-box;
              display: flex;
              gap: 6px;
              overflow: auto;
              background: white;
              border: 1px solid #e5e7eb;
              border-radius: 10px;
              padding: 10px;
              margin: 18px 0;
            }
            .steps button {
              flex: 1;
              white-space: nowrap;
              background: white;
              color: #737780;
              font-size: 13px;
            }
            .steps button.current {
              color: #e64b12;
              background: #fff0e9;
            }
            .steps span {
              margin-right: 8px;
            }
            .editorlayout {
              display: grid;
              grid-template-columns: minmax(0, 1fr) minmax(0, 250px);
              gap: 18px;
            }
            .editorform {
              min-width: 0;
              width: 100%;
              box-sizing: border-box;
              align-content: start;
            }
            .editorform textarea {
              width: 100%;
              box-sizing: border-box;
              border: 1px solid #ddd;
              border-radius: 7px;
              padding: 12px;
              font: inherit;
            }
            .previewpanel {
              position: static !important;
              inset: auto !important;
              width: auto !important;
              min-width: 0;
              max-width: 100%;
              display: grid;
              align-content: start;
              gap: 16px;
            }
            .previewimage,
            .uploadbox {
              min-height: 150px;
              background: #fafafa;
              border: 1px dashed #d5d5d5;
              border-radius: 8px;
              display: grid;
              place-items: center;
              padding: 12px;
              color: #777;
            }
            .previewimage img,
            .uploadbox img {
              max-width: 100%;
              max-height: 220px;
              object-fit: contain;
            }
            .uploadbox input {
              max-width: 100%;
            }
            .sl-content {
              font-family: Arial, sans-serif;
              font-size: 14px;
            }
            .sl-form-card {
              min-width: 0;
            }
            @media (max-width: 950px) {
              .editorlayout {
                grid-template-columns: 1fr;
              }
            }
            .sl-product-form {
              display: grid;
              gap: 16px;
              max-width: none;
            }
            .sl-editor-top {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 16px;
            }
            .sl-media {
              width: 130px;
              height: 130px;
              border: 1px dashed #b9c9cb;
              border-radius: 8px;
              display: grid;
              place-items: center;
              text-align: center;
              color: #647b80;
              font-size: 12px;
              overflow: hidden;
            }
            .sl-media img {
              width: 100%;
              height: 100%;
              object-fit: contain;
            }
            @media (max-width: 850px) {
              .sl-editor-top {
                grid-template-columns: 1fr;
              }
            }
            .sl-form-card {
              background: white;
              border: 1px solid #dce5e5;
              border-radius: 10px;
              padding: 22px;
              display: grid;
              gap: 16px;
            }
            .sl-form-card h3 {
              margin: 0;
              font-size: 16px;
            }
            .sl-fields {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 16px;
            }
            .sl-form-card select {
              width: 100%;
              padding: 12px;
              border: 1px solid #dce5e5;
              border-radius: 6px;
              background: white;
              color: #183b40;
            }
            @media (max-width: 700px) {
              .sl-fields {
                grid-template-columns: 1fr;
              }
            }
            .sl-orders {
              background: white;
              border: 1px solid #e5ddd7;
              border-radius: 12px;
              padding: 20px;
            }
            .sl-tools {
              display: flex;
              gap: 12px;
              align-items: center;
              flex-wrap: wrap;
              margin-bottom: 20px;
            }
            .sl-tools input {
              flex: 1;
              min-width: 160px;
            }
            .sl-ordergrid {
              display: grid;
              grid-template-columns: minmax(0, 2fr) minmax(180px, 1fr);
              gap: 24px;
            }
            .sl-ordergrid > div {
              border: 1px solid #e5ddd7;
              padding: 20px;
              border-radius: 10px;
            }
            .sl-ordergrid select {
              width: 100%;
              padding: 12px;
            }
            @media (max-width: 850px) {
              .sl-ordergrid {
                grid-template-columns: 1fr;
              }
            }
            .sl-shell {
              display: grid;
              grid-template-columns: 250px minmax(0, 1fr);
              min-height: 100vh;
              background: #f7f7fa;
              color: #302824;
              direction: ltr;
              align-items: stretch;
              width: 100%;
              box-sizing: border-box;
            }
            .sl-side {
              grid-column: 1;
              grid-row: 1;
              position: sticky;
              top: 0;
              height: 100vh;
              overflow: auto;
              box-sizing: border-box;
              background: white;
              color: #20242b;
              border-right: 1px solid #e6e7eb;
              padding: 20px 14px;
            }
            .sl-side strong {
              display: block;
              letter-spacing: 0.15em;
              margin: 8px 8px 24px;
            }
            .sl-side input {
              box-sizing: border-box;
              width: 100%;
              padding: 12px;
              background: #fff;
              color: #302824;
              border: 0;
              border-radius: 6px;
            }
            .sl-side small {
              display: block;
              font-size: 10px;
              letter-spacing: 0.09em;
              color: #727782;
              margin: 24px 8px 8px;
            }
            .sl-side button {
              display: block;
              width: 100%;
              text-align: left;
              background: transparent;
              color: #303640;
              border: 0;
              padding: 12px;
              border-radius: 6px;
              cursor: pointer;
            }
            .sl-side button.selected,
            .sl-side button:hover {
              background: #fff0e9;
              color: #e64b12;
            }
            .sl-work {
              grid-column: 2;
              grid-row: 1;
              min-width: 0;
              width: 100%;
              display: flex;
              flex-direction: column;
            }
            .sl-top {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 18px 28px;
              background: white;
              border-bottom: 1px solid #e5ddd7;
              position: sticky;
              top: 0;
              z-index: 2;
            }
            .sl-content {
              padding: 32px;
              flex: 1;
              min-width: 0;
              box-sizing: border-box;
            }
            .sl-footer {
              padding: 16px 28px;
              color: #77665d;
              font-size: 12px;
            }
            .sl-stats {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 18px;
              margin: 24px 0;
            }
            .sl-stats div {
              background: white;
              border: 1px solid #e5ddd7;
              padding: 22px;
              border-radius: 12px;
              box-shadow: 0 3px 12px #30282408;
            }
            .sl-stats h2 {
              margin: 12px 0 0;
              font-size: 30px;
            }
            .sl-work button {
              cursor: pointer;
              border: 0;
              border-radius: 7px;
              background: #ef5018;
              color: white;
              padding: 10px 16px;
            }
            .sl-work td,
            .sl-work th {
              padding: 12px;
              text-align: left;
              border-bottom: 1px solid #eee;
            }
            .sl-content input:not([type='checkbox']) {
              box-sizing: border-box;
              width: 100%;
              padding: 12px;
              border: 1px solid #ded5cf;
              border-radius: 6px;
              background: white;
            }
            .sl-content label {
              display: grid;
              gap: 6px;
            }
            .sl-content table {
              background: white;
              border-collapse: collapse;
              width: 100%;
            }
            @media (max-width: 1050px) {
              .sl-stats {
                grid-template-columns: repeat(2, minmax(0, 1fr));
              }
            }
            @media (max-width: 700px) {
              .sl-shell {
                grid-template-columns: minmax(0, 1fr);
              }
              .sl-shell.compact {
                grid-template-columns: minmax(0, 1fr);
              }
              .sl-shell.compact .sl-work {
                grid-row: 1;
              }
              .sl-side {
                position: static;
                height: auto;
                max-height: 220px;
                grid-column: 1;
                grid-row: 1;
              }
              .sl-work {
                grid-column: 1;
                grid-row: 2;
              }
              .sl-content {
                padding: 16px;
              }
              .sl-top {
                padding: 12px 16px;
              }
              .sl-stats {
                gap: 10px;
              }
              .sl-stats div {
                padding: 14px;
              }
            }
          `}</style>
        </section>
      )}
    </main>
  );
}
