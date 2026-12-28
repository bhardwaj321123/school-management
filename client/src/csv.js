// Makes a link that downloads a table as a CSV file, which Excel opens.
export function csvLink(rows) {
  // Excel runs a cell that starts with = + - or @ as a formula. The ' in front makes it plain text.
  const quote = (cell) => `"${String(cell ?? '').replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`;
  const text = rows.map((row) => row.map(quote).join(',')).join('\r\n');
  // The first sign tells Excel that the letters are UTF-8, so names such as कबीर stay readable.
  return `data:text/csv;charset=utf-8,${encodeURIComponent(`\uFEFF${text}`)}`;
}
