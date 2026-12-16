// Pepo bots: shout Pepo (nearly always), throw action cards at whoever is
// close to winning, keep their Pepes for when they're stuck, and pick the
// colour they hold most of. In No Mercy they stack when they can, swap hands
// with whoever holds the fewest cards, and dig one card at a time.
import { Action, COLORS, Card, Color, GameState, active, canPlay, drawValue, seatAfter } from "./engine";

export { botName } from "@/pepe7/bot";

const bestColor = (hand: Card[]): Color => {
  const count = new Map<Color, number>();
  for (const c of hand) if (c.color) count.set(c.color, (count.get(c.color) ?? 0) + 1);
  return [...COLORS].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0))[0];
};

/** The other frog holding the fewest cards: the best one to swap a 7 with. */
const smallestHand = (s: GameState, id: string) =>
  active(s)
    .filter((p) => p.id !== id)
    .sort((a, b) => a.count - b.count)[0]?.id;

const playAction = (s: GameState, id: string, card: Card, rest: Card[]): Action => ({
  type: "play",
  id: card.id,
  color: card.color === null && card.kind !== "roulette" ? bestColor(rest) : undefined,
  target: s.mode === "nomercy" && card.kind === 7 ? smallestHand(s, id) : undefined,
});

export function botMove(s: GameState, id: string): Action {
  const me = s.players.find((p) => p.id === id)!;
  // Catch a forgetful player now and then.
  if (s.exposed && s.exposed !== id && Math.random() < 0.6) return { type: "catch", who: s.exposed };
  if (me.hand.length === 2 && !me.called && Math.random() < 0.9) return { type: "pepo" };

  if (s.roulette?.victim === id) return s.roulette.color ? { type: "draw" } : { type: "roulette", color: bestColor(me.hand) };

  const playable = me.hand.filter((c) => canPlay(s, c));
  if (s.mode === "nomercy" && s.drew) {
    const dug = me.hand[me.hand.length - 1];
    return playAction(s, id, dug, me.hand.slice(0, -1));
  }
  if (!playable.length) return s.drew ? { type: "pass" } : { type: "draw" };

  // Facing a stack: pass it on with the smallest draw card that's allowed.
  if (s.stack) {
    const pick = [...playable].sort((a, b) => drawValue(a) - drawValue(b))[0];
    return playAction(s, id, pick, me.hand.filter((c) => c.id !== pick.id));
  }

  const next = s.players.find((p) => p.id === seatAfter(s, id));
  const danger = (next?.count ?? 9) <= 2;
  const fewest = Math.min(...active(s).filter((p) => p.id !== id).map((p) => p.count));
  const rate = (c: Card) => {
    const dv = drawValue(c);
    if (c.color === null) {
      if (c.kind === "roulette") return danger ? 45 : 8;
      if (dv) return danger ? 55 + dv : 2 + dv / 4;
      return 1;
    }
    if (c.kind === "dump") return 25 + me.hand.filter((x) => x.color === c.color).length * 6;
    if (c.kind === "hopall") return 28;
    if (dv) return danger ? 50 + dv : 18 + dv;
    if (c.kind === "hop") return danger ? 50 : 20;
    if (c.kind === "splash") return 30;
    if (c.kind === "swirl") return danger ? 40 : 15;
    if (s.mode === "nomercy" && c.kind === 7 && fewest < me.hand.length - 2) return 35;
    if (s.mode === "nomercy" && c.kind === 0) return danger ? 5 : 9;
    return 10 + (c.kind as number) / 2 + (c.color === s.color ? 3 : 0);
  };
  const pick = [...playable].sort((a, b) => rate(b) - rate(a))[0];
  return playAction(s, id, pick, me.hand.filter((c) => c.id !== pick.id));
}

export function safeMove(s: GameState, id: string): Action {
  if (s.turn !== id) return { type: "next" };
  const me = s.players.find((p) => p.id === id)!;
  if (s.roulette?.victim === id) return s.roulette.color ? { type: "draw" } : { type: "roulette", color: bestColor(me.hand) };
  if (s.mode === "nomercy") {
    if (s.drew) return playAction(s, id, me.hand[me.hand.length - 1], me.hand.slice(0, -1));
    if (s.stack) return { type: "draw" };
  }
  const c = me.hand.find((x) => canPlay(s, x));
  if (c) return playAction(s, id, c, me.hand.filter((x) => x.id !== c.id));
  return s.drew ? { type: "pass" } : { type: "draw" };
}
