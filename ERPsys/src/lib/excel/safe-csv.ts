/**
 * Neutralizes spreadsheet formula injection (CSV/Excel Injection)
 * by prefixing cells that begin with =, +, -, @, tab, or CR with a single quote.
 */
export function sanitizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Builds an RFC 4180 CSV string with UTF-8 BOM so Microsoft Excel opens Arabic text properly.
 */
export function buildSafeCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(sanitizeCsvCell).join(",");
  const dataLines = rows.map((row) => row.map(sanitizeCsvCell).join(","));
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}\r\n`;
}
