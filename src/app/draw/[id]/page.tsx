import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { getEntries, getRaffle, getWinners } from "@/lib/queries";
import DrawScreen from "./DrawScreen";

export const metadata: Metadata = { title: "Draw" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const raffle = await getRaffle(id);
  if (!raffle) notFound();
  const [entries, winners] = await Promise.all([getEntries(id), getWinners(id)]);
  return (
    <DrawScreen
      raffleId={raffle.id}
      names={entries.map((e) => e.name)}
      initialWinners={winners.map((w) => ({ id: w.id, name: w.name }))}
    />
  );
}

export default function DrawPage(props: PageProps<"/draw/[id]">) {
  return (
    <Suspense fallback={<div className="draw-root" />}>
      <Content params={props.params} />
    </Suspense>
  );
}
