import { describe, expect, it } from "vitest";
import { layoutFor, makeTrack } from "./track";
import { THEMES, themeFor } from "../themes";
import { HZ, KEY_RESPAWN, decodeInputs, encodeInputs, formatTime, newCar, replay, speedOf, step } from "./car";
import { rulesFor } from "./track";
import { botKeys } from "./bot";
import { medalFor, medalTimes, parTicks } from "./medals";
import { dcos, dsin } from "./dmath";

const drive = (day: string, skill = 1) => {
  const t = makeTrack(day);
  const c = newCar(t);
  const inputs: number[] = [];
  let bumps = 0;
  let air = 0;
  while (c.finished === null && c.tick < HZ * 300) {
    const k = botKeys(t, c, skill);
    inputs.push(k);
    step(t, c, k);
    if (c.bump > 2) bumps++;
    if (!c.ground) air++;
  }
  return { t, c, inputs, bumps, air };
};

describe("deterministic maths", () => {
  it("sin and cos match Math to 1e-8", () => {
    for (let a = -20; a < 20; a += 0.0137) {
      expect(Math.abs(dsin(a) - Math.sin(a))).toBeLessThan(1e-8);
      expect(Math.abs(dcos(a) - Math.cos(a))).toBeLessThan(1e-8);
    }
  });
});

describe("daily track", () => {
  it("is the same every time for a date and different between dates", () => {
    const a = makeTrack("2026-12-16");
    const b = makeTrack("2026-12-16");
    const c = makeTrack("2026-12-17");
    expect(Array.from(a.x)).toEqual(Array.from(b.x));
    expect(a.x[300]).not.toBe(c.x[300]);
  });

  it("never crosses itself", () => {
    for (let d = 0; d < 25; d++) {
      const t = makeTrack(new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10));
      for (let i = 0; i < t.n; i += 4)
        for (let j = i + 40; j < t.n; j += 4) {
          const dx = t.x[i] - t.x[j];
          const dz = t.z[i] - t.z[j];
          expect(dx * dx + dz * dz).toBeGreaterThan(30 * 30);
        }
    }
  });
});

describe("track layouts", () => {
  const fingerprint = (day: string) => {
    const t = makeTrack(day);
    let h = 0;
    for (let i = 0; i < t.n; i++) h = (h * 31 + Math.round(t.x[i] * 1000) + Math.round(t.z[i] * 1000) * 7 + Math.round(t.y[i] * 1000) * 13) | 0;
    return [t.n, h];
  };

  it("keeps every track that's already out exactly as it was", () => {
    expect(fingerprint("2026-12-16")).toEqual([799, 1197244849]);
    expect(fingerprint("2026-12-17")).toEqual([750, 1314474307]);
    expect(fingerprint("2026-12-18")).toEqual([751, -1942361781]);
    expect(layoutFor("2026-12-18")).toBe(1);
    expect(layoutFor("2026-12-19")).toBe(2);
  });

  it("layout 3 (from 23 December): more braking corners, a road that opens up, two lanes to pick from", () => {
    expect(layoutFor("2026-12-22")).toBe(2);
    expect(layoutFor("2026-12-23")).toBe(3);
    expect(rulesFor("2026-12-22")).toBe(7);
    expect(rulesFor("2026-12-23")).toBe(8);
    expect(makeTrack("2026-12-22").lanes).toEqual([]);
    for (let d = 0; d < 40; d++) {
      const day = new Date(Date.UTC(2026, 11, 23 + d)).toISOString().slice(0, 10);
      const t = makeTrack(day);
      // S-bends and tightening bends count once: their halves sit right behind each other.
      const hard = t.turns.filter((x) => x.hard);
      const spots = hard.filter((x, k) => k === 0 || x.s0 - hard[k - 1].s1 > 20).length;
      expect(spots, day).toBeGreaterThanOrEqual(4);
      expect(Math.max(...t.w), day).toBeGreaterThan(18);
      expect(Math.min(...t.w), day).toBeGreaterThan(11);
      expect(t.lanes.some((l) => l.kind === "carve"), day).toBe(true);
      // Barriers never jump: at most half a metre per side for every 2 m of road.
      for (let i = 1; i < t.n; i++) expect(Math.abs(t.w[i] - t.w[i - 1])).toBeLessThan(1);
    }
  });

  it("varies the opening from day to day", () => {
    const firsts = new Set<string>();
    for (let d = 0; d < 30; d++) {
      const t = makeTrack(new Date(Date.UTC(2026, 11, 19 + d)).toISOString().slice(0, 10));
      firsts.add(`${Math.round(t.turns[0].s0 / 40)}-${t.turns[0].radius < 40 ? "tight" : t.turns[0].radius > 100 ? "fast" : "mid"}`);
      expect(t.turns.some((x) => x.hard)).toBe(true);
    }
    expect(firsts.size).toBeGreaterThan(5);
  });

  it("gives every day a scenery theme, never the same two days running", () => {
    expect(themeFor("2026-12-18").id).toBe("classic");
    let prev = "";
    const seen = new Set<string>();
    for (let d = 0; d < 100; d++) {
      const id = themeFor(new Date(Date.UTC(2026, 11, 19 + d)).toISOString().slice(0, 10)).id;
      expect(id).not.toBe(prev);
      seen.add(id);
      prev = id;
    }
    expect(seen.size).toBe(THEMES.length);
  });
});

