# CFC Raffle Draw

A full-screen raffle draw for events with 100+ names. Organizers import names
from any device; the draw screen picks winners on the server and saves them to
Neon, so results survive refreshes and show up everywhere.

## Pages

| Path | Who | What |
| --- | --- | --- |
| `/login` | Organizers | Sign in with the admin password |
| `/` | Organizers | List and create raffles |
| `/raffles/[id]` | Organizers | Import names (paste, .txt, .csv), remove names, winners, CSV export |
| `/draw/[id]` | Organizers | The full-screen draw (Space/Enter = draw, F = full screen, S = settings) |
| `/results/[id]` | Anyone with the link | Live winners list for phones |

## How a draw works

1. The Draw button calls the `drawWinner` Server Action.
2. The server picks a random entry with `crypto.randomInt` and saves it in `winners`
   before the animation finishes.
3. A person can only win once, even if their name was added more than once
   (extra entries = extra tickets). A unique index on `winners.entry_id` blocks
   double wins if two screens draw at the same moment.

## Local setup

```bash
cp .env.example .env.local   # then fill in the values
pnpm install
pnpm db:migrate           # creates the tables in Neon
pnpm dev
```

Environment variables:

- `DATABASE_URL`: Neon connection string
- `ADMIN_PASSWORD`: password organizers sign in with
- `SESSION_SECRET`: long random string that signs the login cookie

## Deploy to Vercel

1. Push this folder to a GitHub repo and import it in Vercel.
2. In Project Settings → Environment Variables, add `DATABASE_URL`,
   `ADMIN_PASSWORD` and `SESSION_SECRET`.
3. Deploy. The tables already exist; for future schema changes run
   `pnpm db:generate` then `pnpm db:migrate`.

## Stack

Next.js 16 (App Router, Server Actions, Cache Components) · Drizzle ORM ·
Neon serverless Postgres · plain CSS.
