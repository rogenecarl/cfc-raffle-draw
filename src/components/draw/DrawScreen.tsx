"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { drawWinner, type DrawResult } from "@/app/actions";
import "./draw.css";

type Winner = { id: string; name: string };
type Phase = "idle" | "rolling" | "win";

const PLACEHOLDER = "Ready to draw";
const CONFETTI = ["#ffffff", "#7dd3fc", "#3b82f6", "#facc15", "#a5b4fc", "#e0f2fe"];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Tick length at the very end of a roll (matches the slow-down curve in roll()).
const LAST_TICK = 40 + 480;
// How long the winner's name holds before the celebration starts.
const LANDING = 600;
// Only picks which name flashes past during the animation. The real winner comes from the server.
const anyIndex = (n: number) => Math.floor(Math.random() * n);

type Particle = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; c: string; life: number };

export default function DrawScreen({ names, initialWinners }: { names: string[]; initialWinners: Winner[] }) {
  const [winners, setWinners] = useState(initialWinners);
  const [phase, setPhase] = useState<Phase>("idle");
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState<{ text: string; err?: boolean }>({ text: "" });
  const [drawer, setDrawer] = useState(false);
  const [duration, setDuration] = useState(5000);
  const [sound, setSound] = useState(true);
  const [voice, setVoice] = useState(true);

  const nameRef = useRef<HTMLDivElement>(null);
  const faceRef = useRef<HTMLDivElement>(null);
  const lightsRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);
  const noiseRef = useRef<AudioBuffer | null>(null);
  const partsRef = useRef<Particle[]>([]);
  const rafRef = useRef(0);
  const reduceRef = useRef(false);

  // People who can still win.
  const remaining = useMemo(() => {
    const won = new Set(winners.map((w) => w.name.toLowerCase()));
    return names.filter((n) => !won.has(n.toLowerCase()));
  }, [names, winners]);
  const eligible = remaining.length;

  /* ---------- preferences (this browser only) ---------- */
  useEffect(() => {
    reduceRef.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    try {
      // Saved settings can only be read after hydration, so they are applied here.
      /* eslint-disable react-hooks/set-state-in-effect */
      const p = JSON.parse(localStorage.getItem("cfc-draw-prefs") || "{}");
      if (p.duration) setDuration(p.duration);
      if (typeof p.sound === "boolean") setSound(p.sound);
      if (typeof p.voice === "boolean") setVoice(p.voice);
      /* eslint-enable react-hooks/set-state-in-effect */
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem("cfc-draw-prefs", JSON.stringify({ duration, sound, voice })); } catch {}
  }, [duration, sound, voice]);

  // Chrome loads its voice list lazily; ask early so it's ready for the first winner.
  useEffect(() => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
  }, []);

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

  /* ---------- waiting: gently cycle through the names still in the draw ---------- */
  useEffect(() => {
    if (phase !== "idle" || busy) return;
    if (!remaining.length) {
      setName(names.length ? "All names drawn" : "No names yet", true);
      return;
    }
    const el = nameRef.current;
    const show = () => {
      setName(remaining[anyIndex(remaining.length)]);
      if (el && !reduceRef.current) { el.classList.remove("fadein"); void el.offsetWidth; el.classList.add("fadein"); }
    };
    show();
    const t = setInterval(show, 1500);
    return () => { clearInterval(t); el?.classList.remove("fadein"); };
  }, [phase, busy, remaining, names.length, setName]);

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

  /** A crowd clapping: a few hundred short filtered noise bursts that swell, then fade. */
  const applause = useCallback(() => {
    if (!sound) return;
    try {
      const ac = (audioRef.current ??= new AudioContext());
      let noise = noiseRef.current;
      if (!noise) {
        noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.3), ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        noiseRef.current = noise;
      }
      const out = ac.createGain();
      out.gain.value = 0.8;
      out.connect(ac.destination);
      const t0 = ac.currentTime + 0.12, dur = 3.4;
      for (let i = 0; i < 320; i++) {
        const at = Math.random() ** 0.85 * dur;
        // Swell in over 0.4s, hold, then fade over the last 45%.
        const level = Math.min(1, at / 0.4) * Math.max(0, 1 - Math.max(0, at - dur * 0.55) / (dur * 0.45));
        if (level <= 0.01) continue;
        const start = t0 + at;
        const src = ac.createBufferSource();
        src.buffer = noise;
        const band = ac.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 800 + Math.random() * 2000;
        band.Q.value = 0.8 + Math.random() * 1.2;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.exponentialRampToValueAtTime((0.2 + Math.random() * 0.35) * level, start + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.05 + Math.random() * 0.05);
        src.connect(band).connect(g).connect(out);
        src.start(start, Math.random() * 0.18, 0.11);
      }
    } catch {}
  }, [sound]);

  /** Reads "Congratulations, <name>!" aloud with the device's built-in voice. */
  const announce = useCallback((name: string) => {
    if (!voice || typeof speechSynthesis === "undefined") return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(`Congratulations, ${name}!`);
      const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
      // Prefer the more natural-sounding voices when the device has them.
      u.voice = voices.find((v) => /natural|neural|google|samantha|aria|jenny|zira/i.test(v.name)) ?? voices[0] ?? null;
      u.rate = 0.95;
      u.pitch = 1.05;
      setTimeout(() => speechSynthesis.speak(u), 650); // after the fanfare's first notes
    } catch {}
  }, [voice]);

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
    // The server picks (and saves) the winner as soon as Draw is pressed.
    // The roll is only for show, and its last name is always that winner.
    const answer: { r: DrawResult | null } = { r: null };
    const settled = request
      .catch((): DrawResult => ({ ok: false, error: "Could not reach the server. Check the connection and try again." }))
      .then((r) => (answer.r = r));
    setPhase("rolling");
    // Only people who can still win flash past.
    const pool = remaining.length ? remaining : ["…"];
    const el = nameRef.current;
    const tick = (text: string, ms: number) => {
      setName(text);
      if (el) { el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick"); }
      tone(200 + ms * 1.2, 0.03);
    };
    if (!reduceRef.current) {
      // The landing (the winner's name held for a moment) fits inside the chosen
      // roll length, so "5s" means about 5 seconds from pressing Draw to the celebration.
      const spin = Math.max(1000, dur - LANDING);
      const start = performance.now();
      let t = 0, ms = 40;
      // Keep spinning until the time is up AND the server has answered.
      while (t + ms <= spin || !answer.r) {
        const winner = answer.r?.ok ? answer.r.winner.name : null;
        let next = pool[anyIndex(pool.length)];
        // Don't flash the winner early, so the landing is the first time it appears.
        for (let i = 0; next === winner && pool.length > 1 && i < 5; i++) next = pool[anyIndex(pool.length)];
        tick(next, ms);
        await wait(ms);
        t = performance.now() - start; // real time, since timers run a little late
        ms = 40 + Math.min(1, t / spin) ** 3 * 480;
      }
    }
    const r = await settled;
    if (r.ok) {
      // Final slow step lands on the real winner, then the celebration starts on that same name.
      if (!reduceRef.current) { tick(r.winner.name, LAST_TICK); await wait(LANDING); }
      setName(r.winner.name);
      setPhase("win");
      fanfare();
      applause();
      announce(r.winner.name);
      burst();
    } else {
      setName(PLACEHOLDER, true);
      setPhase("idle");
    }
    return r;
  }, [remaining, setName, tone, fanfare, applause, announce, burst]);

  const draw = useCallback(async () => {
    if (busyRef.current || eligible === 0) return;
    busyRef.current = true;
    setBusy(true);
    setLabel({ text: "" });
    const res = await roll(drawWinner(), duration);
    if (res.ok) {
      setWinners((w) => [...w, res.winner]);
      setLabel({ text: "Congratulations!" });
    } else {
      setLabel({ text: res.error, err: true });
    }
    busyRef.current = false;
    setBusy(false);
  }, [eligible, duration, roll]);

  /* ---------- drawer, full screen, keys ---------- */
  const openDrawer = useCallback((v: boolean) => {
    setDrawer(v);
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

  return (
    <div className={`draw-root${phase === "rolling" ? " is-rolling" : ""}`}>
      <div className="dots" />
      <div className="beam" />
      <canvas ref={canvasRef} />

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
              <div className={`label${label.err ? " err" : ""}`} aria-live="polite">
                {label.text || (phase === "idle" && eligible > 0 ? "Press Draw to begin" : "")}
              </div>
              <div className="name ph" ref={nameRef}>{PLACEHOLDER}</div>
            </div>
          </div>
        </div>
        <div className="controls">
          <div className="stat"><b>{eligible.toLocaleString()}</b><span>Total names remaining</span></div>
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
            <label htmlFor="dur">Roll length</label>
            <select id="dur" value={duration} onChange={(e) => setDuration(+e.target.value)}>
              <option value={3000}>Short (3s)</option>
              <option value={5000}>Normal (5s)</option>
              <option value={8000}>Long (8s)</option>
            </select>
          </div>
          <label className="chk"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Sound effects and applause</label>
          <label className="chk"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Say &quot;Congratulations&quot; and the winner&apos;s name</label>
          <p style={{ color: "#4a5a86", fontSize: 13, margin: "6px 0 0" }}>Shortcuts: Space or Enter to draw, F for full screen, S for settings.</p>
        </section>

        <section>
          <h3>Winners</h3>
          {winners.length ? (
            <ol className="list">
              {winners.map((w, i) => (
                <li key={w.id}>
                  <span className="num">{i + 1}</span>
                  <em>{w.name}</em>
                </li>
              ))}
            </ol>
          ) : <p className="empty">No winners yet.</p>}
        </section>

        <section className="dlinks">
          <Link href="/admin">Admin: manage names and winners</Link>
        </section>
      </aside>
    </div>
  );
}
