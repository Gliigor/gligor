import { createRng } from "../../kit";

export const GOAL = "123456780";

const adjacent = Array.from(GOAL, (_, i) =>
  Array.from(GOAL, (_, j) => j).filter(j =>
    Math.abs(i % 3 - j % 3) + Math.abs(Math.floor(i / 3) - Math.floor(j / 3)) === 1),
);

export function move(board: string, index: number) {
  const gap = board.indexOf("0");
  if (!adjacent[gap].includes(index)) return board;
  const next = board.split("");
  next[gap] = next[index];
  next[index] = "0";
  return next.join("");
}

function breadthFirstLayers() {
  const seen = new Set([GOAL]);
  const layers = [[GOAL]];
  for (let depth = 1; depth <= 18; depth++) {
    const layer: string[] = [];
    for (const board of layers[depth - 1]) {
      for (const i of adjacent[board.indexOf("0")]) {
        const next = move(board, i);
        if (seen.has(next)) continue;
        seen.add(next);
        layer.push(next);
      }
    }
    layers.push(layer);
  }
  return layers;
}

const layers = breadthFirstLayers();

export function makePuzzle(seed: string) {
  const rng = createRng(`slide:${seed}`);
  const depth = rng.range(12, 18);
  return { board: rng.pick(layers[depth]), depth };
}
