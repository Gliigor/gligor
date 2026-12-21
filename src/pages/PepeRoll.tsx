import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Dices } from "lucide-react";
import { DuelPanel, DuelProgress, ModePicker } from "@/peperoll/Duel";
import { PepeDie } from "@/peperoll/Dice";
import {
  Action,
  CAT_HINT,
  CAT_NAME,
  Cat,
  GameState,
  LOWER,
  MAX_ROLLS,
  PEPE_BONUS,
  UPPER,
  UPPER_BONUS,
  UPPER_BONUS_AT,
  duelRevealed,
  lowerTotal,
  nameOf,
  oneDieLeft,
  options,
  total,
  upperBonus,
  upperTotal,
} from "@/peperoll/engine";
import { peperoll } from "@/peperoll/def";
import { Controller } from "@/games/net";
import { GameMeta, GamePage, Rules, btn } from "@/games/shell";
import { SocialAction, WithSocial } from "@/games/social";
import { ChatPanel, CheerRain, Confetti, SoundControl } from "@/games/TableTalk";
import { useCheers } from "@/games/useCheers";
import { Sfx, playSfx, useMusic } from "@/games/audio";
import { faceFor } from "@/games/faces";
import { useIsMobile } from "@/hooks/use-mobile";

type View = WithSocial<GameState>;
type Ctl = Controller<View, Action | SocialAction>;

const rules = (
  <Rules>
    <li><b>Classic</b> · Take turns over 13 rounds. Roll the five dice up to 3 times per turn.</li>
    <li><b>Same dice</b> · Play 3 rounds together. You start with the same dice. Each rerolled position gets the same number for everyone on that attempt. Choose your holds in secret and lock one unused box. Compare all rolls when everyone locks in.</li>
    <li>Between rolls, tap dice to keep them. Only the others are rolled again.</li>
    <li>Then fill one empty box on your scorecard, even if it scores 0. Every box is used once.</li>
    <li>
      <b>Ones to Sixes</b> add up that number. Reach <b>{UPPER_BONUS_AT}</b> in those six boxes for a <b>+{UPPER_BONUS}</b>{" "}
      bonus (three of each number gets you there).
    </li>
    <li>
      <b>Three / Four of a kind</b> score all five dice. <b>Full house</b> (3 + 2 the same) 25. <b>Small run</b> (4 in a row)
      30. <b>Big run</b> (5 in a row) 40. <b>Free choice</b> scores all five dice.
    </li>
    <li>
      <b>PEPE!</b> is five of a kind: 50. Roll another one later and get <b>+{PEPE_BONUS}</b>, and use it as a joker: its
      number's box if that's empty, otherwise any lower box for full points.
    </li>
    <li>Most points at the end wins. The 1 on the dice is a Pepe.</li>
  </Rules>
);

const logo = <img src={faceFor(12)} alt="" aria-hidden width={36} height={36} className="h-9 w-9 object-contain" />;

const meta: GameMeta = {
  name: "Pepe Roll",
  path: "/peperoll",
  tagline: "Five dice, three rolls, thirteen boxes. Roll five of a kind and shout PEPE!",
  background: "#061210",
  rules,
  forest: true,
  wide: true,
  logo,
  toolbar: <SoundControl />,
};

/** Guest snapshots recreate objects. Only a new event can replace its timer or play its sound. */
function useFlash(seq: number | undefined, ms: number, sound: Sfx) {
  const seen = useRef(seq); // don't replay the last event on joining
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    if (seq === seen.current) return;
    seen.current = seq;
    if (seq == null) {
      setActive(null);
      return;
    }
    setActive(seq);
    playSfx(sound);
    const t = setTimeout(() => setActive(null), ms);
    return () => clearTimeout(t);
  }, [seq, ms, sound]);
  return seq != null && active === seq;
}

const short = (name: string) => (name.length > 8 ? `${name.slice(0, 7)}…` : name);

