/** Preserve decimal amounts and prevent text cells from being evaluated by spreadsheets. */
export function csvRow(cells: readonly (string | number)[]): string {
  return cells.map(value => {
    let text = String(value);
    const decimal = /^-?\d+(?:\.\d+)?$/.test(text);
    if (typeof value === "string" && !decimal && (/^[\t\r\n]/.test(text) || /^[\s\uFEFF]*[=+@-]/.test(text))) {
      text = "'" + text;
    }
    return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  }).join(",");
}
