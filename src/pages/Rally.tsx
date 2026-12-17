import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Brush, Flag, Ghost, Paintbrush, Play, RotateCcw, Trophy, Undo2, Volume2, VolumeX } from "lucide-react";
import { dayKey, makeTrack, Track } from "@/rally/sim/track";
import { HZ, KEY_DOWN, KEY_LEFT, KEY_RIGHT, KEY_UP, decodeInputs, encodeInputs, formatTime, RULES_VERSION } from "@/rally/sim/car";
import { PaintJob, PATTERNS, Pattern, SWATCHES } from "@/rally/paint";
import { Garage } from "@/rally/garage";
import { GhostRun, Hud, RallyRace } from "@/rally/race";
import { Board, fetchBoard, fetchGhost, playerId, submitRun } from "@/rally/api";
import { loadName, saveName } from "@/games/shell";

const btn = "rounded-xl px-4 py-2.5 font-bold transition active:scale-[0.97] disabled:opacity-40";
const panel = "rounded-2xl border border-white/15 bg-[#0d1b2c]/80 backdrop-blur-md";
const DISPLAY = { fontFamily: "'Orbitron', sans-serif" };

interface Pb {
  ticks: number;
  splits: number[];
  inputs: string;
}
// Personal bests are kept per rules version: runs from older rules can't be replayed.
const pbKey = (day: string) => `pepe-rally/pb/${day}/v${RULES_VERSION}`;
const loadPb = (day: string): Pb | null => {
  try {
    const j = JSON.parse(localStorage.getItem(pbKey(day)) || "null");
    return j && typeof j.ticks === "number" ? j : null;
  } catch {
    return null;
  }
};
const savePb = (day: string, pb: Pb) => {
  try {
    localStorage.setItem(pbKey(day), JSON.stringify(pb));
  } catch {
    /* ignore */
  }
};
const LS_GHOSTS = "pepe-rally/ghosts";

const PATTERN_NAME: Record<Pattern, string> = {
  plain: "Plain",
  racing: "Racing stripes",
  side: "Side stripe",
  checker: "Checkered",
  split: "Two-tone",
  flames: "Flames",
};

const niceDay = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

/* ------------------------------------------------------------------ */

const Swatches = ({ value, onPick }: { value: string; onPick: (c: string) => void }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {SWATCHES.map((c) => (
      <button
        key={c}
        aria-label={`Colour ${c}`}
        onClick={() => onPick(c)}
        className={`h-7 w-7 rounded-full border-2 transition ${value.toLowerCase() === c ? "scale-110 border-white" : "border-white/20"}`}
        style={{ background: c }}
      />
    ))}
    <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border-2 border-dashed border-white/40" title="Any colour">
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <span className="flex h-full w-full items-center justify-center text-xs">+</span>
    </label>
  </div>
);

/** A saved run being watched back. */
interface Watch {
  rank: number;
  name: string;
  color: string;
  ticks: number;
  inputs: Uint8Array;
}

