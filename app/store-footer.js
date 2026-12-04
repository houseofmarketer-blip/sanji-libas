import { infoPages } from '../lib/store-settings';

export default function StoreFooter({ settings, children }) {
  return (
    <footer className="store-footer">
      <b>{settings.store_name || 'Sanji Libas'}</b>
      <p>Cash on delivery in Bangladesh</p>
      <div>
        <a href="/track">Track an order</a>
        {settings.support_email && (
          <a href={'mailto:' + settings.support_email}>Email support</a>
        )}
        {settings.whatsapp_phone && (
          <a href={'https://wa.me/' + settings.whatsapp_phone}>WhatsApp</a>
        )}
        {settings.facebook_url && <a href={settings.facebook_url}>Facebook</a>}
        {settings.instagram_url && (
          <a href={settings.instagram_url}>Instagram</a>
        )}
        {Object.entries(infoPages)
          .filter(([, page]) => settings[page.key])
          .map(([slug, page]) => (
            <a key={slug} href={'/info/' + slug}>
              {page.title}
            </a>
          ))}
      </div>
      {children}
    </footer>
  );
}
