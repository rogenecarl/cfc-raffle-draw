import { isAdmin } from "@/lib/auth";
import { getWinners } from "@/lib/queries";

// Quote cells that need it, and defuse spreadsheet formulas (=, +, -, @).
const cell = (v: string) => {
  const safe = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return /[",\n\r']/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET() {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const rows = await getWinners();
  const csv = ["Rank,Name,Drawn at", ...rows.map((w, i) => `${i + 1},${cell(w.name)},${w.drawnAt}`)].join("\r\n");
  return new Response("﻿" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="cfc-raffle-winners.csv"' },
  });
}
