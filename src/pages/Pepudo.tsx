import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Challenge, Predictions } from "@/pepudo/Challenge";
import { Die } from "@/pepudo/Die";
import { Action, GameState, bidText, isValidBid, minQty, playerName, suggestedBid, totalDice } from "@/pepudo/engine";
import { pepudo } from "@/pepudo/def";
import { Controller } from "@/games/net";
import { GameMeta, GamePage, Rules, btn } from "@/games/shell";

type Ctl = Controller<GameState, Action>;

const rules = (
  <Rules>
    <li>Everyone has 5 hidden dice. Each round, take turns bidding how many dice of a face are on the whole table.</li>
    <li>
      <b>Pepes are wild</b> — they count as every other face.
    </li>
    <li>Raise with more dice, or the same amount of a higher face.</li>
    <li>Switching to Pepes: half the amount (rounded up) is enough. Back from Pepes: double + 1. You can't open on Pepes.</li>
    <li>
      <b>Dudo!</b> = "I doubt it". All dice are shown: if there are fewer than bid, the bidder loses a die, otherwise you do.
    </li>
    <li>
      <b>Calza!</b> = "exactly right". If spot on, you win a die back (max 5); otherwise you lose one.
    </li>
    <li>Out of dice? Predict whether the current bid is too high, exact or too low. A correct pick grows your streak. A miss resets it. Skipping has no effect.</li>
    <li>Whoever lost (or won) a die starts the next round. Last frog standing wins.</li>
  </Rules>
);

const DiceRow = ({ dice, count, size }: { dice: number[]; count: number; size: number }) => (
  <div className="flex flex-wrap gap-1">
    {Array.from({ length: count }, (_, i) => <Die key={i} face={dice[i]} size={size} />)}
  </div>
);

