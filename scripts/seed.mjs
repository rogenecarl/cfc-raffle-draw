// Adds random sample names to the raffle for testing.
// Usage: pnpm db:seed          (150 names)
//        pnpm db:seed -- 500   (any number)
// Names already on the list are skipped, so existing names are never changed.
import net from "node:net";
import { randomInt } from "node:crypto";
import { neon } from "@neondatabase/serverless";

net.setDefaultAutoSelectFamilyAttemptTimeout(3000); // slow networks / WSL

const COUNT = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 150);
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set (run with --env-file=.env.local)");
const sql = neon(url);

const FIRST = [
  "Maria", "Juan", "Jose", "Angela", "Mark", "Kristine", "Paolo", "Jasmine", "Carlo", "Bea", "Miguel", "Patricia",
  "Rafael", "Nicole", "Joshua", "Camille", "Gabriel", "Andrea", "Daniel", "Sofia", "Enzo", "Ella", "Ramon", "Liza",
  "Kevin", "Trisha", "Adrian", "Grace", "Vince", "Hannah", "Lorenzo", "Isabel", "Francis", "Rachelle", "Christian",
  "Joanna", "Gerald", "Mylene", "Arnold", "Cristina", "Dennis", "Rowena", "Edgar", "Marites", "Noel", "Lourdes",
  "Ronald", "Teresa", "Jericho", "Katrina", "Aldrin", "Sheila", "Benjie", "Precious", "Rodel", "Aileen", "Jomar",
  "Charmaine", "Emmanuel", "Divina", "Jayson", "Rosalie", "Leo", "Angelica", "Ricardo", "Marivic",
];
const MIDDLE = ["", "", "", "A.", "B.", "C.", "D.", "E.", "F.", "G.", "L.", "M.", "P.", "R.", "S.", "T.", "V."];
const LAST = [
  "Santos", "Reyes", "Cruz", "Bautista", "Garcia", "Mendoza", "Torres", "Ramos", "Flores", "Villanueva", "Aquino",
  "Navarro", "Castillo", "Dela Cruz", "Lim", "Tan", "Gonzales", "Rivera", "Fernandez", "Lopez", "Morales",
  "Del Rosario", "Pascual", "Salazar", "Mercado", "Aguilar", "Domingo", "Soriano", "Dizon", "Manalo", "Ocampo",
  "Panganiban", "Robles", "Santiago", "Valdez", "Yap", "Co", "Javier", "Marquez", "Hernandez", "Perez", "Sison",
  "Tolentino", "Cabrera", "Medina", "Padilla", "Ignacio", "Galang", "De Leon", "Esguerra",
];
const pick = (a) => a[randomInt(a.length)];

// Use the app's single raffle (the oldest), creating it if needed.
let [raffle] = await sql`select id from raffles order by created_at limit 1`;
if (!raffle) [raffle] = await sql`insert into raffles (name) values ('CFC Raffle Draw') returning id`;

const existing = await sql`select lower(name) as k from entries where raffle_id = ${raffle.id}`;
const taken = new Set(existing.map((r) => r.k));
const names = [];
for (let tries = 0; names.length < COUNT && tries < COUNT * 50; tries++) {
  const name = [pick(FIRST), pick(MIDDLE), pick(LAST)].filter(Boolean).join(" ");
  if (taken.has(name.toLowerCase())) continue;
  taken.add(name.toLowerCase());
  names.push(name);
}

for (let i = 0; i < names.length; i += 500) {
  const chunk = names.slice(i, i + 500);
  // unnest() inserts the whole chunk in one statement; the unique index guards duplicates.
  await sql`insert into entries (raffle_id, name)
            select ${raffle.id}, n from unnest(${chunk}::text[]) as n
            on conflict do nothing`;
}

const [{ total }] = await sql`select count(*)::int as total from entries where raffle_id = ${raffle.id}`;
console.log(`Added ${names.length} names. The list now has ${total} names.`);