const Scorecard = ({ c, v }: { c: Ctl; v: View }) => {
  const mobile = useIsMobile();
  const active = v.players.find((p) => p.id === v.turn);
  const live = v.phase === "playing" && v.rolls > 0 && active ? options(active, v.dice) : {};
  const mine = v.turn === c.me;

  const pick = (cat: Cat, pts: number) => {
    if (pts === 0 && !window.confirm(`Put 0 in ${CAT_NAME[cat]}?`)) return;
    c.act({ type: "score", cat });
  };

  const cell = (pid: string, cat: Cat) => {
    const p = v.players.find((x) => x.id === pid)!;
    const got = p.card[cat];
    if (got !== undefined) return <span className={got === 0 ? "text-white/35" : "font-bold text-[#fff1c4]"}>{got}</span>;
    if (pid !== v.turn || live[cat] === undefined) return <span className="text-white/15">·</span>;
    const pts = live[cat]!;
    if (mine)
      return (
        <button
          onClick={() => pick(cat, pts)}
          className={`w-full rounded-md px-1 py-0.5 font-black transition active:scale-95 ${
            pts > 0 ? "frog-turn-glow bg-[#9be86c]/25 text-[#d9f5bd] ring-1 ring-[#9be86c]/60 hover:bg-[#9be86c]/40" : "bg-white/5 text-white/40 hover:bg-white/10"
          }`}
          aria-label={`Put ${pts} in ${CAT_NAME[cat]}`}
        >
          {pts}
        </button>
      );
    return <span className={`italic ${pts > 0 ? "text-[#9be86c]/70" : "text-white/20"}`}>{pts}</span>;
  };

  const row = (cat: Cat) => (
    <tr key={cat} className="border-t border-white/5">
      <th scope="row" className="py-1 pr-2 text-left font-semibold text-[#cfe0c4]">
        {CAT_NAME[cat]}
        {!mobile && <span className="block text-[10px] font-normal text-[#8fae95]">{CAT_HINT[cat]}</span>}
      </th>
      {v.players.map((p) => (
        <td key={p.id} className={`px-1 py-1 text-center ${p.id === v.turn ? "bg-[#f5d37a]/[0.06]" : ""}`}>
          {cell(p.id, cat)}
        </td>
      ))}
    </tr>
  );

  const sumRow = (label: string, f: (pid: string) => React.ReactNode, strong = false) => (
    <tr className={`border-t ${strong ? "border-[#f5d37a]/40" : "border-white/10"} bg-black/20`}>
      <th scope="row" className={`py-1 pr-2 text-left ${strong ? "text-base font-black text-[#f5d37a]" : "text-xs font-bold text-[#a9c7a0]"}`}>
        {label}
      </th>
      {v.players.map((p) => (
        <td key={p.id} className={`px-1 py-1 text-center ${strong ? "text-base font-black text-[#f5d37a]" : "text-xs text-[#cfe0c4]"}`}>
          {f(p.id)}
        </td>
      ))}
    </tr>
  );
  const P = (pid: string) => v.players.find((x) => x.id === pid)!;

  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-black/30 p-2 sm:p-3">
      <table className="w-full min-w-[300px] border-collapse text-sm">
        <thead>
          <tr>
            <th className="pb-1 text-left text-[11px] uppercase tracking-widest text-[#9fc79a]">Round {Math.min(v.round, 13)}/13</th>
            {v.players.map((p) => (
              <th
                key={p.id}
                className={`px-1 pb-1 text-center text-xs font-bold ${p.id === v.turn ? "text-[#f5d37a]" : p.id === c.me ? "text-[#d9f5bd]" : "text-[#a9c7a0]"}`}
              >
                <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${p.bot || p.online ? "bg-[#7ee07e]" : "bg-red-400"}`} />
                {p.id === c.me ? "You" : short(p.name)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {UPPER.map(row)}
          {sumRow(`Upper (bonus at ${UPPER_BONUS_AT})`, (pid) => {
            const u = upperTotal(P(pid));
            return <span className={u >= UPPER_BONUS_AT ? "font-bold text-[#9be86c]" : ""}>{u}</span>;
          })}
          {sumRow("Bonus", (pid) => (upperBonus(P(pid)) ? <b className="text-[#9be86c]">+{UPPER_BONUS}</b> : <span className="text-white/25">—</span>))}
          {LOWER.map(row)}
          {v.players.some((p) => p.pepes > 0) &&
            sumRow("PEPE bonus", (pid) => (P(pid).pepes ? <b className="text-[#9be86c]">+{P(pid).pepes * PEPE_BONUS}</b> : <span className="text-white/25">—</span>))}
          {sumRow("Lower", (pid) => lowerTotal(P(pid)))}
          {sumRow("Total", (pid) => total(P(pid)), true)}
        </tbody>
      </table>
    </div>
  );
};

const Game = ({ c, v }: { c: Ctl; v: View }) => {
  useMusic();
  const mobile = useIsMobile();
  const cheers = useCheers(v.social);
  const tumble = useFlash(v.rolls ? v.roll.seq : undefined, 750, "dice");
  const chase = oneDieLeft(v);
  const s = v.scored;
  const big = s && (s.bonus || (s.cat === "pepe" && s.points > 0));
  const sound = big ? "brilliant" : s?.points === 0 ? "mistake" : s?.points >= 25 ? "great" : "card";
  const pop = useFlash(s?.seq, big ? 3200 : 2000, sound) ? s : null;
  const myTurn = v.phase === "playing" && v.turn === c.me;
  const over = v.phase === "over";
  const turnName = nameOf(v, v.turn);

  useEffect(() => {
    if (myTurn) playSfx("turn");
  }, [myTurn, v.round]);
  const won = v.winners.includes(c.me);
  useEffect(() => {
    if (over) playSfx(won ? "win" : "applause");
  }, [over, won]);

  const canHold = myTurn && v.rolls > 0 && v.rolls < MAX_ROLLS;
  const canRoll = myTurn && v.rolls < MAX_ROLLS && !(v.rolls > 0 && v.held.every(Boolean));
  const left = MAX_ROLLS - v.rolls;
  const hint = v.duel && !myTurn
    ? duelRevealed(v) ? "Your final roll" : "Locked in · waiting for the table…"
    : !myTurn
    ? v.phase === "playing"
      ? v.rolls === 0
        ? `${turnName} is about to roll…`
        : `${turnName} rolled ${v.rolls} of ${MAX_ROLLS}…`
      : ""
    : v.rolls === 0
      ? "Your turn — roll the dice!"
      : v.rolls < MAX_ROLLS
        ? "Tap dice to keep them, then roll again — or pick a box"
        : "Pick a box on your scorecard";
  const roll = () => {
    if (!canRoll) return toast(v.rolls >= MAX_ROLLS ? "No rolls left — pick a box" : "Let go of a die to roll", { id: "roll-hint" });
    c.act({ type: "roll" });
  };
  const bigPop = pop && big;
  const ranking = [...v.players].sort((a, b) => total(b) - total(a));

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      {v.duel && <DuelProgress v={v} me={c.me} />}
      {/* the dice */}
      <section
        className={`relative rounded-3xl border p-4 text-center transition ${
          myTurn ? "frog-turn-glow border-[#f5d37a]/70 bg-[#0b2420]/80" : "border-white/10 bg-[#071815]/70"
        }`}
        aria-label="Dice"
      >
        {pop && (
          <div
            className={`frog-pop pointer-events-none absolute inset-x-0 -top-3 z-20 mx-auto w-fit rounded-full px-4 py-1.5 text-center font-black shadow-xl ${
              bigPop ? "bg-[#f5d37a] text-lg text-[#1b1604]" : "bg-black/85 text-sm text-[#f5d37a]"
            }`}
          >
            {bigPop
              ? pop.bonus
                ? `🐸🐸 ${nameOf(v, pop.who)}: another PEPE! +${PEPE_BONUS}`
                : `🐸 PEPE! ${nameOf(v, pop.who)} rolls five of a kind!`
              : `${nameOf(v, pop.who)}: ${pop.points} in ${CAT_NAME[pop.cat]}`}
          </div>
        )}
        <p className={`mb-3 text-sm font-bold ${myTurn ? "text-[#f5d37a]" : "text-[#a9c7a0]"}`}>{over ? "Game over" : hint}</p>
        {chase && (
          <p role="status" className={`mb-4 text-sm font-black ${tumble ? "text-[#f5d37a]" : chase.hit ? "text-[#9be86c]" : "text-[#fff1c4]"}`}>
            {tumble ? `One die to go · need a ${chase.face}` : chase.result}
          </p>
        )}
        <div className="flex items-center justify-center gap-1.5 sm:gap-3">
          {v.dice.map((d, i) => (
            <PepeDie
              key={`${i}-${tumble && v.roll.rolled[i] ? v.roll.seq : "still"}`}
              face={d}
              size={mobile ? 44 : 64}
              glow={tumble && chase?.loose === i}
              held={v.phase === "playing" && v.rolls > 0 && v.held[i]}
              rolling={tumble && v.roll.rolled[i]}
              onClick={canHold ? () => c.act({ type: "hold", i }) : undefined}
              label={`Die showing ${d || "nothing"}${v.held[i] ? ", kept" : ""}`}
            />
          ))}
        </div>
        {v.phase === "playing" && (!v.duel || myTurn) && (
          <div className="mt-5 flex items-center justify-center gap-3">
            {myTurn && (
              <button
                onClick={roll}
                className={`${btn} min-w-[11rem] ${canRoll ? "frog-urgent bg-[#f5d37a] text-[#1b1604]" : "border border-white/15 bg-black/20 text-[#a9c7a0]"}`}
              >
                <Dices size={18} className="mr-1.5 inline" />
                {v.rolls === 0 ? "Roll" : `Roll again (${left} left)`}
              </button>
            )}
            <div className="flex gap-1" aria-label={`${v.rolls} of ${MAX_ROLLS} rolls used`}>
              {Array.from({ length: MAX_ROLLS }, (_, i) => (
                <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < v.rolls ? "bg-[#f5d37a]" : "bg-white/15"}`} />
              ))}
            </div>
          </div>
        )}

        {over && (
          <div className="mt-2 rounded-2xl border border-[#f5d37a]/40 bg-black/40 p-4">
            <p className="text-2xl font-black text-[#f5d37a]" style={{ fontFamily: "var(--gx-font-display)" }}>
              👑 {v.winners.map((w) => (w === c.me ? "You" : nameOf(v, w))).join(" & ")} {v.winners.length > 1 ? "tie!" : v.winners[0] === c.me ? "win!" : "wins!"}
            </p>
            <p className="mt-1 text-sm text-[#cfe0c4]">{ranking.map((p) => `${p.name} ${total(p)}`).join(" · ")}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                className={`${btn} border border-[#f5d37a]/50 bg-black/30 text-[#fff1c4]`}
                onClick={() => c.act({ type: "cheer", kind: "clap", for: v.winners[0] })}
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

      {v.duel ? <DuelPanel v={v} me={c.me} isHost={c.isHost} act={c.act} /> : <Scorecard c={c} v={v} />}

      {!v.duel && <div className="rounded-xl border border-white/10 bg-black/30 p-3 text-xs text-[#a9c7a0]">
        {[...v.log]
          .reverse()
          .slice(0, 5)
          .map((l) => (
            <p key={l.id} className="py-0.5">
              {l.text}
            </p>
          ))}
      </div>}
      {rules}

      <ChatPanel social={v.social} me={c.me} send={(text) => c.act({ type: "chat", text })} />
      <CheerRain cheers={cheers} />
      <Confetti shot={over ? `win|${v.logSeq}` : bigPop ? `pepe|${pop!.seq}` : null} />
    </div>
  );
};

const PepeRoll = () => (
  <GamePage def={peperoll} meta={meta} lobbyExtra={(c, v) => <ModePicker v={v} isHost={c.isHost} act={c.act} />}>
    {(c, v) => <Game c={c} v={v} />}
  </GamePage>
);

export default PepeRoll;
