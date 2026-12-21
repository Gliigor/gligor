import { GameState, MERCY, Player } from "./engine";
import { frogReaction } from "./frogReaction";
import "./frog.css";

// A seat keeps its colours and headpiece through swaps, knockouts and rematches.
const coats = [
  ["#91e461", "#429860", "#e5ffad"],
  ["#69e5d1", "#2997a1", "#befff0"],
  ["#ffd15a", "#e48038", "#fff1b9"],
  ["#cbadff", "#835ac8", "#f5deff"],
  ["#fa92ab", "#ce507b", "#ffe0d2"],
  ["#88c9ff", "#4274c8", "#d4f6ff"],
];

const ink = "#12232d";
type Mood = ReturnType<typeof frogReaction>;

function Headpiece({ seat }: { seat: number }) {
  switch (seat) {
    case 0: // Sprout
      return <path fill="#d5fa62" d="M40 21Q24 21 26 7Q37 6 40 16Q42 2 55 4Q56 17 40 21Z" />;
    case 1: // Hibiscus
      return (
        <g transform="translate(65 17)" fill="#ff96bd" strokeWidth="2">
          <path d="M0 -5C-6 -18 10 -14 6 -5C19 -8 15 6 7 5C12 15 -3 16 -3 7C-13 14 -16 1 -8 0C-17 -9 -4 -14 0 -5Z" />
          <circle r="4" fill="#ffda56" />
        </g>
      );
    case 2: // Red kerchief
      return <path fill="#ff614e" d="M16 17Q-2 25 2 10L12 13Q4 4 10 3Q22 4 20 15Q40 6 61 14L64 21Q42 14 16 24Z" />;
    case 3: // Star
      return <path fill="#ffe46f" d="M16 1L20 10L30 12L22 19L23 29L14 24L5 28L7 18L0 10L11 10Z" />;
    case 4: // Bow
      return (
        <g fill="#a8eeff">
          <path d="M40 13Q20 -5 23 12Q19 28 40 17Q60 28 57 12Q59 -5 40 13Z" />
          <circle cx="40" cy="14" r="5" />
        </g>
      );
    default: // Sailor cap
      return <path fill="#fff1c9" d="M27 16Q10 1 40 2Q70 1 53 16V21H27ZM27 14H53" />;
  }
}

function Eyes({ mood }: { mood: Mood }) {
  const wide = mood === "pop" || mood === "panic";
  return (
    <g className="pepo-frog-eyes" fill="none" strokeWidth="4.5">
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${40 + side * 18} 31)`}>
          {mood === "out" ? (
            <path d="M-6 -6L6 6M6 -6L-6 6" />
          ) : mood === "laugh" || mood === "dance" ? (
            <path d="M-9 3Q0 -11 9 3" />
          ) : (
            <>
              {mood === "smug" ? (
                <path d="M-11 -2L11 -4A11 11 0 0 1 -11 -2Z" fill="#fffcee" strokeWidth="3" />
              ) : (
                <circle r={mood === "pop" ? 16 : wide ? 13 : 11} fill="#fffcee" strokeWidth="3" />
              )}
              <circle cx={-side * 2} cy={mood === "smug" ? 2 : 1} r={wide ? 4 : mood === "smug" ? 5 : 7} fill={ink} stroke="none" />
              {!wide && <circle cx={-side * 2 - 2} cy={mood === "smug" ? 0 : -2} r="2" fill="#fff" stroke="none" />}
            </>
          )}
        </g>
      ))}
    </g>
  );
}

function Mouth({ mood }: { mood: Mood }) {
  if (mood === "pop" || mood === "panic") return <ellipse cx="40" cy="56" rx="8" ry="10" fill="#7f3648" />;
  if (mood === "laugh" || mood === "dance") {
    return (
      <>
        <path d="M22 46Q40 51 58 46Q56 64 40 64Q24 64 22 46Z" fill="#6c223f" />
        <path d="M29 58Q40 50 51 58Q40 67 29 58Z" fill="#ff8893" stroke="none" />
      </>
    );
  }
  const lip = {
    smug: "M26 54Q45 63 57 47M54 47L59 49",
    calm: "M24 50Q40 63 56 50",
    sweat: "M24 54L30 50L37 55L44 50L51 55L56 51",
    out: "M29 57Q40 46 51 57",
  };
  return <path d={lip[mood]} strokeWidth="4" fill="none" />;
}

export function Frog({ state, player }: { state: GameState; player: Player }) {
  const seat = state.players.indexOf(player);
  const [skin, shade, belly] = coats[seat];
  const mood = frogReaction(state, player);
  const hot = state.phase === "playing" && state.mode === "nomercy" && player.count >= MERCY - 5;
  const cling = hot && player.count === MERCY - 1;
  return (
    <span className="pepo-frog" data-mood={mood} data-hot={hot || undefined} aria-hidden="true">
      <svg viewBox="0 0 80 80" fill={skin} stroke={ink} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M7 38C0 9 29 7 37 20H43C51 7 80 9 73 38C90 64 63 72 40 72S-10 64 7 38Z" fill={shade} />
        <path d="M8 38C1 10 29 9 36 22H44C51 9 79 10 72 38C85 63 55 66 40 66S-5 63 8 38Z" stroke="none" />
        <path d="M12 58Q40 33 68 58C65 73 15 73 12 58Z" fill={belly} stroke="none" />
        <path d="M10 47H16M64 47H70" stroke="#ff8876" strokeWidth="6" />
        <Headpiece seat={seat} />
        <Eyes mood={mood} />
        <Mouth mood={mood} />
        {cling && [-1, 1].map((side) => (
          <path key={side} transform={`translate(${40 + side * 23} 69)`} d="M-11 2C-12 -11 11 -11 11 2Q10 11 4 6Q0 13 -4 6Q-10 10 -11 2ZM-4 6V1M4 6V1" />
        ))}
        {hot && <path className="pepo-frog-drop" fill="#67e9ff" d="M70 25Q84 44 71 46Q58 45 70 25Z" />}
        {mood === "dance" && <path fill="#ffdc4e" d="M24 20L19 3L33 11L40 0L47 11L61 3L56 20Z" />}
      </svg>
    </span>
  );
}