describe("driving", () => {
  it("bots finish 40 different days in about 40 seconds", () => {
    const times: number[] = [];
    for (let d = 0; d < 40; d++) {
      const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
      const { c, t } = drive(date);
      expect(c.finished, date).not.toBeNull();
      times.push(c.finished! / HZ);
      expect(c.splits.length).toBe(t.checkpoints.length);
    }
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    console.log("bot times", Math.min(...times).toFixed(1), avg.toFixed(1), Math.max(...times).toFixed(1));
    expect(Math.min(...times)).toBeGreaterThan(32);
    expect(Math.max(...times)).toBeLessThan(52);
  });

  it("a replay of the key presses gives exactly the same time", () => {
    const { t, c, inputs } = drive("2026-12-16");
    const packed = encodeInputs(inputs);
    const back = decodeInputs(packed)!;
    expect(Array.from(back)).toEqual(inputs);
    const r = replay(t, back);
    expect(r.finished).toBe(c.finished);
    expect(r.splits).toEqual(c.splits);
  });

  it("going back to a checkpoint costs real time, and the copium time is the run without the detour", () => {
    for (const day of ["2026-12-22", "2026-12-23"]) {
      const { t, c: clean, inputs } = drive(day);
      const at = clean.splits[1];
      // Pass checkpoint 2, crash, go back, crash again, go back, then drive on.
      const detour = [...Array(90).fill(5), KEY_RESPAWN, ...Array(40).fill(9), KEY_RESPAWN];
      const run = [...inputs.slice(0, at), ...detour, ...inputs.slice(at)];
      const c = newCar(t);
      for (const k of run) step(t, c, k);
      expect(c.respawns).toBe(2);
      expect(c.lost).toBe(detour.length);
      expect(c.exact! - c.lost).toBeCloseTo(clean.exact!, 6);
      expect(c.splits.length).toBe(clean.splits.length);
      // The server replays the saved run to the same (slower) time.
      const back = decodeInputs(encodeInputs(run))!;
      expect(Array.from(back)).toEqual(run);
      expect(replay(t, back).exact).toBe(c.exact);
    }
  });

  it("a checkpoint respawn before the first checkpoint does nothing", () => {
    const t = makeTrack("2026-12-22");
    const a = newCar(t);
    const b = newCar(t);
    for (let i = 0; i < 60; i++) {
      step(t, a, 0);
      step(t, b, KEY_RESPAWN);
    }
    expect(b).toEqual(a);
  });

  it("rejects junk input strings", () => {
    expect(decodeInputs("hello")).toBeNull();
    expect(decodeInputs("1:99999.1:99999")).toBeNull();
    expect(decodeInputs("")).toBeNull();
  });

  it("holding nothing never finishes, and you can't drive backwards off the start", () => {
    const t = makeTrack("2026-12-16");
    expect(replay(t, new Uint8Array(600)).finished).toBeNull();
    const c = newCar(t);
    for (let i = 0; i < 600; i++) step(t, c, 2);
    expect(c.s).toBeGreaterThan(0);
  });

  it("you stay on the road holding full throttle and one direction", () => {
    const t = makeTrack("2026-12-16");
    const c = newCar(t);
    for (let i = 0; i < 1200; i++) step(t, c, i % 200 < 100 ? 1 | 8 : 1 | 4);
    expect(Math.abs(c.lat)).toBeLessThanOrEqual(t.w[c.seg] / 2);
  });

  it("hitting a barrier costs a lot of speed, and a harder hit costs more", () => {
    const t = makeTrack("2026-12-16");
    const afterHit = (angle: number) => {
      const c = newCar(t);
      c.heading += angle;
      c.vx = 45 * dcos(c.heading);
      c.vz = 45 * dsin(c.heading);
      for (let i = 0; i < 120 && !c.wall; i++) step(t, c, 1);
      return speedOf(c);
    };
    const glance = afterHit(0.25);
    const hard = afterHit(0.6);
    expect(glance).toBeLessThan(45 * 0.8);
    expect(hard).toBeLessThan(glance * 0.75);
  });

  it("after the finish the car coasts to a stop and never reverses", () => {
    const { t, c } = drive("2026-12-16");
    let minV = Infinity;
    for (let i = 0; i < HZ * 8; i++) {
      step(t, c, 2);
      minV = Math.min(minV, c.vx * dcos(c.heading) + c.vz * dsin(c.heading));
    }
    expect(speedOf(c)).toBeLessThan(0.01);
    expect(minV).toBeGreaterThan(-0.01);
  });
});

