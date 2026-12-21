import { ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Hourglass } from "lucide-react";
import { Card, Stack, CardSize } from "@/pepebo/Card";
import { BestCombo, TurnStrip } from "@/pepebo/Combos";
import pepeboLogo from "@/pepebo/faces/logo.webp";
import {
  Action,
  GameState,
  HIDDEN,
  MARK_SYMBOL,
  Mark,
  PILES,
  Player,
  STOCK_SIZES,
  Source,
  TIMER_OPTIONS,
  TOP,
  WILD,
  fits,
  playerName,
  stockTargets,
  top,
  turnSeconds,
} from "@/pepebo/engine";
import { pepebo } from "@/pepebo/def";
import { Countdown, formatTurnTime, syncCountdown } from "@/pepebo/clock";
import { Controller } from "@/games/net";
import { GameMeta, GamePage, Rules, btn } from "@/games/shell";
import { SocialAction, WithSocial } from "@/games/social";
import { ChatPanel, CheerRain, Confetti, SoundControl } from "@/games/TableTalk";
import { useCheers } from "@/games/useCheers";
import { playSfx, useMusic } from "@/games/audio";
import { useIsMobile } from "@/hooks/use-mobile";

type View = WithSocial<GameState>;
type Ctl = Controller<View, Action | SocialAction>;
type Seat = "n" | "e" | "w";

const rules = (
  <Rules>
    <li>
      Everyone has a face-down <b>stock pile</b> with only the top card showing. First to play their whole stock pile wins.
    </li>
    <li>
      The four <b>build piles</b> in the middle go up in order from 1 to 12. A pile that reaches 12 is cleared away.
    </li>
    <li>
      The <b>golden frog is wild</b>: it counts as whatever number the pile needs, but you can't put a wild on top of
      another wild.
    </li>
    <li>
      Your turn starts with 5 cards in hand. Play as many as you like onto the build piles: from your hand, the top of
      your stock pile, or the top of one of your discard piles.
    </li>
    <li>Play all 5 hand cards and you draw 5 new ones and keep going.</li>
    <li>
      Play one or more hand or discard cards followed by a stock card to make a <b>combo</b>.
      The table replays the longest combo after the game.
    </li>
    <li>
      End your turn by putting one hand card on one of your 4 <b>discard piles</b>. Everyone can see every discard pile,
      but only the top card can be played.
    </li>
    <li>
      The host can give each turn a clock (30–90 seconds) or switch it off. Run out of time and a card is discarded
      for you.
    </li>
    <li>
      Moves get marks like in chess: <b>!!</b> brilliant, <b>!</b> great, <b>?!</b> dubious, <b>?</b> mistake,{" "}
      <b>??</b> blunder — for example playing a hand card where your stock card fit.
    </li>
    <li>To move a card: tap it, then tap where it should go.</li>
  </Rules>
);

const meta: GameMeta = {
  name: "Pepebo",
  path: "/pepebo",
  tagline: "Race to empty your stock pile. The golden frog is wild.",
  background: "#061210",
  rules,
  forest: true,
  wide: true,
  logo: <img src={pepeboLogo} alt="" aria-hidden draggable={false} width={38} height={38} className="h-[38px] w-[38px] object-contain" />,
  toolbar: <SoundControl />,
};

const LENGTHS: Record<number, string> = { 10: "Quick", 20: "Normal", 30: "Long" };

const optionBtn = (on: boolean) =>
  `rounded-xl border px-2 py-2 text-sm font-bold transition disabled:opacity-100 ${
    on ? "border-[#f5d37a] bg-[#f5d37a]/15 text-[#fff1c4]" : "border-white/15 bg-black/20 text-[#a9c7a0]"
  }`;

