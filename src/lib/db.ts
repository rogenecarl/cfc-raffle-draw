import net from "node:net";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// Node tries each IP for only 250ms by default, which times out on slow
// networks (WSL in particular). Give each address a little longer.
net.setDefaultAutoSelectFamilyAttemptTimeout(3000);

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

export const db = drizzle(neon(url), { schema });
