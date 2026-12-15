import net from "node:net";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// Node tries each IP for only 250ms by default, which times out on slow
// networks (WSL in particular). Give each address a little longer.
net.setDefaultAutoSelectFamilyAttemptTimeout(3000);

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add it to .env.local, or on Vercel under Project Settings → Environment Variables.",
    );
  }
  return drizzle(neon(url), { schema });
}

type DB = ReturnType<typeof connect>;
let instance: DB | null = null;

/**
 * Connects on first use rather than when this file is loaded, so `next build`
 * doesn't need the database (or its URL) just to compile the app.
 */
export const db = new Proxy({} as DB, {
  get(_target, prop) {
    instance ??= connect();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
