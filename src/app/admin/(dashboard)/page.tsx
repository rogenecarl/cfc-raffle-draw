import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { getEntries, getWinners } from "@/lib/queries";
import Dashboard from "./Dashboard";

export const metadata: Metadata = { title: "Admin" };

async function Content() {
  await requireAdmin();
  const [entries, winners] = await Promise.all([getEntries(), getWinners()]);
  return <Dashboard entries={entries} winners={winners} />;
}

function Loading() {
  return (
    <div className="animate-pulse space-y-6" aria-label="Loading">
      <div className="h-8 w-40 rounded-md bg-muted" />
      <div className="h-24 rounded-xl bg-muted" />
      <div className="h-80 rounded-xl bg-muted" />
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
