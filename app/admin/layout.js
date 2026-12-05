import Document from '../store-document';

export const metadata = {
  title: 'Store administration',
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }) {
  return <Document>{children}</Document>;
}
