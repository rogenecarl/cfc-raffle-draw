/** Turn pasted text or an uploaded .txt/.csv into a clean list of names. */
export function parseNames(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    // CSV: keep the first column, strip surrounding quotes.
    if (line.includes(",") || line.startsWith('"')) {
      const m = line.match(/^"((?:[^"]|"")*)"|^([^,]*)/);
      line = (m?.[1]?.replace(/""/g, '"') ?? m?.[2] ?? "").trim();
    }
    if (!line) continue;
    if (out.length === 0 && /^(name|names|full name|fullname)$/i.test(line)) continue; // header row
    out.push(line.slice(0, MAX_NAME));
  }
  return out;
}

export const MAX_NAME = 120;
export const MAX_ENTRIES = 20000;
