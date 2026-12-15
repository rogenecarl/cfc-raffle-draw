import { notFound } from "next/navigation";
import { Suspense } from "react";
import AdminBar from "@/components/AdminBar";
import { requireAdmin } from "@/lib/auth";
import { getEntries, getRaffle, getWinners } from "@/lib/queries";
import Manager from "./Manager";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const raffle = await getRaffle(id);
  if (!raffle) notFound();
  const [entries, winners] = await Promise.all([getEntries(id), getWinners(id)]);
  return <Manager raffle={{ id: raffle.id, name: raffle.name }} entries={entries} winners={winners} />;
}

export default function RafflePage(props: PageProps<"/raffles/[id]">) {
  return (
    <>
      <AdminBar />
      <main className="wrap">
        <Suspense fallback={<p className="muted">Loading raffle…</p>}>
          <Content params={props.params} />
        </Suspense>
      </main>
    </>
  );
}
