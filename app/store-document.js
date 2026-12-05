import './globals.css';
import './fashion.css';
export const metadata = {
  metadataBase: new URL('https://www.sanjilibas.com'),
  title: {
    default: 'Sanji Libas | Women’s Fashion & Matching Outfits in Bangladesh',
    template: '%s | Sanji Libas',
  },
  description:
    'Shop women’s clothing, mother-daughter matching outfits, kidswear and custom-size fashion at Sanji Libas in Bangladesh.',
  openGraph: { type: 'website', siteName: 'Sanji Libas', locale: 'en_BD' },
  robots: { index: true, follow: true },
};
export default function Layout({ children }) {
  return (
    <html lang="en-BD">
      <body>{children}</body>
    </html>
  );
}
