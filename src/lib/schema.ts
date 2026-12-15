import { sql } from "drizzle-orm";
import { bigserial, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const raffles = pgTable("raffles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const entries = pgTable(
  "entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    raffleId: uuid("raffle_id")
      .notNull()
      .references(() => raffles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Keeps names in the order they were imported.
    seq: bigserial("seq", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("entries_raffle_idx").on(t.raffleId, t.seq),
    // Each name only once per raffle, ignoring capitals.
    uniqueIndex("entries_raffle_name_unique").on(t.raffleId, sql`lower(${t.name})`),
  ],
);

export const winners = pgTable(
  "winners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    raffleId: uuid("raffle_id")
      .notNull()
      .references(() => raffles.id, { onDelete: "cascade" }),
    entryId: uuid("entry_id")
      .notNull()
      .references(() => entries.id, { onDelete: "cascade" }),
    // Copy of the name at draw time, so the record survives edits to the list.
    name: text("name").notNull(),
    drawnAt: timestamp("drawn_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("winners_raffle_idx").on(t.raffleId),
    // An entry can only ever win once, even if two draws race.
    uniqueIndex("winners_entry_unique").on(t.entryId),
  ],
);
