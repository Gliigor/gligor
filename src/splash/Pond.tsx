import { paint } from "./palette";
import type { CSSProperties } from "react";
import { Check, Crown, Flag } from "lucide-react";
import { Dragonfly, Fly, Frog, Lily, Shore } from "./Art";
import { GOLD_BONUS, padLetter, type GameState, type Player, type Round } from "./types";

type Point = [number, number];

// Percent coordinates keep the same takeoff and landing points after a resize.
function row(count: number, y: number): Point[] {
  const step = count === 2 ? 43 : 94 / count;
  return Array.from({ length: count }, (_, i) => [50 + step * (i - (count - 1) / 2), y]);
}

function positions(count: number): Point[] {
  switch (count) {
    case 3: return [...row(2, 38), [50, 65]];
    case 4: return [...row(2, 36), ...row(2, 65)];
    case 5: return [...row(2, 33), [50, 51], ...row(2, 69)];
    case 6: return [...row(3, 36), ...row(3, 65)];
    case 7: return [...row(2, 32), ...row(3, 51), ...row(2, 70)];
    case 8: return [...row(3, 32), ...row(2, 51), ...row(3, 70)];
    default: return [...row(3, 31), ...row(3, 51), ...row(3, 71)];
  }
}

function seats(players: Player[], me: string) {
  const top = players.length === 4 ? 3 : Math.ceil(players.length / 2);
  const bottom = row(players.length - top, 87);
  // Keep the viewer on the near bank without changing anyone's frog colour.
  const home = bottom.splice(Math.floor(bottom.length / 2), 1)[0];
  const others = [...row(top, 9), ...bottom];
  return players.map(p => p.id === me ? home : others.shift()!);
}

interface Props {
  v: GameState;
  me: string;
  selected: number | null;
  choose: (index: number) => void;
  landed: boolean;
  round?: Round;
  moving: boolean;
}

export function Pond({ v, me, selected, choose, landed, round, moving }: Props) {
  const viewer = v.players.findIndex(p => p.id === me);
  const people = v.players;
  const { pads, golden } = round ?? v;
  const padsAt = positions(pads.length);
  const starts = seats(people, me);
  const [fromX, fromY] = starts[viewer];
  const target = selected === null || round ? null : padsAt[selected];
  const landings = round?.landings ?? [];
  const scores = people.map((_, i) => round
    ? v.history.slice(0, round.jump - Number(!landed)).reduce((sum, r) => sum + r.landings[i].gain, 0)
    : people[i].score);
  const high = Math.max(...scores);
  const best = scores.filter(n => n === high).length === 1 ? scores.indexOf(high) : -1;
  const claims = people.map((p, i) => round ? landings[i].claim : p.claim);
  return (
    <section className={`sp-pond ${pads.length > 6 ? "sp-many" : ""} ${landed ? "sp-landed" : ""}`}
      aria-label={`Jump ${round?.jump ?? v.jump} pond`}>
      <Shore />
      {target && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="sp-aim" aria-hidden>
          <path d={`M${fromX} ${fromY} Q${(target[0]+fromX)/2} ${target[1]-13} ${target[0]} ${target[1]}`}
            fill="none" stroke="#fff1a1" strokeWidth="3" strokeDasharray="1 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      {padsAt.map(([x,y], i) => {
        const callers = people.map((_, j) => j).filter(j => claims[j] === i);
        const here = landings.filter(r => r.pad === i);
        const winner = here.find(r => r.gain > 0);
        const taken = landed && here.length > 0;
        const label = [
          `Pad ${padLetter(i)} · ${pads[i]} ${pads[i] === 1 ? "fly" : "flies"}`,
          golden === i ? `dragonfly +${GOLD_BONUS}` : "",
          callers.length ? "called by " + callers.map(j => people[j].name).join(", ") : "",
        ].filter(Boolean).join(", ");
        return (
          <button key={i} type="button" aria-label={label} aria-pressed={!round && selected === i}
            className={`sp-pad ${golden === i ? "sp-golden" : ""}`}
            style={{left: x+"%", top: y+"%", "--tilt": -i*.48+"s"} as CSSProperties}
            disabled={!!round || people[viewer].ready} onClick={() => choose(i)}>
            <span className="sp-ripples" />
            <span className="sp-leaf"><Lily index={i} /></span>
            <span className="sp-letter">{padLetter(i)}</span>
            {!taken && <strong>{pads[i]}<Fly /></strong>}
            {golden === i && !taken && <span className="sp-bonus"><Dragonfly />+{GOLD_BONUS}</span>}
            {!round && callers.length > 0 && (
              <span className="sp-callers" aria-hidden>
                {callers.slice(0,3).map(j => <Frog key={j} seat={j}/>)}
                {callers.length > 3 && <b>+{callers.length - 3}</b>}
              </span>
            )}
            {taken && <>
              <span className="sp-burst" aria-hidden />
              <span className={`sp-gain ${winner ? "" : "sp-crash"}`}>
                {winner ? `${winner.outcome === "steal" ? "Stole " : ""}+${winner.gain}` : "Splash!"}
              </span>
            </>}
          </button>
        );
      })}
      {people.map((p, i) => {
        const [x, y] = starts[i];
        const hit = landings[i];
        const group = hit ? landings.filter(l => l.pad === hit.pad) : [];
        const columns = Math.min(3, group.length);
        const at = group.indexOf(hit);
        const size = group.length > 6 ? 0.36 : group.length > 3 ? 0.47 : group.length > 1 ? 0.64 : 0.91;
        const [dx, dy] = hit ? padsAt[hit.pad] : [x,y];
        const style = {
          "--start-x": x + "%", "--start-y": y + "%", "--color": paint[i][0],
          "--dest-x": dx + (hit && columns > 1 ? (at % columns - (columns-1)/2) * size * 13 : 0) + "%",
          "--dest-y": dy - 1 + (group.length > 3 ? (Math.floor(at/3) - .75)*5 : 0) + "%",
          "--peak": (x + dx)/2 + "%", "--height": (y + dy)/2 - 13 + "%",
          "--scale": size, "--wait": -i * .7 + "s",
        } as CSSProperties;
        const name = p.id === me ? "You" : p.name;
        return (
          <div key={p.id} className="sp-seat">
            <div className="sp-dock sp-ring" style={style} aria-hidden/>
            <div className={`sp-dock ${p.id === me ? "sp-mine" : ""}`} style={style}>
              <div className="sp-tag" title={p.name}>
                {best === i && <Crown className="sp-crown" fill="#ffce3e" aria-label="Leader" />}
                <span>{name}</span>
                <b><Fly />{scores[i]}</b>
                {!round && p.ready && <Check size={12} strokeWidth={4} aria-label="Ready" />}
                {landed && hit.gain > 0 && <em>+{hit.gain}</em>}
              </div>
              {!round && p.claim !== null &&
                <b className="sp-flag"><Flag size={11} fill="currentColor" aria-label="Called" />{padLetter(p.claim)}</b>}
            </div>
            <div style={style} className={`sp-piece ${hit ? "sp-jumped" : ""} ${moving ? "sp-moving" : ""}`}>
              <Frog seat={i} reaction={!landed ? undefined : hit.outcome === "splash" ? "dizzy"
                : hit.outcome === "steal" || hit.pad === golden ? "starry" : undefined} />
            </div>
          </div>
        );
      })}
    </section>
  );
}