describe("rules from 19 December", () => {
  it("steering costs speed, and the car can't steer in the air", () => {
    expect(rulesFor("2026-12-18")).toBe(5);
    expect(rulesFor("2026-12-19")).toBe(6);
    const run = (day: string, keys: number) => {
      const t = makeTrack(day);
      const c = newCar(t);
      c.vx = 35 * dcos(c.heading);
      c.vz = 35 * dsin(c.heading);
      // A quarter second of full throttle (short enough to stay clear of the barriers).
      for (let i = 0; i < 15; i++) step(t, c, keys);
      return speedOf(c);
    };
    // Straight on: the same as before. Steering on the throttle: slower than before.
    expect(run("2026-12-19", 1)).toBeCloseTo(run("2026-12-18", 1), 6);
    expect(run("2026-12-18", 1 | 8) - run("2026-12-19", 1 | 8)).toBeGreaterThan(0.2);
    expect(run("2026-12-19", 1) - run("2026-12-19", 1 | 8)).toBeGreaterThan(0.3);
    // Full lock at full throttle can't keep speed any more: from ~110 km/h it slows down.
    const lock = (day: string) => {
      const base = makeTrack(day);
      const n = base.n;
      const t = {
        ...base,
        w: new Float64Array(n).fill(400),
        y: new Float64Array(n),
        bank: new Float64Array(n),
        h: new Float64Array(n),
        x: Float64Array.from({ length: n }, (_, i) => i * 2),
        z: new Float64Array(n),
      };
      const c = newCar(t);
      for (let i = 0; i < 180; i++) step(t, c, 1);
      const v0 = speedOf(c);
      for (let i = 0; i < 300; i++) step(t, c, 1 | 4);
      return speedOf(c) - v0;
    };
    expect(lock("2026-12-18")).toBeGreaterThan(10);
    expect(lock("2026-12-19")).toBeLessThan(0);
  });

  it("rules from 21 December: a softer steering cost, mostly at high speed", () => {
    expect(rulesFor("2026-12-20")).toBe(6);
    expect(rulesFor("2026-12-21")).toBe(7);
    const flatAt = (day: string) => {
      const base = makeTrack(day);
      const n = base.n;
      return {
        ...base,
        w: new Float64Array(n).fill(400),
        y: new Float64Array(n),
        bank: new Float64Array(n),
        h: new Float64Array(n),
        x: Float64Array.from({ length: n }, (_, i) => i * 2),
        z: new Float64Array(n),
      };
    };
    // Speed (m/s) after warming up straight, then holding full lock for 3 s.
    const lockAfter = (day: string, warm: number) => {
      const t = flatAt(day);
      const c = newCar(t);
      for (let i = 0; i < warm; i++) step(t, c, 1);
      for (let i = 0; i < 180; i++) step(t, c, 1 | 4);
      return speedOf(c);
    };
    // At ~160 km/h, full lock costs much less than under rules 6, but still more than nothing.
    const v5 = lockAfter("2026-12-18", 600),
      v6 = lockAfter("2026-12-19", 600),
      v7 = lockAfter("2026-12-21", 600);
    expect(v7).toBeGreaterThan(v6 + 4);
    expect(v7).toBeLessThan(v5 - 4);

    const air = (day: string) => {
      const t = makeTrack(day);
      const c = newCar(t);
      c.ground = false;
      c.vy = 5;
      c.steer = 1;
      const h = c.heading;
      step(t, c, 8);
      return c.heading - h;
    };
    expect(air("2026-12-18")).not.toBe(0);
    expect(air("2026-12-19")).toBe(0);
  });
});

