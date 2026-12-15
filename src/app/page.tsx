import Link from "next/link";
import { Suspense } from "react";
import AdminBar from "@/components/AdminBar";
import { createRaffle } from "@/app/actions";
import { requireAdmin } from "@/lib/auth";
import { listRaffles } from "@/lib/queries";

async function Raffles() {
  await requireAdmin();
  const rs = await listRaffles();
  if (!rs.length) return <p className="empty">No raffles yet. Create your first one above.</p>;
  return (
    <div className="raffles">
      {rs.map((r) => (
        <div key={r.id} className="card raffle">
          <h3>{r.name}</h3>
          <p className="muted small" style={{ margin: "0 0 14px" }}>
            Created {r.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </p>
          <div className="stats" style={{ marginBottom: 16 }}>
            <div className="stat"><b>{r.entries}</b><span>Total names</span></div>
            <div className="stat"><b>{r.winners}</b><span>Winners</span></div>
          </div>
          <div className="row">
            <Link className="btn" href={`/raffles/${r.id}`}>Manage names</Link>
            <Link className="btn primary" href={`/draw/${r.id}`}>Open draw</Link>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <AdminBar />
      <main className="wrap">
        <div className="row between">
          <h1>Raffles</h1>
        </div>
        <form action={createRaffle} className="card row">
          <input type="text" name="name" placeholder="New raffle name, e.g. Christmas Party 2026" aria-label="New raffle name" maxLength={80} style={{ flex: "1 1 260px" }} />
          <button className="btn primary">Create raffle</button>
        </form>
        <Suspense fallback={<p className="muted">Loading raffles…</p>}>
          <Raffles />
        </Suspense>
      </main>
    </>
  );
}
