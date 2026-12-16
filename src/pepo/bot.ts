// Pepo bots: shout Pepo (nearly always), throw action cards at whoever is
// close to winning, keep their Pepes for when they're stuck, and pick the
// colour they hold most of.
import { Action, COLORS, Card, Color, GameState, canPlay, seatAfter } from "./engine";

export { botName } from "@/pepe7/bot";

const bestColor = (hand: Card[]): Color => {
  const count = new Map<Color, number>();
  for (const c of hand) if (c.color) count.set(c.color, (count.get(c.color) ?? 0) + 1);
  return [...COLORS].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0))[0];
};

export function botMove(s: GameState, id: string): Action {
  const me = s.players.find((p) => p.id === id)!;
  // Catch a forgetful player now and then.
  if (s.exposed && s.exposed !== id && Math.random() < 0.6) return { type: "catch", who: s.exposed };
  if (me.hand.length === 2 && !me.called && Math.random() < 0.9) return { type: "pepo" };
  const playable = me.hand.filter((c) => canPlay(s, c));
  if (!playable.length) return s.drew ? { type: "pass" } : { type: "draw" };
  const next = s.players.find((p) => p.id === seatAfter(s, id));
  const danger = (next?.count ?? 9) <= 2;
  const rate = (c: Card) => {
    if (c.kind === "wild4") return danger ? 60 : 2;
    if (c.kind === "wild") return 1;
    if (c.kind === "plus2" || c.kind === "hop") return danger ? 50 : 20;
    if (c.kind === "splash") return 30;
    if (c.kind === "swirl") return danger ? 40 : 15;
    return 10 + (c.kind as number) / 2 + (c.color === s.color ? 3 : 0);
  };
  const pick = [...playable].sort((a, b) => rate(b) - rate(a))[0];
  const rest = me.hand.filter((c) => c.id !== pick.id);
  return { type: "play", id: pick.id, color: pick.color === null ? bestColor(rest) : undefined };
}

export function safeMove(s: GameState, id: string): Action {
  if (s.turn !== id) return { type: "next" };
  const me = s.players.find((p) => p.id === id)!;
  const c = me.hand.find((x) => canPlay(s, x));
  if (c) return { type: "play", id: c.id, color: c.color === null ? bestColor(me.hand) : undefined };
  return s.drew ? { type: "pass" } : { type: "draw" };
}
