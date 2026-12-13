import type { GameModule } from "../../contract";
import VineLinks from "./VineLinks";

const game: GameModule = {
  meta: {
    id: "flow",
    title: "Vine Links",
    howTo: "Drag from a dot to its twin. Vines can't cross, and together they must fill every square.",
    icon: "🌿",
    targetSeconds: 50,
  },
  Component: VineLinks,
};

export default game;
