import { GameState, MAX_DICE } from "./engine";

/** Replay the roll saved before the host took away or returned a die. */
export function revealCups(s: GameState) {
  const reveal = s.reveal!;
  const cups = s.players.flatMap((p) => {
    const dice = reveal.dice[p.id] ?? [];
    if (!dice.length) return [];
    const hits = dice.filter((d) => d === reveal.bid.face).length;
    const wilds = reveal.bid.face === 1 ? 0 : dice.filter((d) => d === 1).length;
    return [{ player: p, dice, hits, wilds }];
  });
  return {
    cups,
    rolled: cups.reduce((total, cup) => total + cup.dice.length, 0),
    wilds: cups.reduce((total, cup) => total + cup.wilds, 0),
    atCap: !!reveal.gainer && reveal.dice[reveal.gainer].length >= MAX_DICE,
  };
}
