import { useEffect, useRef, useState } from "react";
import { useStageVisible } from "@/games/stageContext";
import { heartbeatInterval, mercyLevel } from "@/pepo/mercy";
import "@/pepo/mercy.css";
import { toast } from "sonner";
import { ArrowLeftRight } from "lucide-react";
import { PepoBack, PepoCard, TONE } from "@/pepo/Card";
import { COLORS, COLOR_NAME, Color, GOALS, GameState, Action, MERCY, Mode, active, canPlay, cardName, playerName, seatAfter, sortHand, top } from "@/pepo/engine";
import { pepo } from "@/pepo/def";
import { Controller } from "@/games/net";
import { GameMeta, GamePage, Rules, btn } from "@/games/shell";
import { SocialAction, WithSocial } from "@/games/social";
import { ChatPanel, CheerRain, Confetti, SoundControl, useCheers } from "@/games/TableTalk";
import { playSfx, useMusic } from "@/games/audio";
import { LOGO_FACE } from "@/games/faces";
import { useIsMobile } from "@/hooks/use-mobile";

type View = WithSocial<GameState>;
type Ctl = Controller<View, Action | SocialAction>;

const rules = (
  <Rules>
    <li>Everyone starts with 7 cards. Be the first to play all of yours.</li>
    <li>
      Play a card that matches the <b>colour</b> (Lily, Lotus, Sun or Dusk) or the <b>number or symbol</b> of the top card.
    </li>
    <li>
      <b>Hop ⇥</b> skips the next player. <b>Swirl ⇄</b> turns the direction around. <b>+2</b> makes the next player take 2
      and skips them.
    </li>
    <li>
      The <b>Pepe ★</b> goes on anything and you pick the colour. <b>Pepe +4</b> does the same and the next player takes 4
      and is skipped.
    </li>
    <li>Can't (or don't want to) play? Draw a card. If it fits you may play it, otherwise your turn ends.</li>
    <li>
      Down to two cards? Tap <b>PEPO!</b> before you play the second-last one. Forget, and anyone can catch you before the
      next move: you take 2.
    </li>
    <li>
      <b>Extreme mode:</b> no drawing one card — you fire the <b>Lily Cannon</b>, which shoots out anything from nothing to
      six cards. +2 means one shot at the next player, Pepe +4 means two. <b>Splash ≈</b> fires the cannon once at everyone
      else.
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
      from your hand. <b>Pepe Roulette</b>: the next player picks a colour and turns cards over one by one until it shows,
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

/** A big "💥 3 cards!" over the table whenever the cannon fires. */
function useShot(v: View) {
  const last = useRef(v.shot?.seq ?? 0);
  const [shot, setShot] = useState<View["shot"]>(null);
  useEffect(() => {
    if (!v.shot || v.shot.seq <= last.current) return;
    last.current = v.shot.seq;
    setShot(v.shot);
    playSfx(v.shot.n === 0 ? "pick" : v.shot.n >= 4 ? "blunder" : "card");
    const t = setTimeout(() => setShot(null), 1800);
    return () => clearTimeout(t);
  }, [v.shot]);
  return shot;
}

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

