// The one card back for every frog card game: the Pepebo pond pattern with
// the open-mouth Pepe faded in the middle.
import type { CSSProperties } from "react";
import { LOGO_FACE } from "./faces";

export const CARD_BACK_BG =
  "radial-gradient(circle at 50% 42%, rgba(245,211,122,0.22) 0 24%, transparent 25%), radial-gradient(circle at 22% 80%, rgba(245,211,122,0.5) 0 2.5%, transparent 3%), radial-gradient(circle at 78% 18%, rgba(120,230,220,0.45) 0 2%, transparent 2.5%), repeating-linear-gradient(45deg, #0f3328 0 5px, #133d30 5px 10px)";
export const CARD_BACK_EDGE = "#3f7a5a";

/** The faded Pepe in the middle of a card back. */
export const BackFace = ({ size }: { size: number }) => (
  <img
    src={LOGO_FACE}
    alt=""
    aria-hidden
    draggable={false}
    className="pointer-events-none select-none object-contain opacity-60"
    style={{ width: size, height: size }}
  />
);

/** A plain face-down card. */
export const FrogCardBack = ({ w, h, radius, className = "" }: { w: number; h: number; radius: number; className?: string }) => {
  const style: CSSProperties = { width: w, height: h, borderRadius: radius, background: CARD_BACK_BG, borderColor: CARD_BACK_EDGE };
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center border-2 shadow-[0_2px_0_rgba(0,0,0,0.35)] ${className}`}
      style={style}
    >
      <BackFace size={w * 0.7} />
    </span>
  );
};
