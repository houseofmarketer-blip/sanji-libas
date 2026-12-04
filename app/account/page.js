import Account from './account';

export const metadata = {
  title: 'My account',
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <main className="section tracking-page">
      <a href="/">Sanji Libas / Shop</a>
      <h1>My account</h1>
      <Account />
    </main>
  );
}
