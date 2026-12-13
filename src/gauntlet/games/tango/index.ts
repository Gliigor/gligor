import type { GameModule } from "../../contract";
import Tango from "./Tango";

const game: GameModule = {
  meta: {
    id: "tango",
    title: "Tango",
    howTo: "3 suns and 3 moons in every row and column, never 3 alike in a row. = same, × opposite.",
    icon: "🌗",
    targetSeconds: 50,
  },
  Component: Tango,
};

export default game;
