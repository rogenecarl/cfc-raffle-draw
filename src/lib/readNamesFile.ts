import { cleanName, parseNames } from "./names";

export const ACCEPT = ".xlsx,.xls,.csv,.txt";

const isName = (h: string) => /^(full\s*name|complete\s*name|name|names|participant|participants|employee\s*name)$/i.test(h);
const isFirst = (h: string) => /^(first\s*name|given\s*name|firstname)$/i.test(h);
const isLast = (h: string) => /^(last\s*name|surname|family\s*name|lastname)$/i.test(h);

/**
 * Reads names from an uploaded file. Excel (.xlsx, .xls) and .csv use the
 * first sheet: a "Name"/"Full name" column if there is one, otherwise
 * "First name" + "Last name" combined, otherwise the first column.
 * Plain .txt files are read one name per line.
 */
export async function readNamesFile(file: File): Promise<string[]> {
  if (/\.txt$/i.test(file.name)) return parseNames(await file.text());

  // Loaded only when a spreadsheet is uploaded, to keep the page small.
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", dense: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils
    .sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, blankrows: false, defval: "" })
    .map((r) => r.map((c) => String(c ?? "").trim()));

  // The header is the first non-empty row.
  const headerAt = rows.findIndex((r) => r.some(Boolean));
  if (headerAt < 0) return [];
  const header = rows[headerAt];
  let body = rows.slice(headerAt + 1);

  let pick: (r: string[]) => string;
  const nameCol = header.findIndex(isName);
  const firstCol = header.findIndex(isFirst);
  const lastCol = header.findIndex(isLast);
  if (nameCol >= 0) pick = (r) => r[nameCol] ?? "";
  else if (firstCol >= 0 && lastCol >= 0) pick = (r) => `${r[firstCol] ?? ""} ${r[lastCol] ?? ""}`;
  else {
    // No recognisable header: the first row is a name too.
    body = rows.slice(headerAt);
    const col = header.findIndex(Boolean);
    pick = (r) => r[col] ?? "";
  }

  return body.map((r) => cleanName(pick(r))).filter(Boolean);
}
