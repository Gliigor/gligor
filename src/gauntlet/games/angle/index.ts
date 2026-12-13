import type { GameModule } from "../../contract";
import Angle from "./Angle";

const game: GameModule = {
  meta: {
    id: "angle",
    title: "Angle Guess",
    howTo: "Guess the angle between the branches. 5 tries, within 3° wins.",
    icon: "📐",
    targetSeconds: 30,
  },
  Component: Angle,
};

export default game;
