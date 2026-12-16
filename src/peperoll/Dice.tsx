// Dice for Pepe Roll: cream dice with dark pips, and the 1 is a Pepe.
import { WILD_FACE } from "@/games/faces";

const PIPS: Record<number, [number, number][]> = {
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};

interface Props {
  face: number;
  size?: number;
  held?: boolean;
  /** Tumbling in from a roll (the key should change per roll so it replays). */
  rolling?: boolean;
  /** Part of the box being looked at. */
  glow?: boolean;
  onClick?: () => void;
  label?: string;
}

export const PepeDie = ({ face, size = 56, held, rolling, glow, onClick, label }: Props) => {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-label={label}
      aria-pressed={onClick ? !!held : undefined}
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-[22%] border-2 transition-[transform,box-shadow] duration-150 ${
        face ? "border-[#c9bb92] bg-[#fbf6e9] shadow-[0_3px_0_#a8986b]" : "border-dashed border-[#5c8a68] bg-black/20"
      } ${held ? "-translate-y-2 ring-[3px] ring-[#f5d37a] shadow-[0_0_16px_rgba(245,211,122,0.6)]" : ""} ${
        glow ? "ring-[3px] ring-[#9be86c]" : ""
      } ${rolling ? "frog-dice-roll" : ""} ${onClick ? "cursor-pointer hover:-translate-y-1 active:scale-95" : ""}`}
      style={{ width: size, height: size }}
    >
      {!face ? (
        <span className="font-bold text-[#5c8a68]" style={{ fontSize: size * 0.4 }}>
          ?
        </span>
      ) : face === 1 ? (
        <img src={WILD_FACE} alt="" aria-hidden draggable={false} className="pointer-events-none object-contain" style={{ width: size * 0.82, height: size * 0.82 }} />
      ) : (
        <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
          {PIPS[face].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="9.5" fill="#2a2418" />
          ))}
        </svg>
      )}
      {held && (
        <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-[#f5d37a] px-1.5 text-[9px] font-black uppercase leading-tight tracking-wider text-[#1b1604]">
          keep
        </span>
      )}
    </Tag>
  );
};
