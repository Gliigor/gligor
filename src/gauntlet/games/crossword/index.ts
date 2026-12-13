import type { GameModule } from "../../contract";
import Crossword from "./Crossword";

const game: GameModule = {
  meta: {
    id: "crossword",
    title: "Mini Crossword",
    howTo: "Fill the 4×4 grid: every row and column is a word. Tap a square twice to switch direction.",
    icon: "✏️",
    targetSeconds: 60,
  },
  Component: Crossword,
};

export default game;
