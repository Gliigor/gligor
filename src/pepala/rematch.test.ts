import { expect, it } from "vitest";
import { pepala } from "./def";
import { addPlayer, animMs, apply, EGG_OPTIONS, newGame } from "./engine";

it.each(EGG_OPTIONS)("starts a %i-egg rematch with no previous move or bot replay delay", (eggs) => {
  let s = newGame();
  for (const id of ["guest", "bot"]) {
    s = addPlayer(s, { id, name: id, bot: id === "bot" });
  }
  s = apply(s, "guest", { type: "config", eggs });
  s = apply(s, "guest", { type: "start" });
  s = { ...s, opener: 0, seat: 0, pits: [0, 0, 0, 0, 0, 1, 10, 2, 3, 0, 4, 0, 2, 6] };
  const end = apply(s, "guest", { type: "sow", pit: 5 });
  expect(end.phase).toBe("over");
  expect(animMs(end.anim)).toBeGreaterThan(1000);

  const next = apply(end, "guest", { type: "rematch" });
  expect(next.seat).toBe(1);
  expect(next.pits[7]).toBe(eggs);
  expect(next.winner).toBeNull();
  expect(next.anim).toBeNull();
  expect(pepala.botDelay(next)).toBeLessThan(1100);

  const reply = apply(next, "bot", { type: "sow", pit: 7 });
  expect(reply.anim!.seq).toBeGreaterThan(end.anim!.seq);
  expect(reply.anim!.path).toHaveLength(eggs);
});
