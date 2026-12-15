"use server";

import { randomInt } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, endSession, requireAdmin, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { cleanName, MAX_ENTRIES, nameKey, splitDuplicates } from "@/lib/names";
import { getRaffleId } from "@/lib/queries";
import { entries, winners } from "@/lib/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(v: unknown) {
  if (typeof v !== "string" || !UUID.test(v)) throw new Error("Invalid id");
  return v;
}
function refresh() {
  revalidatePath("/");
  revalidatePath("/admin");
}

/* ---------- auth ---------- */

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  const password = String(form.get("password") ?? "");
  if (!checkPassword(password)) return { error: "Incorrect password." };
  await startSession();
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin/login");
}

/* ---------- names (admin) ---------- */

export async function importEntries(names: string[]) {
  await requireAdmin();
  const rid = await getRaffleId();
  if (!Array.isArray(names)) throw new Error("Invalid names");
  const input = names.filter((n): n is string => typeof n === "string");
  if (input.length > MAX_ENTRIES) return { error: `You can import up to ${MAX_ENTRIES.toLocaleString()} names at a time.` };

  // Skip names already on the list and names repeated in the import.
  const existing = (await db.select({ name: entries.name }).from(entries).where(eq(entries.raffleId, rid))).map((e) => e.name);
  const { fresh, duplicates } = splitDuplicates(input, existing);
  if (!fresh.length) return { added: 0, duplicates };

  const rows = fresh.map((name) => ({ raffleId: rid, name }));
  const steps: BatchItem<"pg">[] = [];
  for (let i = 0; i < rows.length; i += 1000) {
    // The unique index on (raffle, lower(name)) is the final guard against duplicates.
    steps.push(db.insert(entries).values(rows.slice(i, i + 1000)).onConflictDoNothing());
  }
  // One batch = one transaction: a failed import adds nothing.
  await db.batch(steps as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
  refresh();
  return { added: fresh.length, duplicates };
}

export async function renameEntry(entryId: string, name: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireAdmin();
  const rid = await getRaffleId();
  const eid = id(entryId);
  const clean = cleanName(typeof name === "string" ? name : "");
  if (!clean) return { ok: false, error: "Name can't be empty." };

  const all = await db.select({ id: entries.id, name: entries.name }).from(entries).where(eq(entries.raffleId, rid));
  if (!all.some((e) => e.id === eid)) return { ok: false, error: "That name no longer exists." };
  if (all.some((e) => e.id !== eid && nameKey(e.name) === nameKey(clean))) {
    return { ok: false, error: `"${clean}" is already on the list.` };
  }

  try {
    // Keep a winner's name in step with the corrected entry.
    await db.batch([
      db.update(entries).set({ name: clean }).where(and(eq(entries.id, eid), eq(entries.raffleId, rid))),
      db.update(winners).set({ name: clean }).where(and(eq(winners.entryId, eid), eq(winners.raffleId, rid))),
    ]);
  } catch {
    // The unique index caught a duplicate added at the same moment.
    return { ok: false, error: `"${clean}" is already on the list.` };
  }
  refresh();
  return { ok: true };
}

export async function removeEntry(entryId: string) {
  await requireAdmin();
  const rid = await getRaffleId();
  await db.delete(entries).where(and(eq(entries.id, id(entryId)), eq(entries.raffleId, rid)));
  refresh();
}

export async function clearEntries() {
  await requireAdmin();
  const rid = await getRaffleId();
  await db.delete(entries).where(eq(entries.raffleId, rid));
  refresh();
}

/* ---------- winners ---------- */

export type DrawResult =
  | { ok: true; winner: { id: string; name: string } }
  | { ok: false; error: string };

/**
 * Public: anyone with the draw screen can draw.
 * Picks a winner with a cryptographic RNG and saves it before the animation
 * lands, so a refresh can't change the result. A person (same name, any
 * capitalisation) can only win once.
 */
export async function drawWinner(): Promise<DrawResult> {
  const rid = await getRaffleId();

  for (let attempt = 0; attempt < 5; attempt++) {
    const [all, won] = await Promise.all([
      db.select({ id: entries.id, name: entries.name }).from(entries).where(eq(entries.raffleId, rid)),
      db.select({ name: winners.name }).from(winners).where(eq(winners.raffleId, rid)),
    ]);
    if (!all.length) return { ok: false, error: "No names yet. Add names in the admin." };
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
      refresh();
      return { ok: true, winner: { id: inserted[0].id, name: pick.name } };
    }
    // Another screen drew the same entry at the same moment: draw again.
  }
  return { ok: false, error: "Could not save the winner. Please try again." };
}

export async function undoWinner(winnerId: string) {
  await requireAdmin();
  const rid = await getRaffleId();
  await db.delete(winners).where(and(eq(winners.id, id(winnerId)), eq(winners.raffleId, rid)));
  refresh();
}

export async function resetWinners() {
  await requireAdmin();
  const rid = await getRaffleId();
  await db.delete(winners).where(eq(winners.raffleId, rid));
  refresh();
}
