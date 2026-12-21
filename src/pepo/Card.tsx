// Pepo cards: four pond colours, a lily pad in the middle carrying a Pepe (the
// faces from Pepebo): the number's face, or for a boost its own Pepe with the
// boost's symbol on it. The back is the one every frog card game shares.
import { ArrowLeftRight, ChevronsRight, Trash2, Waves } from "lucide-react";
import { WILD_FACE, faceFor, LOGO_FACE } from "@/games/faces";
import { BackFace, CARD_BACK_BG, CARD_BACK_EDGE } from "@/games/CardBack";
import { cannonShots, cardName, type Card as CardT, type Color, type Mode } from "./engine";

/** Which Pepe each boost shows. */
const BOOST_FACE = { hop: 11, swirl: 12, plus2: 8, splash: 2, plus4: 6, dump: 10, hopall: 5 } as const;
/** The badge on a wild Pepe that does more than change the colour. */
const WILD_BADGE: Partial<Record<string, string>> = { wild4: "+4", wildswirl4: "⇄+4", wild6: "+6", wild10: "+10", roulette: "🎰" };

export const TONE: Record<Color, { bg: string; edge: string; ink: string; pad: string }> = {
  lily: { bg: "linear-gradient(160deg, #6fcf6a, #2f8f45)", edge: "#1f6a33", ink: "#0f3d1c", pad: "#d9f5c8" },
  lotus: { bg: "linear-gradient(160deg, #f59ac1, #d4467f)", edge: "#9e2a5c", ink: "#5c0f32", pad: "#ffe3ef" },
  sun: { bg: "linear-gradient(160deg, #ffd66b, #e59a1c)", edge: "#a86a07", ink: "#5a3700", pad: "#fff3cf" },
  dusk: { bg: "linear-gradient(160deg, #a88cf0, #5d3fb8)", edge: "#3f2785", ink: "#1f1150", pad: "#ece4ff" },
};

const SIZES = {
  xs: { w: 22, h: 32, corner: 9, pad: 0, radius: 4 },
  sm: { w: 44, h: 64, corner: 11, pad: 32, radius: 7 },
  md: { w: 58, h: 84, corner: 13, pad: 42, radius: 9 },
  lg: { w: 76, h: 110, corner: 16, pad: 56, radius: 11 },
};
export type CardSize = keyof typeof SIZES;

const symbol = (k: CardT["kind"]) =>
  typeof k === "number"
    ? String(k)
    : {
        hop: "⇥",
        swirl: "⇄",
        plus2: "+2",
        splash: "≈",
        wild: "★",
        wild4: "+4",
        plus4: "+4",
        dump: "✕",
        hopall: "⇥⇥",
        wildswirl4: "⇄4",
        wild6: "+6",
        wild10: "+10",
        roulette: "🎰",
      }[k];

const Face = ({ src, size }: { src: string; size: number }) => (
  <img src={src} alt="" aria-hidden draggable={false} className="pointer-events-none select-none object-contain" style={{ width: size, height: size }} />
);

/** The lily pad in the middle of a card: a circle with a notch cut out. */
const Pad = ({ size, fill, children }: { size: number; fill: string; children: React.ReactNode }) => (
  <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
    <svg viewBox="0 0 40 40" width={size} height={size} className="absolute inset-0" aria-hidden>
      <path d="M20,2 A18,18 0 1 1 7.3,7.3 L20,20 Z" fill={fill} opacity="0.92" />
    </svg>
    <span className="relative">{children}</span>
  </span>
);

interface Props {
  card: CardT;
  /** For a played wild: the colour it was given. */
  as?: Color;
  size?: CardSize;
  playable?: boolean;
  dim?: boolean;
  onClick?: () => void;
  mode?: Mode;
  lift?: boolean;
}

