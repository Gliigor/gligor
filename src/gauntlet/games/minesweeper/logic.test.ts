import { createRng } from "../../kit";
import { describe, expect, it } from "vitest";
import {
  CELLS,
  MINES,
  chord,
  dig,
  makePuzzle,
  neighbours,
  newPlay,
  progress,
  reveal,
  safeLeft,
  safeTotal,
  solve,
  toggleFlag,
  type Play,
  type Puzzle,
} from "./logic";

const seeds = Array.from({ length: 400 }, (_, i) => "ABCD:" + (i % 9) + ":minesweeper:" + i);

describe("minesweeper logic", () => {
  it("builds the same board for the same seed, different boards for different seeds", () => {
    expect(makePuzzle("AAAA:0:minesweeper")).toEqual(makePuzzle("AAAA:0:minesweeper"));
    const layouts = new Set(seeds.slice(0, 60).map((s) => makePuzzle(s).mines.join("")));
    expect(layouts.size).toBeGreaterThan(55);
  });

  it("has exactly the right number of mines and correct counts", () => {
    for (const s of seeds.slice(0, 100)) {
      const p = makePuzzle(s);
      expect(p.mines.filter(Boolean)).toHaveLength(MINES);
      p.counts.forEach((c, i) => expect(c).toBe(neighbours(i).filter((n) => p.mines[n]).length));
    }
  });

  it("opens a safe area at the start: a zero square with no mine around it", () => {
    for (const s of seeds) {
      const p = makePuzzle(s);
      expect(p.mines[p.start]).toBe(false);
      expect(p.counts[p.start]).toBe(0);
      const play = newPlay(p);
      expect(play.revealed[p.start]).toBe(true);
      neighbours(p.start).forEach((n) => expect(play.revealed[n]).toBe(true));
      play.revealed.forEach((r, i) => r && expect(p.mines[i]).toBe(false));
      expect(play.status).toBe("playing");
    }
  });

  it("is solvable by pure logic from the opening, with no guessing, on every seed", () => {
    for (const s of seeds) {
      const r = solve(makePuzzle(s));
      expect(r.solved).toBe(true);
    }
  });

  it("leaves a round of sensible length", () => {
    const rest = seeds.map((s) => safeLeft(makePuzzle(s), newPlay(makePuzzle(s))));
    expect(Math.min(...rest)).toBeGreaterThanOrEqual(1);
    const inWindow = rest.filter((n) => n >= 16 && n <= 30).length;
    expect(inWindow / rest.length).toBeGreaterThan(0.95);
  });

  it("the solver rejects layouts that would need a guess", () => {
    const rng = createRng("minesweeper:test:random-layouts");
    let unsolved = 0;
    for (let n = 0; n < 200; n++) {
      const start = rng.int(CELLS);
      const clear = new Set([start, ...neighbours(start)]);
      const mines: boolean[] = Array(CELLS).fill(false);
      rng.shuffle(Array.from({ length: CELLS }, (_, i) => i).filter((i) => !clear.has(i))).slice(0, MINES).forEach((i) => (mines[i] = true));
      const counts = mines.map((_, i) => neighbours(i).filter((k) => mines[k]).length);
      if (!solve({ mines, counts, start }).solved) unsolved++;
    }
    expect(unsolved).toBeGreaterThan(20);
    expect(unsolved).toBeLessThan(180);
  });

  it("plays a whole round with logic only (flags + chords) and wins", () => {
    for (const s of seeds.slice(0, 80)) {
      const p = makePuzzle(s);
      let play: Play = newPlay(p);
      for (let i = 0; i < CELLS; i++) if (p.mines[i]) play = toggleFlag(play, i);
      expect(play.flags.filter(Boolean)).toHaveLength(MINES);
      for (let guard = 0; guard < 200 && play.status === "playing"; guard++) {
        for (let i = 0; i < CELLS; i++) play = dig(p, play, i);
      }
      expect(play.status).toBe("won");
      expect(progress(p, play)).toBe(1);
      expect(safeLeft(p, play)).toBe(0);
    }
  });

  it("loses when a mine is opened, and flags protect squares", () => {
    const p = makePuzzle("AAAA:1:minesweeper");
    const play = newPlay(p);
    const mine = p.mines.findIndex(Boolean);
    const flagged = toggleFlag(play, mine);
    expect(reveal(p, flagged, mine)).toBe(flagged);
    const lost = reveal(p, play, mine);
    expect(lost.status).toBe("lost");
    expect(lost.hit).toBe(mine);
    expect(reveal(p, lost, 0)).toBe(lost);
    expect(toggleFlag(lost, 0)).toBe(lost);
  });

  it("a flood open takes the flags off the squares it opens", () => {
    for (const s of seeds) {
      const p = makePuzzle(s);
      const play = newPlay(p);
      const zeros = play.revealed.map((r, i) => (!r && !p.mines[i] && p.counts[i] === 0 ? i : -1)).filter((i) => i >= 0);
      for (const z of zeros) {
        const cascade = reveal(p, play, z);
        const newlyOpen = cascade.revealed.map((r, i) => (r && !play.revealed[i] && i !== z ? i : -1)).filter((i) => i >= 0);
        if (!newlyOpen.length) continue;
        const flagged = toggleFlag(play, newlyOpen[0]);
        const after = reveal(p, flagged, z);
        expect(after.revealed[newlyOpen[0]]).toBe(true);
        expect(after.flags[newlyOpen[0]]).toBe(false);
        expect(after.flags.filter(Boolean)).toHaveLength(0);
        return;
      }
    }
    throw new Error("no board exercised a flagged flood");
  });

  it("chording needs the right flag count, and a wrong flag is deadly", () => {
    for (const s of seeds) {
      const p = makePuzzle(s);
      const play = newPlay(p);
      const i = play.revealed.findIndex((r, k) => r && p.counts[k] > 0 && neighbours(k).some((n) => !play.revealed[n]));
      if (i < 0) continue;
      expect(chord(p, play, i)).toBe(play);
      const nb = neighbours(i);
      const wrong = nb.filter((n) => !p.mines[n] && !play.revealed[n]);
      const right = nb.filter((n) => p.mines[n]);
      if (!wrong.length) continue;
      let bad = play;
      right.slice(0, -1).forEach((n) => (bad = toggleFlag(bad, n)));
      bad = toggleFlag(bad, wrong[0]);
      if (nb.filter((n) => bad.flags[n]).length === p.counts[i] && right.length) {
        expect(chord(p, bad, i).status).toBe("lost");
        return;
      }
    }
    throw new Error("no board exercised a wrong-flag chord");
  });

  it("reports progress from 0-ish to 1", () => {
    const p = makePuzzle("AAAA:2:minesweeper");
    const play = newPlay(p);
    expect(progress(p, play)).toBeGreaterThan(0);
    expect(progress(p, play)).toBeLessThan(1);
    expect(safeTotal(p)).toBe(CELLS - MINES);
  });
});
