import { useEffect, useRef, useState } from "react";
import { useStageVisible } from "@/games/stageContext";
import { heartbeatInterval, mercyLevel } from "@/pepo/mercy";
import "@/pepo/mercy.css";
import { toast } from "sonner";
import { ArrowLeftRight, Check, Megaphone } from "lucide-react";
import { PepoBack, PepoCard, TONE } from "@/pepo/Card";
import { Roulette } from "@/pepo/Roulette";
import { COLORS, COLOR_NAME, Color, GOALS, Action, MERCY, Mode, active, canPlay, cardName, playerName, seatAfter, sortHand, top } from "@/pepo/engine";
import { CATCH_PAUSE_MS, pepo, type TableState } from "@/pepo/def";
import { MatchAwards, MatchWinner } from "@/pepo/MatchAwards";
import { Controller } from "@/games/net";
import { StackBurst, StackWarning } from "@/pepo/Stack";
import { GameMeta, GamePage, Rules, btn } from "@/games/shell";
import { SocialAction, WithSocial } from "@/games/social";
import { HandTransfers } from "@/pepo/HandTransfers";
import { ChatPanel, CheerRain, Confetti, SoundControl, useCheers } from "@/games/TableTalk";
import { LilyCannon } from "@/pepo/LilyCannon";
import { playSfx, useMusic } from "@/games/audio";
import { LOGO_FACE } from "@/games/faces";
import { Frog } from "@/pepo/Frog";
import { useIsMobile } from "@/hooks/use-mobile";

type View = WithSocial<TableState>;
type Ctl = Controller<View, Action | SocialAction>;

const rules = (
  <Rules>
    <li>Everyone starts with 7 cards. Be the first to play all of yours.</li>
    <li>
      Play a card that matches the <b>colour</b> (Lily, Lotus, Sun or Dusk) or the <b>number or symbol</b> of the top card.
    </li>
    <li>
      <b>Hop ⇥</b> skips the next player. <b>Swirl ⇄</b> turns the direction around. In Classic, <b>+2</b> makes the next
      player draw 2 and miss a turn.
    </li>
    <li>
      The <b>Pepe ★</b> goes on anything and you pick the colour. In Classic, <b>Pepe +4</b> also makes the next player
      draw 4 and miss a turn.
    </li>
    <li>Can't (or don't want to) play? Draw a card. If it fits you may play it, otherwise your turn ends.</li>
    <li>
      Down to two cards? Tap <b>PEPO!</b> before playing your second-last card. If you forget, play pauses for
      {" "}{CATCH_PAUSE_MS / 1000} seconds. Call it before someone catches you or draw two. You can still be caught until the next move.
    </li>
    <li>
      In <b>Extreme</b>, fire the <b>Lily Cannon</b> to draw. Each shot deals 0–6 cards at random.
      A coloured <b>+? ×1</b> fires once at the next player. A wild <b>Pepe +? ×2</b> lets you pick the colour and fires
      twice, rolling each shot separately. Both skip the next player, even on a miss. <b>Splash ≈</b> fires once at everyone else.
    </li>
    <li>
      <b>No Mercy mode:</b> a 168-card deck, and no passing — can't play? Tap the pile to draw <b>one card at a time</b> until
      one fits, then play it.
    </li>
    <li>
      No Mercy draw cards (<b>+2, +4, Pepe Swirl +4, Pepe +6, Pepe +10</b>) <b>stack</b>: answer with a draw card of the same
      size or bigger and the next player gets the lot. Can't? Take them all and your turn is over.
    </li>
    <li>
      No Mercy specials: <b>Hop All</b> skips everyone so you go again. <b>Dump All</b> throws away every card of its colour
      from your hand. <b>Pepe Roulette</b>: the next player picks a colour and spins once per card until it shows,
      keeping them all. <b>0</b> passes every hand on to the next player, <b>7</b> swaps your hand with someone you pick.
    </li>
    <li>
      No Mercy <b>Mercy rule</b>: hold <b>{MERCY}</b> cards or more and you're knocked out. Last frog standing (or first to
      empty their hand) wins the round.
    </li>
    <li>The winner of a round scores the cards left in everyone's hands: numbers at face value, actions 20, Pepes 50.</li>
  </Rules>
);

