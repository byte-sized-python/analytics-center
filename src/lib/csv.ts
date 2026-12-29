// CSV building, with no imports so tests/csv.test.mjs can run it with Node.

/**
 * A cell that starts with one of these runs as a formula in Excel and Google
 * Sheets, so text people typed gets a leading apostrophe. Plain numbers don't.
 */
function safeCell(value: string): string {
  const formula = /^[=+\-@\t\r]/.test(value) && !/^[+-]?\d+(\.\d+)?$/.test(value);
  return formula ? `'${value}` : value;
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((c) => `"${safeCell(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}

/** Browser only. The leading byte order mark makes Excel read accents and emoji correctly. */
export function downloadCsv(rows: string[][], name: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff", toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