export const PepoCard = ({ card, as, size = "md", playable, dim, onClick, mode = "classic", lift }: Props) => {
  const z = SIZES[size];
  const wild = card.color === null;
  const tone = card.color ? TONE[card.color] : as ? TONE[as] : null;
  const Tag = onClick ? "button" : "span";
  const shots = cannonShots(card, mode);
  const sym = shots ? "+?" : symbol(card.kind);
  const label = shots
    ? `${onClick ? "Play" : "Discard"} ${cardName(card, mode)}, 0 to 6 random cards per shot`
    : onClick ? `Play ${card.color ?? "wild"} ${card.kind}` : undefined;
  const center = () => {
    if (typeof card.kind === "number") return <Face src={card.kind === 0 ? LOGO_FACE : faceFor(card.kind)} size={z.pad * 0.86} />;
    if (wild) return <Face src={WILD_FACE} size={z.pad * 0.9} />;
    if (shots) return <Face src={faceFor(BOOST_FACE.plus2)} size={z.pad * 0.8} />;
    const kind = card.kind as keyof typeof BOOST_FACE;
    const ink = tone!.ink;
    const icon = z.pad * 0.32;
    const badge =
      kind === "hop" ? (
        <ChevronsRight size={icon} color="#fff" strokeWidth={3.5} />
      ) : kind === "swirl" ? (
        <ArrowLeftRight size={icon} color="#fff" strokeWidth={3.5} />
      ) : kind === "splash" ? (
        <Waves size={icon} color="#fff" strokeWidth={3.5} />
      ) : kind === "dump" ? (
        <Trash2 size={icon} color="#fff" strokeWidth={3} />
      ) : kind === "hopall" ? (
        <span className="font-black leading-none text-white" style={{ fontSize: z.pad * 0.2 }}>
          ALL
        </span>
      ) : (
        <span className="font-black leading-none text-white" style={{ fontSize: z.pad * 0.26 }}>
          {kind === "plus4" ? "+4" : "+2"}
        </span>
      );
    return (
      <span className="relative inline-flex">
        <Face src={faceFor(BOOST_FACE[kind])} size={z.pad * 0.8} />
        <span
          className="absolute -bottom-1 -right-2 inline-flex items-center justify-center rounded-full border border-white/70"
          style={{ background: ink, width: z.pad * 0.42, height: z.pad * 0.42 }}
        >
          {badge}
        </span>
      </span>
    );
  };
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-label={label}
      role={shots && !onClick ? "img" : undefined}
      className={`relative inline-flex shrink-0 select-none flex-col items-center justify-center overflow-hidden border-2 font-black shadow-[0_3px_0_rgba(0,0,0,0.35)] transition-all duration-150 ${
        playable ? "ring-[3px] ring-[#fff1a8] -translate-y-1" : ""
      } ${lift ? "-translate-y-3" : ""} ${dim ? "opacity-55 saturate-50" : ""} ${onClick ? "cursor-pointer hover:-translate-y-1.5 active:scale-95" : ""}`}
      style={{
        width: z.w,
        height: z.h,
        borderRadius: z.radius,
        background: tone
          ? tone.bg
          : "conic-gradient(from 45deg, #2f8f45 0 25%, #d4467f 0 50%, #e59a1c 0 75%, #5d3fb8 0)",
        borderColor: tone ? tone.edge : "#1b1604",
        color: "#fff",
      }}
    >
      <span className="absolute left-1 top-0.5 leading-none drop-shadow-[0_1px_0_rgba(0,0,0,0.5)]" style={{ fontSize: z.corner }}>
        {sym}
      </span>
      {z.pad > 0 && (
        <>
          <Pad size={z.pad} fill={wild ? "#fff8e0" : tone!.pad}>
            {center()}
          </Pad>
          <span
            className="absolute bottom-0.5 right-1 rotate-180 leading-none drop-shadow-[0_1px_0_rgba(0,0,0,0.5)]"
            style={{ fontSize: z.corner }}
          >
            {sym}
          </span>
        </>
      )}
      {shots > 0 && z.pad > 0 ? (
        <span
          aria-hidden
          className="absolute left-1/2 inline-flex w-max -translate-x-1/2 items-center gap-0.5 rounded-full border border-[#ffdf8d] bg-[#09281c] px-1 leading-none text-[#ffdf8d] shadow-sm"
          style={{ bottom: z.corner + 3, fontSize: z.corner }}
        >
          <svg viewBox="0 0 20 20" width="1em" height="1em" fill="currentColor">
            <path d="M1 10Q0 7 4 6L14 3L16 8L5 14Q2 15 1 10ZM13 2L16 1L19 8L16 9Z" />
            <circle cx="8" cy="14" r="4.5" stroke="#09281c" strokeWidth="1.5" />
            <circle cx="8" cy="14" r="1.5" fill="#09281c" />
          </svg>
          ×{shots}
        </span>
      ) : WILD_BADGE[String(card.kind)] && z.pad > 0 && (
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-black/75 px-1 text-[10px] leading-tight">
          {WILD_BADGE[String(card.kind)]}
        </span>
      )}
    </Tag>
  );
};

/** Face-down Pepo card: the same back as every frog card game. */
export const PepoBack = ({ size = "md" }: { size?: CardSize }) => {
  const z = SIZES[size];
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center border-2 shadow-[0_3px_0_rgba(0,0,0,0.35)]"
      style={{ width: z.w, height: z.h, borderRadius: z.radius, background: CARD_BACK_BG, borderColor: CARD_BACK_EDGE }}
    >
      <BackFace size={z.w * 0.72} />
    </span>
  );
};
