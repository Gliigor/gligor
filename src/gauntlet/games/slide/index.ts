import type { GameModule } from "../../contract";
import Slide from "./Slide";

const game: GameModule = {
  meta: {
    id: "slide",
    title: "Sliding Tiles",
    howTo: "Restore the lake: order tiles 1–8 in rows, leaving the last space empty.",
    icon: "🏞️",
    targetSeconds: 45,
  },
  Component: Slide,
};

export default game;
