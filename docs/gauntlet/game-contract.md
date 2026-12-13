# Pepetle game contract

How to add one mini-game to **Pepetle** (the puzzle race on gligor.xyz; called "Gauntlet" in code, so all paths stay `src/gauntlet/...`). One game = one folder + one registry line, so ~10 game PRs can land in parallel without conflicts.

Reference implementation: `src/gauntlet/games/wordle/` (Mini Wordle). Copy its shape.

## 1. Folder layout

```
src/gauntlet/games/<id>/
  index.ts        # default-exports the GameModule (meta + Component). Required.
  <Name>.tsx      # the React component. Required.
  logic.ts        # pure puzzle code: seed -> puzzle, move rules, win check. Strongly recommended.
  logic.test.ts   # vitest tests for logic.ts. Strongly recommended.
  <id>.css        # optional; prefix every class with gx-<id>-
  data.ts         # optional bundled data (word lists etc.)
```

`<id>` is kebab-case and must equal the folder name, the registry key and `meta.id` (e.g. `minesweeper`, `sudoku6`, `memory-seq`).

Do not edit anything outside your folder except your one registry line. Shared files (contract, shell, kit, theme, tailwind config, package.json) belong to the foundation; if you need a change there, say so in your PR instead of making it.

## 2. The interface

From `src/gauntlet/contract.ts`:

```ts
interface GameProps {
  seed: string;                               // same seed => same puzzle, on every device
  onComplete: (r: GameResult) => void;        // call exactly once when the round is over
  onProgress?: (fraction: number) => void;    // optional 0..1, shown to a live opponent
  reducedMotion: boolean;                     // true => no flips/shakes/long transitions
}
interface GameResult { success: boolean; detail?: string }   // detail e.g. "The word was CRANE"
interface GameMeta {
  id: string;            // = folder name = registry key
  title: string;         // "Mini Minesweeper"
  howTo: string;         // one line shown above the game
  icon: string;          // one emoji, used in progress and share text
  targetSeconds: number; // typical time for a decent player: 30-60; up to 120 allowed for bigger games (10x10 nonogram)
}
interface GameModule { meta: GameMeta; Component: React.ComponentType<GameProps> }
```

`index.ts`:

```ts
import type { GameModule } from "../../contract";
import Minesweeper from "./Minesweeper";

const game: GameModule = {
  meta: { id: "minesweeper", title: "Mini Minesweeper", howTo: "Clear every safe square. First tap is always safe.", icon: "💣", targetSeconds: 45 },
  Component: Minesweeper,
};
export default game;
```

Rules the shell relies on:

