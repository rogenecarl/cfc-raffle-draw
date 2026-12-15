import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getRaffle, getWinners } from "@/lib/queries";
import AutoRefresh from "./AutoRefresh";

export const metadata: Metadata = { title: "Winners" };

async function Results({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const raffle = await getRaffle(id);
  if (!raffle) notFound();
  const winners = await getWinners(id);
  return (
    <>
      <h1 style={{ color: "#fff", textAlign: "center" }}>{raffle.name}</h1>
      <div className="card" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0 }}>Winners</h2>
        {winners.length ? (
          <ol className="list" style={{ maxHeight: "none" }}>
            {winners.map((w, i) => (
              <li key={w.id} style={{ padding: 12 }}><span className="num">{i + 1}</span><em style={{ fontSize: 20 }}>{w.name}</em></li>
            ))}
          </ol>
        ) : <p className="empty">No winners yet. This page updates by itself.</p>}
      </div>
      <AutoRefresh />
    </>
  );
}

export default function ResultsPage(props: PageProps<"/results/[id]">) {
  return (
    <main className="login" style={{ placeItems: "start center" }}>
      <div style={{ width: "min(640px,100%)", display: "grid", gap: 16, padding: "32px 0" }}>
        <div className="brand" style={{ color: "#fff", textAlign: "center", fontSize: 20 }}>CFC <span style={{ color: "var(--sky)" }}>Raffle Draw</span></div>
        <Suspense fallback={<p style={{ color: "#fff", textAlign: "center" }}>Loading winners…</p>}>
          <Results params={props.params} />
        </Suspense>
      </div>
    </main>
  );
}
