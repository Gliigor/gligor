import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BadgeCheck,
  Brush,
  Check,
  Flag,
  Ghost,
  Home,
  LogOut,
  Mail,
  Music,
  SkipForward,
  Paintbrush,
  Pencil,
  Play,
  RotateCcw,
  Trophy,
  Undo2,
  User,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { dayKey, makeTrack, Track } from "@/rally/sim/track";
import { HZ, KEY_DOWN, KEY_LEFT, KEY_RIGHT, KEY_UP, decodeInputs, encodeInputs, formatGap, formatTime, replay, rulesFor } from "@/rally/sim/car";
import { MEDALS, Medal, medalFor, medalInfo, medalTimes, parTicks } from "@/rally/sim/medals";
import { PaintJob, PATTERNS, Pattern, SWATCHES } from "@/rally/paint";
import { Garage } from "@/rally/garage";
import { GhostRun, Hud, RallyRace } from "@/rally/race";
import {
  AccountInfo,
  Board,
  BoardEntry,
  fetchBoard,
  fetchGhost,
  fetchHall,
  fetchMe,
  fetchProfile,
  HallRow,
  logout,
  playerId,
  Profile,
  requestLogin,
  setAccountName,
  submitRun,
  verifyCode,
  verifyLogin,
} from "@/rally/api";
import { crossingTimes, recordedTimes, sectors, toFinish, standings, type Sector } from "@/rally/timing";
import { themeFor } from "@/rally/themes";
import { loadName, saveName } from "@/games/shell";

const btn = "rounded-xl px-4 py-2.5 font-bold transition active:scale-[0.97] disabled:opacity-40";
const panel = "rounded-2xl border border-white/15 bg-[#0d1b2c]/80 backdrop-blur-md";
const DISPLAY = { fontFamily: "'Orbitron', sans-serif" };

interface Pb {
  ticks: number;
  splits: number[];
  inputs: string;
}
/** Checkpoint times (to the thousandth) and speeds of your saved best, worked out by replaying its key presses. */
function timedPb(track: Track, pb: Pb | null): { splits: number[]; speeds: number[] } | null {
  const keys = pb && decodeInputs(pb.inputs);
  if (!keys) return null;
  const r = replay(track, keys);
  return { splits: r.exactSplits, speeds: r.splitSpeeds };
}
/** A checkpoint gap in seconds, to the thousandth. */
const gap3 = (ticks: number) => {
  const v = (Math.abs(ticks) / HZ).toFixed(3);
  return `${v === "0.000" ? "±" : ticks < 0 ? "−" : "+"}${v}`;
};
const kmh = (ms: number) => Math.round(ms * 3.6);
/** "+6" / "−4" km/h, or "±0". */
const kmhGap = (d: number) => (d === 0 ? "±0" : `${d > 0 ? "+" : "−"}${Math.abs(d)}`);

// Personal bests are kept per rules version: runs from older rules can't be replayed.
const pbKey = (day: string) => `pepe-rally/pb/${day}/v${rulesFor(day)}`;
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
  new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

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

type RunMode = "watch" | "race";
type WhoRef = { player: string; rank: number };
type OnRun = (who: WhoRef, mode: RunMode) => void;
type SavedRun = WhoRef & {
  name: string;
  color: string;
  ticks: number;
  inputs: Uint8Array;
  splits: number[];
  speeds: number[];
  mode: RunMode;
};

const RunActions = ({ who, own, onRun }: { who: WhoRef; own: boolean; onRun: OnRun }) => (
  <div className="flex shrink-0 gap-1">
    <button
      className="rounded-lg bg-white/10 px-2 py-2 text-xs font-bold text-[#cfe0f4] hover:bg-white/25"
      title="Watch this run"
      onClick={() => onRun(who, "watch")}
    >
      <Play size={12} className="inline" /> Watch
    </button>
    {!own && (
      <button
        className="rounded-lg bg-[#f5d37a]/15 px-2 py-2 text-xs font-bold text-[#f5d37a] hover:bg-[#f5d37a]/30"
        title="Race this ghost alongside your best"
        onClick={() => onRun(who, "race")}
      >
        <Ghost size={13} className="inline" /> Race
      </button>
    )}
  </div>
);

const MedalIcon = ({ medal, size = "text-base" }: { medal: Medal | null; size?: string }) =>
  medal ? (
    <span className={size} title={medalInfo(medal).label}>
      {medalInfo(medal).icon}
    </span>
  ) : (
    <span className={`${size} opacity-0`}>·</span>
  );

/** 1st, 2nd and 3rd as coloured badges (the medal icons are for medal times). */
const RankBadge = ({ rank }: { rank: number }) => {
  const c =
    rank === 1 ? "bg-[#f5d37a] text-[#1b1604]" : rank === 2 ? "bg-[#d6dde6] text-[#1d1f24]" : rank === 3 ? "bg-[#d9935a] text-[#1b1004]" : "text-[#a9c4e0]";
  return <span className={`inline-flex h-5 min-w-[1.5rem] items-center justify-center rounded-md px-1 text-xs font-black ${c}`}>{rank}</span>;
};

const MedalTargets = ({ par, ticks }: { par: number; ticks?: number | null }) => {
  const m = medalTimes(par);
  const cut: Record<Medal, string> = {
    elite: `< ${formatTime(m.elite)}`,
    gold: `< ${formatTime(m.gold)}`,
    silver: `< ${formatTime(m.silver)}`,
    bronze: "finish",
  };
  const mine = ticks ? medalFor(ticks, par) : null;
  return (
    <div className="grid grid-cols-4 gap-1 text-center">
      {MEDALS.map((x) => (
        <div
          key={x.id}
          className={`rounded-lg border px-1 py-1 ${mine === x.id ? "border-white/70 bg-white/15" : "border-white/10 bg-black/20"}`}
          title={x.label}
        >
          <div className="text-lg leading-none">{x.icon}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: x.color }}>
            {x.label}
          </div>
          <div className="font-mono text-[11px] text-[#cfe0f4]">{cut[x.id]}</div>
        </div>
      ))}
    </div>
  );
};

const Leaderboard = ({
  board,
  me,
  error,
  compact = false,
  par,
  onRun,
  onProfile,
}: {
  board: Board | null;
  me: string;
  error: string | null;
  compact?: boolean;
  par: number;
  onRun: OnRun;
  onProfile?: (player: string) => void;
}) => {
  if (error) return <p className="text-sm text-[#ffb4a8]">{error}</p>;
  if (!board) return <p className="text-sm text-[#a9c4e0]">Loading the leaderboard…</p>;
  if (!board.entries.length) return <p className="text-sm text-[#a9c4e0]">No times yet today — be the first!</p>;
  const rows = board.entries.slice(0, compact ? 8 : 50);
  const mine = board.me && !rows.some((r) => r.player === me) ? board.me : null;
  const row = (e: BoardEntry) => (
    <li key={e.player} className={`flex flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded-lg px-2 py-1.5 text-sm ${e.player === me ? "bg-[#f5d37a]/20 text-[#fff1c4]" : "bg-white/5"}`}>
      <RankBadge rank={e.rank} />
      <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ background: e.color }} />
      <button
        className="min-w-[5rem] flex-1 truncate text-left hover:underline disabled:no-underline"
        title="See this driver's profile"
        disabled={!onProfile}
        onClick={() => onProfile?.(e.player)}
      >
        {e.name}
      </button>
      <MedalIcon medal={medalFor(e.ticks, par)} />
      <span className="font-mono tabular-nums">{formatTime(e.ticks)}</span>
      <RunActions who={e} own={e.player === me} onRun={onRun} />
    </li>
  );
  return (
    <div>
      <ol className="space-y-1">
        {rows.map(row)}
        {mine && (
          <>
            <li className="text-center text-xs text-[#a9c4e0]">⋯</li>
            {row(mine)}
          </>
        )}
      </ol>
      <p className="mt-2 text-right text-[11px] text-[#a9c4e0]">
        {board.total} driver{board.total === 1 ? "" : "s"} today
      </p>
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
      {hud?.ghosts.map((g) => (
        <circle key={g.id} cx={geo.px(g.x)} cy={geo.pz(g.z)} r={2} fill={g.color} opacity={0.7} />
      ))}
      {hud && <circle cx={geo.px(hud.x)} cy={geo.pz(hud.z)} r={3.2} fill="#f5d37a" stroke="#1b1604" strokeWidth={1} />}
    </svg>
  );
};

/**
 * While racing, the page must never zoom or scroll: not with two thumbs on a phone,
 * nor with a mouse wheel, touchpad or arrow keys on a computer.
 * Locks the viewport scale, blocks iOS pinch gestures and two-finger moves (one finger
 * can still scroll the finish list), and puts everything back when the race screen closes.
 */
const useNoZoom = () => {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = meta?.content;
    if (meta) meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
    const stop = (e: Event) => e.preventDefault();
    const multi = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const html = document.documentElement;
    const prevOverscroll = html.style.overscrollBehavior;
    const prevOverflow = [html.style.overflow, document.body.style.overflow];
    html.style.overscrollBehavior = "none";
    // The race fills the screen: no page scrolling behind it (mouse wheel, arrow keys, touchpad).
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    window.scrollTo(0, 0);
    document.addEventListener("gesturestart", stop, { passive: false });
    document.addEventListener("gesturechange", stop, { passive: false });
    document.addEventListener("touchmove", multi, { passive: false });
    return () => {
      if (meta && before !== undefined) meta.content = before;
      html.style.overscrollBehavior = prevOverscroll;
      [html.style.overflow, document.body.style.overflow] = prevOverflow;
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
      document.removeEventListener("touchmove", multi);
    };
  }, []);
};

