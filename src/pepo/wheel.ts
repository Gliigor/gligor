import type { Color, GameState } from "./engine";

const sectors = ["lily", "dusk", "lotus", "sun", "wild", "lily", "lotus", "dusk", "sun"] as const;
export const SECTOR_ANGLE = 360 / sectors.length;
export type Sector = (typeof sectors)[number] | "miss";

/** Only the drawer can see which non-matching colour (or wild) they drew. */
export function wheelFor(game: GameState, me: string, drawsAgo = 0) {
  const { roulette, took } = game;
  // A fresh Roulette can start while the previous draw is still in took.
  const latest = roulette?.flipped === 0 ? undefined : took?.roulette;
  const spin = drawsAgo && latest ? { ...latest, flipped: latest.flipped - drawsAgo, hit: false } : latest;
  const victim = roulette?.victim ?? took?.by;
  const target = roulette?.color ?? spin?.target;
  const player = game.players.find((p) => p.id === me);
  const own = victim === me && player && !player.out;
  // Everyone sees all four colours. Public misses land on a neutral wedge
  // instead of revealing the colour (or wild) of a private card.
  const slices: Sector[] = sectors.map((s) => (!own && s === "wild" ? "miss" : s));
  const flipped = spin?.flipped ?? roulette?.flipped ?? 0;
  let result: Sector | undefined;
  if (spin?.hit) result = spin.target;
  else if (spin) result = own ? (player.hand[player.hand.length - 1 - drawsAgo]?.color ?? "wild") : "miss";

  const matches = slices.flatMap((s, i) => (s === result ? [i] : []));
  const index = matches.length ? matches[flipped % matches.length] : 0;
  return { slices, victim, target, flipped, result, hit: spin?.hit, seq: spin && took ? took.seq - drawsAgo : undefined, angle: -index * SECTOR_ANGLE };
}

/** A resync may skip snapshots. Within one chase every draw before the
 * latest is necessarily a miss. Never replay draws from an earlier chase. */
export function spinsSince(game: GameState, me: string, last: number) {
  const { took, roulette } = game;
  if (!took?.roulette || roulette?.flipped === 0 || took.seq <= last) return [];
  const count = Math.min(took.seq - last, took.roulette.flipped);
  return Array.from({ length: count }, (_, i) => wheelFor(game, me, count - i - 1));
}
