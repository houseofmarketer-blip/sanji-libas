const format = new Intl.DateTimeFormat('en-BD', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Dhaka',
});

export function dateInDhaka(timestamp) {
  if (!timestamp) return '—';
  const input = String(timestamp);
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(input)
    ? input.replace(' ', 'T') + 'Z'
    : input;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? format.format(date) : input;
}