describe("lanes (rules 8)", () => {
  /** A flat, straight, very wide road with one lane covering its right half. */
  const speedAndTurn = (kind: "carve" | "powder" | null, keys: number) => {
    const base = makeTrack("2026-12-23");
    const n = base.n;
    const t = {
      ...base,
      w: new Float64Array(n).fill(400),
      y: new Float64Array(n),
      bank: new Float64Array(n),
      h: new Float64Array(n),
      x: Float64Array.from({ length: n }, (_, i) => i * 2),
      z: new Float64Array(n),
      lanes: kind ? [{ kind, s0: 0, s1: n * 2, side: 1, width: 400 }] : [],
    };
    const c = newCar(t);
    c.vx = 30;
    for (let i = 0; i < 60; i++) step(t, c, keys);
    return { v: speedOf(c), turn: Math.abs(c.heading) };
  };
  it("the carve lane turns harder and steering there costs no speed", () => {
    const road = speedAndTurn(null, 1 | 8);
    const carve = speedAndTurn("carve", 1 | 8);
    expect(carve.turn).toBeGreaterThan(road.turn * 1.15);
    expect(carve.v).toBeGreaterThan(road.v + 1);
    // Straight on it's just road: no free speed.
    expect(speedAndTurn("carve", 1).v).toBe(speedAndTurn(null, 1).v);
  });
  it("deep snow slows you down but never stops you", () => {
    expect(speedAndTurn("powder", 1).v).toBeLessThan(speedAndTurn(null, 1).v - 4);
    expect(speedAndTurn("powder", 1).v).toBeGreaterThan(10);
  });
});