const logo = <img src={LOGO_FACE} alt="" aria-hidden width={36} height={36} className="h-9 w-9 object-contain" />;

const meta: GameMeta = {
  name: "Pepo",
  path: "/pepo",
  tagline: "Match the colour or the number, shout Pepo, fire the Lily Cannon.",
  background: "#061210",
  rules,
  forest: true,
  wide: true,
  logo,
  toolbar: <SoundControl />,
};

const MODE_INFO: [Mode, string, string][] = [
  ["extreme", "💥 Extreme", "Fire the Lily Cannon"],
  ["nomercy", "💀 No Mercy", "Stacking, 168 cards, out at 25"],
  ["classic", "Classic", "Draw one card"],
];

const opt = (on: boolean) =>
  `rounded-xl border px-2 py-2 text-sm font-bold transition disabled:opacity-100 ${
    on ? "border-[#f5d37a] bg-[#f5d37a]/15 text-[#fff1c4]" : "border-white/15 bg-black/20 text-[#a9c7a0]"
  }`;

const LobbyOptions = ({ c, v }: { c: Ctl; v: View }) => (
  <div>
    <p className="mb-2 text-xs uppercase tracking-widest text-[#f5d37a]/80">Mode</p>
    <div className="grid grid-cols-3 gap-2">
      {MODE_INFO.map(([m, name, note]) => (
        <button key={m} disabled={!c.isHost} className={opt(v.mode === m)} onClick={() => c.act({ type: "config", mode: m })}>
          {name}
          <span className="block text-xs font-normal opacity-80">{note}</span>
        </button>
      ))}
    </div>
    <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-[#f5d37a]/80">Play to</p>
    <div className="grid grid-cols-3 gap-2">
      {GOALS.map((g) => (
        <button key={g} disabled={!c.isHost} className={opt(v.goal === g)} onClick={() => c.act({ type: "config", goal: g })}>
          {g === 0 ? "1 round" : `${g} pts`}
        </button>
      ))}
    </div>
    {!c.isHost && <p className="mt-1.5 text-[11px] text-[#8fae95]">The host picks the settings.</p>}
    <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
  </div>
);

const ColorPicker = ({ onPick, onCancel }: { onPick: (c: Color) => void; onCancel: () => void }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
    <div className="frog-pop w-full max-w-xs rounded-3xl border border-[#f5d37a]/50 bg-[#0b2219] p-4" onClick={(e) => e.stopPropagation()}>
      <p className="mb-3 text-center font-bold text-[#fff1c4]">Pick the colour</p>
      <div className="grid grid-cols-2 gap-2">
        {COLORS.map((col) => (
          <button
            key={col}
            className={`${btn} border-2 text-white`}
            style={{ background: TONE[col].bg, borderColor: TONE[col].edge }}
            onClick={() => onPick(col)}
          >
            {COLOR_NAME[col]}
          </button>
        ))}
      </div>
      <button className="mt-3 w-full text-center text-sm text-[#9fc79a] underline" onClick={onCancel}>
        Cancel
      </button>
    </div>
  </div>
);

/** Keep the burst alive across network snapshots and subsequent one-card draws. */
function useTook(v: View) {
  const last = useRef(v.took?.seq);
  const [took, setTook] = useState<View["took"]>(null);
  useEffect(() => {
    if (last.current === v.took?.seq) return;
    last.current = v.took?.seq;
    if (!v.took) return setTook(null);
    playSfx(v.took.n >= 6 ? "blunder" : "card");
    if (v.took.n >= 2) setTook(v.took);
  }, [v.took]);
  useEffect(() => {
    if (!took) return;
    const t = setTimeout(() => setTook(null), 1500);
    return () => clearTimeout(t);
  }, [took]);
  return took;
}

/** A 7 in No Mercy: pick whose hand to take. */
const SwapPicker = ({ v, me, onPick, onCancel }: { v: View; me: string; onPick: (id: string) => void; onCancel: () => void }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onCancel}>
    <div className="frog-pop w-full max-w-xs rounded-3xl border border-[#f5d37a]/50 bg-[#0b2219] p-4" onClick={(e) => e.stopPropagation()}>
      <p className="mb-3 text-center font-bold text-[#fff1c4]">🔁 Swap hands with…</p>
      <div className="grid gap-2">
        {active(v)
          .filter((p) => p.id !== me)
          .map((p) => (
            <button key={p.id} className={`${btn} flex items-center justify-between border border-white/15 bg-black/30`} onClick={() => onPick(p.id)}>
              <span className="truncate">{p.name}</span>
              <b className="text-xl text-[#f5d37a]">
                {p.count} <span className="text-xs font-normal text-[#a9c7a0]">cards</span>
              </b>
            </button>
          ))}
      </div>
      <button className="mt-3 w-full text-center text-sm text-[#9fc79a] underline" onClick={onCancel}>
        Cancel
      </button>
    </div>
  </div>
);

