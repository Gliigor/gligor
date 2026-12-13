import type { GameModule } from "../../contract";
import LightsOut from "./LightsOut";

const game: GameModule = {
  meta: {
    id: "lightsout", title: "Lights Out", icon: "💡", targetSeconds: 35,
    howTo: "Switch off every lamp. Pressing one flips it and its neighbors above, below, left and right.",
  },
  Component: LightsOut,
};

export default game;
