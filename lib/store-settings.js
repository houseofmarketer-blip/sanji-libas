export const storeFields = {
  store_name: 'Store name',
  logo_url: 'Logo URL',
  favicon_url: 'Favicon URL',
  brand_color: 'Brand accent (#RRGGBB)',
  banner_title: 'Homepage banner title',
  banner_copy: 'Homepage banner text',
  banner_image: 'Homepage banner image URL',
  banner_image_mobile: 'Homepage banner mobile image URL',
  support_email: 'Support email',
  whatsapp_phone: 'WhatsApp phone (8801XXXXXXXXX)',
  facebook_url: 'Facebook URL',
  instagram_url: 'Instagram URL',
  delivery_fee_inside_dhaka: 'Inside Dhaka fee (BDT)',
  delivery_fee_outside_dhaka: 'Outside Dhaka fee (BDT)',
  delivery_fee: 'Fallback delivery fee (BDT)',
  low_stock_threshold: 'Low-stock threshold',
  return_policy: 'Return and refund policy',
  privacy_policy: 'Privacy policy',
  terms: 'Terms and conditions',
  about: 'About us',
  contact: 'Contact us',
  facebook_pixel: 'Meta Pixel ID',
  ga4_id: 'Google Analytics measurement ID',
  gtm_id: 'Google Tag Manager container ID',
};

export const infoPages = {
  returns: { key: 'return_policy', title: 'Return and refund policy' },
  privacy: { key: 'privacy_policy', title: 'Privacy policy' },
  terms: { key: 'terms', title: 'Terms and conditions' },
  about: { key: 'about', title: 'About us' },
  contact: { key: 'contact', title: 'Contact us' },
};

const privateKeys = new Set(['low_stock_threshold']);
export const publicKeys = Object.keys(storeFields).filter(
  (key) => !privateKeys.has(key),
);

export async function publicStore(db) {
  const [settings, campaigns] = await db.batch([
    db
      .prepare(
        'SELECT key,value FROM store_settings WHERE key IN (' +
          publicKeys.map(() => '?').join(',') +
          ')',
      )
      .bind(...publicKeys),
    db.prepare(
      'SELECT slug,title,copy,collection,image_url FROM campaigns WHERE enabled=1 ORDER BY slug LIMIT 20',
    ),
  ]);
  return {
    settings: Object.fromEntries(
      settings.results.map((row) => [row.key, row.value]),
    ),
    campaigns: campaigns.results,
  };
}

export function validStoreSetting(key, setting) {
  if (
    !Object.hasOwn(storeFields, key) ||
    typeof setting !== 'string' ||
    setting.length > 8000
  )
    return false;
  if (!setting) return key !== 'store_name';
  if (
    [
      'delivery_fee',
      'delivery_fee_inside_dhaka',
      'delivery_fee_outside_dhaka',
      'low_stock_threshold',
    ].includes(key)
  ) {
    return /^\d{1,4}$/.test(setting) && Number(setting) <= 5000;
  }
  if (key === 'support_email')
    return setting.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(setting);
  if (key === 'whatsapp_phone') return /^8801\d{9}$/.test(setting);
  if (key === 'brand_color') return /^#[a-f0-9]{6}$/i.test(setting);
  if (key === 'facebook_pixel') return /^\d{5,24}$/.test(setting);
  if (key === 'ga4_id') return /^G-[A-Z0-9]{4,16}$/.test(setting);
  if (key === 'gtm_id') return /^GTM-[A-Z0-9]{4,16}$/.test(setting);
  if (
    key.endsWith('_url') ||
    ['banner_image', 'banner_image_mobile'].includes(key)
  ) {
    try {
      const url = new URL(setting);
      return (
        setting.length <= 2048 &&
        url.protocol === 'https:' &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }
  return (
    Object.values(infoPages).some((page) => page.key === key) ||
    setting.length <= (key === 'banner_copy' ? 500 : 150)
  );
}
