import type { GameModule } from "../../contract";
import Tango from "./Tango";

const game: GameModule = {
  meta: {
    id: "tango",
    title: "Tango",
    howTo: "Fill with suns and moons: 3 of each per row and column, never 3 alike in a row. = means same, × means opposite.",
    icon: "🌗",
    targetSeconds: 50,
  },
  Component: Tango,
};

export default game;
