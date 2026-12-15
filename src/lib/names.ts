/** Trim and collapse inner spaces, so "Maria  Santos " becomes "Maria Santos". */
export const cleanName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

/** The comparison key for duplicates: same letters, any capitalisation. */
export const nameKey = (s: string) => cleanName(s).toLowerCase();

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
    line = cleanName(line);
    if (!line) continue;
    if (out.length === 0 && /^(name|names|full name|fullname)$/i.test(line)) continue; // header row
    out.push(line);
  }
  return out;
}

/** Splits names into new ones and duplicates (repeated in the list or already taken). */
export function splitDuplicates(names: string[], existing: Iterable<string> = []) {
  const seen = new Set(Array.from(existing, nameKey));
  const fresh: string[] = [];
  let duplicates = 0;
  for (const n of names) {
    const k = nameKey(n);
    if (!k) continue;
    if (seen.has(k)) { duplicates++; continue; }
    seen.add(k);
    fresh.push(cleanName(n));
  }
  return { fresh, duplicates };
}

export const MAX_NAME = 120;
export const MAX_ENTRIES = 20000;
