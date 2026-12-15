import { Suspense } from "react";
import DrawScreen from "@/components/draw/DrawScreen";
import { getEntries, getWinners } from "@/lib/queries";

async function Draw() {
  const [entries, winners] = await Promise.all([getEntries(), getWinners()]);
  return <DrawScreen names={entries.map((e) => e.name)} initialWinners={winners.map((w) => ({ id: w.id, name: w.name }))} />;
}

export default function Home() {
  return (
    <Suspense fallback={<div className="draw-root" />}>
      <Draw />
    </Suspense>
  );
}