const Players = ({ v, me }: { v: GameState; me: string }) => {
  return (
    <div className="space-y-2">
      {v.players.map((p) => {
        const turn = v.turn === p.id;
        const out = p.count === 0;
        return (
          <div
            key={p.id}
            className={`rounded-xl border px-3 py-2 transition ${
              turn ? "border-[#ffd54a] bg-[#ffd54a]/10 shadow-[0_0_16px_rgba(255,213,74,0.25)]" : "border-white/10 bg-black/20"
            } ${out ? "opacity-40" : ""}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className={`h-2 w-2 shrink-0 rounded-full ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                <span className="truncate font-semibold">
                  {p.name}
                  {p.id === me && <span className="text-[#9fc79a]"> (you)</span>}
                </span>
                {turn && <span className="animate-pulse text-xs font-bold text-[#ffd54a]">thinking…</span>}
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs text-[#a9c7a0]">
                {v.bid?.by === p.id && v.phase === "bidding" && (
                  <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[#eef3e6]">{bidText(v.bid)}</span>
                )}
                <span>{out ? "out" : `${p.count} 🎲`}</span>
              </div>
            </div>
            {!out && p.id !== me && (
              <div className="mt-1.5">
                <DiceRow dice={p.dice} count={p.count} size={22} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

const RaiseControls = ({ v, act }: { v: GameState; act: Ctl["act"] }) => {
  const total = totalDice(v);
  const me = v.players.find((p) => p.id === v.turn)!;
  const [bid, setBid] = useState(() => suggestedBid(v.bid, me.dice, total));
  if (!bid) return <p className="text-center text-sm text-[#cfe0c4]">No higher bid is possible. Call Dudo or Calza.</p>;

  const { face, qty } = bid;
  const min = minQty(v.bid, face);
  const pickFace = (f: number) => {
    const m = minQty(v.bid, f);
    if (m === null || m > total) return;
    setBid({ face: f, qty: m });
  };

  const canBid = isValidBid(v.bid, qty, face, total);

  return (
    <>
      <div className="flex items-center justify-center gap-3">
        <button
          className="rounded-full bg-white/10 p-3 disabled:opacity-30"
          disabled={min === null || qty <= min}
          onClick={() => setBid({ face, qty: qty - 1 })}
          aria-label="Less"
        >
          <Minus size={20} />
        </button>
        <div className="flex items-center gap-2 text-4xl font-black tabular-nums">
          {qty} <span className="text-2xl text-[#a9c7a0]">×</span> <Die face={face} size={48} />
        </div>
        <button
          className="rounded-full bg-white/10 p-3 disabled:opacity-30"
          disabled={qty >= total}
          onClick={() => setBid({ face, qty: qty + 1 })}
          aria-label="More"
        >
          <Plus size={20} />
        </button>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-0.5 min-[380px]:gap-1.5">
        {[1, 2, 3, 4, 5, 6].map((f) => {
          const m = minQty(v.bid, f);
          const ok = m !== null && m <= total;
          return (
            <button
              key={f}
              aria-label={f === 1 ? "Pepes" : `Face ${f}`}
              aria-pressed={face === f}
              disabled={!ok}
              onClick={() => pickFace(f)}
              className={`rounded-xl p-0.5 transition disabled:opacity-25 min-[380px]:p-1 ${face === f ? "bg-[#ffd54a]/30 ring-2 ring-[#ffd54a]" : ""}`}
            >
              <Die face={f} size={38} />
            </button>
          );
        })}
      </div>

      <button
        className={`${btn} mt-4 w-full bg-[#b7f27a] text-lg text-[#0d2b1b]`}
        disabled={!canBid}
        onClick={() => act({ type: "bid", qty, face })}
      >
        Bid {bidText({ qty, face })}
      </button>
    </>
  );
};

const BidControls = ({ v, act }: { v: GameState; act: Ctl["act"] }) => (
  <div className="rounded-2xl border border-[#ffd54a]/50 bg-black/30 p-4">
    <p className="mb-3 text-center text-sm font-bold uppercase tracking-widest text-[#ffd54a]">Your turn</p>
    <RaiseControls v={v} act={act} />

    {v.bid && (
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button className={`${btn} bg-[#e2483d] text-white`} onClick={() => act({ type: "dudo" })}>
          DUDO!
          <span className="block text-[11px] font-normal opacity-80">that's a lie</span>
        </button>
        <button className={`${btn} bg-[#e6a23c] text-[#2a1a05]`} onClick={() => act({ type: "calza" })}>
          CALZA!
          <span className="block text-[11px] font-normal opacity-80">exactly right</span>
        </button>
      </div>
    )}
  </div>
);

const meta: GameMeta = {
  name: "Pepudo",
  path: "/pepudo",
  tagline: "Liar's dice with frogs. Bluff your colleagues.",
  background: "radial-gradient(ellipse at top, #1f5a3c 0%, #123726 55%, #0a2117 100%)",
  rules,
};

const Game = ({ c, v }: { c: Ctl; v: GameState }) => {
  const myTurn = v.phase === "bidding" && v.turn === c.me;
  const meP = v.players.find((p) => p.id === c.me);
  const history = (
    <div className="rounded-xl bg-black/20 p-3 text-xs text-[#a9c7a0]">
      {[...v.log]
        .reverse()
        .slice(0, 6)
        .map((l) => (
          <p key={l.id} className="py-0.5">
            {l.text}
          </p>
        ))}
    </div>
  );

  if (v.reveal) {
    return (
      <div className="space-y-4">
        <Challenge key={v.logSeq} v={v} me={c.me} act={c.act}>{history}</Challenge>
        {rules}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs uppercase tracking-widest text-[#9fc79a]">
        <span>Round {v.round}</span>
        <span>{totalDice(v)} {totalDice(v) === 1 ? "die" : "dice"} on the table</span>
      </div>

      {v.phase === "bidding" && (
        <div className="rounded-2xl bg-black/25 p-3 text-center">
          {v.bid ? (
            <>
              <p className="text-xs uppercase tracking-widest text-[#9fc79a]">{playerName(v, v.bid.by)} bids</p>
              <p className="mt-1 flex items-center justify-center gap-2 text-4xl font-black">
                {v.bid.qty} <span className="text-2xl text-[#a9c7a0]">×</span> <Die face={v.bid.face} size={44} />
              </p>
            </>
          ) : (
            <p className="py-3 text-[#cfe0c4]">{playerName(v, v.turn)} opens the bidding…</p>
          )}
        </div>
      )}

      {meP && meP.count > 0 && (
        <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
          <p className="mb-2 text-xs uppercase tracking-widest text-[#9fc79a]">Your dice</p>
          <DiceRow dice={meP.dice} count={meP.count} size={46} />
        </div>
      )}
      {meP?.count === 0 && <Predictions v={v} me={meP} act={c.act} />}

      {myTurn && <BidControls key={`${v.round}:${v.bid?.by}:${v.bid?.qty}:${v.bid?.face}`} v={v} act={c.act} />}

      <Players v={v} me={c.me} />

      {history}
      {rules}
    </div>
  );
};

const Pepudo = () => (
  <GamePage def={pepudo} meta={meta}>
    {(c, v) => <Game c={c} v={v} />}
  </GamePage>
);

export default Pepudo;
