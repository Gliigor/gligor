// The Pepebo card frogs: twelve faces for the numbers and one for the wild,
// cut from the picture supplied by the site owner (src/pepebo/faces). Each
// card number has its own face, so a pile can be read at a glance.
import { memo } from "react";
import f1 from "./faces/1.webp";
import f2 from "./faces/2.webp";
import f3 from "./faces/3.webp";
import f4 from "./faces/4.webp";
import f5 from "./faces/5.webp";
import f6 from "./faces/6.webp";
import f7 from "./faces/7.webp";
import f8 from "./faces/8.webp";
import f9 from "./faces/9.webp";
import f10 from "./faces/10.webp";
import f11 from "./faces/11.webp";
import f12 from "./faces/12.webp";
import fWild from "./faces/wild.webp";

export type FrogLook =
  | "sad"
  | "sobbing"
  | "please"
  | "thinking"
  | "flag"
  | "warrior"
  | "grin"
  | "scream"
  | "rich"
  | "coffee"
  | "meh"
  | "lol"
  | "golden";

export const LOOKS: FrogLook[] = ["sad", "sobbing", "please", "thinking", "flag", "warrior", "grin", "scream", "rich", "coffee", "meh", "lol"];

export const LOOK_NAME: Record<FrogLook, string> = {
  sad: "Sad",
  sobbing: "Sobbing",
  please: "Please",
  thinking: "Hmm",
  flag: "Flag",
  warrior: "Warrior",
  grin: "Grin",
  scream: "Scream",
  rich: "Rich",
  coffee: "Coffee",
  meh: "Meh",
  lol: "LOL",
  golden: "Wild",
};

const SRC: Record<FrogLook, string> = {
  sad: f1,
  sobbing: f2,
  please: f3,
  thinking: f4,
  flag: f5,
  warrior: f6,
  grin: f7,
  scream: f8,
  rich: f9,
  coffee: f10,
  meh: f11,
  lol: f12,
  golden: fWild,
};

/** The look for a card value: 1–12, or 0 for the wild card. */
export const lookFor = (card: number): FrogLook => (card === 0 ? "golden" : LOOKS[(card - 1) % LOOKS.length]);

function FrogArt({ look, size = 60, className = "" }: { look: FrogLook; size?: number; className?: string }) {
  return (
    <img
      src={SRC[look]}
      alt=""
      aria-hidden
      draggable={false}
      width={size}
      height={size}
      className={`pointer-events-none select-none object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export default memo(FrogArt);
