import { ArrowRight, RotateCcw } from "lucide-react";
import { Fly, Frog } from "./Art";
import { CALL_BONUS, GOLD_BONUS, padLetter, type GameState, type Landing, type Round } from "./types";

function story(r: Round, hit: Landing) {
  if (hit.outcome === "splash") {
    const stole = r.landings.some(l => l.pad === hit.pad && l.outcome === "steal");
    if (stole) return "Someone pounced and stole the whole pad.";
    if (hit.power === "pounce") return "Two pounces cancel out. Nobody eats!";
    return "You shared the pad. Nobody eats this time.";
  }
  const base = r.pads[hit.pad];
  return [
    `${base} ${base === 1 ? "fly" : "flies"}`,
    hit.power === "double" ? "× 2" : "",
    hit.claim === hit.pad ? `+${CALL_BONUS} call` : "",
    hit.pad === r.golden ? `+${GOLD_BONUS} dragonfly` : "",
  ].filter(Boolean).join(" ");
}

export function Result({ v, me, round, advance, clap, replay }: {
  v: GameState; me: string; round: Round;
  advance?: () => void; clap?: () => void; replay: (n: number) => void;
}) {
  const final = v.phase === "over";
  const hit = round.landings.find(l => l.id === me)!;
  const showWinner = final && round.jump === v.jump;
  const label = hit.outcome === "steal" ? "Stolen!" : hit.outcome === "solo" ? "Solo landing!" : "Splash!";
  const winner = v.players.find(p => p.id === v.winners[0]);
  const title = v.winners.length > 1 ? "Tie for first!" : winner?.id === me ? "You win!" : `${winner?.name} wins!`;
  const ranked = v.players.map((p, seat) => ({
    ...p, seat, ...round.landings[seat],
    total: v.history.slice(0, round.jump).reduce((n,r) => n + r.landings[seat].gain, 0),
  })).sort((a,b) => b.total - a.total);
  return <>
    <div className="sp-message" role="status">
      <h2>{showWinner ? title : label} {!showWinner && hit.gain > 0 && <span>+{hit.gain}</span>}</h2>
      <p>{showWinner && <b>You +{hit.gain} · </b>}{story(round, hit)}</p>
    </div>
    {final && <div className="sp-replay" aria-label="Replay a jump">
      <RotateCcw size={16} aria-label="Replay"/>
      {v.history.map(r => <button key={r.jump} type="button" aria-label={`Replay jump ${r.jump}`}
        aria-pressed={round.jump === r.jump} onClick={() => replay(r.jump)}>{r.jump}</button>)}
    </div>}
    <ol className="sp-scores" aria-label={`Score after jump ${round.jump}`}>
      {ranked.map(p => (
        <li key={p.id} className={p.id === me ? "sp-own" : ""}>
          <Frog seat={p.seat} /><b title={p.name}>{p.id === me ? "You" : p.name}</b>
          <small>
            {p.claim !== null && (p.claim !== p.pad ? `${padLetter(p.claim)}→` : "⚑ ")}
            {padLetter(p.pad)} {p.power === "double" ? "×2" : p.power === "pounce" ? "Pounce" : ""}
          </small>
          <span>{p.gain ? "+" + p.gain : "Miss"}</span>
          <strong>{p.total}<Fly /></strong>
        </li>
      ))}
    </ol>
    <div className="sp-next">
      {clap && <button type="button" aria-label="Clap" className="sp-clap" onClick={clap}>👏</button>}
      {advance ? <button type="button" className="sp-action" onClick={advance}>
        {final ? "Play again" : "Next jump"} <ArrowRight size={19}/>
      </button> : <span>Waiting for the host…</span>}
    </div>
  </>;
}
