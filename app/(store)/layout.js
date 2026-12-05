import { cookies } from 'next/headers';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import Document from '../store-document';
import { metadata } from '../store-document';
import { readTracking } from '../../lib/tracking-settings';
import MeasurementConsent from '../measurement-consent';
import TrackingRuntime from '../tracking-runtime';

export { metadata };

export default async function StoreLayout({ children }) {
  const consent = (await cookies()).get('sl-measurement')?.value === 'allow';
  const tracking = await getCloudflareContext({ async: true })
    .then(({ env }) => readTracking(env.DB))
    .catch(() => null);
  const id = tracking?.enabled ? tracking.id : '';
  return (
    <Document>
      {consent && id && (
        <noscript>
          <iframe
            title="Google Tag Manager"
            src={'https://www.googletagmanager.com/ns.html?id=' + id}
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
          />
        </noscript>
      )}
      <TrackingRuntime id={id} />
      {children}
      {id && (
        <div className="store-measurement-controls">
          <MeasurementConsent />
        </div>
      )}
    </Document>
  );
}