- **Determinism.** All puzzle content comes from `seed`. Use `createRng(seed)` from `src/gauntlet/kit` (`next`, `int`, `range`, `pick`, `shuffle`, `chance`). Never `Math.random()` or `Date` for anything the player sees. Prefix your own sub-seeds (`createRng(\`minesweeper:\${seed}\`)`) so games don't share streams. If generation can fail (e.g. unique-solution sudoku), retry with a derived seed (`\`\${seed}:\${attempt}\``) so it stays deterministic.
- **Completion.** Call `onComplete` once. `success: false` when the player loses (mine hit, out of tries); the shell adds 60s unless you say otherwise. Report bonuses and hint costs with `adjustSeconds` (negative = time off for a clean solve, positive = penalty), e.g. `complete({ success: true, adjustSeconds: hints ? hints * 30 : -10 })`. Wrap it with `useCompleteOnce(onComplete)` from the kit; pass a delay (`complete(result, 700)`) to show a short win/lose reveal, max ~1.5s. Decide yourself whether a mistake ends the round or lets the player continue (e.g. Minesweeper: a mine ends it with `success:false`).
- **No timers of your own for scoring.** The shell times every round. You may show an internal countdown only if it's part of the game mechanic (avoid it).
- **The component is remounted for every round** (new `key`). Keep all state inside it; no module-level mutable state.
- **No sound-based mechanics.** Everything must be fully playable muted; audio is optional flavour at most (and off by default).
- **Size.** Fit inside the play card: ~360px wide on phones (design for 320px minimum), up to ~520px on desktop, and leave room for a header and the shell bar above you: aim for at most ~ `100dvh - 260px` tall. Use `min()`/`clamp()` with `vw` and `dvh` like `wordle.css` does.
- **Input.** Mouse, touch and keyboard must all work:
  - Use `<button type="button">` for tappable cells so focus/Enter/Space work for free; add `aria-label`s.
  - For global shortcuts use `useGameKeys(handler)` from the kit. Return `true` for keys you consumed (the kit then calls `preventDefault`, so Enter won't also press a focused button). It ignores keys typed in inputs and Ctrl/Cmd/Alt combos.
  - Touch: `touch-action: manipulation` on controls; no hover-only affordances; no long-press requirements; drag must also be doable by tap-tap.
  - Grids: arrow keys move a cursor, Enter/Space acts, Esc optional.
- **Reduced motion.** When `reducedMotion` is true, drop flips, shakes and long transitions (keep instant state changes).
- **Dependencies.** No new npm packages. React, lucide-react icons and Tailwind are available.

## 3. Registry line

`src/gauntlet/registry.ts` has a reserved slot for each planned game, each separated by a blank line. Replace **only your own slot comment** with one line:

```diff
-  // slot: minesweeper
+  minesweeper: () => import("./games/minesweeper"),
```

Keep the blank lines around it, don't reorder, don't touch other slots. Separate lines with a blank line between them merge cleanly in git; adjacent edits would conflict (tested). Slots: `minesweeper, angle, pairs, sudoku6, queens, tango, nonogram, slide, lightsout, pipes, memory-seq, extra-1 … extra-4`. A game without a named slot takes the first free `extra-N` and says so in the PR title.

Each game becomes its own lazy chunk. The run order comes from the race code, not from the registry order.

## 4. Styling tokens

Everything renders inside an element with class `gx`. Use the tokens through Tailwind (`bg-gx-surface`, `text-gx-accent`, `border-gx-line/60`) or as CSS (`rgb(var(--gx-accent))`, `rgb(var(--gx-line) / 0.5)`):

| token | use |
|---|---|
| `gx-bg` | page background (deep forest) |
| `gx-surface` / `gx-surface-2` | cards / cells, empty tiles, keys |
| `gx-line` | borders, grid lines |
| `gx-text` / `gx-muted` | text / secondary text |
| `gx-accent` | firefly gold: highlight, "close" (Wordle gold), selection |
| `gx-water` | stream teal: focus, cursor, info |
| `gx-good` / `gx-warn` / `gx-bad` | correct / caution / wrong, mine, error |

Also: `--gx-radius` (16px cards; use ~8-10px for cells), fonts `font-gx-display` (Fraunces, titles only), `font-gx-body` (Nunito, default), `font-gx-mono` (JetBrains Mono: numbers, tiles). Shared classes: `gx-btn gx-btn-primary`, `gx-btn gx-btn-ghost`, `gx-card`, `gx-input`, `gx-eyebrow`. Focus rings are global (`:focus-visible` uses `gx-water`). The shell already shows your `title`, `icon` and `howTo`; don't repeat them inside the component. Keep the play area calm: no busy backgrounds; the forest is already blurred behind the card.

## 5. Test a single game in isolation

```bash
npm install
npm run dev                       # http://localhost:8080
# open  http://localhost:8080/#/pepetle/play/<id>
#       http://localhost:8080/#/pepetle/play/<id>?seed=abc   (fixed puzzle)
```

The practice page renders your game in the real play frame with a timer, "New puzzle" / "Same puzzle again", and a **Developer panel** (seed field, reduced-motion toggle, a log of every `onComplete` / `onProgress` call, and warnings if `onComplete` fires twice, `meta.id` doesn't match, or `targetSeconds` is out of range). Your game also appears in the "Practice a single puzzle" list on `/#/pepetle` and joins races automatically once registered.

Automated checks:

```bash
npm test                 # vitest: the contract test runs for every registered game + your logic.test.ts
npm run lint:gauntlet    # eslint on the Gauntlet + forest code
npm run build            # what CI runs
```

`src/gauntlet/__tests__/contract.test.ts` checks every registered game automatically (meta shape, id = key = folder, targetSeconds in 20-120). Put determinism tests in your own `logic.test.ts`, e.g. "same seed → same board", "board is solvable / has a unique solution", "first click is safe". Tests run in Node (no DOM), so keep puzzle logic in `logic.ts`.

To try it in a run: open `/#/pepetle`, start a race; with few games registered they repeat, so you'll meet yours quickly.

## 6. Checklist (put it in your PR)

- [ ] Folder `src/gauntlet/games/<id>/` with `index.ts` default-exporting `{ meta, Component }`; `meta.id` = folder = registry key.
- [ ] Exactly one line changed in `registry.ts`: my own slot; blank lines kept; nothing else outside my folder changed.
- [ ] Same seed → same puzzle (tested in `logic.test.ts`); no `Math.random`/`Date` for content; generation always succeeds.
- [ ] `onComplete` called exactly once, with `success` true/false (and a helpful `detail` on failure).
- [ ] A decent player finishes in ~30-60s (`targetSeconds` set honestly; up to 120 only for genuinely bigger puzzles).
- [ ] Playable with mouse, touch (tested at 360×640 and 390×844) and keyboard only; Enter doesn't trigger the shell's Skip button.
- [ ] Fully playable muted; no sound mechanics.
- [ ] `reducedMotion` respected.
- [ ] Uses `gx-*` tokens; CSS classes prefixed `gx-<id>-`; fits the play card without page scrolling on a phone.
- [ ] `npm test`, `npm run lint:gauntlet`, `npm run build` pass.
- [ ] Screenshot of `/#/pepetle/play/<id>` (desktop + phone) in the PR.

## 7. Good to know

- Runs are numbered: the 4-letter code is a run index (AAAA = run #1, AAAB = #2 … ZZZZ), and each code seeds its own run; Today's run is a pointer into that sequence.
- Scoring: each round's `adjustSeconds` is added to the clock (bonuses are negative). A failed round without one adds 60s (`FAIL_PENALTY_S`); skipping unlocks after 45s (`SKIP_AFTER_MS`) and adds 90s (`SKIP_PENALTY_MS`). The run targets ~6 minutes of puzzles (`RUN_BUDGET_SECONDS = 360`, 5-12 rounds), picks every registered game once before repeating, and never repeats a game back to back.
- Race links pin the exact puzzle list (`?g=wordle.minesweeper…`), so adding a game never changes an existing race. A friend on an older cached build gets a "reload" prompt if a race uses a game they don't have.
- Live racing (optional, best effort) runs over the existing free games relay; games don't need to do anything for it except optionally calling `onProgress`.
- Round seeds look like `<CODE>:<roundIndex>:<id>`. Treat them as opaque strings.
