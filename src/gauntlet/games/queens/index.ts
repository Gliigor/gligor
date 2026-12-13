import type { GameModule } from "../../contract";
import Queens from "./Queens";

const game: GameModule = {
  meta: {
    id: "queens",
    title: "Queens",
    howTo: "One queen per row, column and colour region; queens never touch, even diagonally. Tap twice for a queen.",
    icon: "👑",
    targetSeconds: 60,
  },
  Component: Queens,
};

export default game;