const LobbyOptions = ({ c, v }: { c: Ctl; v: View }) => (
  <div>
    <p className="mb-2 text-xs uppercase tracking-widest text-[#f5d37a]/80">Stock pile size</p>
    <div className="grid grid-cols-3 gap-2">
      {STOCK_SIZES.map((n) => (
        <button
          key={n}
          disabled={!c.isHost}
          onClick={() => c.act({ type: "config", stock: n })}
          className={optionBtn(v.stockSize === n)}
        >
          {LENGTHS[n]}
          <span className="block text-xs font-normal opacity-80">{n} cards</span>
        </button>
      ))}
    </div>
    <p className="mb-2 mt-4 text-xs uppercase tracking-widest text-[#f5d37a]/80">Turn timer</p>
    <div className="grid grid-cols-5 gap-1.5">
      {TIMER_OPTIONS.map((sec) => (
        <button
          key={sec}
          disabled={!c.isHost}
          onClick={() => c.act({ type: "config", timer: sec })}
          className={optionBtn(turnSeconds(v) === sec)}
          aria-label={sec ? `${sec} seconds per turn` : "No turn timer"}
        >
          {sec ? `${sec}s` : "Off"}
        </button>
      ))}
    </div>
    {!c.isHost && <p className="mt-1.5 text-[11px] text-[#8fae95]">The host picks the settings.</p>}
    <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
  </div>
);

const sameSource = (a: Source | null, b: Source) =>
  !!a && a.from === b.from && (a.from === "stock" || a.i === (b as { i: number }).i);

// ------------------------------------------------------------------ turn clock

