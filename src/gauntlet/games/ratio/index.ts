import type { GameModule } from "../../contract";
import LilySlice from "./LilySlice";

const game: GameModule = {
  meta: {
    id: "ratio",
    title: "Lily Slice",
    howTo: "One straight cut across the lily pad. Split it as close to the asked ratio as you can — the hole doesn't count.",
    icon: "🔪",
    targetSeconds: 25,
  },
  Component: LilySlice,
};

export default game;
