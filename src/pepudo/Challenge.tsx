import { ReactNode, useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Action, GameState, MAX_DICE, PREDICTIONS, Player, bidText, judgeBid, playerName, totalDice } from "./engine";
import { Die } from "./Die";
import { revealCups } from "./reveal";

const labels = { high: "Too high", exact: "Exact", low: "Too low" };
type Props = { v: GameState; act: (action: Action) => void };

export function Predictions({ v, act, me }: Props & { me: Player }) {
  return (
    <section className="rounded-2xl border border-[#ffd54a]/30 bg-black/25 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-[#fff1c4]">{v.bid ? "How good is the bid?" : "You’re out of dice"}</h2>
        <span className="shrink-0 rounded-full bg-[#ffd54a]/10 px-2 py-1 text-xs font-bold text-[#ffd54a]">
          Streak {me.streak ?? 0}
        </span>
      </div>
      {v.bid ? (
        <>
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {PREDICTIONS.map((prediction) => (
              <button
                key={prediction}
                aria-pressed={me.prediction === prediction}
                onClick={() => act({ type: "predict", prediction, bidId: v.logSeq })}
                className="rounded-xl border border-white/15 bg-black/25 px-1 py-3 text-sm font-bold transition-colors aria-pressed:border-[#ffd54a] aria-pressed:bg-[#ffd54a] aria-pressed:text-[#2a1a05]"
              >
                {labels[prediction]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-[#cfe0c4]">Your pick stays private until the call. A raise clears it.</p>
        </>
      ) : (
        <p className="mt-1 text-sm text-[#cfe0c4]">Predict the next bid to build a streak.</p>
      )}
    </section>
  );
}

export function Challenge({ v, act, me, children }: Props & { me: string; children: ReactNode }) {
  const r = v.reveal!;
  const { cups, rolled, wilds, atCap } = revealCups(v);
  const over = v.phase === "over";
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const last = cups.length + 1;
  const done = reduced || step >= last;
  const opened = done ? cups.length : Math.min(step, cups.length);
  const count = done ? r.actual : cups.slice(0, opened).reduce((n, cup) => n + cup.hits, 0);
  const predictions = v.players.filter((p) => p.prediction);
  const answer = judgeBid(r.bid.qty, r.actual);

  useEffect(() => {
    if (done) return;
    const ms = step === last - 1 ? 650 : Math.min(550, 2400 / cups.length);
    const timer = setTimeout(() => setStep((n) => n + 1), ms);
    return () => clearTimeout(timer);
  }, [step, done, last, cups.length]);

  return (
    <>
      <div className="flex items-center justify-between text-xs uppercase tracking-widest text-[#9fc79a]">
        <span>Round {v.round}</span>
        <span>{rolled} dice rolled</span>
      </div>
      <section className="rounded-2xl border border-[#ffd54a]/35 bg-black/30 p-3 text-center">
        <p className="break-words text-sm text-[#cfe0c4]">
          {playerName(v, r.caller)} called <b className="text-[#ffd54a]">{r.kind.toUpperCase()}</b> on{" "}
          {playerName(v, r.bid.by)}’s {bidText(r.bid)}
        </p>
        <div className="my-3 flex items-center justify-center gap-3" role="status" aria-atomic>
          <Die face={r.bid.face} size={40} />
          <div className="text-left">
            <div className="text-3xl font-black leading-none tabular-nums">
              <span key={count} className="inline-block text-[#fff1c4] motion-safe:animate-in motion-safe:zoom-in-75">{count}</span>
              <span className="text-base text-[#9fc79a]"> / {r.bid.qty} needed</span>
            </div>
            <p className="mt-1 text-xs text-[#cfe0c4]">
              {done ? (r.bid.face === 1 ? "Pepes only" : `${r.actual - wilds} matching + ${wilds} wild`)
                : opened < cups.length ? `Cups lifted · ${opened} of ${cups.length}`
                : r.bid.face === 1 ? "Counting Pepes…" : "Adding wild Pepes…"}
            </p>
          </div>
        </div>

        <ul className="space-y-1.5">
          {cups.map(({ player, dice, hits, wilds: extra }, i) => {
            const open = i < opened;
            return (
              <li key={player.id} className="flex min-h-14 items-center gap-1.5 rounded-xl bg-black/25 px-2 py-1.5">
                <div className="min-w-0 flex-1 text-left text-sm font-bold">
                  <p className="truncate">{player.id === me ? "You" : player.name}</p>
                  <p className="text-xs font-normal text-[#a9c7a0]">
                    {done ? !player.count ? "Out" : over ? `${player.count} left` : `${player.count} next` : `${dice.length} rolled`}
                  </p>
                </div>
                <div className="relative flex h-10 items-center justify-center gap-1.5 overflow-hidden px-1">
                  <span
                    aria-hidden
                    className={`absolute inset-x-0 top-2 z-10 h-7 rounded-t-xl rounded-b-md border-b-4 border-[#975b29] bg-gradient-to-r from-[#a6622b] via-[#ffd790] to-[#a6622b] shadow-md motion-safe:transition-transform motion-safe:duration-300 ${open ? "-translate-y-[140%]" : ""}`}
                  />
                  {dice.map((face, j) => {
                    const hit = face === r.bid.face || (done && face === 1);
                    return (
                      <span key={j} role="img" aria-label={open ? (face === 1 ? "Pepe" : `Die ${face}`) : "Hidden die"} className="flex">
                        <Die face={open ? face : null} size={23} highlight={open && hit} dim={open && !hit} />
                      </span>
                    );
                  })}
                </div>
                <span className="w-6 text-sm font-bold tabular-nums text-[#ffd54a]">{open ? `+${hits + (done ? extra : 0)}` : "…"}</span>
              </li>
            );
          })}
        </ul>

        {!done ? (
          <button onClick={() => setStep(last)} className="mt-3 w-full rounded-xl border border-white/20 p-3 text-sm font-bold">
            Reveal now
          </button>
        ) : (
          <div className="mt-3 space-y-2">
            <p className={`break-words font-bold ${r.gainer ? "text-[#b7f27a]" : "text-[#ffaaa3]"}`}>
              {r.loser
                ? `${playerName(v, r.loser)} loses a die${r.kind === "calza" ? " · off the mark" : answer === "high" ? " · caught bluffing" : " · the bid holds"}`
                : `Spot on! ${playerName(v, r.gainer)} ${atCap ? `is already at the limit of ${MAX_DICE} dice` : "wins a die"}`}
            </p>
            {over ? (
              <p className="break-words text-xl font-black text-[#ffd54a]">👑 {playerName(v, v.winner)} wins!</p>
            ) : (
              <p className="text-sm text-[#cfe0c4]">{totalDice(v)} dice next round</p>
            )}
            {predictions.length > 0 && (
              <div className="rounded-xl bg-black/25 p-3 text-left text-sm">
                <h3 className="mb-2 font-bold text-[#fff1c4]">Predictions · {labels[answer]}</h3>
                {predictions.map((p) => (
                  <p key={p.id} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="min-w-0 truncate">{p.id === me ? "You" : p.name}</span>
                    <span className={`shrink-0 ${p.prediction === answer ? "text-[#b7f27a]" : "text-[#ffaaa3]"}`}>
                      {p.prediction === answer ? "✓" : "×"} {labels[p.prediction!]} · Streak {p.streak}
                    </span>
                  </p>
                ))}
              </div>
            )}
            <button className="w-full rounded-xl bg-[#b7f27a] p-3 font-bold text-[#0d2b1b]" onClick={() => act({ type: over ? "rematch" : "next" })}>
              {over ? "Rematch" : "Next round →"}
            </button>
          </div>
        )}
      </section>
      {done && children}
    </>
  );
}
