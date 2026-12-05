export default function ShopIcon({ name }) {
  const paths = {
    bag: (
      <>
        <path d="M4 7h16l1 14H3L4 7Z" />
        <path d="M8 9V6a4 4 0 0 1 8 0v3" />
      </>
    ),
    account: (
      <>
        <circle cx="12" cy="7" r="3.5" />
        <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
      </>
    ),
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6" />
        <path d="m15 15 5 5" />
      </>
    ),
    heart: (
      <path d="M20.2 5.8a4.4 4.4 0 0 0-6.2 0L12 7.7l-2-1.9a4.4 4.4 0 0 0-6.2 6.2l8.2 8.1 8.2-8.1a4.4 4.4 0 0 0 0-6.2Z" />
    ),
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    right: <path d="m9 5 7 7-7 7" />,
    left: <path d="m15 5-7 7 7 7" />,
    down: <path d="m6 9 6 6 6-6" />,
  };
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
