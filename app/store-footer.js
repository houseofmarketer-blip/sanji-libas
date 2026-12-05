import { infoPages } from '../lib/store-settings';

export default function StoreFooter({ settings, children }) {
  const title = settings.store_name || 'Sanji Libas';
  return (
    <footer className="store-footer fashion-footer">
      <div className="fashion-footer-grid">
        <section>
          <a className="shop-wordmark" href="/">
            {settings.store_name || (
              <>
                Sanji<span>Libas</span>
              </>
            )}
          </a>
          <p>Cash on delivery in Bangladesh</p>
        </section>
        <section aria-label="Shopping">
          <h2>Shop</h2>
          <a href="/#shop">All products</a>
          <a href="/?collection=Matching#shop">Matching outfits</a>
          <a href="/account">Account</a>
        </section>
        <section aria-label="Customer care">
          <h2>Customer care</h2>
          <a href="/track">Track an order</a>
          {settings.support_email && (
            <a href={'mailto:' + settings.support_email}>Email support</a>
          )}
          {settings.whatsapp_phone && (
            <a href={'https://wa.me/' + settings.whatsapp_phone}>WhatsApp</a>
          )}
          {Object.entries(infoPages)
            .filter(([, page]) => settings[page.key])
            .map(([slug, page]) => (
              <a key={slug} href={'/info/' + slug}>
                {page.title}
              </a>
            ))}
          {settings.facebook_url && (
            <a href={settings.facebook_url}>Facebook</a>
          )}
          {settings.instagram_url && (
            <a href={settings.instagram_url}>Instagram</a>
          )}
        </section>
      </div>
      <div className="fashion-footer-bottom">
        <small>© {title}</small>
        {children}
      </div>
    </footer>
  );
}
