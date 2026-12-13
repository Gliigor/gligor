import { createRng } from "../../rng";

export const SIDE = 5;
export const ports = [1, 2, 4, 8] as const;
export const rotate = (mask: number) => ((mask << 1) & 15) | (mask >> 3);
export const turnBy = (mask: number, quarterTurns: number) => {
  let m = mask;
  for (let k = 0; k < quarterTurns; k++) m = rotate(m);
  return m;
};

function neighbor(i: number, d: number) {
  const count = SIDE * SIDE;
  if (d === 0) return i - SIDE >= 0 ? i - SIDE : -1;
  if (d === 2) return i + SIDE < count ? i + SIDE : -1;
  if (d === 1) return i % SIDE === SIDE - 1 ? -1 : i + 1;
  return i % SIDE === 0 ? -1 : i - 1;
}

export function generatePuzzle(seed: string) {
  const rng = createRng(`pipes:${seed}`);
  const count = SIDE * SIDE;
  const neighbours = (i: number) => ports.map((_, d) => neighbor(i, d)).filter(j => j >= 0);
  let path: number[] = [];
  for (let attempt = 0; attempt < 60 && path.length !== count; attempt++) {
    const walk = [rng.int(count)];
    const seen = new Set(walk);
    let budget = 4000;
    const grow = (): boolean => {
      if (walk.length === count) return true;
      if (--budget < 0) return false;
      for (const j of rng.shuffle(neighbours(walk[walk.length - 1]))) {
        if (seen.has(j)) continue;
        seen.add(j);
        walk.push(j);
        if (grow()) return true;
        walk.pop();
        seen.delete(j);
      }
      return false;
    };
    if (grow()) path = walk;
  }
  if (path.length !== count) return generatePuzzle(`${seed}|snake`);
  const solution = Array<number>(count).fill(0);
  for (let k = 1; k < count; k++) {
    const a = path[k - 1], b = path[k];
    const d = ports.findIndex((_, j) => neighbor(a, j) === b);
    solution[a] |= ports[d];
    solution[b] |= ports[(d + 2) % 4];
  }
  const board = solution.slice();
  for (const i of rng.shuffle(path.slice(1, -1)).slice(0, rng.range(17, 20))) {
    const turned = [1, 2, 3].map(n => turnBy(solution[i], n)).filter(m => m !== solution[i]);
    board[i] = rng.pick(turned);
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
