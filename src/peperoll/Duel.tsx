import { Check, LockKeyhole } from "lucide-react";
import { btn } from "@/games/shell";
import { PepeDie } from "./Dice";
import { Action, CATS, CAT_NAME, Cat, DUEL_ROUNDS, GameState, PEPE_BONUS, duelRevealed, options, total } from "./engine";

type Props = { v: GameState; me: string; isHost: boolean; act: (action: Action) => void };

export const ModePicker = ({ v, isHost, act }: Omit<Props, "me">) => (
  <section>
    <p className="mb-2 text-xs uppercase tracking-widest text-[#9fc79a]">Game mode</p>
    <div className="grid grid-cols-2 gap-2">
      {(["classic", "duel"] as const).map((mode) => (
        <button
          key={mode}
          aria-pressed={v.mode === mode}
          disabled={!isHost}
          onClick={() => act({ type: "config", mode })}
          className={`rounded-xl border px-2 py-3 font-bold ${v.mode === mode
            ? "border-[#f5d37a] bg-[#f5d37a]/10 text-[#f5d37a]"
            : "border-white/10 bg-black/20 text-[#cfe0c4]"}`}
        >
          {mode === "duel" ? "Same dice" : "Classic"}
          <span className="block text-xs font-normal">{mode === "duel" ? "3 rounds · duel" : "13 rounds"}</span>
        </button>
      ))}
    </div>
    <p className="mt-2 text-sm text-[#a9c7a0]">
      {v.mode === "duel"
        ? "Take the same rolls together. Keep dice in secret, then compare choices when everyone locks in."
        : "Take turns rolling and fill all thirteen boxes."}
    </p>
  </section>
);

export const DuelProgress = ({ v, me }: Pick<Props, "v" | "me">) => (
  <div className="space-y-2">
    <div className="flex justify-between gap-1 text-xs font-bold">
      <span className="uppercase tracking-wide text-[#f5d37a]">Same dice · {v.round}/{DUEL_ROUNDS}</span>
      <span className="text-[#cfe0c4]">{v.duel!.picks.length}/{v.players.length} locked</span>
    </div>
    <ul className="flex flex-wrap gap-1.5">
      {v.players.map((p) => (
        <li key={p.id} className="flex items-center gap-1 rounded-full border border-white/10 bg-black/25 px-2 py-1 text-xs">
          {v.duel!.picks.some((pick) => pick.id === p.id) && <Check size={14} aria-label="Locked" className="text-[#9be86c]" />}
          <span className="max-w-[7rem] truncate">{p.id === me ? "You" : p.name}</span>
          <b className="text-[#f5d37a]">{total(p)}</b>
        </li>
      ))}
    </ul>
  </div>
);

export function DuelPanel({ v, me, isHost, act }: Props) {
  const { hands, picks } = v.duel!;
  const mine = picks.find((p) => p.id === me)?.box;
  if (duelRevealed(v)) {
    return (
      <section className="space-y-2 rounded-2xl border border-[#f5d37a]/30 bg-black/30 p-3">
        <h2 className="font-black text-[#f5d37a]">Round {v.round} · Compare rolls</h2>
        <p className="text-xs text-[#cfe0c4]">Green rings mark dice kept from the previous roll.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {v.players.map((p) => {
            const { throws } = hands.find((h) => h.id === p.id)!;
            const box = picks.find((pick) => pick.id === p.id)!.box!;
            return (
              <div key={p.id} className="rounded-xl bg-white/5 px-3 py-2">
                <p className="flex items-center justify-between gap-1 text-sm">
                  <b className="truncate">{p.id === me ? "You" : p.name}</b>
                  <span className="shrink-0 text-[#f5d37a]">{CAT_NAME[box.cat]} <b>+{box.points}</b>{box.bonus && ` +${PEPE_BONUS} bonus`}</span>
                </p>
                {throws.map(({ dice, rolled }, n) => (
                  <div key={n} className="my-3 flex items-center gap-2">
                    <span className="mr-1 text-xs text-[#a9c7a0]">Roll {n + 1}</span>
                    {dice.map((face, i) => (
                      <PepeDie key={i} face={face} size={25} glow={!rolled[i]} label={`${face}${rolled[i] ? "" : " kept"}`} />
                    ))}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        {v.phase === "playing" && (isHost ? (
          <button className={`${btn} w-full bg-[#f5d37a] text-[#1b1604]`} onClick={() => act({ type: "next" })}>
            Start round {v.round + 1}
          </button>
        ) : <p className="text-center text-sm text-[#cfe0c4]">Waiting for the host to start the next round…</p>)}
      </section>
    );
  }
  if (mine) {
    return (
      <p role="status" className="rounded-xl bg-black/30 p-3 text-center text-sm text-[#fff1c4]">
        <LockKeyhole className="mr-1 inline" size={15} /> {CAT_NAME[mine.cat]} · {mine.points} points{mine.bonus && ` +${PEPE_BONUS} bonus`}
      </p>
    );
  }
  const player = v.players.find((p) => p.id === me)!;
  const choices = options(player, v.dice);
  const available = CATS.filter((cat) => choices[cat] !== undefined).sort((a, b) => choices[b]! - choices[a]!);
  const pick = (cat: Cat) => {
    if (choices[cat] === 0 && !window.confirm(`Put 0 in ${CAT_NAME[cat]}?`)) return;
    act({ type: "score", cat });
  };

  return (
    <section>
      <h2 className="mb-2 text-sm font-bold text-[#cfe0c4]">Lock one box · use each only once</h2>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {available.map((cat) => (
          <button
            key={cat}
            onClick={() => pick(cat)}
            className={`flex min-h-11 items-center justify-between gap-1 rounded-xl border px-2 py-2 text-left text-xs font-bold sm:text-sm ${choices[cat]
              ? "border-[#9be86c]/40 bg-[#9be86c]/10 text-[#d9f5bd] hover:bg-[#9be86c]/20"
              : "border-white/10 bg-black/20 text-[#a9c7a0]"}`}
          >
            {CAT_NAME[cat]} <b className="text-base">{choices[cat]}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
