import { getCloudflareContext } from '@opennextjs/cloudflare';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import StoreFooter from '../../../store-footer';
import { infoPages, publicStore } from '../../../../lib/store-settings';

export const dynamic = 'force-dynamic';
const read = cache(async (name) => {
  if (!Object.hasOwn(infoPages, name)) return null;
  const { env } = await getCloudflareContext({ async: true });
  const { settings } = await publicStore(env.DB);
  const { key, title } = infoPages[name];
  return settings[key] ? { settings, title, copy: settings[key] } : null;
});

export async function generateMetadata({ params }) {
  const { page } = await params;
  const info = await read(page);
  return info
    ? {
        title: info.title,
        description: info.copy.slice(0, 155),
        alternates: { canonical: '/info/' + page },
      }
    : {};
}

export default async function InformationPage({ params }) {
  const info = await read((await params).page);
  if (!info) notFound();
  return (
    <>
      <main className="section store-info">
        <a href="/">Sanji Libas / Shop</a>
        <h1>{info.title}</h1>
        <p className="product-description">{info.copy}</p>
      </main>
      <StoreFooter settings={info.settings} />
    </>
  );
}