function useTurnLeft(v: View): number {
  const clock = useRef<Countdown | null>(null);
  const [, tick] = useState(0);
  const now = Date.now();
  clock.current = syncCountdown(v, clock.current, now);
  const ticking = clock.current !== null;
  useEffect(() => {
    if (!ticking) return;
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [ticking]);
  return clock.current ? Math.max(0, clock.current.deadline - now) / 1000 : 0;
}

const TurnClock = ({ v, me, left }: { v: View; me: string; left: number }) => {
  if (v.phase !== "playing" || !turnSeconds(v)) return null;
  const mine = v.turn === me;
  const frac = left / turnSeconds(v);
  const color = left <= 10 ? "#e2574c" : left <= 20 ? "#eeb85c" : "#f5d37a";
  return (
    <div className="sticky top-2 z-30 mb-3 rounded-2xl border border-white/10 bg-[#071815]/85 px-4 py-2 shadow-xl backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <span className={`flex min-w-0 items-center gap-2 text-sm font-bold ${mine ? "text-[#f5d37a]" : "text-[#cfe0c4]"}`}>
          <Hourglass size={15} className={left <= 10 ? "frog-urgent" : ""} style={{ color }} />
          <span className="truncate">{mine ? "Your turn" : `${playerName(v, v.turn)} is playing`}</span>
        </span>
        <span
          className={`font-mono text-2xl font-black tabular-nums ${left <= 10 ? "frog-urgent" : ""}`}
          style={{ color, fontFamily: "var(--gx-font-mono)" }}
          aria-label={`${Math.ceil(left)} seconds left`}
        >
          {formatTurnTime(left)}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className="frog-clock-bar h-full rounded-full" style={{ width: `${frac * 100}%`, background: color }} />
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ marks

const MARK_LABEL: Record<Mark["kind"], string> = {
  brilliant: "Brilliant",
  great: "Great move",
  dubious: "Dubious",
  mistake: "Mistake",
  blunder: "Blunder",
  timeout: "Time's up",
};

const MarkText = ({ m }: { m: Mark }) => (
  <span className="rounded-xl bg-black/90 px-2.5 py-0.5 text-center text-[11px] font-bold text-white shadow-lg">
    {MARK_LABEL[m.kind]} · {m.text}
  </span>
);

const MarkBadge = ({ m }: { m: Mark }) => (
  <span
    key={m.id}
    className={`frog-mark pointer-events-none absolute left-1/2 z-30 flex w-4/5 flex-col items-center gap-1 ${
      "build" in m.at ? "top-1/3" : "top-1/2"
    }`}
  >
    <span className={`frog-badge text-xl frog-badge-${m.kind === "timeout" ? "mistake" : m.kind}`}>{MARK_SYMBOL[m.kind]}</span>
    {"seat" in m.at && <MarkText m={m} />}
  </span>
);

/** The newest mark, for 2.6 seconds after it lands (with its sound). Older marks don't replay on load. */
function useFreshMark(mark: Mark | null): Mark | null {
  // Guests receive a new object even when only chat or the clock changed.
  // Keep the dismissal timer tied to the move itself.
  const id = mark?.id;
  const kind = mark?.kind;
  const last = useRef(id ?? 0);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (id == null || !kind) {
      last.current = 0;
      setFresh(false);
      return;
    }
    if (id <= last.current) return;
    last.current = id;
    setFresh(true);
    const sound = { blunder: "blunder", mistake: "mistake", dubious: "mistake", great: "great", brilliant: "brilliant", timeout: "timeout" } as const;
    playSfx(sound[kind]);
    const t = setTimeout(() => setFresh(false), 2600);
    return () => clearTimeout(t);
  }, [id, kind]);
  return fresh ? mark : null;
}

const markOn = (m: Mark | null, where: { build: number } | { seat: string }) => {
  if (!m) return null;
  if ("build" in where) return "build" in m.at && m.at.build === where.build ? m : null;
  return "seat" in m.at && m.at.seat === where.seat ? m : null;
};

// ------------------------------------------------------------------ seats

const HandBacks = ({ n }: { n: number }) => (
  <span className="flex items-center" aria-label={`${n} cards in hand`}>
    {Array.from({ length: n }, (_, i) => (
      <span
        key={i}
        className="-ml-1.5 inline-block h-4 w-3 rounded-[3px] border border-[#3f7a5a] first:ml-0"
        style={{ background: "repeating-linear-gradient(45deg, #0f3328 0 3px, #133d30 3px 6px)" }}
      />
    ))}
    {n === 0 && <span className="text-[10px] text-[#8fae95]">no cards</span>}
  </span>
);

const Opponent = ({
  p,
  seat,
  v,
  mark,
  left,
  size,
}: {
  p: Player;
  seat: Seat;
  v: View;
  mark: Mark | null;
  left: number;
  size: CardSize;
}) => {
  const turn = v.turn === p.id && v.phase === "playing";
  const here = markOn(mark, { seat: p.id });
  const side = seat !== "n";
  return (
    <section
      className={`relative rounded-2xl border px-3 py-2.5 backdrop-blur-sm transition ${
        turn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#f5d37a]/[0.07]" : "border-white/10 bg-[#071815]/60"
      } ${here?.kind === "blunder" ? "frog-shake" : ""}`}
      aria-label={`${p.name}'s seat`}
    >
      {here && <MarkBadge m={here} />}
      <header className="mb-2 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className={`h-2 w-2 shrink-0 rounded-full ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
          <span className="truncate text-sm font-bold text-[#eef3e6]">{p.name}</span>
        </span>
        {turn ? (
          <span className="shrink-0 font-mono text-xs font-bold text-[#f5d37a]">{turnSeconds(v) ? formatTurnTime(left) : "playing…"}</span>
        ) : (
          <HandBacks n={p.hand.length} />
        )}
      </header>
      <div className={`flex gap-3 ${side ? "flex-col items-start" : "items-start"}`}>
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex flex-col items-center">
            <Card card={top(p.stock)} size={size} label={`${p.name}'s stock card`} />
            <span className="mt-0.5 text-[10px] text-[#a9c7a0]">
              <b className="text-sm text-[#eef3e6]">{p.stock.length}</b> left
            </span>
          </div>
          {side && turn && <HandBacks n={p.hand.length} />}
        </div>
        <div className="flex min-w-0 gap-1.5">
          {p.discards.map((d, i) => (
            <Stack key={i} pile={d} size={size} max={side ? 6 : 8} label={`${p.name}'s discard pile ${i + 1}`} />
          ))}
        </div>
      </div>
    </section>
  );
};

// ------------------------------------------------------------------ the table

const Game = ({ c, v }: { c: Ctl; v: View }) => {
  const mobile = useIsMobile();
  const me = v.players.find((p) => p.id === c.me);
  const myTurn = v.phase === "playing" && v.turn === c.me;
  const [sel, setSel] = useState<Source | null>(null);
  const left = useTurnLeft(v);
  const fresh = useFreshMark(v.mark);
  const cheers = useCheers(v.social);

  // Any change at the table drops the current pick, so it can never point at a card that moved.
  const stamp = `${v.turn}|${me?.hand.join(",")}|${me?.stock.length}|${me?.discards.map((d) => d.length).join(",")}`;
  useEffect(() => setSel(null), [stamp]);

  // Sounds: a card tap whenever cards land, a chime when it's your turn, ticks in the last seconds.
  const cardStamp = `${v.builds.map((b) => b.length).join(",")}|${v.players.map((p) => p.discards.map((d) => d.length).join(".")).join("/")}`;
  const firstCards = useRef(cardStamp);
  useEffect(() => {
    if (cardStamp !== firstCards.current) playSfx("card");
  }, [cardStamp]);
  useEffect(() => {
    if (myTurn) playSfx("turn");
  }, [myTurn, v.turnAt]);
  const timed = turnSeconds(v) > 0;
  const whole = Math.ceil(left);
  useEffect(() => {
    if (!myTurn || !timed || whole > 10 || whole <= 0) return;
    playSfx(whole <= 5 ? "tock" : "tick");
  }, [whole, myTurn, timed]);
  const over = v.phase === "over";
  useEffect(() => {
    if (over) playSfx(v.winner === c.me ? "win" : "applause");
  }, [over, v.winner, c.me]);

  const picked = !sel || !me ? undefined : sel.from === "hand" ? me.hand[sel.i] : sel.from === "stock" ? top(me.stock) : top(me.discards[sel.i]);
  const pick = (s: Source) => {
    if (!myTurn) return toast("Not your turn yet", { id: "pepebo-hint" });
    playSfx("pick");
    setSel(sameSource(sel, s) ? null : s);
  };

  const onBuild = (to: number) => {
    if (!myTurn) return;
    if (!sel || picked === undefined) return toast("Tap one of your cards first", { id: "pepebo-hint" });
    const need = v.builds[to].length + 1;
    if (picked === WILD && top(v.builds[to]) === WILD) {
      playSfx("error");
      return toast.error("A wild can't go on another wild", { id: "pepebo-hint" });
    }
    if (!fits(picked, need, top(v.builds[to]))) {
      playSfx("error");
      return toast.error(`That pile needs a ${need}`, { id: "pepebo-hint" });
    }
    c.act({ type: "play", to, ...sel });
  };

  const onDiscardPile = (i: number) => {
    if (!me) return;
    if (sel?.from === "hand") return c.act({ type: "discard", i: sel.i, to: i });
    if (me.discards[i].length) pick({ from: "discard", i });
    else if (myTurn) toast("Pick a hand card first, then tap here to discard it", { id: "pepebo-hint" });
  };

  // Seats: you at the bottom, the others clockwise from your left.
  const order = me ? [...v.players.slice(v.players.indexOf(me) + 1), ...v.players.slice(0, v.players.indexOf(me))] : v.players;
  const seats: Seat[] = order.length === 1 ? ["n"] : order.length === 2 ? ["w", "e"] : ["w", "n", "e"];
  const oppSize: CardSize = mobile ? "xs" : "sm";
  const stockHere = me ? stockTargets(v, me.id) : [];

  const hint = !myTurn
    ? null
    : !sel
      ? stockHere.length
        ? "Your stock card fits! Tap it, then a glowing pile."
        : "Tap a card to pick it up."
      : sel.from === "hand"
        ? "Tap a build pile to play it — or one of your discard piles to end your turn."
        : "Tap a build pile to play it.";

  const area = (name: string, node: ReactNode) => (
    <div key={name} style={{ gridArea: name }} className="min-w-0">
      {node}
    </div>
  );

  const center = (
    <section className="relative rounded-3xl border border-[#f5d37a]/20 bg-[radial-gradient(ellipse_at_center,rgba(26,70,58,0.75),rgba(7,24,21,0.8))] p-3 shadow-[inset_0_0_40px_rgba(0,0,0,0.45)] sm:p-4">
      <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-[#f5d37a]/80">
        <span>Community piles</span>
        <span className="normal-case tracking-normal text-[#a9c7a0]">
          {v.draw.length} in the deck{v.done.length ? ` · ${v.done.length} cleared` : ""}
        </span>
      </div>
      <div className="relative flex items-end justify-around gap-2">
        {/* Keep the symbol on its pile but center the caption even for the outermost piles. */}
        {fresh && "build" in fresh.at && (
          <span key={fresh.id} className="frog-mark pointer-events-none absolute left-1/2 top-3/4 z-30 flex w-4/5 justify-center">
            <MarkText m={fresh} />
          </span>
        )}
        <div className="hidden flex-col items-center gap-1 sm:flex" aria-label={`Deck, ${v.draw.length} cards`}>
          <span className="relative" style={{ width: 66, height: 99 }}>
            {[2, 1, 0].map((k) => (
              <span key={k} className="absolute" style={{ top: k * 3, left: k * 2 }}>
                <Card card={v.draw.length > k ? HIDDEN : undefined} size="lg" empty="" />
              </span>
            ))}
          </span>
          <span className="text-[11px] text-[#a9c7a0]">deck</span>
        </div>
        {v.builds.map((b, i) => {
          const need = b.length + 1;
          const t = top(b);
          const here = markOn(fresh, { build: i });
          const canGo = myTurn && picked !== undefined && fits(picked, need, t);
          const stockGlow = myTurn && !sel && stockHere.includes(i);
          return (
            <div key={i} className="relative flex flex-col items-center gap-1">
              {here && <MarkBadge m={here} />}
              <span key={`${i}-${b.length}`} className={b.length ? "frog-land" : ""}>
                <Card
                  card={t === undefined ? undefined : t === WILD ? WILD : b.length}
                  as={t === WILD ? b.length : undefined}
                  size={mobile ? "md" : "lg"}
                  empty="1"
                  glow={canGo || stockGlow}
                  onClick={myTurn ? () => onBuild(i) : undefined}
                  label={`Build pile ${i + 1}, needs ${need}`}
                />
              </span>
              <span className={`text-[11px] ${v.last?.to === i ? "font-bold text-[#f5d37a]" : "text-[#a9c7a0]"}`}>
                needs {need > TOP ? "—" : need}
              </span>
              <span className="flex gap-px min-[380px]:gap-[2px]" aria-hidden>
                {Array.from({ length: TOP }, (_, k) => (
                  <span key={k} className={`h-1 w-1 rounded-full ${k < b.length ? "bg-[#f5d37a]" : "bg-white/15"}`} />
                ))}
              </span>
            </div>
          );
        })}
      </div>

      {(!over || (!v.bestCombo && !!v.turnPlays?.length)) && <TurnStrip plays={v.turnPlays ?? []} />}
      {over && (
        <div className="mt-4 rounded-2xl border border-[#f5d37a]/40 bg-black/40 p-4 text-center">
          <p className="text-2xl font-black text-[#f5d37a]" style={{ fontFamily: "var(--gx-font-display)" }}>
            👑 {playerName(v, v.winner)} wins!
          </p>
          {v.players.every((p) => p.stock.length > 0) && (
            <p className="mt-1 text-sm text-[#cfe0c4]">Nobody could move any more — the smallest stock pile wins.</p>
          )}
          <p className="mt-1 text-sm text-[#a9c7a0]">
            {v.players
              .filter((p) => p.id !== v.winner)
              .map((p) => `${p.name}: ${p.stock.length} left`)
              .join(" · ")}
          </p>
          {v.bestCombo && <BestCombo name={playerName(v, v.bestCombo.by)} plays={v.bestCombo.plays} />}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              className={`${btn} border border-[#f5d37a]/50 bg-black/30 text-[#fff1c4]`}
              onClick={() => c.act({ type: "cheer", kind: "clap", for: v.winner ?? undefined })}
            >
              👏 Clap
            </button>
            <button className={`${btn} bg-[#f5d37a] text-[#1b1604]`} onClick={() => c.act({ type: "rematch" })}>
              Rematch
            </button>
          </div>
        </div>
      )}
    </section>
  );

  const mine = me && (
    <section
      className={`relative rounded-3xl border p-3 backdrop-blur-sm transition sm:p-4 ${
        myTurn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#0b2420]/80" : "border-white/10 bg-[#071815]/70"
      } ${markOn(fresh, { seat: me.id })?.kind === "blunder" ? "frog-shake" : ""}`}
      aria-label="Your seat"
    >
      {markOn(fresh, { seat: me.id }) && <MarkBadge m={markOn(fresh, { seat: me.id })!} />}
      <p className={`mb-2 text-center text-sm font-bold ${myTurn ? "text-[#f5d37a]" : "text-[#a9c7a0]"}`}>
        {over ? "Game over" : myTurn ? "YOUR TURN" : `${playerName(v, v.turn)} is playing…`}
        {hint && <span className="block text-xs font-normal text-[#cfe0c4]">{hint}</span>}
      </p>

      <div className="flex items-start justify-center gap-3 sm:gap-6">
        <div className="flex flex-col items-center gap-1">
          <span className="text-[10px] uppercase tracking-widest text-[#f5d37a]/80">Stock</span>
          <Card
            card={top(me.stock)}
            size={mobile ? "md" : "lg"}
            selected={sel?.from === "stock"}
            glow={myTurn && !sel && stockHere.length > 0}
            onClick={me.stock.length ? () => pick({ from: "stock" }) : undefined}
            label="Your stock pile"
          />
          <span className="text-xs text-[#a9c7a0]">
            <b className="text-base text-[#eef3e6]">{me.stock.length}</b> left
          </span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-[10px] uppercase tracking-widest text-[#f5d37a]/80">Your discard piles</span>
          <div className="flex gap-1.5 sm:gap-2">
            {Array.from({ length: PILES }, (_, i) => (
              <Stack
                key={i}
                pile={me.discards[i]}
                size={mobile ? "sm" : "md"}
                max={9}
                selected={sel?.from === "discard" && sel.i === i}
                glow={myTurn && sel?.from === "hand"}
                onClick={() => onDiscardPile(i)}
                label={`Your discard pile ${i + 1}`}
              />
            ))}
          </div>
        </div>
      </div>

      <p className="mb-1 mt-3 text-center text-[10px] uppercase tracking-widest text-[#f5d37a]/80">Your hand</p>
      <div className="flex min-h-[90px] items-end justify-center gap-1.5 sm:gap-2">
        {me.hand.map((card, i) => (
          <Card
            key={i}
            card={card}
            size={mobile ? "md" : "lg"}
            selected={sel?.from === "hand" && sel.i === i}
            onClick={() => pick({ from: "hand", i })}
            label={`Hand card ${card === WILD ? "wild" : card}`}
          />
        ))}
        {me.hand.length === 0 && v.phase === "playing" && (
          <div className="pb-4 text-center text-sm text-[#a9c7a0]">
            No cards in hand.
            {myTurn && (
              <button className={`${btn} ml-2 bg-white/10 py-1.5 text-sm`} onClick={() => c.act({ type: "pass" })}>
                Pass
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );

  const templates = mobile
    ? { cols: "repeat(2, minmax(0, 1fr))", areas: `"n n" "w e" "c c" "s s"` }
    : { cols: "minmax(0, 1fr) minmax(0, 1.7fr) minmax(0, 1fr)", areas: `". n ." "w c e" "w s e"` };

  return (
    <div>
      <TurnClock v={v} me={c.me} left={left} />
      <div className="grid gap-3" style={{ gridTemplateColumns: templates.cols, gridTemplateAreas: templates.areas }}>
        {order.map((p, k) =>
          area(seats[k], <Opponent p={p} seat={seats[k]} v={v} mark={fresh} left={left} size={oppSize} />),
        )}
        {area("c", center)}
        {mine && area("s", mine)}
      </div>

      <div className="mx-auto mt-3 max-w-2xl rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-[#a9c7a0]">
        {[...v.log]
          .reverse()
          .slice(0, 6)
          .map((l) => (
            <p key={l.id} className="py-0.5">
              {l.text}
            </p>
          ))}
      </div>
      <div className="mx-auto max-w-2xl">{rules}</div>

      <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
      <CheerRain cheers={cheers} />
      <Confetti shot={over && v.winner ? `${v.winner}|${v.log[v.log.length - 1]?.id ?? 0}` : null} />
    </div>
  );
};

const Pepebo = () => {
  useMusic();
  return (
    <GamePage def={pepebo} meta={meta} lobbyExtra={(c, v) => <LobbyOptions c={c} v={v} />}>
      {(c, v) => <Game c={c} v={v} />}
    </GamePage>
  );
};

export default Pepebo;
