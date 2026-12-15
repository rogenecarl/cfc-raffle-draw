DROP INDEX "entries_raffle_idx";--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "seq" bigserial NOT NULL;--> statement-breakpoint
CREATE INDEX "entries_raffle_idx" ON "entries" USING btree ("raffle_id","seq");