const WatchBtn = ({ rank, onWatch }: { rank: number; onWatch?: (rank: number) => void }) =>
  onWatch && rank <= 100 ? (
    <button
      className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-bold text-[#cfe0f4] hover:bg-white/25"
      title="Watch this run"
      onClick={() => onWatch(rank)}
    >
      <Play size={11} className="inline" /> Watch
    </button>
  ) : null;

const Leaderboard = ({
  board,
  me,
  error,
  compact = false,
  onWatch,
}: {
  board: Board | null;
  me: string;
  error: string | null;
  compact?: boolean;
  onWatch?: (rank: number) => void;
}) => {
  if (error) return <p className="text-sm text-[#ffb4a8]">{error}</p>;
  if (!board) return <p className="text-sm text-[#a9c4e0]">Loading the leaderboard…</p>;
  if (!board.entries.length) return <p className="text-sm text-[#a9c4e0]">No times yet today — be the first!</p>;
  const rows = board.entries.slice(0, compact ? 8 : 50);
  const mine = board.me && !rows.some((r) => r.player === me) ? board.me : null;
  return (
    <div>
      <ol className="space-y-1">
        {rows.map((e) => (
          <li
            key={e.player}
            className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${e.player === me ? "bg-[#f5d37a]/20 text-[#fff1c4]" : "bg-white/5"}`}
          >
            <span className="w-6 text-right font-bold text-[#a9c4e0]">{e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : e.rank === 3 ? "🥉" : e.rank}</span>
            <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ background: e.color }} />
            <span className="min-w-0 flex-1 truncate">{e.name}</span>
            <span className="font-mono tabular-nums">{formatTime(e.ticks)}</span>
            <WatchBtn rank={e.rank} onWatch={onWatch} />
          </li>
        ))}
        {mine && (
          <>
            <li className="text-center text-xs text-[#a9c4e0]">⋯</li>
            <li className="flex items-center gap-2 rounded-lg bg-[#f5d37a]/20 px-2 py-1 text-sm text-[#fff1c4]">
              <span className="w-6 text-right font-bold">{mine.rank}</span>
              <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ background: mine.color }} />
              <span className="min-w-0 flex-1 truncate">{mine.name}</span>
              <span className="font-mono tabular-nums">{formatTime(mine.ticks)}</span>
              <WatchBtn rank={mine.rank} onWatch={onWatch} />
            </li>
          </>
        )}
      </ol>
      <p className="mt-2 text-right text-[11px] text-[#a9c4e0]">{board.total} driver{board.total === 1 ? "" : "s"} today</p>
    </div>
  );
};

/* ------------------------------------------------------------------ */

const Minimap = ({ track, hud }: { track: Track; hud: Hud | null }) => {
  const geo = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < track.n; i++) {
      minX = Math.min(minX, track.x[i]);
      maxX = Math.max(maxX, track.x[i]);
      minZ = Math.min(minZ, track.z[i]);
      maxZ = Math.max(maxZ, track.z[i]);
    }
    const size = Math.max(maxX - minX, maxZ - minZ) * 1.08;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const px = (x: number) => ((x - cx) / size + 0.5) * 100;
    const pz = (z: number) => ((z - cz) / size + 0.5) * 100;
    let d = "";
    for (let i = 0; i < track.n; i += 4) d += `${i ? "L" : "M"}${px(track.x[i]).toFixed(1)},${pz(track.z[i]).toFixed(1)}`;
    const cps = track.checkpoints.map((s) => {
      const i = Math.min(track.n - 1, Math.round(s / 2));
      return [px(track.x[i]), pz(track.z[i])];
    });
    return { d, px, pz, cps };
  }, [track]);
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-label="Track map">
      <path d={geo.d} fill="none" stroke="rgba(10,20,35,0.7)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      <path d={geo.d} fill="none" stroke="#eaf4ff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      {geo.cps.map(([x, y], k) => (
        <circle
          key={k}
          cx={x}
          cy={y}
          r={k === geo.cps.length - 1 ? 3 : 2.2}
          fill={k === geo.cps.length - 1 ? "#e63946" : hud && hud.cp > k ? "#2ec4b6" : "#9fb3c8"}
          stroke="#0d1b2c"
          strokeWidth={0.8}
        />
      ))}
      {hud?.ghosts.map((g) => <circle key={g.id} cx={geo.px(g.x)} cy={geo.pz(g.z)} r={2} fill={g.color} opacity={0.7} />)}
      {hud && <circle cx={geo.px(hud.x)} cy={geo.pz(hud.z)} r={3.2} fill="#f5d37a" stroke="#1b1604" strokeWidth={1} />}
    </svg>
  );
};

const TouchPad = ({ race }: { race: RallyRace | null }) => {
  const bits = useRef(0);
  const set = (bit: number, on: boolean) => {
    bits.current = on ? bits.current | bit : bits.current & ~bit;
    race?.setTouchKeys(bits.current);
  };
  const pad = (bit: number, label: string, cls = "") => (
    <button
      className={`pointer-events-auto flex h-16 w-16 select-none items-center justify-center rounded-2xl border border-white/30 bg-black/35 text-2xl text-white active:bg-white/25 ${cls}`}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        set(bit, true);
      }}
      onPointerUp={() => set(bit, false)}
      onPointerCancel={() => set(bit, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex items-end justify-between px-4">
      <div className="flex gap-3">
        {pad(KEY_LEFT, "◀")}
        {pad(KEY_RIGHT, "▶")}
      </div>
      <div className="flex flex-col items-center gap-3">
        {pad(KEY_UP, "▲", "h-20 w-20 bg-[#1f7a3c]/50")}
        {pad(KEY_DOWN, "▼")}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

const GarageScreen = ({
  paint,
  track,
  name,
  setName,
  board,
  boardError,
  pb,
  onRace,
  onWatch,
}: {
  paint: PaintJob;
  track: Track;
  name: string;
  setName: (n: string) => void;
  board: Board | null;
  boardError: string | null;
  pb: Pb | null;
  onRace: () => void;
  onWatch: (rank: number) => void;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const garage = useRef<Garage | null>(null);
  const [, force] = useState(0);
  const refresh = () => force((n) => n + 1);
  const [brushOn, setBrushOn] = useState(false);
  const [brushColor, setBrushColor] = useState("#ffffff");
  const [brushSize, setBrushSize] = useState(14);
  const L = paint.livery;

  useEffect(() => {
    if (!host.current) return;
    const g = new Garage(host.current, paint);
    garage.current = g;
    return () => {
      g.dispose();
      garage.current = null;
    };
  }, [paint]);
  useEffect(() => {
    const g = garage.current;
    if (!g) return;
    g.painting = brushOn;
    g.brushColor = brushColor;
    g.brushSize = brushSize;
  }, [brushOn, brushColor, brushSize]);

  const set = (patch: Parameters<PaintJob["set"]>[0]) => {
    paint.set(patch);
    paint.save();
    garage.current?.setLivery(paint.livery.accent, paint.livery.rims);
    refresh();
  };

  return (
    <div className="grid min-h-[calc(100vh-56px)] gap-3 p-3 lg:grid-cols-[1fr_380px]">
      <div className={`${panel} relative min-h-[340px] overflow-hidden lg:min-h-0`}>
        <div ref={host} className="absolute inset-0" />
        <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-black/40 px-2.5 py-1 text-xs text-white/90">
          {brushOn ? "🖌️ Drag on the car to paint · drag the snow to spin" : "Drag to spin the car"}
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-2">
          <button
            className={`${btn} ${brushOn ? "bg-[#f5d37a] text-[#1b1604]" : "bg-black/50 text-white"} flex items-center gap-1.5 text-sm`}
            onClick={() => setBrushOn((b) => !b)}
          >
            <Brush size={16} /> {brushOn ? "Brush on" : "Paint by hand"}
          </button>
          {brushOn && (
            <>
              <div className="rounded-xl bg-black/50 p-1.5">
                <Swatches value={brushColor} onPick={setBrushColor} />
              </div>
              <label className="flex items-center gap-2 rounded-xl bg-black/50 px-3 py-2 text-xs text-white">
                Size
                <input type="range" min={4} max={40} value={brushSize} onChange={(e) => setBrushSize(+e.target.value)} />
              </label>
              <label className="flex items-center gap-1.5 rounded-xl bg-black/50 px-3 py-2 text-xs text-white">
                <input
                  type="checkbox"
                  checked={paint.mirror}
                  onChange={(e) => {
                    paint.mirror = e.target.checked;
                    refresh();
                  }}
                />
                Both sides
              </label>
              <button className={`${btn} bg-black/50 text-sm text-white`} onClick={() => paint.undoLast()} title="Undo">
                <Undo2 size={16} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="space-y-3">
        <div className={`${panel} p-4`}>
          <label className="block text-xs font-semibold uppercase tracking-widest text-[#a9c4e0]">Driver name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            placeholder="e.g. Gligor"
            className="mt-1 w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2.5 text-lg outline-none focus:border-[#f5d37a]"
          />
          <div className="mt-4 space-y-3">
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-[#a9c4e0]">Body</p>
              <Swatches value={L.body} onPick={(c) => set({ body: c })} />
            </div>
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-[#a9c4e0]">Stripes & wing</p>
              <Swatches value={L.accent} onPick={(c) => set({ accent: c })} />
            </div>
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-[#a9c4e0]">Wheels</p>
              <Swatches value={L.rims} onPick={(c) => set({ rims: c })} />
            </div>
            <div>
              <p className="mb-1 text-xs uppercase tracking-widest text-[#a9c4e0]">Style</p>
              <div className="grid grid-cols-3 gap-1.5">
                {PATTERNS.map((p) => (
                  <button
                    key={p}
                    onClick={() => set({ pattern: p })}
                    className={`rounded-lg border px-2 py-1.5 text-xs ${L.pattern === p ? "border-[#f5d37a] bg-[#f5d37a]/20 text-[#fff1c4]" : "border-white/15 bg-white/5"}`}
                  >
                    {PATTERN_NAME[p]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-xs uppercase tracking-widest text-[#a9c4e0]">Number</p>
              <input
                value={L.number}
                onChange={(e) => set({ number: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 2) })}
                className="w-16 rounded-lg border border-white/20 bg-black/30 px-2 py-1 text-center font-bold outline-none focus:border-[#f5d37a]"
              />
              <button className="ml-auto text-xs text-[#a9c4e0] underline" onClick={() => set({})} title="Start over from the colours and style above">
                Wash off hand paint
              </button>
            </div>
          </div>
          <button
            className={`${btn} mt-4 w-full bg-[#f5d37a] py-3.5 text-lg text-[#1b1604]`}
            disabled={!name.trim()}
            onClick={() => {
              paint.save();
              onRace();
            }}
          >
            <Flag size={18} className="mr-2 inline" />
            {name.trim() ? "Race today's track" : "Type a name to race"}
          </button>
          <p className="mt-2 text-center text-xs text-[#a9c4e0]">
            {niceDay(track.day)} · {(track.finish / 1000).toFixed(1)} km · new track every midnight
            {pb && (
              <>
                <br />
                Your best today: <b className="font-mono text-[#fff1c4]">{formatTime(pb.ticks)}</b>
              </>
            )}
          </p>
        </div>
        <div className={`${panel} p-4`}>
          <p className="mb-2 flex items-center gap-2 font-bold text-[#eaf4ff]">
            <Trophy size={16} className="text-[#f5d37a]" /> Today's fastest
          </p>
          <Leaderboard board={board} me={playerId()} error={boardError} compact onWatch={onWatch} />
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

type Result = { ticks: number; newPb: boolean; prevPb: number | null; status: "sending" | "sent" | "failed"; rank?: number; error?: string };

const RaceScreen = ({
  paint,
  track,
  name,
  board,
  boardError,
  reloadBoard,
  onGarage,
  watch,
  onWatch,
  onRaceSelf,
}: {
  paint: PaintJob;
  track: Track;
  name: string;
  board: Board | null;
  boardError: string | null;
  reloadBoard: () => void;
  onGarage: () => void;
  /** Set when watching someone's saved run instead of racing. */
  watch: Watch | null;
  onWatch: (rank: number) => void;
  onRaceSelf: () => void;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const [race, setRace] = useState<RallyRace | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [split, setSplit] = useState<{ k: number; delta: number | null; at: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [muted, setMuted] = useState(false);
  const [ghostPb, setGhostPb] = useState(true);
  const [ghostTop, setGhostTop] = useState(true);
  const leader = useRef<GhostRun | null>(null);
  const watchRef = useRef(watch);
  watchRef.current = watch;
  const raceRef = useRef<RallyRace | null>(null);
  const opts = useRef({ ghostPb, ghostTop });
  opts.current = { ghostPb, ghostTop };
  const pbRef = useRef<Pb | null>(loadPb(track.day));
  const touch = useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches, []);

  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(LS_GHOSTS) || "null");
      if (g) {
        setGhostPb(!!g.pb);
        setGhostTop(!!g.top);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const ghosts = useCallback((): GhostRun[] => {
    const out: GhostRun[] = [];
    const pb = pbRef.current;
    if (opts.current.ghostPb && pb) {
      const inputs = decodeInputs(pb.inputs);
      if (inputs) out.push({ id: "pb", label: `Your best ${formatTime(pb.ticks)}`, color: "#22d3ee", inputs });
    }
    const lead = leader.current;
    const mine = lead && pb && lead.inputs.length === decodeInputs(pb.inputs)?.length && encodeInputs(lead.inputs) === pb.inputs;
    if (opts.current.ghostTop && lead && !mine && !watchRef.current) out.push(lead);
    return out;
  }, []);

  // Keep the #1 ghost up to date: load it now, and again whenever the top time changes.
  const topTicks = board?.entries[0]?.ticks ?? null;
  useEffect(() => {
    if (topTicks === null) return;
    let live = true;
    fetchGhost(track.day, 1)
      .then((g) => {
        if (!live || !g) return;
        leader.current = { id: "top", label: `#1 ${g.name}`, color: g.color, inputs: g.inputs };
        if (opts.current.ghostTop) raceRef.current?.refreshGhosts();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [topTicks, track.day]);

  useEffect(() => {
    if (!host.current) return;
    // Watching someone else: their car in their colour, driven by their saved run.
    let canvas = paint.canvas;
    let livery: { accent: string; rims: string } = paint.livery;
    if (watch) {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = 8;
      const g = canvas.getContext("2d")!;
      g.fillStyle = watch.color;
      g.fillRect(0, 0, 8, 8);
      livery = { accent: "#ffffff", rims: "#e8eef6" };
    }
    const r = new RallyRace(host.current, track, canvas, livery, {
      hud: setHud,
      split: (k, ticks) => {
        const pb = pbRef.current;
        const delta = pb && pb.splits[k] !== undefined ? ticks - pb.splits[k] : null;
        setSplit({ k, delta, at: Date.now() });
        r.audio.checkpoint(delta === null ? null : delta <= 0);
      },
      finish: (ticks, inputs, splits) => {
        if (watch) {
          r.audio.finish(false);
          setResult({ ticks, newPb: false, prevPb: pbRef.current?.ticks ?? null, status: "sent", rank: watch.rank });
          return;
        }
        const prev = pbRef.current;
        const newPb = !prev || ticks < prev.ticks;
        if (newPb) {
          pbRef.current = { ticks, splits, inputs: encodeInputs(inputs) };
          savePb(track.day, pbRef.current);
        }
        r.audio.finish(newPb);
        setResult({ ticks, newPb, prevPb: prev?.ticks ?? null, status: "sending" });
        const clean = name.trim().slice(0, 16);
        submitRun(track.day, clean, paint.livery.body, inputs)
          .then((res) => {
            setResult((cur) =>
              cur && cur.ticks === ticks
                ? res.ok
                  ? { ...cur, status: "sent", rank: res.rank }
                  : { ...cur, status: "failed", error: res.error }
                : cur,
            );
            reloadBoard();
          })
          .catch(() => setResult((cur) => (cur && cur.ticks === ticks ? { ...cur, status: "failed", error: "Couldn't reach the leaderboard." } : cur)));
      },
      exit: onGarage,
      ghosts,
    }, [], watch?.inputs ?? null);
    setMuted(r.audio.muted);
    setRace(r);
    raceRef.current = r;
    return () => {
      raceRef.current = null;
      r.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, paint, watch]);

  // Clear the result panel when a new run starts.
  useEffect(() => {
    if (hud?.phase === "countdown" && result) setResult(null);
  }, [hud?.phase, result]);

  const toggleGhost = async (which: "pb" | "top") => {
    const next = { pb: which === "pb" ? !ghostPb : ghostPb, top: which === "top" ? !ghostTop : ghostTop };
    if (which === "top" && next.top && !leader.current) {
      const g = await fetchGhost(track.day, 1).catch(() => null);
      if (g) leader.current = { id: "top", label: `#1 ${g.name}`, color: g.color, inputs: g.inputs };
    }
    setGhostPb(next.pb);
    setGhostTop(next.top);
    opts.current = { ghostPb: next.pb, ghostTop: next.top };
    try {
      localStorage.setItem(LS_GHOSTS, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    if (which === "top" && next.top) race?.refreshGhosts();
    else race?.restart();
  };

  const showSplit = split && Date.now() - split.at < 2600;
  const pb = pbRef.current;
  const cpCount = track.checkpoints.length;

  return (
    <div className="fixed inset-0 bg-black text-white">
      <div ref={host} className="absolute inset-0" />

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex gap-2">
            <button className={`${btn} bg-black/45 px-3 text-sm`} onClick={onGarage} title="Paint shop (Esc)">
              <Paintbrush size={16} className="mr-1 inline" /> Garage
            </button>
            <button className={`${btn} bg-black/45 px-3 text-sm`} onClick={() => race?.restart()} title="Restart (R)">
              <RotateCcw size={16} />
            </button>
            <button
              className={`${btn} bg-black/45 px-3 text-sm`}
              onClick={() => {
                race?.audio.setMuted(!muted);
                setMuted(!muted);
              }}
              title="Sound"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
          <div className="flex gap-2 text-xs">
            <button className={`rounded-lg px-2 py-1 ${ghostPb ? "bg-white/25" : "bg-black/40 text-white/60"}`} onClick={() => toggleGhost("pb")}>
              <Ghost size={12} className="mr-1 inline" />
              My best
            </button>
            <button
              className={`rounded-lg px-2 py-1 ${ghostTop ? "bg-white/25" : "bg-black/40 text-white/60"} ${watch ? "hidden" : ""}`}
              onClick={() => toggleGhost("top")}
            >
              <Ghost size={12} className="mr-1 inline" />
              #1 today
            </button>
          </div>
        </div>

        <div className="text-center">
          <div className="rounded-2xl bg-black/40 px-4 py-1.5 text-3xl font-black tabular-nums tracking-wider sm:text-4xl" style={DISPLAY}>
            {formatTime(hud?.ticks ?? 0)}
          </div>
          <div className="mt-1 text-xs text-white/80">
            Checkpoint {Math.min(hud?.cp ?? 0, cpCount - 1)}/{cpCount - 1}
            {pb && <span className="ml-2">· best {formatTime(pb.ticks)}</span>}
          </div>
          {watch && (
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#7c3aed]/80 px-3 py-1 text-sm font-bold">
              <Play size={13} /> Replay · #{watch.rank} {watch.name} · {formatTime(watch.ticks)}
            </div>
          )}
          {showSplit && split && (
            <div
              className={`mt-1 inline-block rounded-lg px-3 py-1 text-lg font-black tabular-nums ${
                split.delta === null ? "bg-[#2ec4b6]/80" : split.delta <= 0 ? "bg-[#1f9d55]/85" : "bg-[#d62828]/85"
              }`}
              style={DISPLAY}
            >
              {split.delta === null ? `CP ${split.k + 1}` : `${split.delta <= 0 ? "−" : "+"}${(Math.abs(split.delta) / HZ).toFixed(3)}`}
            </div>
          )}
        </div>

        <div className="pointer-events-none h-28 w-28 rounded-2xl bg-black/35 p-1.5 sm:h-40 sm:w-40">
          <Minimap track={track} hud={hud} />
        </div>
      </div>

      {/* Progress bar */}
      <div className="pointer-events-none absolute inset-x-6 top-[7.2rem] sm:inset-x-[20%] sm:top-[6.8rem]">
        <div className="relative h-1.5 rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[#f5d37a]" style={{ width: `${(hud?.progress ?? 0) * 100}%` }} />
          {track.checkpoints.map((s, k) => (
            <span
              key={k}
              className={`absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded ${k === cpCount - 1 ? "bg-[#e63946]" : (hud?.cp ?? 0) > k ? "bg-[#2ec4b6]" : "bg-white/60"}`}
              style={{ left: `${(s / track.finish) * 100}%` }}
            />
          ))}
        </div>
      </div>

      {/* Countdown */}
      {hud?.phase === "countdown" && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-8xl font-black text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]" style={DISPLAY}>
            {Math.ceil(hud.countdown)}
          </div>
          <p className="mt-3 rounded-xl bg-black/45 px-4 py-2 text-sm">W gas · S brake · A/D steer · R restart · Esc garage</p>
        </div>
      )}
      {hud?.phase === "racing" && hud.ticks < HZ * 0.8 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="text-8xl font-black text-[#7dff9a] drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]" style={DISPLAY}>
            GO!
          </div>
        </div>
      )}
      {hud?.wrongWay && hud.phase === "racing" && (
        <div className="pointer-events-none absolute inset-x-0 top-1/3 text-center">
          <span className="rounded-2xl bg-[#d62828]/85 px-6 py-3 text-3xl font-black" style={DISPLAY}>
            WRONG WAY
          </span>
        </div>
      )}

      {/* Speed */}
      <div className={`pointer-events-none absolute ${touch ? "bottom-28" : "bottom-4"} left-1/2 -translate-x-1/2 text-center`}>
        <div className="text-5xl font-black tabular-nums drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]" style={DISPLAY}>
          {Math.round((hud?.speed ?? 0) * 3.6)}
        </div>
        <div className="text-xs tracking-widest text-white/80">KM/H</div>
      </div>
      {!touch && (
        <p className="pointer-events-none absolute bottom-4 left-4 hidden text-xs text-white/70 sm:block">W/S gas & brake · A/D steer · R restart · Esc garage</p>
      )}
      {touch && !watch && hud?.phase !== "finished" && <TouchPad race={race} />}

      {/* Finish */}
      {result && hud?.phase === "finished" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 p-4">
          <div className={`${panel} w-full max-w-md p-5`}>
            <p className="text-center text-sm uppercase tracking-widest text-[#a9c4e0]">
              {watch ? `#${watch.rank} ${watch.name}'s run` : result.newPb ? "New personal best!" : "Finished"}
            </p>
            <p className="text-center text-5xl font-black tabular-nums text-[#fff1c4]" style={DISPLAY}>
              {formatTime(result.ticks)}
            </p>
            {result.prevPb !== null && (
              <p className={`text-center text-sm font-bold ${result.ticks <= result.prevPb ? "text-[#7dff9a]" : "text-[#ffb4a8]"}`}>
                {result.ticks <= result.prevPb ? "−" : "+"}
                {(Math.abs(result.ticks - result.prevPb) / HZ).toFixed(3)} vs your best
              </p>
            )}
            <p className={`mt-1 text-center text-sm text-[#cfe0f4] ${watch ? "hidden" : ""}`}>
              {result.status === "sending"
                ? "Checking your run…"
                : result.status === "sent"
                  ? `You're #${result.rank} today`
                  : `Not on the leaderboard: ${result.error}`}
            </p>
            <div className="mt-4 max-h-[38vh] overflow-y-auto">
              <Leaderboard board={board} me={playerId()} error={boardError} onWatch={onWatch} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {watch ? (
                <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={onRaceSelf}>
                  <Flag size={16} className="mr-1 inline" /> Race it yourself
                </button>
              ) : (
                <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={() => race?.restart()}>
                  <RotateCcw size={16} className="mr-1 inline" /> Again (R)
                </button>
              )}
              <button className={`${btn} border border-white/25 bg-white/5`} onClick={onGarage}>
                <Paintbrush size={16} className="mr-1 inline" /> Garage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */

const Rally = () => {
  const [day, setDay] = useState(() => dayKey(new Date()));
  const track = useMemo(() => makeTrack(day), [day]);
  const paint = useMemo(() => new PaintJob(), []);
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<"garage" | "race">("garage");
  const [name, setNameState] = useState(loadName);
  const [board, setBoard] = useState<Board | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [watch, setWatch] = useState<Watch | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);

  const startWatch = useCallback(
    async (rank: number) => {
      setWatchError(null);
      const g = await fetchGhost(day, rank).catch(() => null);
      if (!g) {
        setWatchError("Couldn't load that run — try again in a moment.");
        return;
      }
      setWatch({ rank, name: g.name, color: g.color, ticks: g.ticks, inputs: g.inputs });
      setScreen("race");
    },
    [day],
  );

  useEffect(() => {
    paint.restore().then(() => setReady(true));
  }, [paint]);
  useEffect(() => {
    const prev = document.title;
    document.title = "Pepe Rally ❄️";
    return () => {
      document.title = prev;
    };
  }, []);
  // Roll over to the new track at midnight (only while in the garage).
  useEffect(() => {
    const id = setInterval(() => {
      const d = dayKey(new Date());
      if (d !== day && screen === "garage") setDay(d);
    }, 30000);
    return () => clearInterval(id);
  }, [day, screen]);

  const reloadBoard = useCallback(() => {
    fetchBoard(day, playerId())
      .then((b) => {
        setBoard(b);
        setBoardError(null);
      })
      .catch(() => setBoardError("The leaderboard is offline right now — your times are still saved on this device."));
  }, [day]);
  useEffect(() => {
    setBoard(null);
    reloadBoard();
    const id = setInterval(reloadBoard, 45000);
    return () => clearInterval(id);
  }, [reloadBoard]);

  const setName = (n: string) => {
    setNameState(n);
    saveName(n.trim().slice(0, 16));
  };

  if (screen === "race")
    return (
      <RaceScreen
        paint={paint}
        track={track}
        name={name}
        board={board}
        boardError={boardError}
        reloadBoard={reloadBoard}
        onGarage={() => {
          setWatch(null);
          setScreen("garage");
        }}
        watch={watch}
        onWatch={startWatch}
        onRaceSelf={() => setWatch(null)}
      />
    );

  return (
    <div className="min-h-screen text-[#eaf4ff]" style={{ background: "linear-gradient(180deg,#0b1d2e 0%,#132c47 55%,#1d3d5e 100%)", fontFamily: "'Exo 2', sans-serif" }}>
      <div className="flex h-14 items-center justify-between px-4">
        <Link to="/play" className="inline-flex items-center gap-1 text-sm text-[#a9c4e0] hover:text-white">
          <ArrowLeft size={16} /> Lobby
        </Link>
        <h1 className="text-xl font-black uppercase tracking-[0.2em] text-[#eaf4ff]" style={DISPLAY}>
          ❄️ Pepe Rally
        </h1>
        <span className="w-14" />
      </div>
      {watchError && <p className="mx-auto max-w-md rounded-lg bg-[#d62828]/30 px-3 py-2 text-center text-sm">{watchError}</p>}
      {ready ? (
        <GarageScreen
          paint={paint}
          track={track}
          name={name}
          setName={setName}
          board={board}
          boardError={boardError}
          pb={loadPb(day)}
          onRace={() => {
            setWatch(null);
            setScreen("race");
          }}
          onWatch={startWatch}
        />
      ) : (
        <p className="p-8 text-center text-[#a9c4e0]">Warming up the engine…</p>
      )}
    </div>
  );
};

export default Rally;
