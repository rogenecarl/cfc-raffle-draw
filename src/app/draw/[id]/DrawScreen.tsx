"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { drawWinner, resetWinners, undoWinner, type DrawResult } from "@/app/actions";
import "./draw.css";

type Winner = { id: string; name: string };
type Phase = "idle" | "rolling" | "win";

const PLACEHOLDER = "Ready to draw";
const CONFETTI = ["#ffffff", "#7dd3fc", "#3b82f6", "#facc15", "#a5b4fc", "#e0f2fe"];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Only picks which name flashes past during the animation. The real winner comes from the server.
const anyIndex = (n: number) => Math.floor(Math.random() * n);

type Particle = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; life: number };

export default function DrawScreen({ raffleId, names, initialWinners }: { raffleId: string; names: string[]; initialWinners: Winner[] }) {
  const [winners, setWinners] = useState(initialWinners);
  const [phase, setPhase] = useState<Phase>("idle");
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState<{ text: string; err?: boolean }>({ text: "" });
  const [drawer, setDrawer] = useState(false);
  const [count, setCount] = useState(1);
  const [duration, setDuration] = useState(5000);
  const [sound, setSound] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);

  const nameRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const lightsRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const partsRef = useRef<Particle[]>([]);
  const rafRef = useRef(0);
  const reduceRef = useRef(false);

  const eligible = useMemo(() => {
    const won = new Set(winners.map((w) => w.name.toLowerCase()));
    return names.filter((n) => !won.has(n.toLowerCase())).length;
  }, [names, winners]);

  /* ---------- preferences (this browser only) ---------- */
  useEffect(() => {
    reduceRef.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      // Saved settings can only be read after hydration, so they are applied here.
      /* eslint-disable react-hooks/set-state-in-effect */
      const p = JSON.parse(localStorage.getItem("cfc-draw-prefs") || "{}");
      if (p.count) setCount(p.count);
      if (p.duration) setDuration(p.duration);
      if (typeof p.sound === "boolean") setSound(p.sound);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("cfc-draw-prefs", JSON.stringify({ count, duration, sound })); } catch {}
  }, [count, duration, sound]);

  /* ---------- name sizing + marquee lights ---------- */
  const setName = useCallback((text: string, placeholder = false) => {
    const el = nameRef.current, face = faceRef.current;
    if (!el || !face) return;
    el.textContent = text;
    el.classList.toggle("ph", placeholder);
    const maxH = face.clientHeight * 0.6, maxW = face.clientWidth * 0.9;
    el.style.fontSize = `${maxH}px`;
    const w = el.scrollWidth;
    if (w > maxW) el.style.fontSize = `${Math.max(28, (maxH * maxW) / w)}px`;
  }, []);

  useEffect(() => {
    const face = faceRef.current, box = lightsRef.current;
    if (!face || !box) return;
    const layout = () => {
      const w = box.clientWidth, h = box.clientHeight, gap = Math.max(26, w / 50);
      const nx = Math.max(2, Math.round(w / gap)), ny = Math.max(2, Math.round(h / gap));
      const pts: [number, number][] = [];
      for (let i = 0; i < nx; i++) pts.push([(i / nx) * w, 0]);
      for (let j = 0; j < ny; j++) pts.push([w, (j / ny) * h]);
      for (let i = nx; i > 0; i--) pts.push([(i / nx) * w, h]);
      for (let j = ny; j > 0; j--) pts.push([0, (j / ny) * h]);
      box.innerHTML = pts.map(([x, y], i) => `<i style="left:${x}px;top:${y}px;--d:${i % 6}"></i>`).join("");
      const el = nameRef.current;
      if (el) setName(el.textContent || PLACEHOLDER, el.classList.contains("ph"));
    };
    const ro = new ResizeObserver(layout);
    ro.observe(face);
    document.fonts?.ready.then(layout);
    return () => ro.disconnect();
  }, [setName]);

  /* ---------- sound ---------- */
  const tone = useCallback((f: number, d: number, type: OscillatorType = "square", vol = 0.05) => {
    if (!sound) return;
    try {
      const ac = (audioRef.current ??= new AudioContext());
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
      o.connect(g).connect(ac.destination);
      o.start(); o.stop(ac.currentTime + d);
    } catch {}
  }, [sound]);
  const fanfare = useCallback(() => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.45, "triangle", 0.12), i * 110));
  }, [tone]);

  /* ---------- confetti ---------- */
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const size = () => {
      cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
      cv.getContext("2d")?.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    };
    size();
    addEventListener("resize", size);
    return () => { removeEventListener("resize", size); cancelAnimationFrame(rafRef.current); };
  }, []);

  const burst = useCallback(() => {
    const cx = canvasRef.current?.getContext("2d");
    if (!cx || reduceRef.current) return;
    const W = innerWidth, H = innerHeight;
    const spots: [number, number, number, number][] = [[W / 2, H / 2, 260, 0], [0, H, 120, 1], [W, H, 120, 2]];
    for (const [ox, oy, n, kind] of spots) {
      for (let i = 0; i < n; i++) {
        const a = kind === 0 ? Math.random() * Math.PI * 2 : kind === 1 ? -Math.PI / 2 + Math.random() * 0.8 : -Math.PI / 2 - Math.random() * 0.8;
        const s = (kind ? 14 : 5) + Math.random() * 10;
        partsRef.current.push({ x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, w: 8 + Math.random() * 8, h: 5 + Math.random() * 5, c: CONFETTI[i % CONFETTI.length], life: 180 + Math.random() * 80 });
      }
    }
    const loop = () => {
      cx.clearRect(0, 0, innerWidth, innerHeight);
      partsRef.current = partsRef.current.filter((p) => p.life-- > 0 && p.y < innerHeight + 30);
      for (const p of partsRef.current) {
        p.vy += 0.2; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r);
        cx.fillStyle = p.c; cx.globalAlpha = Math.min(1, p.life / 40);
        cx.fillRect(-p.w / 2, -p.h / 2, p.w, Math.cos(p.r * 3) * p.h);
        cx.restore();
      }
      rafRef.current = partsRef.current.length ? requestAnimationFrame(loop) : 0;
    };
    if (!rafRef.current) loop();
  }, []);

  /* ---------- the roll ---------- */
  const roll = useCallback(async (request: Promise<DrawResult>, dur: number): Promise<DrawResult> => {
    let result: DrawResult | null = null;
    const settled = request
      .catch((): DrawResult => ({ ok: false, error: "Could not reach the server. Check the connection and try again." }))
      .then((r) => (result = r));
    setPhase("rolling");
    const pool = names.length ? names : ["…"];
    const el = nameRef.current;
    if (!reduceRef.current) {
      let t = 0, ms = 40;
      // Keep spinning until the time is up AND the server has answered.
      while (t < dur || !result) {
        setName(pool[anyIndex(pool.length)]);
        if (el) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
        tone(200 + ms * 1.2, 0.03);
        await wait(ms);
        t += ms;
        ms = 40 + Math.min(1, t / dur) ** 3 * 480;
      }
    }
    const r = await settled;
    if (r.ok) {
      setName(r.winner.name);
      setPhase("win");
      fanfare();
      burst();
    } else {
      setName(PLACEHOLDER, true);
      setPhase("idle");
    }
    return r;
  }, [names, setName, tone, fanfare, burst]);

  const draw = useCallback(async () => {
    if (busyRef.current || eligible === 0) return;
    busyRef.current = true;
    setBusy(true);
    const n = Math.min(count, eligible);
    for (let k = 0; k < n; k++) {
      setLabel({ text: n > 1 ? `Winner ${k + 1} of ${n}` : "" });
      const res = await roll(drawWinner(raffleId), k === n - 1 ? duration : Math.max(2000, duration * 0.5));
      if (!res.ok) { setLabel({ text: res.error, err: true }); break; }
      setWinners((w) => [...w, res.winner]);
      setLabel({ text: n > 1 ? `Winner ${k + 1} of ${n} · Congratulations!` : "Congratulations!" });
      if (k < n - 1) await wait(2200);
    }
    busyRef.current = false;
    setBusy(false);
  }, [eligible, count, duration, roll, raffleId]);

  /* ---------- drawer, full screen, keys ---------- */
  const openDrawer = useCallback((v: boolean) => {
    setDrawer(v);
    setConfirmReset(false);
    if (v) setTimeout(() => closeRef.current?.focus(), 50);
  }, []);

  const fullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
    } catch {}
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /TEXTAREA|INPUT|SELECT/.test((document.activeElement as HTMLElement | null)?.tagName ?? "");
      if (e.key === "Escape") { openDrawer(false); (document.activeElement as HTMLElement | null)?.blur(); return; }
      if (typing || drawer) return;
      if (e.code === "Space" || e.key === "Enter") { e.preventDefault(); draw(); }
      else if (e.key === "f" || e.key === "F") fullscreen();
      else if (e.key === "s" || e.key === "S") openDrawer(true);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [draw, drawer, fullscreen, openDrawer]);

  async function undo(w: Winner) {
    if (busyRef.current) return;
    await undoWinner(raffleId, w.id);
    setWinners((list) => list.filter((x) => x.id !== w.id));
  }

  async function reset() {
    if (busyRef.current) return;
    if (!confirmReset) { setConfirmReset(true); return; }
    await resetWinners(raffleId);
    setWinners([]);
    setConfirmReset(false);
    setPhase("idle");
    setLabel({ text: "" });
    setName(PLACEHOLDER, true);
  }

  return (
    <div className={`draw-root${phase === "rolling" ? " is-rolling" : ""}`}>
      <div className="dots" />
      <div className="beam" />
      <canvas ref={canvasRef} />

      <div className="top top-left">
        <Link href={`/raffles/${raffleId}`} aria-label="Back to raffle" title="Back to raffle">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
        </Link>
      </div>
      <div className="top">
        <button className="icon" onClick={fullscreen} aria-label="Full screen" title="Full screen (F)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg>
        </button>
        <button className="icon" onClick={() => openDrawer(true)} aria-label="Settings" title="Settings (S)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h11M18 6h3M3 12h3M10 12h11M3 18h11M18 18h3" /><circle cx="16" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="16" cy="18" r="2" /></svg>
        </button>
      </div>

      <main className="stage">
        <h1>CFC <span>Raffle Draw</span></h1>
        <div className="frame-wrap">
          <div className={`frame ${phase}`}>
            <div className="lights" ref={lightsRef} />
            <div className="face" ref={faceRef}>
              <div className={`label${label.err ? " err" : ""}`} aria-live="polite">{label.text}</div>
              <div className="name ph" ref={nameRef}>{PLACEHOLDER}</div>
            </div>
          </div>
        </div>
        <div className="controls">
          <div className="stat"><b>{names.length.toLocaleString()}</b><span>Total names</span></div>
          <button className="draw-btn" onClick={draw} disabled={busy || eligible === 0}>
            {eligible === 0 && !busy ? (names.length ? "All drawn" : "No names") : "Draw"}
          </button>
          <div className="stat"><b>{winners.length}</b><span>Winners</span></div>
        </div>
      </main>

      <div className={`scrim${drawer ? " open" : ""}`} onClick={() => openDrawer(false)} />
      <aside className={`drawer${drawer ? " open" : ""}`} aria-label="Settings" aria-hidden={!drawer} inert={!drawer}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2>Settings</h2>
          <button ref={closeRef} className="icon" onClick={() => openDrawer(false)} aria-label="Close settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <section>
          <h3>Options</h3>
          <div className="field">
            <label htmlFor="count">Winners per draw</label>
            <select id="count" value={count} onChange={(e) => setCount(+e.target.value)}>
              {[1, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dur">Roll length</label>
            <select id="dur" value={duration} onChange={(e) => setDuration(+e.target.value)}>
              <option value={3000}>Short (3s)</option>
              <option value={5000}>Normal (5s)</option>
              <option value={8000}>Long (8s)</option>
            </select>
          </div>
          <label className="chk"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Sound effects</label>
          <p style={{ color: "#4a5a86", fontSize: 13, margin: "6px 0 0" }}>Shortcuts: Space or Enter to draw, F for full screen, S for settings.</p>
        </section>

        <section>
          <h3>
            Winners
            {winners.length > 0 && (
              <button onClick={reset} onBlur={() => setConfirmReset(false)} disabled={busy}
                style={{ minHeight: 36, borderRadius: 10, border: "2px solid #d6e0f5", background: confirmReset ? "#c8102e" : "#eef4ff", color: confirmReset ? "#fff" : "#c8102e", fontWeight: 700, fontSize: 14, padding: "0 12px", cursor: "pointer" }}>
                {confirmReset ? "Click to confirm" : "Reset"}
              </button>
            )}
          </h3>
          {winners.length ? (
            <ol className="list">
              {winners.map((w, i) => (
                <li key={w.id}>
                  <span className="num">{i + 1}</span>
                  <em>{w.name}</em>
                  <button className="x" disabled={busy} onClick={() => undo(w)} aria-label={`Return ${w.name} to the draw`}>Undo</button>
                </li>
              ))}
            </ol>
          ) : <p className="empty">No winners yet.</p>}
        </section>

        <section className="dlinks">
          <Link href={`/raffles/${raffleId}`}>Manage names</Link>
          <Link href={`/results/${raffleId}`} target="_blank">Public results page ↗</Link>
        </section>
      </aside>
    </div>
  );
}
