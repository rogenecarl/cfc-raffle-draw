"use client";

import { Check, Copy, Download, Ellipsis, Pencil, Plus, RotateCcw, Search, Trash2, Upload, X } from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  clearEntries, importEntries, removeEntry, renameEntry, resetWinners, undoWinner,
} from "@/app/actions";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { parseNames, splitDuplicates } from "@/lib/names";
import { ACCEPT, readNamesFile } from "@/lib/readNamesFile";

type Entry = { id: string; name: string };
type Winner = { id: string; name: string; drawnAt: string };

const PAGE = 200;
const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;

/** Runs a server action with a toast on success or failure. */
function useAction() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>, success?: string) =>
    start(async () => {
      try {
        await fn();
        if (success) toast.success(success);
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
    });
  return { pending, start, run };
}

/* ---------------------------------------------------------------- */

export default function Dashboard({ entries, winners }: { entries: Entry[]; winners: Winner[] }) {
  const remaining = useMemo(() => {
    const won = new Set(winners.map((w) => w.name.toLowerCase()));
    return entries.filter((e) => !won.has(e.name.toLowerCase())).length;
  }, [entries, winners]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Raffle</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Add the names for the draw. Winners show up here as they are drawn on the draw screen.
        </p>
      </div>

      <dl className="grid grid-cols-3 divide-x rounded-xl border bg-card">
        <Stat label="Names" value={entries.length} />
        <Stat label="Winners" value={winners.length} />
        <Stat label="Still in the draw" value={remaining} />
      </dl>

      <Tabs defaultValue="names">
        <TabsList variant="line" className="mb-2">
          <TabsTrigger value="names">Names <Count n={entries.length} /></TabsTrigger>
          <TabsTrigger value="winners">Winners <Count n={winners.length} /></TabsTrigger>
        </TabsList>
        <TabsContent value="names">
          <NamesPanel entries={entries} />
        </TabsContent>
        <TabsContent value="winners">
          <WinnersPanel winners={winners} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-4 py-4 sm:px-6 sm:py-5">
      <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">{fmt(value)}</dd>
    </div>
  );
}

function Count({ n }: { n: number }) {
  return <span className="ml-1.5 rounded-md bg-muted px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground">{fmt(n)}</span>;
}

/** Confirmation dialog for destructive actions. */
function Confirm({
  open, onOpenChange, title, description, action, onConfirm,
}: {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; description: string; action: string; onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => { onOpenChange(false); onConfirm(); }}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------------------------------------------------------------- */

function NamesPanel({ entries }: { entries: Entry[] }) {
  const { pending, run } = useAction();
  const [q, setQ] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? entries.filter((e) => e.name.toLowerCase().includes(s)) : entries;
  }, [entries, q]);
  const shown = filtered.slice(0, PAGE);
  const position = useMemo(() => new Map(entries.map((e, i) => [e.id, i + 1])), [entries]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search names"
            aria-label="Search names"
            className="h-9 bg-background pl-8"
          />
        </div>
        <Button className="h-9" onClick={() => setImportOpen(true)}>
          <Plus /> Import<span className="hidden sm:inline"> names</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-9" aria-label="More actions" />}>
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem variant="destructive" disabled={!entries.length || pending} onClick={() => setClearOpen(true)}>
              Clear all names
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        {entries.length === 0 ? (
          <Empty
            title="No names yet"
            text="Paste a list, or upload an Excel, .csv or .txt file to get started."
            action={<Button variant="outline" onClick={() => setImportOpen(true)}><Plus /> Import names</Button>}
          />
        ) : filtered.length === 0 ? (
          <Empty title="No matches" text={`No names match "${q.trim()}".`} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16 pl-4">#</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="w-24"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((e) => (
                <NameRow
                  key={e.id}
                  entry={e}
                  position={position.get(e.id) ?? 0}
                  disabled={pending}
                  onRemove={() => run(() => removeEntry(e.id), `Removed ${e.name}.`)}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {filtered.length > PAGE && (
        <p className="text-sm text-muted-foreground">
          Showing the first {fmt(PAGE)} of {fmt(filtered.length)}. Search to find a specific name.
        </p>
      )}

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} existing={entries} />
      <Confirm
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="Clear all names?"
        description={`This removes all ${plural(entries.length, "name")} and every winner from the draw. It can't be undone.`}
        action="Clear all names"
        onConfirm={() => run(() => clearEntries(), "All names cleared.")}
      />
    </div>
  );
}

