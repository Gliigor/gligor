import type { GameModule } from "../../contract";
import Minesweeper from "./Minesweeper";

const game: GameModule = {
  meta: {
    id: "minesweeper",
    title: "Mini Minesweeper",
    howTo: "Open every safe square. No guessing needed: numbers count nearby mines.",
    icon: "💣",
    targetSeconds: 45,
  },
  Component: Minesweeper,
};

export default game;
