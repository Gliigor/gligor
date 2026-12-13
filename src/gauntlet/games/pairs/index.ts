import type { GameModule } from "../../contract";
import Pairs from "./Pairs";

const game: GameModule = {
  meta: {
    id: "pairs",
    title: "Forest Pairs",
    howTo: "Flip two cards at a time to find all 8 matching pairs.",
    icon: "🍃",
    targetSeconds: 45,
  },
  Component: Pairs,
};

export default game;
