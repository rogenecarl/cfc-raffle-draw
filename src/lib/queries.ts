import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "./db";
import { entries, raffles, winners } from "./schema";

let cachedId: string | null = null;

/**
 * The app runs a single raffle. It is the oldest row in `raffles`,
 * created on first use.
 */
export async function getRaffleId() {
  // Names and winners are live data: always read them per request, never at build time.
  await connection();
  if (cachedId) return cachedId;
  const [first] = await db.select({ id: raffles.id }).from(raffles).orderBy(asc(raffles.createdAt)).limit(1);
  if (first) return (cachedId = first.id);
  const [created] = await db.insert(raffles).values({ name: "CFC Raffle Draw" }).returning({ id: raffles.id });
  return (cachedId = created.id);
}

export async function getEntries() {
  const rid = await getRaffleId();
  return db
    .select({ id: entries.id, name: entries.name })
    .from(entries)
    .where(eq(entries.raffleId, rid))
    .orderBy(asc(entries.seq));
}

export async function getWinners() {
  const rid = await getRaffleId();
  const rows = await db
    .select({ id: winners.id, name: winners.name, drawnAt: winners.drawnAt })
    .from(winners)
    .where(eq(winners.raffleId, rid))
    .orderBy(asc(winners.drawnAt));
  return rows.map((r) => ({ ...r, drawnAt: r.drawnAt.toISOString() }));
}
