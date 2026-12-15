"use server";

import { randomInt } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, endSession, requireAdmin, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_ENTRIES, MAX_NAME } from "@/lib/names";
import { entries, raffles, winners } from "@/lib/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(v: unknown) {
  if (typeof v !== "string" || !UUID.test(v)) throw new Error("Invalid id");
  return v;
}
function refresh(raffleId: string) {
  revalidatePath("/");
  revalidatePath(`/raffles/${raffleId}`);
  revalidatePath(`/draw/${raffleId}`);
  revalidatePath(`/results/${raffleId}`);
}

/* ---------- auth ---------- */

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  const password = String(form.get("password") ?? "");
  if (!checkPassword(password)) return { error: "Wrong password." };
  await startSession();
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ---------- raffles ---------- */

export async function createRaffle(form: FormData) {
  await requireAdmin();
  const name = String(form.get("name") ?? "").trim().slice(0, 80) || "CFC Raffle Draw";
  const [r] = await db.insert(raffles).values({ name }).returning({ id: raffles.id });
  revalidatePath("/");
  redirect(`/raffles/${r.id}`);
}

export async function renameRaffle(raffleId: string, name: string) {
  await requireAdmin();
  const clean = name.trim().slice(0, 80);
  if (!clean) return;
  await db.update(raffles).set({ name: clean }).where(eq(raffles.id, id(raffleId)));
  refresh(raffleId);
}

export async function deleteRaffle(raffleId: string) {
  await requireAdmin();
  await db.delete(raffles).where(eq(raffles.id, id(raffleId)));
  revalidatePath("/");
  redirect("/");
}

/* ---------- entries ---------- */

export async function importEntries(raffleId: string, names: string[], mode: "add" | "replace") {
  await requireAdmin();
  const rid = id(raffleId);
  if (!Array.isArray(names)) throw new Error("Invalid names");
  const clean = names
    .filter((n): n is string => typeof n === "string")
    .map((n) => n.trim().slice(0, MAX_NAME))
    .filter(Boolean);
  if (!clean.length) return { added: 0 };
  if (clean.length > MAX_ENTRIES) return { error: `Up to ${MAX_ENTRIES.toLocaleString()} names per import.` };

  const rows = clean.map((name) => ({ raffleId: rid, name }));
  const steps: BatchItem<"pg">[] = [];
  if (mode === "replace") steps.push(db.delete(entries).where(eq(entries.raffleId, rid)));
  for (let i = 0; i < rows.length; i += 1000) steps.push(db.insert(entries).values(rows.slice(i, i + 1000)));
  // One batch = one transaction: a failed import leaves the list unchanged.
  await db.batch(steps as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  refresh(rid);
  return { added: clean.length };
}

export async function removeEntry(raffleId: string, entryId: string) {
  await requireAdmin();
  await db.delete(entries).where(and(eq(entries.id, id(entryId)), eq(entries.raffleId, id(raffleId))));
  refresh(raffleId);
}

export async function removeDuplicates(raffleId: string) {
  await requireAdmin();
  const rid = id(raffleId);
  const [all, won] = await Promise.all([
    db.select({ id: entries.id, name: entries.name }).from(entries).where(eq(entries.raffleId, rid)).orderBy(entries.seq),
    db.select({ entryId: winners.entryId }).from(winners).where(eq(winners.raffleId, rid)),
  ]);
  const keepWinners = new Set(won.map((w) => w.entryId));
  // Keep a winning entry over a non-winning duplicate of the same name.
  const keep = new Map<string, string>();
  for (const e of all) {
    const k = e.name.toLowerCase();
    if (!keep.has(k) || keepWinners.has(e.id)) keep.set(k, e.id);
  }
  const keepIds = new Set(keep.values());
  const drop = all.filter((e) => !keepIds.has(e.id)).map((e) => e.id);
  for (let i = 0; i < drop.length; i += 1000) {
    await db.delete(entries).where(inArray(entries.id, drop.slice(i, i + 1000)));
  }
  refresh(rid);
  return { removed: drop.length };
}

export async function clearEntries(raffleId: string) {
  await requireAdmin();
  await db.delete(entries).where(eq(entries.raffleId, id(raffleId)));
  refresh(raffleId);
}

/* ---------- drawing ---------- */

export type DrawResult =
  | { ok: true; winner: { id: string; name: string } }
  | { ok: false; error: string };

/**
 * Picks a winner on the server with a cryptographic RNG and saves it before
 * the animation even starts, so a page refresh can't change the result.
 * A person (same name, any capitalisation) can only win once.
 */
export async function drawWinner(raffleId: string): Promise<DrawResult> {
  await requireAdmin();
  const rid = id(raffleId);

  for (let attempt = 0; attempt < 5; attempt++) {
    const [all, won] = await Promise.all([
      db.select({ id: entries.id, name: entries.name }).from(entries).where(eq(entries.raffleId, rid)),
      db.select({ name: winners.name }).from(winners).where(eq(winners.raffleId, rid)),
    ]);
    if (!all.length) return { ok: false, error: "There are no names yet. Add names first." };
    const wonNames = new Set(won.map((w) => w.name.toLowerCase()));
    const pool = all.filter((e) => !wonNames.has(e.name.toLowerCase()));
    if (!pool.length) return { ok: false, error: "Everyone on the list has already won." };

    const pick = pool[randomInt(pool.length)];
    const inserted = await db
      .insert(winners)
      .values({ raffleId: rid, entryId: pick.id, name: pick.name })
      .onConflictDoNothing()
      .returning({ id: winners.id });
    if (inserted.length) {
      refresh(rid);
      return { ok: true, winner: { id: inserted[0].id, name: pick.name } };
    }
    // Another screen drew the same entry at the same moment: draw again.
  }
  return { ok: false, error: "Could not save the winner. Please try again." };
}

export async function undoWinner(raffleId: string, winnerId: string) {
  await requireAdmin();
  await db.delete(winners).where(and(eq(winners.id, id(winnerId)), eq(winners.raffleId, id(raffleId))));
  refresh(raffleId);
}

export async function resetWinners(raffleId: string) {
  await requireAdmin();
  await db.delete(winners).where(eq(winners.raffleId, id(raffleId)));
  refresh(raffleId);
}