/** How many cards a player holds, big and clear; in No Mercy out of the 25 that knock you out. */
const CardCount = ({ n, mercy, out, big }: { n: number; mercy: boolean; out?: boolean; big?: boolean }) => {
  if (out) return <span className="pepo-count rounded-lg bg-red-900/60 px-2 py-0.5 text-sm font-black text-red-200">💀 OUT</span>;
  const tone = mercy && n >= MERCY - 5 ? "text-red-300" : mercy && n >= 15 ? "text-[#e6a23c]" : n <= 2 ? "text-[#f5d37a]" : "text-[#fff1c4]";
  return (
    <span
      className="pepo-count inline-flex shrink-0 flex-col items-center rounded-lg bg-black/45 px-2 py-0.5"
      role="group"
      aria-label={mercy ? `${n} cards, ${MERCY - n} more to knockout` : `${n} ${n === 1 ? "card" : "cards"}`}
    >
      <span className="inline-flex items-baseline gap-1">
        <b className={`${big ? "text-2xl" : "text-xl"} font-black leading-none ${tone}`}>{n}</b>
        <span className="text-[10px] text-[#a9c7a0]">{mercy ? `/ ${MERCY}` : n === 1 ? "card" : "cards"}</span>
      </span>
      {mercy && n >= MERCY - 2 && <span className="text-[10px] font-bold leading-tight text-red-200">{MERCY - n} to KO</span>}
    </span>
  );
};

