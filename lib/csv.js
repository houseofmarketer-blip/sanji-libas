export function exportCsv(filename, rows) {
  if (!rows.length) return;
  const columns = Object.keys(rows[0]);
  const escape = (value) => {
    const text = String(value ?? '');
    const safe =
      typeof value === 'string' && /^\s*[=+@\-\t\r]/.test(text)
        ? "'" + text
        : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const lines = [
    columns,
    ...rows.map((row) => columns.map((key) => row[key])),
  ].map((row) => row.map(escape).join(','));
  const url = URL.createObjectURL(
    new Blob(['\uFEFF', lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
