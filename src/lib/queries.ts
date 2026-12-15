import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "./db";
import { entries, raffles, winners } from "./schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (v: string) => UUID.test(v);

export async function listRaffles() {
  const [rs, ec, wc] = await Promise.all([
    db.select().from(raffles).orderBy(desc(raffles.createdAt)),
    db.select({ raffleId: entries.raffleId, n: count() }).from(entries).groupBy(entries.raffleId),
    db.select({ raffleId: winners.raffleId, n: count() }).from(winners).groupBy(winners.raffleId),
  ]);
  const e = new Map(ec.map((r) => [r.raffleId, r.n]));
  const w = new Map(wc.map((r) => [r.raffleId, r.n]));
  return rs.map((r) => ({ ...r, entries: e.get(r.id) ?? 0, winners: w.get(r.id) ?? 0 }));
}

export async function getRaffle(raffleId: string) {
  if (!isId(raffleId)) return null;
  const [r] = await db.select().from(raffles).where(eq(raffles.id, raffleId));
  return r ?? null;
}

export function getEntries(raffleId: string) {
  return db
    .select({ id: entries.id, name: entries.name })
    .from(entries)
    .where(eq(entries.raffleId, raffleId))
    .orderBy(asc(entries.seq));
}

export async function getWinners(raffleId: string) {
  const rows = await db
    .select({ id: winners.id, name: winners.name, drawnAt: winners.drawnAt })
    .from(winners)
    .where(eq(winners.raffleId, raffleId))
    .orderBy(asc(winners.drawnAt));
  return rows.map((r) => ({ ...r, drawnAt: r.drawnAt.toISOString() }));
}
