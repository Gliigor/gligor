// Cards for Pepebo: every number has its own frog, the wild card is the golden frog.
import FrogArt, { LOOK_NAME, lookFor } from "./FrogArt";
import { HIDDEN, WILD } from "./engine";

const SIZES = {
  xs: { w: 30, h: 42, num: 11, frog: 26, radius: 5, name: false },
  sm: { w: 38, h: 53, num: 12, frog: 32, radius: 6, name: false },
  md: { w: 52, h: 73, num: 15, frog: 44, radius: 8, name: false },
  lg: { w: 66, h: 93, num: 18, frog: 56, radius: 10, name: true },
};
export type CardSize = keyof typeof SIZES;
export const cardSize = (s: CardSize) => SIZES[s];

// Three bands, like the old pond colours: lily 1–4, reed 5–8, lotus 9–12.
const tone = (n: number) =>
  n <= 4
    ? { bg: "#f3f8df", ink: "#2f6b16", edge: "#8cc45a", wash: "#e1f0c2" }
    : n <= 8
      ? { bg: "#fdf4d9", ink: "#86580a", edge: "#dcae45", wash: "#f8e6b2" }
      : { bg: "#fde8ee", ink: "#9e2a4c", edge: "#e690aa", wash: "#f8d1dc" };

interface CardProps {
  /** A number 1–12, WILD, HIDDEN (face down), or undefined for an empty slot. */
  card?: number;
  /** For a wild lying on a build pile: the number it stands for. */
  as?: number;
  size?: CardSize;
  selected?: boolean;
  glow?: boolean;
  /** Text shown in an empty slot. */
  empty?: string;
  onClick?: () => void;
  label?: string;
  className?: string;
}

export const Card = ({ card, as, size = "md", selected, glow, empty, onClick, label, className = "" }: CardProps) => {
  const z = SIZES[size];
  const frame = `relative inline-flex shrink-0 select-none flex-col items-center justify-center overflow-hidden font-black transition-all duration-150 ${
    selected ? "-translate-y-2 ring-[3px] ring-[#f5d37a] shadow-[0_0_18px_rgba(245,211,122,0.7)]" : glow ? "ring-[3px] ring-[#9be86c]" : ""
  } ${onClick ? "cursor-pointer hover:-translate-y-0.5 active:scale-95" : ""} ${className}`;
  const style: React.CSSProperties = { width: z.w, height: z.h, borderRadius: z.radius };
  const Tag = onClick ? "button" : "span";
  const common = { onClick, "aria-label": label, type: onClick ? ("button" as const) : undefined };

  if (card === undefined) {
    return (
      <Tag {...common} className={`${frame} border-2 border-dashed border-[#f5d37a]/25 bg-black/20 text-[#f5d37a]/40`} style={style}>
        <span style={{ fontSize: z.num * 1.1 }}>{empty}</span>
      </Tag>
    );
  }
  if (card === HIDDEN) {
    return (
      <Tag
        {...common}
        className={`${frame} border-2 border-[#3f7a5a] shadow-[0_2px_0_rgba(0,0,0,0.35)]`}
        style={{
          ...style,
          background:
            "radial-gradient(circle at 50% 38%, rgba(245,211,122,0.35) 0 12%, transparent 13%), radial-gradient(circle at 22% 78%, rgba(245,211,122,0.5) 0 2.5%, transparent 3%), radial-gradient(circle at 76% 70%, rgba(120,230,220,0.5) 0 2%, transparent 2.5%), repeating-linear-gradient(45deg, #0f3328 0 5px, #133d30 5px 10px)",
        }}
      >
        <span className="text-[#f5d37a]/70" style={{ fontSize: z.num }}>
          ✦
        </span>
      </Tag>
    );
  }
  if (card === WILD) {
    return (
      <Tag
        {...common}
        className={`${frame} border-2 border-[#f5d37a] shadow-[0_2px_0_rgba(0,0,0,0.35),0_0_12px_rgba(245,211,122,0.35)]`}
        style={{ ...style, background: "radial-gradient(circle at 50% 45%, #2a5a3e, #0e2a20 75%)" }}
        title={LOOK_NAME.golden}
      >
        <span className="absolute left-1 top-0.5 leading-none text-[#f5d37a]" style={{ fontSize: z.num }}>
          ★
        </span>
        <FrogArt look="golden" size={z.frog} />
        {z.name && <span className="-mt-0.5 text-[8px] font-bold uppercase tracking-widest text-[#f5d37a]">wild</span>}
        {as !== undefined && (
          <span
            className="absolute right-0.5 top-0.5 rounded-md bg-[#f5d37a] px-1 leading-tight text-[#1b1604]"
            style={{ fontSize: Math.max(10, z.num * 0.85) }}
          >
            {as}
          </span>
        )}
      </Tag>
    );
  }
  const t = tone(card);
  const look = lookFor(card);
  return (
    <Tag
      {...common}
      className={`${frame} border-2 shadow-[0_2px_0_rgba(0,0,0,0.35)]`}
      style={{ ...style, background: `radial-gradient(circle at 50% 55%, ${t.wash}, ${t.bg} 70%)`, borderColor: t.edge, color: t.ink }}
      title={`${card} · ${LOOK_NAME[look]}`}
    >
      <span className="absolute left-1 top-0.5 leading-none" style={{ fontSize: z.num }}>
        {card}
      </span>
      {size !== "xs" && (
        <span className="absolute bottom-0.5 right-1 rotate-180 leading-none" style={{ fontSize: z.num * 0.8 }}>
          {card}
        </span>
      )}
      <FrogArt look={look} size={z.frog} className={size === "xs" ? "mt-2" : "mt-1"} />
    </Tag>
  );
};

/**
 * A pile shown fanned out so every card in it can be read. `dir` picks which
 * way it fans; the top card (last) is the one that can be played.
 */
export const Stack = ({
  pile,
  size = "md",
  dir = "down",
  max = 12,
  peek,
  selected,
  glow,
  onClick,
  label,
}: {
  pile: number[];
  size?: CardSize;
  dir?: "down" | "right" | "left";
  max?: number;
  peek?: number;
  selected?: boolean;
  glow?: boolean;
  onClick?: () => void;
  label?: string;
}) => {
  const z = SIZES[size];
  const step = peek ?? (dir === "down" ? Math.round(z.h * 0.24) : Math.round(z.w * 0.32));
  const shown = pile.slice(-max);
  const hiddenCount = pile.length - shown.length;
  if (pile.length === 0) return <Card size={size} glow={glow} onClick={onClick} label={label} />;
  const n = shown.length;
  const w = dir === "down" ? z.w : z.w + step * (n - 1);
  const h = dir === "down" ? z.h + step * (n - 1) : z.h;
  return (
    <span className="relative inline-block shrink-0" style={{ width: w, height: h }}>
      {shown.map((card, i) => {
        const isTop = i === n - 1;
        const pos =
          dir === "down" ? { top: i * step, left: 0 } : dir === "right" ? { left: i * step, top: 0 } : { right: i * step, top: 0 };
        return (
          <span key={i} className="absolute" style={{ ...pos, zIndex: i }}>
            <Card
              card={card}
              size={size}
              selected={isTop && selected}
              glow={isTop && glow}
              onClick={isTop ? onClick : undefined}
              label={isTop ? label : undefined}
            />
          </span>
        );
      })}
      {hiddenCount > 0 && (
        <span className="absolute -right-1 -top-2 z-20 rounded-full bg-black/75 px-1.5 text-[10px] font-bold text-white">
          +{hiddenCount}
        </span>
      )}
    </span>
  );
};
