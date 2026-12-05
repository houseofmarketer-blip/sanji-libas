import Tracker from './tracker';

export const metadata = {
  title: 'Track your order',
  robots: { index: false, follow: true },
};

export default async function TrackingPage({ searchParams }) {
  const { order } = await searchParams;
  return (
    <main className="section tracking-page">
      <a href="/">Sanji Libas / Shop</a>
      <h1>Track your order</h1>
      <Tracker order={typeof order === 'string' ? order : ''} />
    </main>
  );
}
