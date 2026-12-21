import { useEffect, useState } from "react";
import { CardBack, PepeCard } from "./Card";
import { BONUS, Draw, FlipReplay, GameState, Player, SET_SIZE, cardName, playerName, roundScore } from "./engine";
import "./flip.css";

const description: Record<Draw["effect"], string> = {
  number: "New number",
  seven: `Pepe 7! +${BONUS} bonus`,
  modifier: "Modifier",
  save: "Second Chance used",
  bust: "Bust · 0 points",
  protection: "Protected",
  held: "Action held",
  action: "Action",
};

function label(draw: Draw) {
  return typeof draw.card === "number" ? String(draw.card) : cardName(draw.card);
}

/** Display only host-recorded cards. A duplicate or seventh number can end the run early. */
export function FlipThree({ run, name, onDone }: { run: FlipReplay; name: string; onDone: (id: number) => void }) {
  const [shown, setShown] = useState(0);
  const last = run.draws[shown - 1];
  const done = shown === run.draws.length;
  const stopped = last?.effect === "bust" || last?.effect === "seven";
  const held = run.draws.slice(0, shown).filter((d) => d.effect === "held");
  useEffect(() => {
    const timer = setTimeout(() => {
      if (done) onDone(run.id);
      else setShown((n) => n + 1);
    }, done ? 850 : shown ? 600 : 220);
    return () => clearTimeout(timer);
  }, [run.id, done, shown, onDone]);

  return (
    <section className="rounded-3xl border border-[#ffd54a]/50 bg-[#142810] px-3 py-5 text-center shadow-xl">
      <h2 className="text-xs font-bold uppercase tracking-[0.22em] text-[#ffd54a]">Flip Three</h2>
      <p className="mt-1 truncate text-xl font-black">{name}</p>
      <div className="mt-5 flex justify-center gap-4">
        {[0, 1, 2].map((i) => {
          const draw = i < shown ? run.draws[i] : null;
          return (
            <span key={i} className="flex w-16 flex-col items-center gap-2">
              <span className={`pepe7-flip ${draw ? "pepe7-flip-up" : ""} ${done && !draw ? "opacity-20" : ""}`} aria-hidden>
                <CardBack size="lg" />
                {draw && <span><PepeCard card={draw.card} size="lg" bad={draw.effect === "bust"} /></span>}
              </span>
              <span className="text-xs font-bold text-[#cfe0c4]">{draw ? label(draw) : done ? "—" : i + 1}</span>
            </span>
          );
        })}
      </div>
      <div role="status" aria-atomic className="my-4 min-h-14">
        <p className={`font-bold ${last?.effect === "bust" ? "text-red-300" : "text-[#ffd54a]"}`}>
          {last ? description[last.effect] : "Three cards to flip"}
        </p>
        {!!held.length && (
          <p className="mt-1 text-sm text-[#cfe0c4]">
            {stopped ? "Discarded" : "Waiting"} · {held.map((d) => cardName(d.card)).join(" · ")}
          </p>
        )}
      </div>
      <button onClick={() => onDone(run.id)} className="rounded-xl border border-white/20 px-6 py-3 text-sm font-bold">
        {done ? "Back to the table" : "Skip animation"}
      </button>
    </section>
  );
}

export function FlipSummary({ v, run }: { v: GameState; run: FlipReplay }) {
  const waiting = v.tasks.flatMap((task) => task.k === "choose" && task.by === run.pid ? [cardName(task.card)] : []);
  return (
    <div className="rounded-xl border border-[#ffd54a]/30 bg-black/25 px-3 py-2 text-sm">
      <p className="truncate font-bold text-[#ffd54a]">Flip Three · {playerName(v, run.pid)}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {run.draws.map((draw) => (
          <span className="flex items-center gap-1.5 text-xs text-[#cfe0c4]" key={draw.seq}>
            <PepeCard card={draw.card} size="sm" bad={draw.effect === "bust"} />
            {draw.effect === "held" ? label(draw) : description[draw.effect]}
          </span>
        ))}
      </div>
      {!!waiting.length && <p className="mt-2 text-xs font-bold text-[#ffd54a]">Waiting · {waiting.join(" · ")}</p>}
    </div>
  );
}

export function OnSix({ v, p }: { v: GameState; p: Player }) {
  const flash = v.flash?.pid === p.id && v.flash.fromSix ? v.flash : null;
  if (p.status === "pepe7" || (p.status === "bust" && p.nums.length === SET_SIZE - 1)) {
    return (
      <p className={`mt-2 text-xs font-bold ${p.status === "bust" ? "text-red-300" : "text-[#ffd54a]"}`}>
        {p.status === "bust" ? `Another ${p.bustCard} · Bust on six` : `Seven different numbers · +${BONUS} bonus`}
      </p>
    );
  }
  if (v.phase !== "playing" || p.status !== "in" || p.nums.length !== SET_SIZE - 1) return null;
  return (
    <div className="mt-2 flex items-center gap-3 rounded-xl border border-[#ffd54a]/35 bg-[#ffd54a]/10 px-2 py-2">
      <span aria-label="Empty seventh slot" className="flex h-11 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-[#ffd54a]/70 font-black text-[#ffd54a]">?</span>
      <div className="text-xs text-[#d9f5bd]">
        <p className="font-bold text-[#ffd54a]">Six down · {roundScore(p)} points to bank</p>
        <p>One more distinct number earns +{BONUS}.</p>
        {flash && <p className="font-bold">{description[flash.effect]} · {label(flash)}</p>}
      </div>
    </div>
  );
}
