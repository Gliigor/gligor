// The Pepe Roll bot: for every way of keeping dice it rolls the rest a few
// dozen times in its head, and keeps what gives the best box on average.
import { Action, CATS, Cat, GameState, MAX_ROLLS, Player, UPPER, UPPER_BONUS_AT, options, upperTotal, viewFor } from "./engine";

export { botName } from "@/pepe7/bot";

/** About what an average player puts in each box; filling a box above this is good. */
const PAR: Record<Cat, number> = {
  ones: 2, twos: 5, threes: 8, fours: 11, fives: 14, sixes: 17,
  three: 15, four: 8, full: 16, small: 20, large: 14, pepe: 12, chance: 22,
};

/** How good it is to fill `cat` with `pts` now. */
function worth(p: Player, cat: Cat, pts: number): number {
  let v = pts - PAR[cat];
  const u = UPPER.indexOf(cat);
  if (u >= 0) {
    const face = u + 1;
    // three of a number keeps the upper bonus on track
    v += pts >= face * 3 ? 4 + face : (pts - face * 3) * 0.8;
    if (upperTotal(p) < UPPER_BONUS_AT && upperTotal(p) + pts >= UPPER_BONUS_AT) v += 30;
  }
  if (cat === "pepe" && pts === 0) v -= 6;
  if (cat === "chance") v -= 4;
  return v;
}

function best(p: Player, dice: number[]): { cat: Cat; v: number } {
  const opts = options(p, dice);
  let out: { cat: Cat; v: number } | null = null;
  for (const c of CATS) {
    const pts = opts[c];
    if (pts === undefined) continue;
    const v = worth(p, c, pts) + (pts > 0 ? pts * 0.05 : 0);
    if (!out || v > out.v) out = { cat: c, v };
  }
  return out!;
}

// The bot sets its kept dice one tap at a time and thinks again after each tap,
// so its "imagined" rolls are seeded by the position: the same dice always give
// the same plan, and it never flips back and forth.
let seed = 1;
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const roll = () => 1 + Math.floor(rand() * 6);

/** Average best-box value after rolling the dice that aren't kept, `left` more times. */
function expect(p: Player, dice: number[], keep: boolean[], left: number, samples: number): number {
  let tot = 0;
  for (let n = 0; n < samples; n++) {
    let d = dice.map((x, i) => (keep[i] ? x : roll()));
    // later rolls: keep greedily by the most common face
    for (let r = 1; r < left; r++) {
      const k = greedyKeep(p, d);
      d = d.map((x, i) => (k[i] ? x : roll()));
    }
    tot += best(p, d).v;
  }
  return tot / samples;
}

/** A quick keep: whichever of a few simple keeps scores best right now. */
function greedyKeep(p: Player, d: number[]): boolean[] {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const x of d) c[x]++;
  let face = 6;
  for (let f = 6; f >= 1; f--) if (c[f] > c[face]) face = f;
  const runKeep = (() => {
    const seen = new Set<number>();
    return d.map((x) => {
      const inRun = (x >= 2 && x <= 5) || (x === 1 && c[2] && c[3]) || (x === 6 && c[4] && c[5]);
      if (!inRun || seen.has(x)) return false;
      seen.add(x);
      return true;
    });
  })();
  const sameKeep = d.map((x) => x === face);
  const runLen = runKeep.filter(Boolean).length;
  return runLen >= 4 && c[face] < 3 && (p.card.small === undefined || p.card.large === undefined) ? runKeep : sameKeep;
}

// A three-round duel rewards high scores now. Plan from the same private
// dice the player can see, without looking ahead at the host's shared rolls.
function duelMove(s: GameState, id: string, bank = false): Action {
  const me = s.players.find((p) => p.id === id)!;
  const opts = options(me, s.dice);
  const cat = CATS.filter((c) => opts[c] !== undefined).sort((a, b) => opts[b]! - opts[a]!)[0];
  if (bank || s.rolls === MAX_ROLLS || opts[cat]! >= 25) return { type: "score", cat };
  const keep = greedyKeep(me, s.dice);
  if (keep.every(Boolean)) return { type: "score", cat };
  const i = keep.findIndex((k, pos) => k !== s.held[pos]);
  return i < 0 ? { type: "roll" } : { type: "hold", i };
}

export function botMove(s: GameState, id: string): Action {
  if (s.duel) return duelMove(viewFor(s, id), id);
  const p = s.players.find((x) => x.id === id)!;
  if (s.rolls === 0) return { type: "roll" };
  const now = best(p, s.dice);
  if (s.rolls >= MAX_ROLLS) return { type: "score", cat: now.cat };

  // Which dice to keep for the next roll: try all 32 ways.
  const left = MAX_ROLLS - s.rolls;
  seed = s.roll.seq * 7919 + s.dice.reduce((a, d) => a * 7 + d, 0);
  let bestKeep = s.held;
  let bestV = -Infinity;
  for (let mask = 0; mask < 32; mask++) {
    const keep = [0, 1, 2, 3, 4].map((i) => !!(mask & (1 << i)));
    if (keep.every(Boolean)) continue;
    const v = expect(p, s.dice, keep, left, 40);
    if (v > bestV) {
      bestV = v;
      bestKeep = keep;
    }
  }
  // Stop early when what we have beats what rolling on is likely to give.
  if (now.v >= bestV) return { type: "score", cat: now.cat };
  // Set the held dice one at a time, then roll.
  const diff = bestKeep.findIndex((k, i) => k !== s.held[i]);
  if (diff >= 0) return { type: "hold", i: diff };
  return { type: "roll" };
}

export function safeMove(s: GameState, id: string): Action {
  if (s.duel) return duelMove(viewFor(s, id), id, true);
  const p = s.players.find((x) => x.id === id)!;
  if (s.rolls === 0) return { type: "roll" };
  return { type: "score", cat: best(p, s.dice).cat };
}
