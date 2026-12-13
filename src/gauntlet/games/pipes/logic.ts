import { createRng } from "../../rng";

export const SIDE = 5;
export const ports = [1, 2, 4, 8] as const;
export const rotate = (mask: number) => ((mask << 1) & 15) | (mask >> 3);

function neighbor(i: number, d: number) {
  if (d === 0) return i - SIDE;
  if (d === 2) return i + SIDE;
  if (d === 1) return i % SIDE === SIDE - 1 ? -1 : i + 1;
  return i % SIDE === 0 ? -1 : i - 1;
}

export function generatePuzzle(seed: string) {
  const rng = createRng(`pipes:${seed}`);
  const count = SIDE * SIDE;
  let path = Array.from({ length: count }, (_, i) =>
    Math.floor(i / SIDE) % 2 ? i + SIDE - 1 - 2 * (i % SIDE) : i);
  for (let step = 0; step < 80; step++) {
    if (rng.chance()) path.reverse();
    const choices = ports.map((_, d) => path.indexOf(neighbor(path[0], d))).filter(k => k > 1);
    if (choices.length) {
      const cut = rng.pick(choices);
      path = [...path.slice(0, cut).reverse(), ...path.slice(cut)];
    }
  }
  const solution = Array<number>(count).fill(0);
  for (let k = 1; k < count; k++) {
    const a = path[k - 1], b = path[k];
    const d = ports.findIndex((_, j) => neighbor(a, j) === b);
    solution[a] |= ports[d];
    solution[b] |= ports[(d + 2) % 4];
  }
  const board = solution.slice();
  for (const i of rng.shuffle(path.slice(1, -1)).slice(0, rng.range(16, 20))) {
    const options = [rotate(board[i]), rotate(rotate(board[i])), rotate(rotate(rotate(board[i])))];
    board[i] = rng.pick(options.filter(m => m !== board[i]));
  }
  return { board, solution, source: path[0], destination: path[count - 1] };
}

export function trace(board: number[], source: number) {
  const wet = new Set([source]);
  for (const i of wet) {
    ports.forEach((port, d) => {
      const j = neighbor(i, d);
      if ((board[i] & port) && (board[j] & ports[(d + 2) % 4])) wet.add(j);
    });
  }
  return wet;
}
