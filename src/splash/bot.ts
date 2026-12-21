import { CALL_BONUS, GOLD_BONUS, JUMPS, type GameState, type Pick, type Power } from "./types";

// Jackpot chasers, cautious jumpers and bluffers keep their style across rematches.
const style: Record<string, "bold" | "cautious" | "bluffer"> = {
  Pip: "bold", Blue: "cautious", Plum: "bluffer",
  Finn: "bold", Moss: "cautious", Dot: "bluffer",
  Reed: "bold", Fern: "cautious", Bramble: "bluffer",
};

export function botName(taken: string[]): string {
  const free = Object.keys(style).filter(name => !taken.some(other => other.toLowerCase() === name.toLowerCase()));
  return free[Math.floor(Math.random() * free.length)] ?? `Frog ${taken.length + 1}`;
}

function choose(weights: number[]): number {
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (const [i, weight] of weights.entries()) {
    roll -= weight;
    if (roll < 0) return i;
  }
  return weights.length - 1;
}

const prize = (s: GameState, pad: number) => s.pads[pad] + (pad === s.golden ? GOLD_BONUS : 0);

/** Used both at the opening and by the last frog after public calls. No private picks. */
export function reactToCalls(s: GameState, pid: string): Pick {
  const me = s.players.find(p => p.id === pid)!;
  const lead = Math.max(...s.players.map(p => p.score));
  const left = JUMPS - s.jump + 1;
  const chasing = lead - me.score >= 5 && left <= 3;

  // Expect more company on recently favoured pads, especially the leader's.
  const traffic = s.pads.map(() => 0);
  for (const rival of s.players) {
    if (rival.id === pid) continue;
    if (rival.claim !== null) traffic[rival.claim] += 2;
    for (const round of s.history.slice(-3)) {
      const past = round.landings.find(p => p.id === rival.id);
      if (past) traffic[past.pad] += rival.score === lead ? 0.55 : 0.2;
    }
  }

  // Pounce lets us contest a rich, busy pad. Otherwise prefer quieter options.
  const spend = left <= me.powers.length;
  const contested = s.pads.some((_, i) => traffic[i] >= 2 && prize(s, i) >= 5);
  const hot = s.pads.some((_, i) => prize(s, i) >= 7);
  const pounce = me.powers.includes("pounce") && (spend
    ? !me.powers.includes("double") || hot || contested
    : Math.random() < (contested ? 0.38 : hot ? 0.26 : 0.08));
  const appetite = pounce ? 2 : chasing || style[me.name] === "bold" ? 1.6 : style[me.name] === "bluffer" ? 1.15 : 0.8;
  const pad = choose(s.pads.map((_, i) => {
    const reward = prize(s, i) + (i === me.claim ? CALL_BONUS : 0);
    return reward ** appetite * (1 + traffic[i]) ** (pounce ? 1 : -1) * (i === me.claim ? 2 : 1);
  }));

  let power: Power | null = pounce ? "pounce" : null;
  const goodDouble = s.pads[pad] >= 4 && Math.random() < (chasing ? 0.65 : 0.36) / (1 + traffic[pad]);
  if (!power && me.powers.includes("double") && (spend || goodDouble)) power = "double";
  return { pad, power };
}

/** A bluff should point at a tempting prize. Sometimes let the whole table guess. */
export function planBot(s: GameState, pid: string): Pick & { claim: number | null } {
  const pick = reactToCalls(s, pid);
  if (Math.random() > 0.62) return { ...pick, claim: null };
  const me = s.players.find(p => p.id === pid)!;
  const bluffer = style[me.name] === "bluffer";
  const bluff = pick.power !== "pounce" && Math.random() < (bluffer ? 0.47 : 0.26);
  const claim = bluff ? choose(s.pads.map((_, i) => i === pick.pad ? 0 : prize(s, i) ** 2)) : pick.pad;
  return { ...pick, claim };
}
