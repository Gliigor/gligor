import { createRng } from "../../kit";

export const cells = Array.from({ length: 9 }, (_, i) => i);

export function toggle(board: number, cell: number) {
  return cells.reduce((state, i) =>
    Math.abs((i % 3) - (cell % 3)) + Math.abs(Math.floor(i / 3) - Math.floor(cell / 3)) <= 1
      ? state ^ (1 << i) : state, board);
}

export function makeBoard(seed: string) {
  const rng = createRng(`lightsout:${seed}`);
  return rng.shuffle(cells).slice(0, rng.range(3, 5)).reduce(toggle, 0);
}