describe("exact finish times (rules 6)", () => {
  it("finish times land between steps, not on whole 1/60 s steps", () => {
    const fracs: number[] = [];
    for (const day of ["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"]) {
      const t = makeTrack(day);
      const c = newCar(t);
      const keys: number[] = [];
      while (c.finished === null && c.tick < 60 * 200) {
        keys.push(botKeys(t, c, 1));
        step(t, c, keys[keys.length - 1]);
      }
      expect(c.exact).not.toBeNull();
      expect(c.exact!).toBeGreaterThan(c.finished! - 1);
      expect(c.exact!).toBeLessThanOrEqual(c.finished!);
      fracs.push(c.exact! % 1);
      // The server's replay agrees to the thousandth of a tick.
      expect(replay(t, Uint8Array.from(keys)).exact).toBe(c.exact);
    }
    expect(fracs.some((f) => f > 0.001 && f < 0.999)).toBe(true);
    // Old days still finish on whole steps.
    const t = makeTrack("2026-12-18");
    const c = newCar(t);
    while (c.finished === null && c.tick < 60 * 200) step(t, c, botKeys(t, c, 1));
    expect(c.exact).toBe(c.finished);
  });
});

describe("rules from 18 December", () => {
  it("today keeps the old rules, tomorrow gets the new ones", () => {
    expect(rulesFor("2026-12-17")).toBe(4);
    expect(rulesFor("2026-12-18")).toBe(5);
    expect(makeTrack("2026-12-18").rules).toBe(5);
  });

  const speedLost = (day: string, keys: number) => {
    const t = makeTrack(day);
    const c = newCar(t);
    c.vx = 30 * dcos(c.heading);
    c.vz = 30 * dsin(c.heading);
    // Speed lost in a quarter second (short enough to stay clear of the barriers).
    for (let i = 0; i < 15; i++) step(t, c, keys);
    return 30 - speedOf(c);
  };

  it("brakes bite harder in a straight line, softer while steering", () => {
    // Straight-line braking got stronger, braking while steering got softer.
    expect(speedLost("2026-12-18", 2)).toBeGreaterThan(speedLost("2026-12-17", 2));
    expect(speedLost("2026-12-18", 2 | 4)).toBeLessThan(speedLost("2026-12-17", 2 | 4));
  });

  it("walls are a bit sticky: you pull away slower after a hit", () => {
    const after = (day: string) => {
      const t = makeTrack(day);
      const c = newCar(t);
      c.heading += 0.4;
      c.vx = 40 * dcos(c.heading);
      c.vz = 40 * dsin(c.heading);
      for (let i = 0; i < 120 && !c.wall; i++) step(t, c, 1);
      const v0 = speedOf(c);
      for (let i = 0; i < HZ / 2; i++) step(t, c, 1);
      return speedOf(c) - v0;
    };
    expect(after("2026-12-18")).toBeLessThan(after("2026-12-17"));
  });
});

describe("times", () => {
  it("show four decimals", () => {
    expect(formatTime(HZ * 41.45)).toBe("0:41.4500");
    expect(formatTime(HZ * 65 + 1)).toBe("1:05.0167");
  });
});

describe("medals", () => {
  it("par is the autopilot's time, and the bands go elite < gold < silver < bronze", () => {
    const t = makeTrack("2026-12-16");
    const par = parTicks(t);
    expect(par).toBe(drive("2026-12-16").c.finished);
    const m = medalTimes(par);
    expect(m.elite).toBeLessThan(m.gold);
    expect(m.gold).toBeLessThan(m.silver);
    expect(medalFor(m.elite - 1, par)).toBe("elite");
    expect(medalFor(m.elite, par)).toBe("gold");
    expect(medalFor(par - 1, par)).toBe("gold");
    expect(medalFor(par, par)).toBe("silver");
    expect(medalFor(m.silver, par)).toBe("bronze");
  });
});

describe("checkpoint speeds", () => {
  it("records one speed per checkpoint and replays them identically", () => {
    const t = makeTrack("2026-12-19");
    const c = newCar(t);
    const keys: number[] = [];
    while (c.finished === null && c.tick < HZ * 300) {
      const k = botKeys(t, c, 1);
      keys.push(k);
      step(t, c, k);
    }
    expect(c.splitSpeeds).toHaveLength(t.checkpoints.length);
    for (const v of c.splitSpeeds) expect(v).toBeGreaterThan(5);
    expect(replay(t, Uint8Array.from(keys)).splitSpeeds).toEqual(c.splitSpeeds);
  });
});
