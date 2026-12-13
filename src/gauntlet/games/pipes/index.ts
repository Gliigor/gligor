import type { GameModule } from "../../contract";
import Pipes from "./Pipes";

const game: GameModule = {
  meta: {
    id: "pipes", title: "Pipe Connect", icon: "💧", targetSeconds: 50,
    howTo: "Rotate the bends and straights. Carry spring water through every tile to the pool.",
  },
  Component: Pipes,
};
export default game;