/** A row in the names table that can be renamed in place. */
function NameRow({ entry, position, disabled, onRemove }: { entry: Entry; position: number; disabled: boolean; onRemove: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(entry.name);
  const [saving, start] = useTransition();

  function edit() {
    setValue(entry.name);
    setEditing(true);
  }

  function save() {
    const next = value.replace(/\s+/g, " ").trim();
    if (!next) { toast.error("Name can't be empty."); return; }
    if (next === entry.name) { setEditing(false); return; }
    start(async () => {
      try {
        const r = await renameEntry(entry.id, next);
        if (!r.ok) { toast.error(r.error); return; }
        toast.success(`Renamed to ${next}.`);
        setEditing(false);
      } catch {
        toast.error("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <TableRow>
      <TableCell className="pl-4 tabular-nums text-muted-foreground">{position}</TableCell>
      <TableCell className="font-medium whitespace-normal break-words">
        {editing ? (
          <Input
            value={value}
            onChange={(ev) => setValue(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") { ev.preventDefault(); save(); }
              if (ev.key === "Escape") { ev.preventDefault(); setEditing(false); }
            }}
            maxLength={120}
            autoFocus
            disabled={saving}
            aria-label={`New name for ${entry.name}`}
            className="h-8 bg-background text-base sm:text-sm"
          />
        ) : (
          entry.name
        )}
      </TableCell>
      <TableCell className="pr-3 text-right whitespace-nowrap">
        {editing ? (
          <>
            <Button variant="ghost" size="icon-sm" disabled={saving} aria-label="Save name" onClick={save} className="text-primary hover:bg-primary/10 hover:text-primary">
              <Check />
            </Button>
            <Button variant="ghost" size="icon-sm" disabled={saving} aria-label="Cancel editing" onClick={() => setEditing(false)} className="text-muted-foreground">
              <X />
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Edit ${entry.name}`} onClick={edit} className="text-muted-foreground hover:bg-primary/10 hover:text-primary">
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Remove ${entry.name}`} onClick={onRemove} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
              <Trash2 />
            </Button>
          </>
        )}
      </TableCell>
    </TableRow>
  );
}

function ImportDialog({ open, onOpenChange, existing }: { open: boolean; onOpenChange: (v: boolean) => void; existing: Entry[] }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const names = useMemo(() => parseNames(text), [text]);
  // Preview what "Add" will do: new names vs. names already on the list or repeated.
  const preview = useMemo(() => splitDuplicates(names, existing.map((e) => e.name)), [names, existing]);

  function submit() {
    start(async () => {
      try {
        const r = await importEntries(names);
        if ("error" in r && r.error) { toast.error(r.error); return; }
        const added = r.added ?? 0, skipped = r.duplicates ?? 0;
        const skippedNote = skipped ? ` Skipped ${plural(skipped, "duplicate")}.` : "";
        if (!added) { toast.info(`No new names. ${plural(skipped, "name is", "names are")} already on the list.`); return; }
        toast.success(`Added ${plural(added, "name")}.` + skippedNote);
        setText("");
        onOpenChange(false);
      } catch {
        toast.error("Import failed. Nothing was changed.");
      }
    });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const found = await readNamesFile(f);
      if (!found.length) { toast.error(`No names found in ${f.name}.`); return; }
      // Show them in the box so they can be checked before adding.
      setText((t) => (t.trim() ? t.trimEnd() + "\n" : "") + found.join("\n"));
      toast.success(`Read ${plural(found.length, "name")} from ${f.name}.`);
    } catch {
      toast.error(`Could not read ${f.name}. Use an Excel (.xlsx, .xls), .csv or .txt file.`);
    }
  }

  return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import names</DialogTitle>
            <DialogDescription>
              Paste one name per line, or upload an Excel (.xlsx, .xls), .csv or .txt file. From Google Sheets, use
              File → Download → Microsoft Excel or CSV. Duplicate names are skipped.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"Maria Santos\nJuan Reyes\nAngela Cruz"}
            aria-label="Names, one per line"
            spellCheck={false}
            className="min-h-56 max-h-[50vh] resize-y text-base sm:text-sm"
          />
          <div className="flex items-center justify-between gap-3">
            <input ref={fileRef} type="file" accept={ACCEPT} onChange={onFile} hidden />
            <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload /> Upload file
            </Button>
            <span className="text-right text-sm text-muted-foreground tabular-nums">
              {plural(preview.fresh.length, "new name")}
              {preview.duplicates > 0 && <> · {plural(preview.duplicates, "duplicate")} will be skipped</>}
            </span>
          </div>
          <DialogFooter>
            <Button disabled={pending || !preview.fresh.length} onClick={submit}>
              {pending ? "Importing…" : preview.fresh.length ? `Add ${plural(preview.fresh.length, "name")}` : "Add names"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
  );
}

/* ---------------------------------------------------------------- */

function WinnersPanel({ winners }: { winners: Winner[] }) {
  const { pending, run } = useAction();
  const [resetOpen, setResetOpen] = useState(false);

  function copy() {
    navigator.clipboard
      .writeText(winners.map((w, i) => `${i + 1}. ${w.name}`).join("\n"))
      .then(() => toast.success("Winners copied to the clipboard."), () => toast.error("Could not copy."));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">In the order they were drawn.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-9" disabled={!winners.length} onClick={copy}>
            <Copy /> Copy
          </Button>
          <a
            href="/admin/winners.csv"
            aria-disabled={!winners.length}
            className={buttonVariants({ variant: "outline", className: "h-9 aria-disabled:pointer-events-none aria-disabled:opacity-50" })}
          >
            <Download /> Export CSV
          </a>
          <Button variant="outline" className="h-9 text-destructive hover:text-destructive" disabled={!winners.length || pending} onClick={() => setResetOpen(true)}>
            <RotateCcw /> Reset
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        {winners.length === 0 ? (
          <Empty title="No winners yet" text="Winners appear here as soon as they are drawn." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16 pl-4">#</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Drawn</TableHead>
                <TableHead className="w-20"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {winners.map((w, i) => (
                <TableRow key={w.id}>
                  <TableCell className="pl-4 tabular-nums text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="font-medium whitespace-normal break-words">{w.name}</TableCell>
                  <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                    {new Date(w.drawnAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                  </TableCell>
                  <TableCell className="pr-3 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => run(() => undoWinner(w.id), `${w.name} is back in the draw.`)}
                    >
                      Undo
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <Confirm
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset all winners?"
        description={`All ${plural(winners.length, "winner")} go back into the draw. The names list stays as it is.`}
        action="Reset winners"
        onConfirm={() => run(() => resetWinners(), "Winners reset.")}
      />
    </div>
  );
}

function Empty({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-6 py-16 text-center">
      <p className="font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
