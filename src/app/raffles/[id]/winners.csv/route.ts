import { isAdmin } from "@/lib/auth";
import { getRaffle, getWinners } from "@/lib/queries";

const cell = (v: string) => (/[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${v.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : v);

export async function GET(_req: Request, ctx: RouteContext<"/raffles/[id]/winners.csv">) {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const raffle = await getRaffle(id);
  if (!raffle) return new Response("Not found", { status: 404 });
  const rows = await getWinners(id);
  const csv = ["Rank,Name,Drawn at", ...rows.map((w, i) => `${i + 1},${cell(w.name)},${w.drawnAt}`)].join("\r\n");
  const file = raffle.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "raffle";
  return new Response("﻿" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${file}-winners.csv"` },
  });
}
