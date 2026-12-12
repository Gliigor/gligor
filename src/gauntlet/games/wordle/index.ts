import type { GameModule } from "../../contract";
import Wordle from "./Wordle";

const game: GameModule = {
  meta: {
    id: "wordle",
    title: "Mini Wordle",
    howTo: "Guess the 5-letter word in 6 tries. Green: right spot. Orange: wrong spot.",
    icon: "🔤",
    targetSeconds: 60,
  },
  Component: Wordle,
};

export default game;
