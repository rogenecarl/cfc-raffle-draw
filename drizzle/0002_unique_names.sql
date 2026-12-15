-- Tidy spacing so "Maria  Santos" and "Maria Santos" are treated as one name.
UPDATE "entries" SET "name" = btrim(regexp_replace("name", '\s+', ' ', 'g'));--> statement-breakpoint
-- Remove existing duplicates (any capitalisation). Keep the entry that already won, otherwise the first one added.
DELETE FROM "entries" e
USING (
  SELECT x."id", row_number() OVER (
    PARTITION BY x."raffle_id", lower(x."name")
    ORDER BY (w."id" IS NULL), x."seq"
  ) AS rn
  FROM "entries" x
  LEFT JOIN "winners" w ON w."entry_id" = x."id"
) d
WHERE e."id" = d."id" AND d.rn > 1;--> statement-breakpoint
CREATE UNIQUE INDEX "entries_raffle_name_unique" ON "entries" USING btree ("raffle_id",lower("name"));
