import type { GameModule } from "../../contract";
import Nonogram from "./Nonogram";

const game: GameModule = {
  meta: {
    id: "nonogram",
    title: "Nonogram",
    howTo: "Fill cells so each row and column matches its numbers and reveal the forest picture.",
    icon: "🌲",
    targetSeconds: 110,
  },
  Component: Nonogram,
};

export default game;
