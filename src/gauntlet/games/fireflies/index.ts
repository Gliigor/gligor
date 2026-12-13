import type { GameModule } from "../../contract";
import Fireflies from "./Fireflies";

const game: GameModule = {
  meta: {
    id: "fireflies",
    title: "Firefly Sequence",
    howTo: "Watch the fireflies glow, then tap them in the same order. Each round adds one.",
    icon: "✨",
    targetSeconds: 40,
  },
  Component: Fireflies,
};

export default game;