/** The host unlocks play. This local countdown is just a cue. */
const CatchPrompt = ({ remaining, name, mine, respond }: {
  remaining: number;
  name: string;
  mine: boolean;
  respond: () => void;
}) => {
  const [seconds, setSeconds] = useState(Math.ceil(remaining / 1000));
  useEffect(() => {
    const end = performance.now() + remaining;
    const tick = () => setSeconds(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [remaining]);

  return (
    <div className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-40 mx-auto max-w-sm" role="alert">
      <button
        type="button"
        onClick={respond}
        className={`${btn} flex w-full items-center justify-between gap-3 border-2 text-left shadow-xl ${
          mine ? "border-[#fff1c4] bg-[#f5d37a] text-[#231d0c]" : "border-red-300 bg-red-700 text-white"
        }`}
      >
        <span className="min-w-0">
          <span className="block truncate text-lg font-black">{mine ? "Call PEPO now!" : `Catch ${name}!`}</span>
          <span className="block text-xs">{mine ? "One card left. Beat the catch!" : "Missed PEPO · They draw two"}</span>
        </span>
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-black/20 text-lg tabular-nums">
          {seconds}s
        </span>
      </button>
    </div>
  );
};

const Game = ({ c, v }: { c: Ctl; v: View }) => {
  useMusic();
  const visible = useStageVisible();
  const beat = visible ? heartbeatInterval(v) : 0;
  useEffect(() => {
    if (!beat) return;
    // A brief double pulse, never a loop while someone considers a move.
    const pulse = () => {
      if (!document.hidden) playSfx("heartbeat");
    };
    pulse();
    const timer = window.setTimeout(pulse, beat);
    return () => window.clearTimeout(timer);
  }, [beat]);
  const mobile = useIsMobile();
  const cheers = useCheers(v.social);
  const took = useTook(v);
  const me = v.players.find((p) => p.id === c.me);
  const paused = v.catchRemainingMs != null;
  const myTurn = !paused && v.phase === "playing" && v.turn === c.me;
  const [wild, setWild] = useState<number | null>(null);
  const [swap, setSwap] = useState<number | null>(null);
  const noMercy = v.mode === "nomercy";
  const cannon = v.mode === "extreme";
  const t = top(v);
  const tableColour = v.roulette?.color ?? v.color;

  const pileStamp = v.discard.length;
  const firstPile = useRef(pileStamp);
  useEffect(() => {
    if (pileStamp !== firstPile.current) playSfx("card");
  }, [pileStamp]);
  useEffect(() => {
    if (myTurn) playSfx("turn");
  }, [myTurn, v.turn]);
  const over = v.phase === "over";
  useEffect(() => {
    if (over) playSfx(v.winner === c.me ? "win" : "applause");
  }, [over, v.winner, c.me]);
  const lastLog = v.log[v.log.length - 1]?.text ?? "";
  useEffect(() => {
    if (lastLog.includes("PEPO!")) playSfx("great");
    if (lastLog.includes("caught")) playSfx("mistake");
  }, [lastLog]);

  const playCard = (id: number) => {
    if (!me) return;
    if (paused) return;
    if (!myTurn) return toast("Not your turn yet", { id: "pepo-hint" });
    const card = me.hand.find((x) => x.id === id)!;
    if (!canPlay(v, card)) {
      playSfx("error");
      if (v.roulette) return toast.error("Spin until the colour shows", { id: "pepo-hint" });
      if (v.stack) return toast.error(`Only a draw card of +${v.stack.min} or more can go on the stack`, { id: "pepo-hint" });
      return toast.error(`Needs ${COLOR_NAME[v.color]} or a ${t ? cardName(t, v.mode).replace(/^\w+ /, "") : "match"}`, { id: "pepo-hint" });
    }
    if (noMercy && v.drew && me.hand[me.hand.length - 1]?.id !== id) {
      playSfx("error");
      return toast.error("Play the card you just found", { id: "pepo-hint" });
    }
    if (card.color === null && card.kind !== "roulette") return setWild(id);
    if (noMercy && card.kind === 7 && me.hand.length > 1 && active(v).length > 1) return setSwap(id);
    c.act({ type: "play", id });
  };

  const others = me ? [...v.players.slice(v.players.indexOf(me) + 1), ...v.players.slice(0, v.players.indexOf(me))] : v.players;
  const nextUp = v.turn ? seatAfter(v, v.turn) : null;
  const canPepo = !!me && v.phase === "playing" && me.hand.length <= 2 && me.hand.length > 0 && !me.called;
  const { act } = c;
  useEffect(() => {
    // Games remain mounted in the lobby. Only the visible table owns the shortcut.
    if (!visible || !canPepo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== "p") return;
      const el = e.target;
      if (el instanceof HTMLElement && (el.isContentEditable || el.closest("input, textarea, select, [role=textbox]"))) return;
      e.preventDefault();
      act({ type: "pepo" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, canPepo, visible]);
  const playable = me && myTurn ? me.hand.filter((x) => canPlay(v, x)).length : 0;
  const victim = v.roulette?.victim === c.me;
  const canDraw = myTurn && !v.drew && !v.roulette;
  const drawLabel = cannon
    ? "Fire the Lily Cannon"
    : noMercy && v.stack
      ? `Take ${v.stack.total} cards`
      : v.roulette
        ? "Use the roulette wheel below"
        : "Draw a card";
  const drawNote = cannon ? "fire it" : noMercy && v.stack && myTurn ? `take ${v.stack.total}` : victim ? "use wheel" : "draw";
  const handHint = (() => {
    if (!me || v.phase !== "playing") return "";
    if (me.out) return "💀 Knocked out by the Mercy rule — back next round";
    if (paused) return v.exposed === c.me ? "Call PEPO before you're caught!" : "Play paused for PEPO";
    if (!myTurn) return `${playerName(v, v.turn)} is playing…`;
    if (noMercy) {
      if (victim) return v.roulette!.color ? `Spin until you draw ${COLOR_NAME[v.roulette!.color]}` : "Pick a colour for the roulette";
      if (v.stack) return playable ? `Stack a +${v.stack.min} or bigger — or take ${v.stack.total}` : `Nothing to stack — take ${v.stack.total}`;
      if (v.drew) return "It fits! Play the card you found";
      return playable ? "YOUR TURN — tap a glowing card" : "Nothing fits — tap the pile, one card at a time";
    }
    if (v.drew) return "Play the card you got, or pass";
    if (playable) return "YOUR TURN — tap a glowing card";
    return cannon ? "Nothing fits — fire the cannon!" : "Nothing fits — draw a card";
  })();

  return (
    <div data-cannon-table className="mx-auto max-w-3xl space-y-3">
      {/* the others */}
      <div className="pepo-seats flex flex-wrap justify-center gap-2">
        {others.map((p) => {
          const turn = v.turn === p.id && v.phase === "playing";
          return (
            <div
              data-pepo-seat={p.id}
              key={p.id}
              data-pepo-mercy={noMercy ? mercyLevel(p) : undefined}
              className={`relative min-w-[132px] rounded-2xl border px-3 py-2 transition ${
                turn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#f5d37a]/[0.07]" : "border-white/10 bg-[#071815]/70"
              } ${p.out ? "opacity-50" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className="relative inline-flex">
                  <Frog state={v} player={p} />
                  <span className={`absolute bottom-0 right-0 z-10 h-2.5 w-2.5 rounded-full border border-[#071815] ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-bold" title={p.name}>{p.name}</span>
                  <span className="text-[11px] text-[#a9c7a0]">{p.score} pts</span>
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="grid min-w-0 auto-cols-[minmax(0,8px)] grid-flow-col pr-3.5">
                  {Array.from({ length: Math.min(p.count, 8) }, (_, i) => (
                    <PepoBack key={i} size="xs" />
                  ))}
                </span>
                <CardCount n={p.count} mercy={noMercy} out={p.out} big />
              </div>
              {noMercy && !p.out && (
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
                  <div
                    className={`h-full rounded-full ${p.count >= 20 ? "bg-red-400" : p.count >= 15 ? "bg-[#e6a23c]" : "bg-[#9be86c]"}`}
                    style={{ width: `${Math.min(100, (p.count / MERCY) * 100)}%` }}
                  />
                </div>
              )}
              {p.count === 1 && p.called && <span className="mt-1 inline-block rounded bg-[#f5d37a] px-1 text-[10px] font-black text-[#1b1604]">PEPO!</span>}
              {v.exposed === p.id && (
                <button
                  className={`${btn} mt-1.5 min-h-11 w-full bg-red-700 px-1 py-1 text-xs text-white`}
                  onClick={() => c.act({ type: "catch", who: p.id })}
                >
                  🚨 Catch! No Pepo
                </button>
              )}
              {nextUp === p.id && v.phase === "playing" && !turn && (
                <span className="absolute -top-2 right-2 rounded-full bg-black/70 px-1.5 text-[9px] text-[#cfe0c4]">next</span>
              )}
            </div>
          );
        })}
      </div>

      {/* the pond */}
      <section className="relative rounded-3xl border border-[#f5d37a]/20 bg-[radial-gradient(ellipse_at_center,rgba(26,70,58,0.75),rgba(7,24,21,0.8))] p-4 shadow-[inset_0_0_40px_rgba(0,0,0,0.45)]">
        {noMercy && <HandTransfers v={v} me={c.me} />}
        <div className="flex items-center justify-center gap-6 sm:gap-10">
          <div className="flex flex-col items-center gap-1">
            {cannon ? (
              <LilyCannon key={v.round} label={drawLabel} game={v} me={c.me} disabled={!canDraw} fire={() => c.act({ type: "draw" })} />
            ) : (
              <button
                type="button"
                disabled={!canDraw}
                onClick={() => c.act({ type: "draw" })}
                className={`relative rounded-2xl transition active:scale-95 disabled:cursor-default ${canDraw ? "frog-turn-glow" : ""}`}
                aria-label={drawLabel}
              >
                <PepoBack size={mobile ? "md" : "lg"} />
              </button>
            )}
            <span className="text-[11px] text-[#a9c7a0]">
              {cannon ? "Lily Cannon" : drawNote} · {v.deckLeft} left
            </span>
          </div>

          <div data-pepo-discard className="flex flex-col items-center gap-1">
            {t && <PepoCard card={t} mode={v.mode} as={t.color === null ? v.color : undefined} size={mobile ? "md" : "lg"} key={t.id} />}
            <span className="flex items-center gap-1.5 text-[11px] text-[#cfe0c4]">
              <span className="h-3 w-3 rounded-full border border-white/40" style={{ background: TONE[tableColour].bg }} />
              {v.roulette?.color ? (
                <b role="status">Target · {COLOR_NAME[tableColour]}</b>
              ) : (
                <>
                  {COLOR_NAME[tableColour]}
                  <ArrowLeftRight size={12} className={v.dir === 1 ? "" : "scale-x-[-1]"} />
                  {v.dir === 1 ? "clockwise" : "back"}
                </>
              )}
            </span>
          </div>
        </div>

        {v.stack && v.phase === "playing" && (
          <StackWarning key={`stack-${v.stack.total}`} v={v} me={c.me} />
        )}
        <Roulette key={v.round} game={v} me={c.me} act={c.act} paused={paused} />
        {took && (
          <StackBurst
            key={`burst-${took.seq}`}
            by={took.by}
            n={took.n}
            label={took.by === c.me ? "You take" : `${playerName(v, took.by)} takes`}
          />
        )}
        {(v.phase === "roundEnd" || over) && (
          <div className="mt-4 rounded-2xl border border-[#f5d37a]/40 bg-black/40 p-4 text-center">
            {over ? (
              <MatchWinner game={v} />
            ) : (
              <p className="text-2xl font-black text-[#f5d37a]" style={{ fontFamily: "var(--gx-font-display)" }}>
                🐸 {playerName(v, v.roundWinner)} takes round {v.round}
              </p>
            )}
            <p className="mt-1 text-sm text-[#cfe0c4]">
              {[...v.players]
                .sort((a, b) => b.score - a.score)
                .map((p) => `${p.name} ${p.score}`)
                .join(" · ")}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                className={`${btn} border border-[#f5d37a]/50 bg-black/30 text-[#fff1c4]`}
                onClick={() => c.act({ type: "cheer", kind: "clap", for: (over ? v.winner : v.roundWinner) ?? undefined })}
              >
                👏 Clap
              </button>
              <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={() => c.act({ type: over ? "rematch" : "next" })}>
                {over ? "Rematch" : "Next round"}
              </button>
            </div>
          </div>
        )}
        {over && <MatchAwards game={v} />}
      </section>

      {/* me */}
      {me && (
        <section
          data-pepo-mercy={noMercy ? mercyLevel(me) : undefined}
          className={`rounded-3xl border p-3 transition ${myTurn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#0b2420]/80" : "border-white/10 bg-[#071815]/70"}`}
          data-pepo-seat={c.me}
          aria-label="Your hand"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className={`flex min-w-0 items-center gap-2 text-sm font-bold ${myTurn ? "text-[#f5d37a]" : "text-[#a9c7a0]"}`}>
              <Frog state={v} player={me} />
              <CardCount n={me.hand.length} mercy={noMercy} out={me.out} />
              <span className="flex min-w-0 flex-col">
                <span role="status" className="tabular-nums text-[#fff1c4]">You · {me.score} pts</span>
                {handHint && <span className="[overflow-wrap:anywhere]">{handHint}</span>}
              </span>
            </p>
            <div className={`flex gap-2 ${canPepo || me.called ? "w-full sm:w-auto" : ""}`}>
              {myTurn && v.stack && (
                <button className={`${btn} bg-red-500/80 py-1.5 text-sm text-white`} onClick={() => c.act({ type: "draw" })}>
                  Take {v.stack.total}
                </button>
              )}
              {myTurn && v.drew && !noMercy && (
                <button className={`${btn} bg-white/10 py-1.5 text-sm`} onClick={() => c.act({ type: "pass" })}>
                  Pass
                </button>
              )}
              <button
                type="button"
                disabled={!canPepo}
                aria-keyshortcuts={canPepo ? "p" : undefined}
                onClick={() => c.act({ type: "pepo" })}
                className={`${btn} inline-flex items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  canPepo
                    ? "min-h-12 flex-1 border border-[#fff0b7] bg-[#f5d37a] text-lg text-[#1b1604] shadow-[0_3px_0_#ac731d] hover:bg-[#ffe49f]"
                    : me.called
                      ? "min-h-12 flex-1 border border-[#97db9c]/50 bg-[#17392b] text-[#bdedb6] disabled:opacity-100"
                      : "border border-white/15 py-1.5 text-sm text-[#a9c7a0]"
                }`}
              >
                {canPepo && <Megaphone aria-hidden size={20} />}
                {me.called && <Check aria-hidden size={20} />}
                {me.called ? "Called PEPO!" : "PEPO!"}
                {canPepo && <kbd aria-hidden className="hidden rounded border border-black/30 px-1.5 text-xs sm:block">P</kbd>}
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-end justify-center gap-1 pt-2 sm:gap-1.5">
            {sortHand(me.hand).map((card) => {
              const ok = myTurn && canPlay(v, card);
              return (
                <PepoCard
                  key={card.id}
                  card={card}
                  mode={v.mode}
                  size={mobile ? "sm" : "md"}
                  playable={ok}
                  dim={myTurn && !ok}
                  onClick={() => playCard(card.id)}
                />
              );
            })}
          </div>
        </section>
      )}

      <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-[#a9c7a0]">
        {[...v.log]
          .reverse()
          .slice(0, 6)
          .map((l) => (
            <p key={l.id} className="py-0.5">
              {l.text}
            </p>
          ))}
      </div>
      {rules}

      {swap !== null && (
        <SwapPicker
          v={v}
          me={c.me}
          onCancel={() => setSwap(null)}
          onPick={(target) => {
            c.act({ type: "play", id: swap, target });
            setSwap(null);
          }}
        />
      )}
      {wild !== null && (
        <ColorPicker
          onCancel={() => setWild(null)}
          onPick={(col) => {
            c.act({ type: "play", id: wild, color: col });
            setWild(null);
          }}
        />
      )}
      <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
      {v.exposed && v.catchRemainingMs != null && (
        <CatchPrompt
          remaining={v.catchRemainingMs}
          name={playerName(v, v.exposed)}
          mine={v.exposed === c.me}
          respond={() => c.act(v.exposed === c.me ? { type: "pepo" } : { type: "catch", who: v.exposed! })}
        />
      )}
      <CheerRain cheers={cheers} />
      <Confetti shot={over && v.winner ? `${v.winner}|${v.round}` : null} />
    </div>
  );
};

const Pepo = () => (
  <GamePage def={pepo} meta={meta} lobbyExtra={(c, v) => <LobbyOptions c={c} v={v} />}>
    {(c, v) => <Game c={c} v={v} />}
  </GamePage>
);

export default Pepo;