/** "😵 Kek takes 8" whenever someone takes a pile in No Mercy. One-card draws just click. */
function useTook(v: View) {
  const last = useRef(v.took?.seq ?? 0);
  const [took, setTook] = useState<View["took"]>(null);
  useEffect(() => {
    if (!v.took || v.took.seq <= last.current) return;
    last.current = v.took.seq;
    playSfx(v.took.n >= 6 ? "blunder" : "card");
    if (v.took.n < 2) return;
    setTook(v.took);
    const t = setTimeout(() => setTook(null), 1800);
    return () => clearTimeout(t);
  }, [v.took]);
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
  const shot = useShot(v);
  const took = useTook(v);
  const me = v.players.find((p) => p.id === c.me);
  const myTurn = v.phase === "playing" && v.turn === c.me;
  const [wild, setWild] = useState<number | null>(null);
  const [swap, setSwap] = useState<number | null>(null);
  const noMercy = v.mode === "nomercy";
  const cannon = v.mode === "extreme";
  const t = top(v);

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
    if (!myTurn) return toast("Not your turn yet", { id: "pepo-hint" });
    const card = me.hand.find((x) => x.id === id)!;
    if (!canPlay(v, card)) {
      playSfx("error");
      if (v.roulette) return toast.error("Turn cards over until the colour shows", { id: "pepo-hint" });
      if (v.stack) return toast.error(`Only a draw card of +${v.stack.min} or more can go on the stack`, { id: "pepo-hint" });
      return toast.error(`Needs ${COLOR_NAME[v.color]} or a ${t ? cardName(t).replace(/^\w+ /, "") : "match"}`, { id: "pepo-hint" });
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
  const playable = me && myTurn ? me.hand.filter((x) => canPlay(v, x)).length : 0;
  const victim = v.roulette?.victim === c.me;
  const canDraw = myTurn && !v.drew && !(v.roulette && !v.roulette.color);
  const drawLabel = cannon
    ? "Fire the Lily Cannon"
    : noMercy && v.stack
      ? `Take ${v.stack.total} cards`
      : v.roulette
        ? "Turn over a card"
        : "Draw a card";
  const drawNote = cannon ? "fire it" : noMercy && v.stack && myTurn ? `take ${v.stack.total}` : victim ? "turn over" : "draw";
  const handHint = (() => {
    if (!me) return "";
    if (v.phase !== "playing") return `You: ${me.score} pts`;
    if (me.out) return "💀 Knocked out by the Mercy rule — back next round";
    if (!myTurn) return `${playerName(v, v.turn)} is playing…`;
    if (noMercy) {
      if (victim) return v.roulette!.color ? `Tap the pile until a ${COLOR_NAME[v.roulette!.color]} card shows` : "Pick a colour for the roulette";
      if (v.stack) return playable ? `Stack a +${v.stack.min} or bigger — or take ${v.stack.total}` : `Nothing to stack — take ${v.stack.total}`;
      if (v.drew) return "It fits! Play the card you found";
      return playable ? "YOUR TURN — tap a glowing card" : "Nothing fits — tap the pile, one card at a time";
    }
    if (v.drew) return "Play the card you got, or pass";
    if (playable) return "YOUR TURN — tap a glowing card";
    return cannon ? "Nothing fits — fire the cannon!" : "Nothing fits — draw a card";
  })();

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {/* the others */}
      <div className="flex flex-wrap justify-center gap-2">
        {others.map((p) => {
          const turn = v.turn === p.id && v.phase === "playing";
          return (
            <div
              key={p.id}
              data-pepo-mercy={noMercy ? mercyLevel(p) : undefined}
              className={`relative min-w-[132px] rounded-2xl border px-3 py-2 transition ${
                turn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#f5d37a]/[0.07]" : "border-white/10 bg-[#071815]/70"
              } ${p.out ? "opacity-50" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                  <span className="truncate text-sm font-bold">{p.name}</span>
                </span>
                <span className="text-[11px] text-[#a9c7a0]">{p.score} pts</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="flex">
                  {Array.from({ length: Math.min(p.count, 8) }, (_, i) => (
                    <span key={i} className={i ? "-ml-3.5" : ""}>
                      <PepoBack size="xs" />
                    </span>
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
                  className={`${btn} frog-urgent mt-1.5 w-full bg-red-500 py-1 text-xs text-white`}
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
        <div className="flex items-center justify-center gap-6 sm:gap-10">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => c.act({ type: "draw" })}
              className={`relative rounded-2xl transition active:scale-95 disabled:cursor-default ${canDraw ? "frog-turn-glow" : ""} ${
                shot && shot.n > 0 ? "frog-shake" : ""
              }`}
              aria-label={drawLabel}
            >
              {cannon ? (
                <span className="flex h-[110px] w-[76px] flex-col items-center justify-center rounded-2xl border-2 border-[#f5d37a] bg-[radial-gradient(circle_at_50%_35%,#3b2a12,#120c04_75%)] text-[#f5d37a]">
                  <span className="text-3xl">💥</span>
                  <span className="mt-1 text-[10px] font-black uppercase leading-tight tracking-wider">Lily
                    <br />
                    Cannon</span>
                </span>
              ) : (
                <PepoBack size={mobile ? "md" : "lg"} />
              )}
            </button>
            <span className="text-[11px] text-[#a9c7a0]">
              {drawNote} · {v.deckLeft} left
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            {t && <PepoCard card={t} as={t.color === null ? v.color : undefined} size={mobile ? "md" : "lg"} key={t.id} />}
            <span className="flex items-center gap-1.5 text-[11px] text-[#cfe0c4]">
              <span className="h-3 w-3 rounded-full border border-white/40" style={{ background: TONE[v.color].bg }} />
              {COLOR_NAME[v.color]}
              <ArrowLeftRight size={12} className={v.dir === 1 ? "" : "scale-x-[-1]"} />
              {v.dir === 1 ? "clockwise" : "back"}
            </span>
          </div>
        </div>

        {v.stack && v.phase === "playing" && (
          <div className="mt-3 rounded-2xl border border-red-400/50 bg-red-900/30 px-3 py-2 text-center text-sm">
            <b className="text-lg text-red-200">⚠️ {v.stack.total} cards</b> waiting for{" "}
            <b>{v.turn === c.me ? "you" : playerName(v, v.turn)}</b>
            <span className="block text-xs text-[#f3d1c8]">Stack a +{v.stack.min} or bigger to pass them on — or take them all.</span>
          </div>
        )}
        {v.roulette && v.phase === "playing" && (
          <div className="mt-3 rounded-2xl border border-[#f5d37a]/50 bg-black/40 px-3 py-2 text-center text-sm">
            {v.roulette.victim === c.me && !v.roulette.color ? (
              <>
                <p className="font-bold text-[#fff1c4]">🎰 Pepe Roulette! Pick a colour — then turn cards over until it shows.</p>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {COLORS.map((col) => (
                    <button
                      key={col}
                      className={`${btn} border-2 px-1 py-2 text-xs text-white`}
                      style={{ background: TONE[col].bg, borderColor: TONE[col].edge }}
                      onClick={() => c.act({ type: "roulette", color: col })}
                    >
                      {COLOR_NAME[col]}
                    </button>
                  ))}
                </div>
              </>
            ) : v.roulette.color ? (
              <p>
                🎰 {v.roulette.victim === c.me ? "You are" : `${playerName(v, v.roulette.victim)} is`} turning cards over until a{" "}
                <span className="inline-block h-3 w-3 rounded-full border border-white/40 align-middle" style={{ background: TONE[v.roulette.color].bg }} />{" "}
                <b>{COLOR_NAME[v.roulette.color]}</b> card shows · <b>{v.roulette.flipped}</b> so far
                {v.roulette.victim === c.me && <span className="block text-xs text-[#f5d37a]">Tap the pile — one card per tap.</span>}
              </p>
            ) : (
              <p>🎰 {playerName(v, v.roulette.victim)} is picking a colour for the Pepe Roulette…</p>
            )}
          </div>
        )}
        {took && (
          <div className="frog-pop pointer-events-none absolute inset-x-0 top-2 z-20 mx-auto w-fit rounded-full bg-black/80 px-4 py-1.5 text-center text-lg font-black text-red-200 shadow-xl">
            😵 {took.by === c.me ? "You take" : `${playerName(v, took.by)} takes`} {took.n}!
          </div>
        )}
        {shot && (
          <div className="frog-pop pointer-events-none absolute inset-x-0 top-2 z-20 mx-auto w-fit rounded-full bg-black/80 px-4 py-1.5 text-center text-lg font-black text-[#f5d37a] shadow-xl">
            {shot.n === 0 ? `💨 ${playerName(v, shot.by)}: nothing!` : `💥 ${shot.n} card${shot.n === 1 ? "" : "s"} for ${playerName(v, shot.by)}!`}
          </div>
        )}

        {(v.phase === "roundEnd" || over) && (
          <div className="mt-4 rounded-2xl border border-[#f5d37a]/40 bg-black/40 p-4 text-center">
            <p className="text-2xl font-black text-[#f5d37a]" style={{ fontFamily: "var(--gx-font-display)" }}>
              {over ? `👑 ${playerName(v, v.winner)} wins!` : `🐸 ${playerName(v, v.roundWinner)} takes round ${v.round}`}
            </p>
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
      </section>

      {/* me */}
      {me && (
        <section
          data-pepo-mercy={noMercy ? mercyLevel(me) : undefined}
          className={`rounded-3xl border p-3 transition ${myTurn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#0b2420]/80" : "border-white/10 bg-[#071815]/70"}`}
          aria-label="Your hand"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className={`flex items-center gap-2 text-sm font-bold ${myTurn ? "text-[#f5d37a]" : "text-[#a9c7a0]"}`}>
              <CardCount n={me.hand.length} mercy={noMercy} out={me.out} />
              <span>{handHint}</span>
            </p>
            <div className="flex gap-2">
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
                disabled={!canPepo}
                onClick={() => c.act({ type: "pepo" })}
                className={`${btn} py-1.5 text-sm ${canPepo ? "frog-urgent bg-[#f5d37a] text-[#1b1604]" : "border border-white/15 text-[#a9c7a0]"}`}
              >
                {me.called && me.hand.length <= 2 ? "Pepo! ✓" : "PEPO!"}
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
                  size={mobile ? "sm" : "md"}
                  playable={ok}
                  dim={myTurn && !ok}
                  onClick={() => playCard(card.id)}
                  label={`Play ${card.color ?? "wild"} ${card.kind}`}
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
