import type { GameModule } from "../../contract";
import FireflyLetters from "./FireflyLetters";

const game: GameModule = {
  meta: {
    id: "scramble",
    title: "Firefly Letters",
    howTo: "Fireflies light up letters one by one, then go dark. Type a word that uses all of them.",
    icon: "🔤",
    targetSeconds: 40,
  },
  Component: FireflyLetters,
};

export default game;
