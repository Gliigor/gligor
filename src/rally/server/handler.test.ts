import { describe, expect, it } from "vitest";
import { cleanName, handle, memoryStore, openDays } from "./handler";
import { HZ, RULES_VERSION, encodeInputs, newCar, step } from "../sim/car";
import { makeTrack } from "../sim/track";
import { botKeys } from "../sim/bot";

const NOW = new Date("2026-12-16T12:00:00Z");
const DAY = "2026-12-16";

const botRun = (skill: number) => {
  const t = makeTrack(DAY);
  const c = newCar(t);
  const keys: number[] = [];
  while (c.finished === null && c.tick < HZ * 200) {
    const k = botKeys(t, c, skill);
    keys.push(k);
    step(t, c, k);
  }
  return { ticks: c.finished!, packed: encodeInputs(keys) };
};

const post = (store: ReturnType<typeof memoryStore>, body: object, v: number = RULES_VERSION) =>
  handle("POST", new URL("http://x/api/rally"), JSON.stringify({ v, ...body }), store, NOW);
const get = (store: ReturnType<typeof memoryStore>, q: string) => handle("GET", new URL("http://x/api/rally?" + q), null, store, NOW);

describe("leaderboard server", () => {
  it("replays a run, stores the replayed time and ranks it", async () => {
    const store = memoryStore();
    const fast = botRun(1);
    const slow = botRun(0.8);
    expect(slow.ticks).toBeGreaterThan(fast.ticks);
    const a = await post(store, { day: DAY, name: "Gligor", color: "#ff0000", player: "aaaaaaaaaaaa", inputs: slow.packed });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ ok: true, ticks: slow.ticks, rank: 1, improved: true });
    const b = await post(store, { day: DAY, name: "Kek", color: "#00ff00", player: "bbbbbbbbbbbb", inputs: fast.packed });
    expect(b.body).toMatchObject({ rank: 1 });
    // A slower run doesn't replace your best.
    const c = await post(store, { day: DAY, name: "Kek", color: "#00ff00", player: "bbbbbbbbbbbb", inputs: slow.packed });
    expect(c.body).toMatchObject({ improved: false, best: fast.ticks, rank: 1 });
    const board = await get(store, `day=${DAY}&player=aaaaaaaaaaaa`);
    const body = board.body as { total: number; entries: { name: string; ticks: number }[]; me: { rank: number } };
    expect(body.total).toBe(2);
    expect(body.entries.map((e) => e.name)).toEqual(["Kek", "Gligor"]);
    expect(body.me.rank).toBe(2);
    const ghost = await get(store, `day=${DAY}&ghost=1`);
    expect((ghost.body as { ticks: number }).ticks).toBe(fast.ticks);
  });

  it("rejects runs that don't finish, other days and junk", async () => {
    const store = memoryStore();
    const base = { day: DAY, name: "X", color: "#ffffff", player: "cccccccccccc" };
    expect((await post(store, { ...base, inputs: "1:600" })).status).toBe(422);
    expect((await post(store, { ...base, day: "2026-12-10", inputs: botRun(1).packed })).status).toBe(400);
    expect((await post(store, { ...base, inputs: "nope" })).status).toBe(400);
    expect((await post(store, { ...base, name: "  ", inputs: botRun(1).packed })).status).toBe(400);
    // A page from before a game update gets a "refresh" message instead of a wrong check.
    expect((await post(store, { ...base, inputs: botRun(1).packed }, RULES_VERSION - 1)).status).toBe(409);
    expect(store.rows.size).toBe(0);
  });

  it("cleans names and knows which days are open", () => {
    expect(cleanName("  Pepe   the\u0000Frog!!  ")).toBe("Pepe theFrog!!");
    expect(cleanName("<script>")).toBe("script");
    expect(openDays(new Date("2026-12-16T23:30:00Z"))).toEqual(["2026-12-17", "2026-12-16"]);
  });
});
