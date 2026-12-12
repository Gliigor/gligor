import type { GameModule } from "../../contract";
import Sudoku6 from "./Sudoku6";

const game: GameModule = {
  meta: {
    id: "sudoku6",
    title: "Mini Sudoku",
    howTo: "Fill the 6×6 grid so every row, column and 2×3 box has 1 to 6 once.",
    icon: "🔢",
    targetSeconds: 60,
  },
  Component: Sudoku6,
};

export default game;