const TouchPad = ({ race }: { race: RallyRace | null }) => {
  useEffect(() => () => race?.touch.clear(), [race]);
  const release = (e: React.PointerEvent<HTMLButtonElement>) => race?.touch.release(e.pointerId);
  const pad = (bit: number, label: string, cls = "") => (
    <button
      className={`pointer-events-auto flex h-16 w-16 touch-none select-none items-center justify-center rounded-2xl border border-white/30 bg-black/35 text-2xl text-white active:bg-white/25 ${cls}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        race?.pressControl(e.pointerId, bit);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex items-end justify-between px-4">
      <div className="flex flex-col items-start gap-3">
        <button
          className="pointer-events-auto flex h-11 touch-none select-none items-center gap-1.5 rounded-2xl border border-white/30 bg-black/35 px-3 text-xs font-bold text-white active:bg-white/25"
          onPointerDown={() => race?.respawn()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Flag size={16} /> Last checkpoint
        </button>
        <div className="flex gap-3">
          {pad(KEY_LEFT, "◀")}
          {pad(KEY_RIGHT, "▶")}
        </div>
      </div>
      <div className="flex flex-col items-center gap-3">
        {pad(KEY_UP, "▲", "h-20 w-20 bg-[#1f7a3c]/50")}
        {pad(KEY_DOWN, "▼")}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

const shortDay = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

/** A driver's profile: podium days, medals, today's run checkpoint by checkpoint, and their history. */
const ProfilePanel = ({
  player,
  track,
  par,
  onClose,
  onRun,
}: {
  player: string;
  track: Track;
  par: number;
  onClose: () => void;
  onRun: OnRun;
}) => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [splits, setSplits] = useState<number[] | null>(null);
  const [speeds, setSpeeds] = useState<number[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isMe = player === playerId();
  const myPb = isMe ? null : loadPb(track.day);
  const myInputs = myPb?.inputs;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const myTiming = useMemo(() => timedPb(track, myPb), [track, myInputs]);
  const mySplits = myTiming?.splits ?? null;
  const mySpeeds = myTiming?.speeds ?? null;

  useEffect(() => {
    let live = true;
    fetchProfile(player)
      .then((p) => live && setProfile(p))
      .catch(() => live && setError("Couldn't load this profile — try again in a moment."));
    fetchGhost(track.day, { player })
      .then((g) => {
        if (!live || !g) return;
        const r = replay(track, g.inputs);
        setSplits(crossingTimes(r.exactSplits, g.ticks));
        setSpeeds(r.splitSpeeds);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [player, track]);

  const today = profile?.days.find((d) => d.day === track.day) ?? null;
  const medalCount = (m: Medal) => profile?.days.filter((d) => d.par && medalFor(d.ticks, d.par) === m).length ?? 0;
  const cpCount = track.checkpoints.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3" onClick={onClose}>
      <div
        className={`${panel} max-h-[92vh] w-full max-w-lg overflow-y-auto p-5 text-[#eaf4ff]`}
        style={{ fontFamily: "'Exo 2', sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 shrink-0 rounded-full border-2 border-white/40" style={{ background: profile?.color ?? "#9aa5b1" }} />
          <h2 className="min-w-0 flex-1 truncate text-2xl font-black" style={DISPLAY}>
            {profile?.name ?? "Driver"}
            {isMe && <span className="ml-2 rounded-md bg-[#f5d37a] px-1.5 py-0.5 align-middle text-xs text-[#1b1604]">YOU</span>}
            {profile?.member && (
              <span
                className="ml-2 inline-flex items-center gap-0.5 rounded-md bg-[#38bdf8]/25 px-1.5 py-0.5 align-middle text-xs text-[#bae6fd]"
                title="Has an account"
              >
                <BadgeCheck size={12} /> Member
              </span>
            )}
          </h2>
          <button className="rounded-lg bg-white/10 p-1.5 hover:bg-white/25" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {profile?.firstDay && (
          <p className="mt-1 text-sm text-[#a9c4e0]">
            Day #1: <b className="text-white">{shortDay(profile.firstDay)}</b>
          </p>
        )}
        {error && <p className="mt-3 text-sm text-[#ffb4a8]">{error}</p>}
        {!profile && !error && <p className="mt-3 text-sm text-[#a9c4e0]">Loading…</p>}
        {profile && (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ["1st", profile.podium.firsts, "bg-[#f5d37a] text-[#1b1604]"],
                  ["2nd", profile.podium.seconds, "bg-[#d6dde6] text-[#1d1f24]"],
                  ["3rd", profile.podium.thirds, "bg-[#d9935a] text-[#1b1004]"],
                ] as const
              ).map(([label, n, cls]) => (
                <div key={label} className="rounded-xl bg-black/25 p-2">
                  <div className={`mx-auto inline-block rounded-md px-2 text-xs font-black ${cls}`}>{label}</div>
                  <div className="text-2xl font-black" style={DISPLAY}>
                    {n}
                  </div>
                  <div className="text-[11px] text-[#a9c4e0]">day{n === 1 ? "" : "s"}</div>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-center gap-3 text-sm">
              {MEDALS.map((m) => (
                <span key={m.id} title={`${m.label} medals`}>
                  {m.icon} <b>{medalCount(m.id)}</b>
                </span>
              ))}
              <span className="text-[#a9c4e0]">
                · {profile.days.length} day
                {profile.days.length === 1 ? "" : "s"} raced
              </span>
            </div>

            <div className="mt-4 rounded-xl bg-black/25 p-3">
              <div className="flex items-center gap-2">
                <p className="flex-1 text-xs font-bold uppercase tracking-widest text-[#a9c4e0]">Today's run</p>
                {today && <RunActions who={{ player, rank: today.rank }} own={isMe} onRun={onRun} />}
              </div>
              {today ? (
                <>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="text-3xl font-black tabular-nums text-[#fff1c4]" style={DISPLAY}>
                      {formatTime(today.ticks)}
                    </span>
                    <MedalIcon medal={medalFor(today.ticks, par)} size="text-2xl" />
                    <span className="text-sm text-[#cfe0f4]">
                      #{today.rank} of {today.total}
                    </span>
                  </div>
                  {splits && (
                    <table className="mt-2 w-full text-xs tabular-nums sm:text-sm">
                      <thead>
                        <tr className="text-left text-[10px] uppercase tracking-wider text-[#a9c4e0] sm:text-[11px]">
                          <th className="font-semibold">CP</th>
                          <th className="text-right font-semibold">Time</th>
                          <th className="text-right font-semibold">Sector</th>
                          {mySplits && <th className="text-right font-semibold">vs you</th>}
                          {speeds && <th className="text-right font-semibold">km/h</th>}
                          {speeds && mySpeeds && <th className="text-right font-semibold">vs you</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {splits.slice(0, cpCount).map((t, k) => {
                          const sector = t - (k ? splits[k - 1] : 0);
                          const d = mySplits && mySplits[k] !== undefined ? t - mySplits[k] : null;
                          const v = speeds?.[k];
                          const dv = v !== undefined && mySpeeds && mySpeeds[k] !== undefined ? kmh(v) - kmh(mySpeeds[k]) : null;
                          return (
                            <tr key={k} className="border-t border-white/10">
                              <td className="py-0.5">{k === cpCount - 1 ? "🏁 Finish" : `CP ${k + 1}`}</td>
                              <td className="text-right font-mono">{formatTime(t)}</td>
                              <td className="text-right font-mono text-[#cfe0f4]">{formatGap(sector)}s</td>
                              {mySplits && (
                                <td className={`text-right font-mono font-bold ${d === null ? "" : d <= 0 ? "text-[#7dff9a]" : "text-[#ffb4a8]"}`}>
                                  {d === null ? "–" : `${d <= 0 ? "−" : "+"}${formatGap(d)}`}
                                </td>
                              )}
                              {speeds && <td className="text-right font-mono">{v === undefined ? "–" : kmh(v)}</td>}
                              {speeds && mySpeeds && (
                                <td className={`text-right font-mono font-bold ${dv === null || dv === 0 ? "" : dv > 0 ? "text-[#7dff9a]" : "text-[#ffb4a8]"}`}>
                                  {dv === null ? "–" : kmhGap(dv)}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                  {mySplits && (
                    <p className="mt-1 text-[11px] text-[#a9c4e0]">
                      Speed in km/h. Green: they were faster (or quicker through the checkpoint) than your best. Red: you were.
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-sm text-[#a9c4e0]">No run on today's track yet.</p>
              )}
            </div>

            {profile.days.length > 0 && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-[#a9c4e0]">History</p>
                <ol className="space-y-1">
                  {profile.days.map((d) => (
                    <li key={d.day} className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1 text-sm">
                      <span className="w-24 shrink-0 text-[#cfe0f4]">{shortDay(d.day)}</span>
                      <RankBadge rank={d.rank} />
                      <span className="flex-1 text-xs text-[#a9c4e0]">of {d.total}</span>
                      <MedalIcon medal={d.par ? medalFor(d.ticks, d.par) : null} />
                      <span className="font-mono">{formatTime(d.ticks)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

/** All-time: how many days each driver finished 1st, 2nd or 3rd. */
const HallBoard = ({ me, onProfile }: { me: string; onProfile: (player: string) => void }) => {
  const [rows, setRows] = useState<HallRow[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetchHall()
      .then((h) => setRows(h.rows))
      .catch(() => setError(true));
  }, []);
  if (error) return <p className="text-sm text-[#ffb4a8]">The podium table is offline right now.</p>;
  if (!rows) return <p className="text-sm text-[#a9c4e0]">Loading…</p>;
  if (!rows.length) return <p className="text-sm text-[#a9c4e0]">Nobody has finished a day on the podium yet. Days count once they're over (at midnight).</p>;
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 px-2 text-[10px] font-bold uppercase tracking-wider text-[#a9c4e0]">
        <span className="w-5" />
        <span className="flex-1">Driver</span>
        <span className="w-8 text-center">1st</span>
        <span className="w-8 text-center">2nd</span>
        <span className="w-8 text-center">3rd</span>
        <span className="w-10 text-right">Days</span>
      </div>
      <ol className="space-y-1">
        {rows.map((r, i) => (
          <li
            key={r.player}
            className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${r.player === me ? "bg-[#f5d37a]/20 text-[#fff1c4]" : "bg-white/5"}`}
          >
            <span className="w-5 text-right text-xs font-bold text-[#a9c4e0]">{i + 1}</span>
            <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ background: r.color }} />
            <button className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => onProfile(r.player)}>
              {r.name}
            </button>
            <span className="w-8 text-center font-black text-[#f5d37a]">{r.firsts}</span>
            <span className="w-8 text-center font-bold text-[#d6dde6]">{r.seconds}</span>
            <span className="w-8 text-center font-bold text-[#d9935a]">{r.thirds}</span>
            <span className="w-10 text-right text-xs text-[#a9c4e0]">{r.days}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-right text-[11px] text-[#a9c4e0]">Counts finished days · today joins at midnight</p>
    </div>
  );
};

const LS_STARTED = "pepe-rally/started";
const loadStarted = () => {
  try {
    return localStorage.getItem(LS_STARTED) === "1";
  } catch {
    return false;
  }
};
const saveStarted = (on: boolean) => {
  try {
    if (on) localStorage.setItem(LS_STARTED, "1");
    else localStorage.removeItem(LS_STARTED);
  } catch {
    /* ignore */
  }
};
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const input =
  "w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2.5 text-base text-white outline-none placeholder:text-white/35 focus:border-[#f5d37a]";

/** Email field + "Email me a code", then a box to type the 4-digit code from the email. */
type LoginResult = { ok: boolean; error?: string; account?: AccountInfo };
/** What to do once a login code or link worked (set by the page). */
const LoginDone = createContext<(r: LoginResult) => void>(() => {});

const LoginForm = ({ big = false }: { big?: boolean }) => {
  const done = useContext(LoginDone);
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "checking">("idle");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Why the code box is showing: a fresh email, the sending limit, or "I already have a code".
  const [why, setWhy] = useState<"sent" | "limit" | "have">("sent");
  const valid = EMAIL_OK.test(email.trim());
  const send = async () => {
    const onCodeScreen = state === "sent";
    setState("sending");
    setError(null);
    const r: { ok: boolean; status?: number; error?: string } = await requestLogin(email.trim()).catch(() => ({
      ok: false,
      error: "Couldn't reach the server.",
    }));
    if (r.ok) {
      setCode("");
      setWhy("sent");
      setState("sent");
    } else if (r.status === 429) {
      // Too many emails for now, but the codes already sent still work: let them type one.
      setWhy("limit");
      setState("sent");
    } else {
      setState(onCodeScreen ? "sent" : "idle");
      setError(r.error ?? "Something went wrong.");
    }
  };
  const check = async (c: string) => {
    setState("checking");
    setError(null);
    const r: LoginResult = await verifyCode(email.trim(), c, loadStarted() ? loadName().trim() : undefined).catch(() => ({
      ok: false,
      error: "Couldn't reach the server.",
    }));
    if (r.ok && r.account) done(r);
    else {
      setState("sent");
      setCode("");
      setError(r.error ?? "That code didn't work.");
    }
  };
  if (state === "sent" || state === "checking")
    return (
      <form
        className="rounded-xl bg-[#14532d]/40 p-3 text-sm text-[#bbf7d0]"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 4) check(code);
        }}
      >
        <p className="font-bold">{why === "limit" ? "📬 We already emailed you codes" : why === "have" ? "🔢 Type your code" : "📬 Check your email"}</p>
        {why === "sent" && (
          <p className="mt-1">
            We sent a 4-digit code to <b>{email.trim()}</b>. Type it here — you can read it on your phone. It works for 30 minutes; check spam if you don't see
            it.
          </p>
        )}
        {why === "limit" && (
          <p className="mt-1">
            You can get 3 emails per 15 minutes, so we didn't send another one. Type the code from the <b>newest</b> email to <b>{email.trim()}</b> (check spam
            too). You can ask for a new code again in 15 minutes.
          </p>
        )}
        {why === "have" && (
          <p className="mt-1">
            Type the code from the <b>newest</b> email we sent to <b>{email.trim()}</b>. Codes work for 30 minutes.
          </p>
        )}
        <div className="mt-2 flex gap-2">
          <input
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="4-digit code"
            value={code}
            maxLength={4}
            onChange={(e) => {
              const c = e.target.value.replace(/\D/g, "").slice(0, 4);
              setCode(c);
              if (c.length === 4 && state !== "checking") check(c);
            }}
            placeholder="0000"
            className="w-32 min-w-0 rounded-lg border border-white/25 bg-black/30 px-3 py-2 text-center font-mono text-2xl font-black tracking-[0.4em] text-white placeholder:text-white/25"
          />
          <button className={`${btn} flex-1 bg-[#2563eb] text-white`} disabled={code.length !== 4 || state === "checking"}>
            {state === "checking" ? "Checking…" : "Log in"}
          </button>
        </div>
        {error && <p className="mt-1.5 text-xs text-[#ffb4a8]">{error}</p>}
        <div className="mt-2 flex gap-3 text-xs text-[#a9c4e0]">
          <button type="button" className="underline" onClick={send}>
            Send a new code
          </button>
          <button
            type="button"
            className="underline"
            onClick={() => {
              setState("idle");
              setError(null);
            }}
          >
            Use another email
          </button>
        </div>
      </form>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) send();
      }}
    >
      <div className={big ? "space-y-2" : "flex gap-2"}>
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className={big ? input : "min-w-0 flex-1 rounded-lg border border-white/20 bg-black/30 px-2.5 py-1.5 text-sm text-white placeholder:text-white/35"}
        />
        <button
          className={big ? `${btn} w-full bg-[#2563eb] text-white` : "rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-bold disabled:opacity-40"}
          disabled={!valid || state === "sending"}
        >
          <Mail size={big ? 16 : 12} className="mr-1.5 inline" />
          {state === "sending" ? "Sending…" : "Email me a code"}
        </button>
      </div>
      {error && <p className="mt-1.5 text-xs text-[#ffb4a8]">{error}</p>}
      {valid && (
        <button
          type="button"
          className="mt-1.5 text-xs text-[#a9c4e0] underline"
          onClick={() => {
            setError(null);
            setCode("");
            setWhy("have");
            setState("sent");
          }}
        >
          I already have a code
        </button>
      )}
    </form>
  );
};

/** The car on its turntable, just to look at (painting happens in the garage). */
const CarPreview = ({ paint, className = "" }: { paint: PaintJob; className?: string }) => {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const g = new Garage(host.current, paint);
    g.painting = false;
    // Let a phone still scroll the page past the preview (sideways drags spin the car).
    const c = host.current.querySelector("canvas");
    if (c) c.style.touchAction = "pan-y";
    return () => g.dispose();
  }, [paint]);
  return <div ref={host} className={className} />;
};

const yesterdayOf = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Several saved runs of one day, replayed together. The fastest comes first. */
interface GroupReplay {
  track: Track;
  par: number;
  runs: SavedRun[];
}
const GROUP_SIZE = 5;

async function loadGroup(day: string, entries: BoardEntry[]): Promise<GroupReplay | null> {
  const track = makeTrack(day);
  const runs = await Promise.all(
    entries.slice(0, GROUP_SIZE).map(async (e): Promise<SavedRun | null> => {
      const g = await fetchGhost(day, { player: e.player }).catch(() => null);
      const timing = g && recordedTimes(track, g);
      return g && timing ? { ...g, ...timing, player: e.player, rank: e.rank, mode: "watch" } : null;
    }),
  );
  const ok = runs.filter((r): r is SavedRun => !!r).sort((a, b) => a.ticks - b.ticks);
  return ok.length ? { track, par: parTicks(track), runs: ok } : null;
}

/** Yesterday's final top 3, and a replay of the top 5 racing each other. */
const YesterdayPodium = ({
  day,
  onProfile,
  onReplay,
}: {
  day: string;
  onProfile: (player: string) => void;
  onReplay: (g: GroupReplay) => void;
}) => {
  const [loading, setLoading] = useState(false);
  const [replayError, setReplayError] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const yday = useMemo(() => yesterdayOf(day), [day]);
  const ypar = useMemo(() => parTicks(makeTrack(yday)), [yday]);
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    setBoard(null);
    setError(false);
    fetchBoard(yday, playerId())
      .then(setBoard)
      .catch(() => setError(true));
  }, [yday]);
  const top = board?.entries.slice(0, 3) ?? [];
  const mine = board?.me && board.me.rank > 3 ? board.me : null;
  return (
    <div className={`${panel} p-4`}>
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#a9c4e0]">
        <Trophy size={12} className="text-[#f5d37a]" /> Yesterday's podium · {shortDay(yday)}
      </p>
      {error ? (
        <p className="text-sm text-[#ffb4a8]">Couldn't load yesterday's times.</p>
      ) : !board ? (
        <p className="text-sm text-[#a9c4e0]">Loading…</p>
      ) : !top.length ? (
        <p className="text-sm text-[#a9c4e0]">Nobody raced yesterday.</p>
      ) : (
        <ol className="space-y-1">
          {[...top, ...(mine ? [mine] : [])].map((e) => (
            <li
              key={e.player}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${e.player === playerId() ? "bg-[#f5d37a]/20 text-[#fff1c4]" : "bg-white/5"}`}
            >
              <RankBadge rank={e.rank} />
              <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ background: e.color }} />
              <button className="min-w-0 flex-1 truncate text-left hover:underline" onClick={() => onProfile(e.player)}>
                {e.name}
              </button>
              <MedalIcon medal={medalFor(e.ticks, ypar)} size="text-sm" />
              <span className="font-mono tabular-nums">{formatTime(e.ticks)}</span>
            </li>
          ))}
        </ol>
      )}
      {!!board?.entries.length && (
        <button
          className={`${btn} mt-3 w-full bg-[#7c3aed]/80 text-sm hover:bg-[#7c3aed]`}
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            setReplayError(false);
            const g = await loadGroup(yday, board.entries);
            if (!alive.current) return;
            setLoading(false);
            if (g) onReplay(g);
            else setReplayError(true);
          }}
        >
          <Play size={14} className="mr-1.5 inline" />
          {loading
            ? "Loading the runs…"
            : board.entries.length > 1
              ? `Watch the top ${Math.min(GROUP_SIZE, board.entries.length)} race each other`
              : "Watch the winning run"}
        </button>
      )}
      {replayError && <p className="mt-2 text-sm text-[#ffb4a8]">Couldn't load yesterday's runs. Try again in a moment.</p>}
    </div>
  );
};

/** Your rank and time today, or the time to beat. */
const TodayCard = ({
  board,
  pb,
  par,
  account,
  onBoards,
}: {
  board: Board | null;
  pb: Pb | null;
  par: number;
  account: AccountInfo | null;
  onBoards: () => void;
}) => {
  const me = board?.me ?? null;
  const ticks = me?.ticks ?? pb?.ticks ?? null;
  const leader = board?.entries[0] ?? null;
  const medal = ticks ? medalFor(ticks, par) : null;
  const m = medalTimes(par);
  const next =
    ticks && medal !== "elite"
      ? medal === "gold"
        ? { label: "Elite", at: m.elite }
        : medal === "silver"
          ? { label: "Gold", at: m.gold }
          : { label: "Silver", at: m.silver }
      : null;
  return (
    <div className={`${panel} p-4`}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#a9c4e0]">Your time today</p>
        <button className="text-xs font-bold text-[#7dd3fc] hover:underline" onClick={onBoards}>
          All leaderboards →
        </button>
      </div>
      {ticks ? (
        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="text-3xl font-black leading-none" style={DISPLAY}>
              {me ? `#${me.rank}` : "–"}
            </p>
            <p className="mt-1 text-[11px] text-[#a9c4e0]">{board ? `of ${board.total}` : "…"}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-xl font-bold tabular-nums text-[#fff1c4]">
              {formatTime(ticks)} <MedalIcon medal={medal} />
            </p>
            <p className="text-xs text-[#a9c4e0]">
              {next ? (
                <>
                  {formatGap(ticks - next.at)}s faster for {next.label}
                </>
              ) : (
                "Elite — top of the medals!"
              )}
              {leader && me && leader.player !== me.player && (
                <>
                  {" "}
                  · #1 {leader.name} {formatTime(leader.ticks)}
                </>
              )}
            </p>
          </div>
        </div>
      ) : (
        <div>
          <p className="text-lg font-black leading-snug">
            {leader ? (
              <>
                Set your time and try to beat <span style={{ color: leader.color }}>{leader.name}</span>{" "}
                <span className="font-mono text-[#fff1c4]">{formatTime(leader.ticks)}</span>!
              </>
            ) : board ? (
              "No times yet today — be the first on the board!"
            ) : (
              "Set your time and try to beat today's #1!"
            )}
          </p>
          {!account && <p className="mt-1 text-xs text-[#a9c4e0]">Guests are on the board too. Log in to keep your times on every device.</p>}
        </div>
      )}
      <div className="mt-3">
        <MedalTargets par={par} ticks={ticks} />
      </div>
    </div>
  );
};

/** Who you are: log in / play as guest, or your driver with name, profile and log out. */
const PlayerCard = ({
  account,
  started,
  name,
  color,
  guestName,
  setGuestName,
  onGuest,
  onRename,
  onProfile,
  onLogout,
}: {
  account: AccountInfo | null;
  started: boolean;
  name: string;
  color: string;
  guestName: string;
  setGuestName: (n: string) => void;
  onGuest: () => void;
  onRename: (n: string) => Promise<string | null>;
  onProfile: () => void;
  onLogout: () => void;
}) => {
  const [mode, setMode] = useState<"pick" | "login" | "guest">("pick");
  if (!account && !started)
    return (
      <div className={`${panel} flex flex-col justify-center p-5`}>
        <h3 className="text-2xl font-black" style={DISPLAY}>
          Who's driving?
        </h3>
        {mode === "pick" && (
          <>
            <p className="mb-4 mt-1 text-sm text-[#a9c4e0]">Log in to keep your times on every device, or jump straight in.</p>
            <div className="space-y-2">
              <button className={`${btn} w-full bg-[#2563eb] py-3 text-lg text-white`} onClick={() => setMode("login")}>
                <BadgeCheck size={18} className="mr-2 inline" /> Log in
              </button>
              <button className={`${btn} w-full border border-white/25 bg-white/5 py-3 text-lg`} onClick={() => setMode("guest")}>
                Play as guest
              </button>
            </div>
          </>
        )}
        {mode === "login" && (
          <div className="mt-2">
            <p className="mb-2 text-sm text-[#a9c4e0]">No password: we email you a 4-digit code. New here? This makes your account.</p>
            <LoginForm big />
          </div>
        )}
        {mode === "guest" && (
          <form
            className="mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (guestName.trim()) onGuest();
            }}
          >
            <p className="mb-2 text-sm text-[#a9c4e0]">Pick a driver name for the leaderboard.</p>
            <input autoFocus value={guestName} onChange={(e) => setGuestName(e.target.value)} maxLength={16} placeholder="Driver name" className={input} />
            <button className={`${btn} mt-2 w-full bg-[#f5d37a] py-3 text-lg text-[#1b1604]`} disabled={!guestName.trim()}>
              <Flag size={18} className="mr-2 inline" /> Start racing
            </button>
          </form>
        )}
        {mode !== "pick" && (
          <button className="mt-3 text-xs text-[#a9c4e0] underline" onClick={() => setMode("pick")}>
            ← Back
          </button>
        )}
      </div>
    );
  return (
    <div className={`${panel} p-4`}>
      <DriverCard name={name} color={color} account={account} onRename={onRename} onProfile={onProfile} />
      {account ? (
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3 text-xs text-[#a9c4e0]">
          <span className="min-w-0 flex-1 truncate">{account.firstDay ? `Racing since Day #1: ${shortDay(account.firstDay)}` : account.email}</span>
          <button className="rounded-lg bg-white/10 px-2 py-1.5 font-bold text-white hover:bg-white/20" onClick={onLogout}>
            <LogOut size={12} className="mr-1 inline" /> Log out
          </button>
        </div>
      ) : mode === "login" ? (
        <div className="mt-3 border-t border-white/10 pt-3">
          <LoginForm big />
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3 text-xs text-[#a9c4e0]">
          <span className="min-w-0 flex-1">Playing as guest</span>
          <button className="rounded-lg bg-[#2563eb] px-2.5 py-1.5 font-bold text-white" onClick={() => setMode("login")}>
            <BadgeCheck size={12} className="mr-1 inline" /> Log in
          </button>
        </div>
      )}
    </div>
  );
};

/** Today's full board and the podium-days table, in a pop-up. */
const BoardsModal = ({
  board,
  boardError,
  par,
  onRun,
  onProfile,
  onClose,
}: {
  board: Board | null;
  boardError: string | null;
  par: number;
  onRun: OnRun;
  onProfile: (player: string) => void;
  onClose: () => void;
}) => {
  const [tab, setTab] = useState<"today" | "hall">("today");
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" onClick={onClose}>
      <div
        className={`${panel} flex max-h-[90dvh] w-full max-w-lg flex-col p-4 text-[#eaf4ff]`}
        style={{ fontFamily: "'Exo 2', sans-serif" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center gap-1.5">
          <button
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-bold ${tab === "today" ? "bg-white/20 text-white" : "text-[#a9c4e0] hover:bg-white/10"}`}
            onClick={() => setTab("today")}
          >
            <Trophy size={14} className="text-[#f5d37a]" /> Today's fastest
          </button>
          <button
            className={`rounded-lg px-2.5 py-1 text-sm font-bold ${tab === "hall" ? "bg-white/20 text-white" : "text-[#a9c4e0] hover:bg-white/10"}`}
            onClick={() => setTab("hall")}
          >
            🏆 Podium days
          </button>
          <button className="ml-auto rounded-lg p-1.5 hover:bg-white/10" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto">
          {tab === "today" ? (
            <Leaderboard board={board} me={playerId()} error={boardError} par={par} onRun={onRun} onProfile={onProfile} />
          ) : (
            <HallBoard me={playerId()} onProfile={onProfile} />
          )}
        </div>
      </div>
    </div>
  );
};

/** The first screen: who you are, yesterday's podium, your time today, then your car with Play. */
const HomeScreen = ({
  paint,
  track,
  par,
  name,
  board,
  boardError,
  pb,
  account,
  started,
  onGuest,
  onPlay,
  onGarage,
  onGroupReplay,
  onRun,
  onProfile,
  onRename,
  onLogout,
}: {
  paint: PaintJob;
  track: Track;
  par: number;
  name: string;
  board: Board | null;
  boardError: string | null;
  pb: Pb | null;
  account: AccountInfo | null;
  started: boolean;
  onGuest: (name: string) => void;
  onPlay: () => void;
  onGarage: () => void;
  onGroupReplay: (g: GroupReplay) => void;
  onRun: OnRun;
  onProfile: (player: string) => void;
  onRename: (n: string) => Promise<string | null>;
  onLogout: () => void;
}) => {
  const [guestName, setGuestName] = useState(() => loadName());
  const [boards, setBoards] = useState(false);
  const needsName = !account && !started;
  const guestOk = !!guestName.trim();
  const play = () => {
    if (needsName) {
      if (!guestOk) return;
      onGuest(guestName.trim().slice(0, 16));
    }
    onPlay();
  };
  const player = (
    <PlayerCard
      account={account}
      started={started}
      name={name}
      color={paint.livery.body}
      guestName={guestName}
      setGuestName={setGuestName}
      onGuest={play}
      onRename={onRename}
      onProfile={() => onProfile(playerId())}
      onLogout={onLogout}
    />
  );
  return (
    <div className="mx-auto max-w-5xl space-y-3 px-3 pb-10 sm:px-4">
      <div className={needsName ? "grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]" : ""}>
        {needsName && player}
        <div className={`${panel} overflow-hidden`}>
          <div className="relative h-[240px] sm:h-[320px]">
            <CarPreview paint={paint} className="absolute inset-0" />
            <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-black/45 px-2.5 py-1 text-xs text-white/90">
              {niceDay(track.day)} · {(track.finish / 1000).toFixed(1)} km · {themeFor(track.day).emoji} {themeFor(track.day).name}
            </div>
          </div>
          <div className="flex gap-2 p-3">
            {!needsName && (
              <button className={`${btn} flex-1 bg-[#f5d37a] py-4 text-xl text-[#1b1604]`} onClick={play}>
                <Flag size={20} className="mr-2 inline" /> Play
              </button>
            )}
            <button className={`${btn} border border-white/25 bg-white/5 py-4 text-lg ${needsName ? "flex-1" : "sm:w-44"}`} onClick={onGarage}>
              <Paintbrush size={18} className="mr-2 inline" /> Garage
            </button>
          </div>
        </div>
      </div>
      <div className={`grid gap-3 ${needsName ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
        {!needsName && player}
        <TodayCard board={board} pb={pb} par={par} account={account} onBoards={() => setBoards(true)} />
        <YesterdayPodium day={track.day} onProfile={onProfile} onReplay={onGroupReplay} />
      </div>
      <p className="hidden text-center text-xs text-[#a9c4e0] md:block">W gas · S brake · A/D steer · F last checkpoint · R restart · G ghosts · N next song · Esc home</p>
      {boards && (
        <BoardsModal
          board={board}
          boardError={boardError}
          par={par}
          onRun={onRun}
          onProfile={(p) => {
            setBoards(false);
            onProfile(p);
          }}
          onClose={() => setBoards(false)}
        />
      )}
    </div>
  );
};

/** Shown once after logging in if the account has no driver name yet. */
const NamePrompt = ({ onSave }: { onSave: (name: string) => Promise<string | null> }) => {
  const [n, setN] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <form
        className={`${panel} w-full max-w-sm p-5 text-[#eaf4ff]`}
        style={{ fontFamily: "'Exo 2', sans-serif" }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!n.trim()) return;
          setBusy(true);
          setError(await onSave(n.trim()));
          setBusy(false);
        }}
      >
        <h2 className="text-xl font-black" style={DISPLAY}>
          Pick your driver name
        </h2>
        <p className="mb-3 mt-1 text-sm text-[#a9c4e0]">You only do this once — it's saved on your account and shown on the leaderboard.</p>
        <input autoFocus value={n} onChange={(e) => setN(e.target.value)} maxLength={16} placeholder="Driver name" className={input} />
        {error && <p className="mt-1.5 text-xs text-[#ffb4a8]">{error}</p>}
        <button className={`${btn} mt-3 w-full bg-[#f5d37a] text-[#1b1604]`} disabled={!n.trim() || busy}>
          {busy ? "Saving…" : "Save and race"}
        </button>
      </form>
    </div>
  );
};

/** Top of the garage: who you're racing as, with a quick name change. */
const DriverCard = ({
  name,
  color,
  account,
  onRename,
  onProfile,
}: {
  name: string;
  color: string;
  account: AccountInfo | null;
  onRename: (n: string) => Promise<string | null>;
  onProfile: () => void;
}) => {
  const [editing, setEditing] = useState(false);
  const [n, setN] = useState(name);
  const [error, setError] = useState<string | null>(null);
  if (editing)
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!n.trim()) return;
          const err = await onRename(n.trim());
          setError(err);
          if (!err) setEditing(false);
        }}
      >
        <label className="block text-xs font-semibold uppercase tracking-widest text-[#a9c4e0]">Driver name</label>
        <div className="mt-1 flex gap-2">
          <input autoFocus value={n} onChange={(e) => setN(e.target.value)} maxLength={16} className={input} />
          <button className={`${btn} bg-[#f5d37a] px-3 text-sm text-[#1b1604]`} disabled={!n.trim()}>
            Save
          </button>
        </div>
        {error && <p className="mt-1 text-xs text-[#ffb4a8]">{error}</p>}
      </form>
    );
  return (
    <div className="flex items-center gap-2.5">
      <span className="h-8 w-8 shrink-0 rounded-full border-2 border-white/40" style={{ background: color }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-black leading-tight">{name}</p>
        <p className="text-xs text-[#a9c4e0]">
          {account ? (
            <span className="inline-flex items-center gap-1 text-[#bae6fd]">
              <BadgeCheck size={12} /> Logged in
            </span>
          ) : (
            "Guest · times saved on this device"
          )}
        </p>
      </div>
      <button
        className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-bold hover:bg-white/20"
        onClick={() => {
          setN(name);
          setError(null);
          setEditing(true);
        }}
      >
        <Pencil size={12} className="mr-1 inline" /> Name
      </button>
      <button className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-bold hover:bg-white/20" onClick={onProfile}>
        <User size={12} className="mr-1 inline" /> Profile
      </button>
    </div>
  );
};

const GarageScreen = ({ paint, onDone, onRace }: { paint: PaintJob; onDone: () => void; onRace: () => void }) => {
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
          <h2 className="mb-3 flex items-center gap-2 text-lg font-black" style={DISPLAY}>
            <Paintbrush size={18} className="text-[#f5d37a]" /> Garage
          </h2>
          <div className="space-y-3">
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
                onChange={(e) =>
                  set({
                    number: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 2),
                  })
                }
                className="w-16 rounded-lg border border-white/20 bg-black/30 px-2 py-1 text-center font-bold outline-none focus:border-[#f5d37a]"
              />
              <button className="ml-auto text-xs text-[#a9c4e0] underline" onClick={() => set({})} title="Start over from the colours and style above">
                Wash off hand paint
              </button>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              className={`${btn} flex-1 border border-white/25 bg-white/5`}
              onClick={() => {
                paint.save();
                onDone();
              }}
            >
              <Check size={16} className="mr-1.5 inline" /> Done
            </button>
            <button
              className={`${btn} flex-1 bg-[#f5d37a] text-[#1b1604]`}
              onClick={() => {
                paint.save();
                onRace();
              }}
            >
              <Flag size={16} className="mr-1.5 inline" /> Race
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */

/** Checkpoint times and speeds, optionally compared with another run. Faster time or higher speed is green. */
const SplitTable = ({
  splits,
  speeds,
  cmpSplits,
  cmpSpeeds,
  cmpLabel,
}: {
  splits: number[];
  speeds: number[] | null;
  cmpSplits: number[] | null;
  cmpSpeeds: number[] | null;
  cmpLabel: string;
}) => {
  if (!splits.length) return null;
  const good = "text-[#7dff9a]";
  const bad = "text-[#ffb4a8]";
  return (
    <table className="mt-3 w-full text-[11px] tabular-nums sm:text-sm">
      <thead>
        <tr className="text-left text-[11px] uppercase tracking-wider text-[#a9c4e0]">
          <th className="font-semibold"><span className="sm:hidden">CP</span><span className="hidden sm:inline">Checkpoint</span></th>
          <th className="text-right font-semibold">Time</th>
          {cmpSplits && <th className="text-right font-semibold">{cmpLabel}</th>}
          {speeds && <th className="text-right font-semibold">km/h</th>}
          {speeds && cmpSpeeds && <th className="text-right font-semibold">{cmpLabel}</th>}
        </tr>
      </thead>
      <tbody>
        {splits.map((t, k) => {
          const d = cmpSplits && cmpSplits[k] !== undefined ? t - cmpSplits[k] : null;
          const v = speeds?.[k];
          const dv = v !== undefined && cmpSpeeds && cmpSpeeds[k] !== undefined ? kmh(v) - kmh(cmpSpeeds[k]) : null;
          return (
            <tr key={k} className="border-t border-white/10">
              <td className="py-0.5">{k === splits.length - 1 ? "🏁 Finish" : `CP ${k + 1}`}</td>
              <td className="text-right font-mono">{formatTime(t)}</td>
              {cmpSplits && (
                <td className={`text-right font-mono font-bold ${d === null ? "" : d <= 0 ? good : bad}`}>
                  {d === null ? "–" : `${d <= 0 ? "−" : "+"}${formatGap(d)}`}
                </td>
              )}
              {speeds && <td className="text-right font-mono">{v === undefined ? "–" : kmh(v)}</td>}
              {speeds && cmpSpeeds && (
                <td className={`text-right font-mono font-bold ${dv === null || dv === 0 ? "" : dv > 0 ? good : bad}`}>{dv === null ? "–" : kmhGap(dv)}</td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
};

/** Group replay: the live order, a tap to follow another driver, and the result once everyone is in. */
const GroupPanel = ({
  runs,
  clock,
  following,
  onFollow,
  onAgain,
  onRace,
  onHome,
}: {
  runs: SavedRun[];
  clock: number;
  following: string | null;
  onFollow: (id: string | null) => void;
  onAgain: () => void;
  onRace: () => void;
  onHome: () => void;
}) => {
  const last = runs[runs.length - 1].ticks;
  const over = clock > last + HZ * 0.6;
  const finishCp = runs[0].splits.length;
  const rows = standings(runs, clock);
  return (
    <div
      className={
        over
          ? "absolute inset-0 flex items-center justify-center bg-black/35 p-3"
          : "absolute bottom-3 left-3 w-52 sm:w-64 [@media(max-height:420px)]:w-48"
      }
    >
      <div className={`${panel} w-full ${over ? "max-w-sm p-5" : "p-2"}`}>
        {over && <p className="mb-3 text-center text-xl font-black text-[#fff1c4]">Final order</p>}
        {rows.map(({ run, cp, gap }, k) => {
          const id = run.player === runs[0].player ? null : run.player;
          return (
            <button
              key={run.player}
              title={`Follow ${run.name}`}
              className={`mt-0.5 flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs sm:text-sm ${following === id ? "bg-white/20" : "bg-white/5 hover:bg-white/10"}`}
              onClick={(e) => {
                onFollow(id);
                e.currentTarget.blur();
              }}
            >
              <span className="w-3 font-bold text-[#a9c4e0]">{k + 1}</span>
              <span className="h-3 w-3 shrink-0 rounded-full border border-white/30" style={{ background: run.color }} />
              <span className="min-w-0 flex-1 truncate font-bold">{run.name}</span>
              <span className="font-mono tabular-nums">{cp === finishCp && (over || k === 0) ? formatTime(run.ticks) : gap === null ? "" : gap === 0 ? "—" : gap3(gap)}</span>
            </button>
          );
        })}
        {!over && <p className="mt-1 px-1 text-[11px] text-[#a9c4e0]">Gaps at the last checkpoint · tap to follow</p>}
        {over && (
          <>
            <button className={`${btn} mt-4 w-full bg-[#f5d37a] text-[#1b1604]`} onClick={onRace}>
              <Flag size={16} className="mr-1 inline" /> Race today's track
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button className={`${btn} bg-white/10`} onClick={onAgain}>
                <RotateCcw size={16} className="mr-1 inline" /> Again
              </button>
              <button className={`${btn} bg-white/10`} onClick={onHome}>
                <Home size={16} className="mr-1 inline" /> Home
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const sectorGap = (d: number) => (
  <span className={d > 0 ? "text-[#ffb4a8]" : d < 0 ? "text-[#7dff9a]" : "text-[#a9c4e0]"}>
    {d === 0 ? "Even" : `${d < 0 ? "−" : "+"}${formatGap(d)}s`}
  </span>
);

const PracticeMenu = ({ rows, onPick }: { rows: Sector[]; onPick: (sector: Sector) => void }) => {
  const worst = rows.reduce((loss, row) => Math.max(loss, row.duration - row.best), 0);
  return (
    <section className="mt-4 rounded-xl border border-white/10 bg-black/20 p-2">
      <h3 className="text-sm font-bold text-[#fff1c4]">Practise a sector</h3>
      <p className="mb-2 text-xs text-[#a9c4e0]">Time vs your best run. Drive one sector, or from there to the finish. Practice stays off the board.</p>
      {rows.map((row) => {
        const gap = row.duration - row.best;
        return (
          <div key={row.index} className="mt-1 flex gap-1 text-xs font-bold tabular-nums">
            <button
              className={`grid min-w-0 flex-1 grid-cols-[1fr_auto_auto] items-center gap-2 rounded-lg p-2 text-left hover:bg-white/15 ${gap > 0 && gap === worst ? "bg-[#f5d37a]/15" : "bg-white/5"}`}
              onClick={() => onPick(row)}
            >
              <span>{row.label}<span className="ml-1 font-normal text-[#cfe0f4]">{formatGap(row.duration)}s</span></span>
              {sectorGap(gap)}
              <span className="text-[#f5d37a]">Try ›</span>
            </button>
            {row.index > 0 && (
              <button
                className={`w-[5.5rem] shrink-0 rounded-lg bg-[#0e7490]/60 px-1 hover:bg-[#0e7490] ${row.index === rows.length - 1 ? "invisible" : ""}`}
                onClick={() => onPick(toFinish(rows, row.index))}
                aria-label={`Drive from CP ${row.index} to the finish`}
              >
                To finish 🏁
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
};

type Result = {
  /** Set when the driver went back to a checkpoint: the time without the redone parts. */
  copium: { ticks: number; respawns: number } | null;
  ticks: number;
  inputs: Uint8Array;
  newPb: boolean;
  prevPb: number | null;
  status: "sending" | "sent" | "failed";
  rank?: number;
  error?: string;
  splits: number[];
  speeds: number[];
  /** The run these splits are compared with (your previous best, or for a replay your best). */
  cmpSplits: number[] | null;
  cmpSpeeds: number[] | null;
};

const RaceScreen = ({
  paint,
  track,
  name,
  board,
  boardError,
  reloadBoard,
  onGarage,
  watch,
  group,
  rival,
  par,
  onRun,
  onProfile,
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
  watch: SavedRun | null;
  /** Set when replaying several runs together; `watch` is then the fastest of them. */
  group: SavedRun[] | null;
  rival: SavedRun | null;
  par: number;
  onRun: OnRun;
  onProfile: (player: string) => void;
  onRaceSelf: () => void;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const [race, setRace] = useState<RallyRace | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [split, setSplit] = useState<{
    k: number;
    delta: number | null;
    speed: number;
    speedDelta: number | null;
    /** The same gap on the copium timer, once the driver has gone back to a checkpoint. */
    copium: number | null;
    at: number;
  } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [practice, setPractice] = useState<Sector | null>(null);
  /** Group replay: the driver the camera is on (null = the fastest). */
  const [following, setFollowing] = useState<string | null>(null);
  const [sectorTime, setSectorTime] = useState<number | null>(null);
  /** The whole lap a practice run to the finish would have made. */
  const [sectorTotal, setSectorTotal] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [musicOff, setMusicOff] = useState(false);
  const [musicVol, setMusicVol] = useState(0.5);
  const [song, setSong] = useState<string | null>(null);
  const [ghostPb, setGhostPb] = useState(true);
  const [ghostTop, setGhostTop] = useState(true);
  const [ghostsOn, setGhostsOn] = useState(true);
  const ghostsOnRef = useRef(true);
  const leader = useRef<GhostRun | null>(null);

  const raceRef = useRef<RallyRace | null>(null);
  const opts = useRef({ ghostPb, ghostTop });
  opts.current = { ghostPb, ghostTop };
  const pbRef = useRef<Pb | null>(loadPb(track.day));
  const pbSpeedsRef = useRef<number[] | null>(null);
  if (pbSpeedsRef.current === null && pbRef.current) {
    // Bests saved by older versions hold checkpoint times on whole steps: work out the exact ones.
    const t = timedPb(track, pbRef.current);
    pbSpeedsRef.current = t?.speeds ?? [];
    if (t) pbRef.current = { ...pbRef.current, splits: t.splits };
  }
  const touch = useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches, []);
  useNoZoom();

  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(LS_GHOSTS) || "null");
      if (g) {
        // A deliberate challenge shows the chosen car even if ghosts were hidden.
        opts.current = { ghostPb: !!g.pb, ghostTop: !!rival || !!g.top };
        setGhostPb(opts.current.ghostPb);
        setGhostTop(opts.current.ghostTop);
        if (!rival && g.on === false) {
          setGhostsOn(false);
          ghostsOnRef.current = false;
          if (raceRef.current) raceRef.current.ghostsOn = false;
        }
      }
    } catch {
      /* ignore */
    }
  }, [rival]);

  const ghosts = useCallback((): GhostRun[] => {
    if (group) return group.slice(1).map((g) => ({ id: g.player, label: `#${g.rank} ${g.name}`, color: g.color, inputs: g.inputs, strong: true }));
    const out: GhostRun[] = [];
    const pb = pbRef.current;
    if (opts.current.ghostPb && pb) {
      const inputs = decodeInputs(pb.inputs);
      if (inputs)
        out.push({
          id: "pb",
          label: "Your best",
          color: "#22d3ee",
          inputs,
        });
    }
    if (opts.current.ghostTop && !watch) {
      if (rival) {
        out.push({ id: rival.player, label: rival.name, color: rival.color, inputs: rival.inputs });
      } else if (leader.current && encodeInputs(leader.current.inputs) !== pb?.inputs) {
        out.push(leader.current);
      }
    }
    return out;
  }, [watch, group, rival]);

  // Keep the #1 ghost up to date: load it now, and again whenever the top time changes.
  const topTicks = board?.entries[0]?.ticks ?? null;
  useEffect(() => {
    if (topTicks === null || rival || watch) return;
    let live = true;
    fetchGhost(track.day, 1)
      .then((g) => {
        if (!live || !g) return;
        leader.current = {
          id: "top",
          label: `#1 ${g.name}`,
          color: g.color,
          inputs: g.inputs,
        };
        if (opts.current.ghostTop) raceRef.current?.refreshGhosts();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [topTicks, track.day, rival, watch]);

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
    const r = new RallyRace(
      host.current,
      track,
      canvas,
      livery,
      {
        hud: setHud,
        split: (k, ticks, speed, copium) => {
          const other = rival ?? pbRef.current;
          const delta = other?.splits[k] === undefined ? null : ticks - other.splits[k];
          const otherSpeed = (rival?.speeds ?? pbSpeedsRef.current)?.[k];
          setSplit({ k, delta, speed, speedDelta: otherSpeed === undefined ? null : kmh(speed) - kmh(otherSpeed), copium: copium === null || other?.splits[k] === undefined ? null : copium - other.splits[k], at: Date.now() });
          r.audio.checkpoint(delta === null ? null : delta <= 0);
        },
        practiceFinish: (elapsed, total) => {
          setSectorTime(elapsed);
          setSectorTotal(total);
          r.audio.checkpoint(null);
        },
        finish: (ticks, inputs, splits, speeds, copium) => {
          const prev = pbRef.current;
          const prevSpeeds = pbSpeedsRef.current;
          const cmp = { inputs, splits, speeds, copium, cmpSplits: prev?.splits ?? null, cmpSpeeds: prevSpeeds };
          if (group) {
            r.audio.finish(false);
            return;
          }
          if (watch) {
            r.audio.finish(false);
            setResult({
              ticks,
              newPb: false,
              prevPb: prev?.ticks ?? null,
              status: "sent",
              rank: watch.rank,
              ...cmp,
            });
            return;
          }
          const newPb = !prev || ticks < prev.ticks;
          if (newPb) {
            pbRef.current = { ticks, splits, inputs: encodeInputs(inputs) };
            pbSpeedsRef.current = speeds;
            savePb(track.day, pbRef.current);
          }
          r.audio.finish(newPb);
          setResult({
            ticks,
            newPb,
            prevPb: prev?.ticks ?? null,
            status: "sending",
            ...cmp,
          });
          const clean = name.trim().slice(0, 16);
          submitRun(track.day, clean, paint.livery.body, inputs)
            .then((res) => {
              setResult((cur) =>
                cur && cur.ticks === ticks ? (res.ok ? { ...cur, status: "sent", rank: res.rank } : { ...cur, status: "failed", error: res.error }) : cur,
              );
              reloadBoard();
            })
            .catch(() =>
              setResult((cur) =>
                cur && cur.ticks === ticks
                  ? {
                      ...cur,
                      status: "failed",
                      error: "Couldn't reach the leaderboard.",
                    }
                  : cur,
              ),
            );
        },
        exit: onGarage,
        ghosts,
        toggleGhosts: () => toggleAllRef.current(),
      },
      [],
      watch?.inputs ?? null,
      group ? { label: `#${group[0].rank} ${group[0].name}`, color: group[0].color } : null,
    );
    r.ghostsOn = ghostsOnRef.current;
    setMuted(r.audio.muted);
    setMusicOff(r.audio.musicOff);
    setMusicVol(r.audio.musicVolume);
    setSong(r.audio.songName);
    setRace(r);
    raceRef.current = r;
    return () => {
      raceRef.current = null;
      r.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, paint, watch, group, rival]);

  // N skips to the next music track.
  const skipSong = useCallback(() => {
    const r = raceRef.current;
    if (!r) return;
    const name = r.audio.nextSong();
    setSong(name);
    setMusicOff(r.audio.musicOff);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "KeyN" && !e.repeat && !(e.target instanceof HTMLInputElement)) skipSong();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skipSong]);

  // Keep the original inputs available across sector retries.
  useEffect(() => {
    if (hud?.phase !== "finished") {
      if (!practice && hud?.phase === "countdown") setResult(null);
      setSectorTime(null);
      setSplit(null);
    }
  }, [hud?.phase, practice]);

  const startSector = (sector: Sector | null) => {
    if (!race || !result || watch) return;
    setSectorTime(null);
    setSplit(null);
    setPractice(sector);
    if (!sector) setResult(null);
    race.practise(sector ? { sector, inputs: result.inputs } : null);
  };

  const saveGhostPrefs = (v: { pb: boolean; top: boolean; on: boolean }) => {
    try {
      localStorage.setItem(LS_GHOSTS, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  };
  const toggleGhost = async (which: "pb" | "top") => {
    const next = {
      pb: which === "pb" ? !ghostPb : ghostPb,
      top: which === "top" ? !ghostTop : ghostTop,
    };
    if (which === "top" && next.top && !leader.current && !rival) {
      const g = await fetchGhost(track.day, 1).catch(() => null);
      if (g)
        leader.current = {
          id: "top",
          label: `#1 ${g.name}`,
          color: g.color,
          inputs: g.inputs,
        };
    }
    setGhostPb(next.pb);
    setGhostTop(next.top);
    opts.current = { ghostPb: next.pb, ghostTop: next.top };
    saveGhostPrefs({ ...next, on: ghostsOnRef.current });
    // Swap the ghosts in place: no need to restart your run.
    race?.refreshGhosts();
  };
  /** The main ghost switch (button or G key): hide or show every ghost. */
  const toggleAll = () => {
    const on = !ghostsOnRef.current;
    ghostsOnRef.current = on;
    setGhostsOn(on);
    if (raceRef.current) raceRef.current.ghostsOn = on;
    saveGhostPrefs({
      pb: opts.current.ghostPb,
      top: opts.current.ghostTop,
      on,
    });
  };
  const toggleAllRef = useRef(toggleAll);
  toggleAllRef.current = toggleAll;

  const showSplit = split && !group && Date.now() - split.at < 2600;
  const pb = pbRef.current;
  const cpCount = track.checkpoints.length;
  const practiceRows = useMemo(() => {
    if (!result || !pb || watch || pb.splits.length !== result.splits.length) return [];
    return sectors(crossingTimes(result.splits, result.ticks), crossingTimes(pb.splits, pb.ticks));
  }, [result, pb, watch]);

  return (
    <div className="fixed inset-0 touch-manipulation select-none bg-black text-white [-webkit-touch-callout:none]">
      <div ref={host} className="absolute inset-0 touch-none" />

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 grid grid-cols-[1fr_auto] items-start gap-1 p-2 sm:grid-cols-[1fr_auto_1fr] lg:p-3">
        <div className="pointer-events-auto flex min-w-0 flex-col gap-1.5">
          <div className="flex gap-1 max-lg:[&>button]:px-2">
            <button className={`${btn} bg-black/45 px-3 text-sm`} onClick={onGarage} title="Back to the start screen (Esc)">
              <Home size={16} className="inline" /> <span className="max-lg:sr-only">Home</span>
            </button>
            <button className={`${btn} bg-black/45 px-3 text-sm`} onClick={() => race?.restart()} title="Restart (R)">
              <RotateCcw size={16} />
            </button>
            {!touch && !watch && (
              <button
                className={`${btn} bg-black/45 px-3 text-sm`}
                onClick={(e) => {
                  race?.respawn();
                  e.currentTarget.blur();
                }}
                title="Back to the last checkpoint (F)"
                aria-label="Back to the last checkpoint"
              >
                <Flag size={16} />
              </button>
            )}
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
            <button
              className={`${btn} px-3 text-sm ${musicOff ? "bg-black/45 text-white/50" : "bg-black/45"}`}
              onClick={() => {
                race?.audio.setMusicOff(!musicOff);
                setMusicOff(!musicOff);
              }}
              title={musicOff ? "Music off" : "Music on"}
            >
              <Music size={16} className={musicOff ? "opacity-50" : ""} />
            </button>
            <label
              className={`hidden items-center gap-2 rounded-xl bg-black/45 px-3 text-xs lg:flex ${musicOff ? "opacity-50" : ""}`}
              title={`Music volume ${Math.round(musicVol * 100)}%`}
            >
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(musicVol * 100)}
                aria-label="Music volume"
                className="w-24 accent-[#f5d37a]"
                onChange={(e) => {
                  const v = +e.target.value / 100;
                  setMusicVol(v);
                  race?.audio.setMusicVolume(v);
                  // Dragging the slider up switches the music back on.
                  if (musicOff && v > 0) {
                    race?.audio.setMusicOff(false);
                    setMusicOff(false);
                  }
                }}
                // Hand the keyboard back to the car (A/D and arrows would move the slider).
                onPointerUp={(e) => e.currentTarget.blur()}
                onKeyUp={(e) => e.currentTarget.blur()}
              />
              <span className="w-8 text-right font-mono text-white/80">{Math.round(musicVol * 100)}%</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              className={`rounded-lg bg-black/45 px-2.5 py-1 font-bold text-white/90 ${musicOff ? "opacity-60" : ""}`}
              onClick={(e) => {
                skipSong();
                e.currentTarget.blur();
              }}
              title="Next track (N)"
            >
              <SkipForward size={13} className="mr-1 inline" />
              <span className="inline-block max-w-[6rem] truncate align-bottom md:max-w-[9rem]">{song ?? "Next track"}</span> <span className="opacity-60">(N)</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1 text-xs">
            <button
              className={`rounded-lg px-2.5 py-1 font-bold ${group ? "hidden" : ""} ${ghostsOn ? "bg-[#7c3aed]/80 text-white" : "bg-black/45 text-white/70"}`}
              onClick={toggleAll}
              title="Show or hide all ghosts (G)"
            >
              <Ghost size={13} className="mr-1 inline" />
              Ghosts {ghostsOn ? "on" : "off"} <span className="opacity-60">(G)</span>
            </button>
            {ghostsOn && !practice && !group && (
              <>
                <button className={`rounded-lg px-2 py-1 ${ghostPb ? "bg-white/25" : "bg-black/40 text-white/60"}`} onClick={() => toggleGhost("pb")}>
                  My best
                </button>
                <button
                  className={`rounded-lg px-2 py-1 ${ghostTop ? "bg-white/25" : "bg-black/40 text-white/60"} ${watch ? "hidden" : ""}`}
                  onClick={() => toggleGhost("top")}
                >
                  {rival ? "Rival" : "#1 today"}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="w-36 text-center sm:w-52 lg:w-64">
          <div className="rounded-2xl bg-black/40 py-1.5 text-xl font-black tabular-nums sm:text-3xl lg:text-4xl" style={DISPLAY}>
            {formatTime(hud?.ticks ?? 0)}
          </div>
          {hud?.copium != null && !group && (
            <div
              className="mx-auto mt-1 flex w-fit items-center gap-1.5 rounded-lg bg-[#0e7490]/85 px-2.5 py-0.5 text-sm font-bold tabular-nums sm:text-base"
              title="Copium timer: your time if you'd driven every part right the first time"
            >
              <span className="text-[10px] uppercase tracking-wider text-white/80">Copium</span> {formatTime(hud.copium)}
            </div>
          )}
          <div className="mt-1 text-xs text-white/80">
            {practice ? (
              <span className="rounded-lg bg-black/60 px-1 py-1 font-bold text-[#f5d37a]">Practice · {practice.label}</span>
            ) : (
              <>
                Checkpoint {Math.min(hud?.cp ?? 0, cpCount - 1)}/{cpCount - 1}
                {pb && !group && <span className="ml-2">· best {formatTime(pb.ticks)}</span>}
              </>
            )}
          </div>
          {rival && !practice && (
            <div className="mx-auto mt-1 flex max-w-full items-center justify-center gap-1 rounded-lg bg-[#492d83]/95 px-2 py-1 text-xs font-bold">
              <Ghost size={13} className="shrink-0" /> <span className="truncate">{rival.name}</span> {formatTime(rival.ticks)}
            </div>
          )}
          {group && (
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#7c3aed]/80 px-3 py-1 text-sm font-bold">
              <Play size={13} /> Replay · {shortDay(track.day)}
            </div>
          )}
          {watch && !group && (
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
              {rival && <span className="mr-1 text-xs">CP {split.k + 1}</span>}
              {split.delta === null ? `CP ${split.k + 1}` : `${gap3(split.delta)}`}
            </div>
          )}
          {showSplit && split && split.copium !== null && (
            <div className="mx-auto mt-1 w-fit rounded-md bg-[#0e7490]/85 px-2 py-0.5 text-xs font-bold tabular-nums sm:text-sm">Copium {gap3(split.copium)}</div>
          )}
          {showSplit && split && (
            <div className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold tabular-nums sm:text-sm">
              <span className="rounded-md bg-black/45 px-2 py-0.5">{kmh(split.speed)} km/h</span>
              {split.speedDelta !== null && (
                <span
                  className={`rounded-md px-2 py-0.5 ${split.speedDelta > 0 ? "bg-[#1f9d55]/85" : split.speedDelta < 0 ? "bg-[#d62828]/85" : "bg-black/45"}`}
                >
                  {kmhGap(split.speedDelta)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute right-2 top-48 h-24 w-24 justify-self-end rounded-2xl bg-black/35 p-1.5 max-sm:[@media(max-height:520px)]:hidden sm:static sm:h-28 sm:w-28 lg:h-40 lg:w-40">
          <Minimap track={track} hud={hud} />
        </div>
      </div>

      {/* Progress bar */}
      <div className={`pointer-events-none absolute inset-x-6 top-[9.75rem] sm:inset-x-[20%] sm:top-[7.4rem] ${showSplit ? "hidden" : ""}`}>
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
          {track.lanes.length > 0 && !watch && !practice && (
            <p className="mt-3 rounded-xl bg-black/55 px-4 py-2 text-center text-sm">
              <b className="text-[#8fdcf8]">Blue lane</b>: longer way round, but you turn harder and steering costs no speed.
              <br />
              <b>Deep snow</b>: the short way, but it slows you down.
            </p>
          )}
          <p className="mt-3 rounded-xl bg-black/45 px-4 py-2 text-sm">W gas · S brake · A/D steer · F last checkpoint · R restart · G ghosts · N next song · Esc home</p>
        </div>
      )}
      {practice && hud?.phase === "racing" && hud.approach > 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="rounded-xl bg-[#0d1b2c]/90 px-4 py-2 text-center font-bold text-[#fff1c4]">
            Replay · Take over in {Math.ceil(hud.approach)}
          </p>
        </div>
      )}
      {hud?.phase === "racing" && hud.approach === 0 && hud.ticks < HZ * 0.8 && (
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
      {!touch && !group && (
        <p className="pointer-events-none absolute bottom-4 left-4 hidden text-xs text-white/70 sm:block">
          W/S gas & brake · A/D steer · F last checkpoint · R restart · G ghosts · N next song · Esc home
        </p>
      )}
      {touch && !watch && hud?.phase !== "finished" && <TouchPad race={race} />}

      {group && hud && (
        <GroupPanel
          runs={group}
          clock={hud.clock}
          following={following}
          onFollow={(id) => {
            setFollowing(id);
            race?.follow(id);
          }}
          onAgain={() => race?.restart()}
          onRace={onRaceSelf}
          onHome={onGarage}
        />
      )}

      {/* Finish */}
      {practice && sectorTime !== null && hud?.phase === "finished" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 p-2">
          <div className={`${panel} max-h-full w-full max-w-sm overflow-y-auto p-4 text-center`}>
            <h2 className="text-sm font-bold text-[#a9c4e0]">Practice · {practice.label}</h2>
            <p className="my-1 text-3xl font-black text-[#fff1c4]" style={DISPLAY}>{formatGap(sectorTime)}s</p>
            <div className="mb-3 flex flex-wrap justify-center gap-3 text-sm font-bold tabular-nums">
              <span>{sectorGap(sectorTime - practice.duration)} vs last run</span>
              <span>{sectorGap(sectorTime - practice.best)} vs best</span>
            </div>
            {practice.end > practice.index && sectorTotal !== null && (
              <div className="mb-3 rounded-xl border border-[#22d3ee]/40 bg-[#0e7490]/25 p-2 text-sm">
                <b>Copium time</b> <span className="font-mono font-bold tabular-nums">{formatTime(sectorTotal)}</span>
                {pb && <span className="ml-2 font-bold tabular-nums">{sectorGap(sectorTotal - pb.ticks)}</span>}
                <p className="text-xs text-[#cfe0f4]">Your whole lap: the start of your last run plus this finish, compared with your best.</p>
              </div>
            )}
            <button className={`${btn} w-full bg-[#f5d37a] text-[#1b1604]`} onClick={() => startSector(practice)}>
              <RotateCcw size={16} className="mr-1 inline" /> Try again (R)
            </button>
            {practice.index > 0 && practice.end === practice.index && practice.index < practiceRows.length - 1 && (
              <button className={`${btn} mt-2 w-full bg-[#0e7490]`} onClick={() => startSector(toFinish(practiceRows, practice.index))}>
                <Flag size={16} className="mr-1 inline" /> CP {practice.index} to the finish
              </button>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <button className={`${btn} bg-white/10`} onClick={() => startSector(null)}>Full race</button>
              <button className={`${btn} bg-white/10`} onClick={onGarage}>Home</button>
            </div>
          </div>
        </div>
      )}
      {!practice && result && hud?.phase === "finished" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <div className={`${panel} flex max-h-full w-full max-w-md flex-col overflow-hidden`}>
            <div className="min-h-0 touch-pan-y overflow-y-auto overscroll-contain p-3 sm:p-5" tabIndex={0} role="region" aria-label="Race results">
              <p className="text-center text-sm uppercase tracking-widest text-[#a9c4e0]">
                {watch ? `#${watch.rank} ${watch.name}'s run` : result.newPb ? "New personal best!" : "Finished"}
              </p>
              <p className="text-center text-4xl sm:text-5xl font-black tabular-nums text-[#fff1c4]" style={DISPLAY}>
                {formatTime(result.ticks)}
              </p>
              {(() => {
                const m = medalFor(result.ticks, par);
                const info = medalInfo(m);
                const t = medalTimes(par);
                const next = m === "bronze" ? ["silver", t.silver] : m === "silver" ? ["gold", t.gold] : m === "gold" ? ["elite", t.elite] : null;
                return (
                  <div className="mt-1 text-center">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-lg font-black"
                      style={{ background: info.color + "33", color: info.color }}
                    >
                      {info.icon} {info.label}
                    </span>
                    {next && (
                      <p className="mt-0.5 text-xs text-[#cfe0f4]">
                        {formatGap(result.ticks - (next[1] as number) + 1)}s faster for {medalInfo(next[0] as Medal).icon} {medalInfo(next[0] as Medal).label}
                      </p>
                    )}
                  </div>
                );
              })()}
              {rival && (
                <div className="my-2 rounded-xl border border-[#b49af8]/40 bg-[#6b46be]/20 p-2 text-center text-sm">
                  <span className="font-bold">{rival.name}</span> · {formatTime(rival.ticks)}
                  <p className={`font-bold tabular-nums ${result.ticks <= rival.ticks ? "text-[#7dff9a]" : "text-[#ffb4a8]"}`}>
                    {result.ticks === rival.ticks ? "Dead heat" : `${formatGap(result.ticks - rival.ticks)}s ${result.ticks < rival.ticks ? "ahead" : "behind"}`}
                  </p>
                </div>
              )}
              {result.copium && (
                <div className="my-2 rounded-xl border border-[#22d3ee]/40 bg-[#0e7490]/25 p-2 text-center text-sm">
                  <b>Copium time</b> <span className="font-mono font-bold tabular-nums">{formatTime(result.copium.ticks)}</span>
                  <p className="text-xs text-[#cfe0f4]">
                    Without the {result.copium.respawns === 1 ? "part" : "parts"} you redid ({result.copium.respawns}× back to a checkpoint). Only the time above counts.
                  </p>
                </div>
              )}
              {result.prevPb !== null && (
                <p className={`text-center text-sm font-bold ${result.ticks <= result.prevPb ? "text-[#7dff9a]" : "text-[#ffb4a8]"}`}>
                  {result.ticks <= result.prevPb ? "−" : "+"}
                  {formatGap(result.ticks - result.prevPb)} vs your best
                </p>
              )}
              <p className={`mt-1 text-center text-sm text-[#cfe0f4] ${watch ? "hidden" : ""}`}>
                {result.status === "sending"
                  ? "Checking your run…"
                  : result.status === "sent"
                    ? `You're #${result.rank} today`
                    : `Not on the leaderboard: ${result.error}`}
              </p>
              <SplitTable
                splits={crossingTimes(result.splits, result.ticks)}
                speeds={result.speeds}
                cmpSplits={rival?.splits ?? (result.cmpSplits && result.prevPb !== null ? crossingTimes(result.cmpSplits, result.prevPb) : null)}
                cmpSpeeds={rival?.speeds ?? result.cmpSpeeds}
                cmpLabel={rival ? "vs rival" : watch ? "vs you" : "vs best"}
              />
              {practiceRows.length > 0 && <PracticeMenu rows={practiceRows} onPick={startSector} />}
              <div className="mt-3">
                <Leaderboard board={board} me={playerId()} error={boardError} par={par} onRun={onRun} onProfile={onProfile} />
              </div>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 border-t border-white/15 bg-[#0d1b2c] p-3">
              {watch ? (
                <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={onRaceSelf}>
                  <Flag size={16} className="mr-1 inline" /> Race it yourself
                </button>
              ) : (
                <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={() => race?.restart()}>
                  <RotateCcw size={16} className="mr-1 inline" /> {rival ? "Rematch" : "Again (R)"}
                </button>
              )}
              <button className={`${btn} border border-white/25 bg-white/5`} onClick={onGarage}>
                <Home size={16} className="mr-1 inline" /> Home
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
  const par = useMemo(() => parTicks(track), [track]);
  const [profileOf, setProfileOf] = useState<string | null>(null);
  const paint = useMemo(() => new PaintJob(), []);
  const [ready, setReady] = useState(false);
  const [screen, setScreen] = useState<"home" | "garage" | "race">("home");
  const [name, setNameState] = useState(loadName);
  const [board, setBoard] = useState<Board | null>(null);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [run, setRun] = useState<SavedRun | null>(null);
  const [pending, setPending] = useState<{ who: WhoRef; mode: RunMode } | null>(null);
  const [runError, setRunError] = useState(false);
  const [group, setGroup] = useState<GroupReplay | null>(null);
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Has this browser picked "log in" or "play as guest" yet? (Until then: the welcome screen.)
  const [started, setStarted] = useState(loadStarted);
  const [checked, setChecked] = useState(false);
  const begin = () => {
    saveStarted(true);
    setStarted(true);
  };

  const startRun: OnRun = (who, mode) => {
    setRunError(false);
    setPending({ who, mode });
  };
  useEffect(() => {
    if (!pending) return;
    const { who, mode } = pending;
    let live = true;
    fetchGhost(track.day, { player: who.player }).then((g) => {
      if (!live) return;
      const timing = g && recordedTimes(track, g);
      if (!g || !timing) {
        setRunError(true);
        return;
      }
      setPending(null);
      setProfileOf(null);
      setRun({ ...g, ...timing, player: who.player, rank: who.rank, mode });
      setScreen("race");
    }).catch(() => {
      if (live) setRunError(true);
    });
    return () => { live = false; };
  }, [pending, track]);
  const loadingRun = pending && (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-4 text-white">
      <div className={`${panel} p-5 text-center`} role="status">
        <p>{runError ? "Couldn’t load this run. Try again in a moment." : "Loading the recorded run…"}</p>
        <button className={`${btn} mt-3 bg-white/10`} onClick={() => setPending(null)}>{runError ? "Close" : "Cancel"}</button>
      </div>
    </div>
  );
  const profile = profileOf && <ProfilePanel player={profileOf} track={track} par={par} onClose={() => setProfileOf(null)} onRun={startRun} />;

  useEffect(() => {
    paint.restore().then(() => setReady(true));
  }, [paint]);
  // A login code or link worked: this browser is now that account's driver.
  const finishLogin = (r: LoginResult) => {
    if (!r.account) return;
    setAccount(r.account);
    if (r.account.name) setName(r.account.name);
    begin();
    setNotice(`✅ Logged in as ${r.account.email}`);
    reloadBoard();
  };
  // Log in from the emailed link (#/rally?login=…), else see who's logged in on this browser.
  const loginFromLink = useCallback(() => {
    const token = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("login");
    if (!token) return false;
    {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/rally`);
      // A guest's name comes along to the new account.
      verifyLogin(token, loadStarted() ? loadName().trim() : undefined)
        .then((r) => {
          if (r.ok && r.account) finishLogin(r);
          else setNotice(`⚠️ ${r.error ?? "That login link didn't work."}`);
        })
        .catch(() => setNotice("⚠️ Couldn't reach the server to log you in."))
        .finally(() => {
          setChecked(true);
          reloadBoard();
        });
    }
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    // Opening the emailed link in a tab that already shows the game.
    const onHash = () => loginFromLink();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [loginFromLink]);
  useEffect(() => {
    if (!loginFromLink())
      fetchMe()
        .then((a) => {
          setAccount(a);
          if (a?.name) setName(a.name);
        })
        .catch(() => {})
        .finally(() => setChecked(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const prev = document.title;
    document.title = "Pepe Rally ❄️";
    return () => {
      document.title = prev;
    };
  }, []);
  // Roll over to the new track at midnight. In the garage it switches right away; mid-race
  // (or watching a replay) we offer a button instead of yanking the track away. Also checked
  // when the tab comes back into view, since a sleeping laptop or phone skips the timer.
  const [newTrackOut, setNewTrackOut] = useState(false);
  useEffect(() => {
    const check = () => {
      const d = dayKey(new Date());
      if (d === day) return;
      if (screen !== "race") {
        setDay(d);
        setNewTrackOut(false);
      } else setNewTrackOut(true);
    };
    check();
    const id = setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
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
  /** Change the driver name (on the account too when logged in). Returns an error message or null. */
  const rename = async (n: string): Promise<string | null> => {
    if (account) {
      const r = await setAccountName(n).catch(() => ({ ok: false, error: "Couldn't reach the server.", account: undefined }));
      if (!r.ok || !r.account) return r.error ?? "Couldn't save that name.";
      setAccount(r.account);
      setName(r.account.name ?? n);
      return null;
    }
    setName(n);
    return null;
  };
  const signOut = async () => {
    await logout();
    setAccount(null);
    saveStarted(false);
    setStarted(false);
    setNotice("You're logged out.");
    reloadBoard();
  };

  if (screen === "race")
    return (
      <>
        <RaceScreen
          key={group ? `group-${group.track.day}` : run ? `${run.mode}-${run.player}-${run.ticks}` : "solo"}
          paint={paint}
          track={group?.track ?? track}
          name={name}
          board={board}
          boardError={boardError}
          reloadBoard={reloadBoard}
          onGarage={() => {
            setRun(null);
            setGroup(null);
            setScreen("home");
          }}
          watch={group ? group.runs[0] : run?.mode === "watch" ? run : null}
          group={group?.runs ?? null}
          rival={!group && run?.mode === "race" ? run : null}
          par={group?.par ?? par}
          onRun={startRun}
          onProfile={setProfileOf}
          onRaceSelf={() => {
            setRun(null);
            setGroup(null);
          }}
        />
        {newTrackOut && (
          <div className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/20 bg-[#0d1b2c]/90 px-4 py-2.5 text-sm text-white shadow-lg backdrop-blur-md">
            <span>🆕 A new track is out today!</span>
            <button
              className="rounded-lg bg-[#f5d37a] px-3 py-1.5 font-bold text-[#1b1604]"
              onClick={() => {
                setRun(null);
                setGroup(null);
                setScreen("home");
              }}
            >
              Go to today's track
            </button>
          </div>
        )}
        {profile}
        {loadingRun}
      </>
    );

  return (
    <LoginDone.Provider value={finishLogin}>
      <div
        className="min-h-screen text-[#eaf4ff]"
        style={{
          background: "linear-gradient(180deg,#0b1d2e 0%,#132c47 55%,#1d3d5e 100%)",
          fontFamily: "'Exo 2', sans-serif",
        }}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <Link to="/?s=rally" className="inline-flex items-center gap-1 text-sm text-[#a9c4e0] hover:text-white">
            <ArrowLeft size={16} /> Home
          </Link>
          <h1 className="text-xl font-black uppercase tracking-[0.2em] text-[#eaf4ff]" style={DISPLAY}>
            ❄️ Pepe Rally
          </h1>
          <span className="w-14" />
        </div>
        {notice && (
          <p className="mx-auto mb-2 flex max-w-md items-center justify-between gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm">
            {notice}
            <button onClick={() => setNotice(null)} aria-label="Close">
              <X size={14} />
            </button>
          </p>
        )}
        {!ready || !checked ? (
          <p className="p-8 text-center text-[#a9c4e0]">Warming up the engine…</p>
        ) : screen === "garage" ? (
          <GarageScreen
            paint={paint}
            onDone={() => setScreen("home")}
            onRace={() => {
              setRun(null);
              setScreen("race");
            }}
          />
        ) : (
          <HomeScreen
            paint={paint}
            track={track}
            par={par}
            name={name}
            board={board}
            boardError={boardError}
            pb={loadPb(day)}
            account={account}
            started={started}
            onGuest={(n) => {
              setName(n);
              begin();
            }}
            onPlay={() => {
              setRun(null);
              setScreen("race");
            }}
            onGarage={() => setScreen("garage")}
            onGroupReplay={(g) => {
              setRun(null);
              setGroup(g);
              setScreen("race");
            }}
            onRun={startRun}
            onProfile={setProfileOf}
            onRename={rename}
            onLogout={signOut}
          />
        )}
        {account && !account.name && <NamePrompt onSave={rename} />}
        {profile}
        {loadingRun}
      </div>
    </LoginDone.Provider>
  );
};

export default Rally;
