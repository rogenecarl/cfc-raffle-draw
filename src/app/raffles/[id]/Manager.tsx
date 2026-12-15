"use client";

import Link from "next/link";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  clearEntries, deleteRaffle, importEntries, removeDuplicates, removeEntry, renameRaffle, resetWinners, undoWinner,
} from "@/app/actions";
import { parseNames } from "@/lib/names";

type Entry = { id: string; name: string };
type Winner = { id: string; name: string; drawnAt: string };

/** A button that needs a second click to confirm. */
function ConfirmButton({ label, confirm, onConfirm, disabled }: { label: string; confirm: string; onConfirm: () => void; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      className={`btn danger${armed ? " armed" : ""}`}
      disabled={disabled}
      onBlur={() => setArmed(false)}
      onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}
    >
      {armed ? confirm : label}
    </button>
  );
}

export default function Manager({ raffle, entries, winners }: { raffle: { id: string; name: string }; entries: Entry[]; winners: Winner[] }) {
  const [pending, start] = useTransition();
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [q, setQ] = useState("");
  const [name, setName] = useState(raffle.name);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parseNames(text), [text]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? entries.filter((e) => e.name.toLowerCase().includes(s)) : entries;
    return list.slice(0, 500);
  }, [entries, q]);
  const matches = q.trim() ? entries.filter((e) => e.name.toLowerCase().includes(q.trim().toLowerCase())).length : entries.length;

  const run = (fn: () => Promise<unknown>, done?: string) =>
    start(async () => {
      try { await fn(); if (done) setMsg({ kind: "ok", text: done }); }
      catch { setMsg({ kind: "err", text: "Something went wrong. Please try again." }); }
    });

  function doImport(mode: "add" | "replace") {
    const names = parsed;
    start(async () => {
      try {
        const r = await importEntries(raffle.id, names, mode);
        if ("error" in r && r.error) setMsg({ kind: "err", text: r.error });
        else {
          setText("");
          setMsg({ kind: "ok", text: `${names.length.toLocaleString()} ${names.length === 1 ? "name" : "names"} ${mode === "replace" ? "imported, replacing the old list" : "added"}.` });
        }
      } catch { setMsg({ kind: "err", text: "Import failed. Nothing was changed." }); }
    });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setText(await f.text());
    e.target.value = "";
  }

  function copyWinners() {
    navigator.clipboard?.writeText(winners.map((w, i) => `${i + 1}. ${w.name}`).join("\n")).then(
      () => setMsg({ kind: "ok", text: "Winners copied." }),
      () => setMsg({ kind: "err", text: "Could not copy." }),
    );
  }

  return (
    <>
      <div className="row between">
        <div style={{ flex: "1 1 320px" }}>
          <Link href="/" className="small">← All raffles</Link>
          <form
            className="row"
            style={{ marginTop: 6 }}
            onSubmit={(e) => { e.preventDefault(); run(() => renameRaffle(raffle.id, name), "Name saved."); }}
          >
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} aria-label="Raffle name" maxLength={80}
              style={{ flex: "1 1 220px", fontSize: 26, fontWeight: 800, border: "2px solid transparent", background: "transparent", padding: "4px 8px", marginLeft: -10 }} />
            {name.trim() !== raffle.name && <button className="btn">Save name</button>}
          </form>
        </div>
        <div className="row">
          <Link className="btn" href={`/results/${raffle.id}`} target="_blank">Public results ↗</Link>
          <Link className="btn primary big" href={`/draw/${raffle.id}`}>Open draw screen</Link>
        </div>
      </div>

      <div className="card stats">
        <div className="stat"><b>{entries.length.toLocaleString()}</b><span>Total names</span></div>
        <div className="stat"><b>{winners.length}</b><span>Winners</span></div>
      </div>

      {msg && <p className={`note ${msg.kind}`} role="status" style={{ margin: 0 }}>{msg.text}</p>}

      <div className="grid2">
        <section className="card" style={{ display: "grid", gap: 12 }}>
          <h2>Import names</h2>
          <p className="muted small" style={{ margin: 0 }}>
            Paste one name per line, or upload a .txt or .csv file (the first column is used and a &quot;Name&quot; header is skipped).
            A name listed twice gets two tickets, but a person can only win once.
          </p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={"Maria Santos\nJuan Reyes\nAngela Cruz"} aria-label="Names to import" spellCheck={false} />
          <div className="row between">
            <div className="row">
              <input ref={fileRef} type="file" accept=".txt,.csv,text/plain,text/csv" onChange={onFile} hidden />
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Upload file</button>
              <span className="muted small">{parsed.length.toLocaleString()} {parsed.length === 1 ? "name" : "names"} ready</span>
            </div>
            <div className="row">
              <button type="button" className="btn primary" disabled={pending || !parsed.length} onClick={() => doImport("add")}>Add to list</button>
              {entries.length > 0 && (
                <ConfirmButton label="Replace list" confirm="Replace all + clear winners?" disabled={pending || !parsed.length} onConfirm={() => doImport("replace")} />
              )}
            </div>
          </div>
        </section>

        <section className="card" style={{ display: "grid", gap: 12 }}>
          <div className="row between"><h2 style={{ margin: 0 }}>Winners</h2>
            <div className="row">
              <button type="button" className="btn" disabled={!winners.length} onClick={copyWinners}>Copy</button>
              <a className="btn" href={`/raffles/${raffle.id}/winners.csv`}>Export CSV</a>
            </div>
          </div>
          {winners.length ? (
            <ol className="list">
              {winners.map((w, i) => (
                <li key={w.id}>
                  <span className="num">{i + 1}</span>
                  <em>{w.name}<br /><span className="muted small">{new Date(w.drawnAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span></em>
                  <button type="button" className="x" disabled={pending} onClick={() => run(() => undoWinner(raffle.id, w.id), `${w.name} is back in the draw.`)}>Undo</button>
                </li>
              ))}
            </ol>
          ) : <p className="empty">No winners yet.</p>}
          {winners.length > 0 && <div><ConfirmButton label="Reset winners" confirm="Yes, clear all winners" disabled={pending} onConfirm={() => run(() => resetWinners(raffle.id), "Winners cleared.")} /></div>}
        </section>
      </div>

      <section className="card" style={{ display: "grid", gap: 12 }}>
        <div className="row between">
          <h2 style={{ margin: 0 }}>Names on the list</h2>
          <div className="row">
            <button type="button" className="btn" disabled={pending || !entries.length}
              onClick={() => start(async () => { const r = await removeDuplicates(raffle.id); setMsg({ kind: "ok", text: r.removed ? `Removed ${r.removed} duplicate ${r.removed === 1 ? "name" : "names"}.` : "No duplicates found." }); })}>
              Remove duplicates
            </button>
            <ConfirmButton label="Clear list" confirm="Yes, delete all names" disabled={pending || !entries.length} onConfirm={() => run(() => clearEntries(raffle.id), "List cleared.")} />
          </div>
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names" aria-label="Search names" />
        {entries.length ? (
          <>
            <ul className="list">
              {shown.map((e) => (
                <li key={e.id}>
                  <em>{e.name}</em>
                  <button type="button" className="x" disabled={pending} aria-label={`Remove ${e.name}`} onClick={() => run(() => removeEntry(raffle.id, e.id))}>Remove</button>
                </li>
              ))}
            </ul>
            <p className="muted small" style={{ margin: 0 }}>
              {matches > shown.length ? `Showing ${shown.length} of ${matches.toLocaleString()}. Search to find a name.` : `${matches.toLocaleString()} shown.`}
            </p>
          </>
        ) : <p className="empty">No names yet. Import some above.</p>}
      </section>

      <section className="card row between">
        <div><h2 style={{ margin: 0 }}>Delete raffle</h2><p className="muted small" style={{ margin: 0 }}>Removes the raffle, its names and its winners for good.</p></div>
        <ConfirmButton label="Delete raffle" confirm="Yes, delete everything" disabled={pending} onConfirm={() => run(() => deleteRaffle(raffle.id))} />
      </section>
    </>
  );
}
