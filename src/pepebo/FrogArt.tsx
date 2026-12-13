// The Pepebo card frogs: one original round little frog, dressed up thirteen ways.
// 1 sprout · 2 crying · 3 laughing · 4 top hat · 5 cap · 6 clown · 7 shades ·
// 8 chef · 9 headphones · 10 wizard · 11 crown · 12 sleepy · wild: the golden firefly frog.
import { memo, ReactNode } from "react";

export type FrogLook =
  | "sprout"
  | "crying"
  | "laughing"
  | "tophat"
  | "cap"
  | "clown"
  | "shades"
  | "chef"
  | "headphones"
  | "wizard"
  | "crown"
  | "sleepy"
  | "golden";

export const LOOKS: FrogLook[] = [
  "sprout",
  "crying",
  "laughing",
  "tophat",
  "cap",
  "clown",
  "shades",
  "chef",
  "headphones",
  "wizard",
  "crown",
  "sleepy",
];

export const LOOK_NAME: Record<FrogLook, string> = {
  sprout: "Sprout",
  crying: "Weepy",
  laughing: "Giggles",
  tophat: "Sir Hopsalot",
  cap: "Rookie",
  clown: "Bobo",
  shades: "Cool Cat",
  chef: "Chef Croak",
  headphones: "DJ Lily",
  wizard: "Wizzle",
  crown: "King Ribbit",
  sleepy: "Snooze",
  golden: "Lucky",
};

/** The look for a card value: 1–12, or 0 for the wild card. */
export const lookFor = (card: number): FrogLook => (card === 0 ? "golden" : LOOKS[(card - 1) % LOOKS.length]);

const INK = "#24461f";

function FrogArt({ look, size = 60, className = "" }: { look: FrogLook; size?: number; className?: string }) {
  const gold = look === "golden";
  const skin = gold ? "#f5c84a" : "#8fd16a";
  const shade = gold ? "#d99a1e" : "#5fa84a";
  const belly = gold ? "#fff1b8" : "#f1f0c6";
  const ink = gold ? "#6b4307" : INK;

  const behind: ReactNode[] = [];
  const front: ReactNode[] = [];
  let eyes: ReactNode = null;
  let mouth: ReactNode = <path d="M41,60 Q50,67 59,60" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;

  const openEyes = (dx = 0, dy = 0) => (
    <g>
      {[32, 68].map((x) => (
        <g key={x}>
          <circle cx={x} cy={37} r={9.5} fill="#fff" stroke={ink} strokeWidth="1.8" />
          <circle cx={x + 1 + dx} cy={38 + dy} r={5.2} fill="#151a12" />
          <circle cx={x + 3 + dx} cy={35.5 + dy} r={1.9} fill="#fff" />
        </g>
      ))}
    </g>
  );
  const closedEyes = (happy: boolean) => (
    <g fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round">
      {[32, 68].map((x) =>
        happy ? (
          <path key={x} d={`M${x - 6},39 Q${x},31 ${x + 6},39`} />
        ) : (
          <path key={x} d={`M${x - 6},37 Q${x},42 ${x + 6},37`} />
        ),
      )}
    </g>
  );
  eyes = openEyes();

  switch (look) {
    case "sprout":
      behind.push(
        <g key="s">
          <path d="M50,30 C50,22 50,18 51,12" stroke="#3f8a2e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M51,16 C58,8 67,10 68,13 C62,18 56,18 51,16 Z" fill="#7cc95a" stroke={ink} strokeWidth="1.5" />
          <path d="M50,20 C43,13 35,15 34,18 C40,22 46,22 50,20 Z" fill="#9adf72" stroke={ink} strokeWidth="1.5" />
        </g>,
      );
      break;
    case "crying":
      eyes = (
        <g>
          {openEyes(0, 2)}
          <path d="M24,25 L39,29" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
          <path d="M76,25 L61,29" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
      mouth = <path d="M40,64 Q45,59 50,62 Q55,59 60,64" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;
      front.push(
        <g key="t" fill="#7fd0f5" stroke="#3b8fc0" strokeWidth="1">
          <path d="M27,45 C25,52 22,58 24,66 C26,70 30,68 30,63 C30,56 29,51 27,45 Z" />
          <path d="M73,45 C75,52 78,58 76,66 C74,70 70,68 70,63 C70,56 71,51 73,45 Z" />
          <circle cx="18" cy="72" r="2.2" />
          <circle cx="83" cy="74" r="1.8" />
        </g>,
      );
      break;
    case "laughing":
      eyes = closedEyes(true);
      mouth = (
        <g>
          <path d="M37,57 Q50,58 63,57 Q61,73 50,73 Q39,73 37,57 Z" fill="#7a2a2a" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
          <path d="M43,67 Q50,62 57,67 Q55,72 50,72 Q45,72 43,67 Z" fill="#f07f8a" />
        </g>
      );
      front.push(
        <g key="j" fill="#8fdcf7" stroke="#3b8fc0" strokeWidth="0.8">
          <path d="M19,34 c-3,3 -3,6 0,6 c3,0 3,-3 0,-6 Z" />
          <path d="M81,34 c-3,3 -3,6 0,6 c3,0 3,-3 0,-6 Z" />
        </g>,
      );
      break;
    case "tophat":
      behind.push(
        <g key="h" stroke={ink} strokeWidth="1.6">
          <rect x="38" y="5" width="24" height="23" rx="2" fill="#1d1d24" />
          <rect x="38" y="20" width="24" height="5" fill="#c0392b" stroke="none" />
          <ellipse cx="50" cy="28.5" rx="19" ry="3.6" fill="#1d1d24" />
        </g>,
      );
      front.push(
        <g key="m">
          <circle cx="68" cy="37" r="11" fill="none" stroke="#d9b44a" strokeWidth="2" />
          <path d="M79,39 Q82,52 76,62" fill="none" stroke="#d9b44a" strokeWidth="1" />
        </g>,
      );
      mouth = (
        <g fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round">
          <path d="M42,61 Q50,65 58,61" />
          <path d="M40,57 Q45,60 50,57 Q55,60 60,57" stroke="#3a2a18" strokeWidth="2.2" />
        </g>
      );
      break;
    case "cap":
      behind.push(
        <g key="c" stroke={ink} strokeWidth="1.6">
          <path d="M31,31 C31,15 69,15 69,31 Z" fill="#3a7bd5" />
          <path d="M60,29 C70,26 84,27 88,31 C80,33 68,33 60,31 Z" fill="#2c5fa8" />
          <circle cx="50" cy="17" r="2" fill="#2c5fa8" />
          <text x="50" y="29" textAnchor="middle" fontSize="9" fontWeight="900" fill="#fff" stroke="none" fontFamily="Exo 2, sans-serif">
            G
          </text>
        </g>,
      );
      break;
    case "clown":
      behind.push(
        <g key="h" stroke={ink} strokeWidth="1.5">
          <path d="M39,30 L52,4 L62,30 Z" fill="#f2f2f2" />
          <circle cx="47" cy="22" r="2.4" fill="#e2463b" stroke="none" />
          <circle cx="55" cy="16" r="2.2" fill="#3a7bd5" stroke="none" />
          <circle cx="56" cy="26" r="2.2" fill="#f5c84a" stroke="none" />
          <circle cx="52" cy="4" r="4" fill="#e2463b" />
          <circle cx="40" cy="30" r="3.4" fill="#3a7bd5" />
          <circle cx="61" cy="30" r="3.4" fill="#f5c84a" />
        </g>,
      );
      mouth = (
        <path d="M35,59 Q50,74 65,59 Q50,68 35,59 Z" fill="#e2463b" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
      );
      front.push(
        <g key="n">
          <circle cx="50" cy="54" r="6.5" fill="#e83a30" stroke="#8a1c16" strokeWidth="1.5" />
          <circle cx="48" cy="52" r="1.8" fill="#ff9a92" />
          <path d="M26,78 l6,-6 l6,6 l6,-6 l6,6 l6,-6 l6,6 l6,-6 l6,6" fill="none" stroke="#e2463b" strokeWidth="3" strokeLinejoin="round" />
        </g>,
      );
      break;
    case "shades":
      front.push(
        <g key="g" stroke="#0e0e12" strokeWidth="1.5">
          <path d="M20,33 h24 v5 q-1,9 -12,9 q-11,0 -12,-9 Z" fill="#14141a" />
          <path d="M56,33 h24 v5 q-1,9 -12,9 q-11,0 -12,-9 Z" fill="#14141a" />
          <path d="M44,35 h12" strokeWidth="2.5" />
          <path d="M23,36 l6,0" stroke="#5a6a8a" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M59,36 l6,0" stroke="#5a6a8a" strokeWidth="1.6" strokeLinecap="round" />
        </g>,
      );
      mouth = <path d="M42,61 Q52,64 60,58" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;
      break;
    case "chef":
      behind.push(
        <g key="h" fill="#fbfbf7" stroke={ink} strokeWidth="1.5">
          <rect x="37" y="20" width="26" height="10" rx="1.5" />
          <circle cx="40" cy="15" r="7" />
          <circle cx="50" cy="10" r="8" />
          <circle cx="60" cy="15" r="7" />
          <rect x="38" y="15" width="24" height="7" stroke="none" />
        </g>,
      );
      mouth = (
        <g>
          <path d="M41,60 Q50,67 59,60" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M38,55 Q44,51 50,55 Q56,51 62,55" fill="none" stroke="#3a2a18" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
      break;
    case "headphones":
      behind.push(<path key="b" d="M17,46 C15,14 85,14 83,46" fill="none" stroke="#2b2b35" strokeWidth="4.5" strokeLinecap="round" />);
      front.push(
        <g key="c" stroke={ink} strokeWidth="1.5">
          <rect x="11" y="40" width="11" height="17" rx="5" fill="#e2463b" />
          <rect x="78" y="40" width="11" height="17" rx="5" fill="#e2463b" />
          <text x="86" y="27" fontSize="11" fill="#3a7bd5" stroke="none">♪</text>
          <text x="8" y="31" fontSize="9" fill="#3a7bd5" stroke="none">♫</text>
        </g>,
      );
      eyes = closedEyes(true);
      break;
    case "wizard":
      behind.push(
        <g key="w" stroke={ink} strokeWidth="1.5">
          <path d="M33,29 C42,20 44,6 64,0 C58,10 62,20 68,29 Z" fill="#5b3fa8" />
          <ellipse cx="50" cy="29.5" rx="23" ry="3.8" fill="#4a3290" />
          <path d="M49,13 l1.5,3.2 3.4,0.4 -2.6,2.3 0.8,3.4 -3.1,-1.8 -3.1,1.8 0.8,-3.4 -2.6,-2.3 3.4,-0.4 Z" fill="#f5d37a" stroke="none" />
          <circle cx="58" cy="22" r="1.6" fill="#f5d37a" stroke="none" />
          <circle cx="42" cy="25" r="1.1" fill="#f5d37a" stroke="none" />
        </g>,
      );
      front.push(
        <path key="beard" d="M40,64 Q50,90 60,64 Q50,70 40,64 Z" fill="#eef0f3" stroke={ink} strokeWidth="1.3" />,
      );
      eyes = openEyes(-1, -1);
      break;
    case "crown":
      behind.push(
        <g key="k" stroke="#8a5a0c" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M35,30 L35,15 L42,22 L50,10 L58,22 L65,15 L65,30 Z" fill="#f5c84a" />
          <circle cx="50" cy="24" r="2.6" fill="#e2463b" stroke="none" />
          <circle cx="41" cy="26" r="1.8" fill="#3a7bd5" stroke="none" />
          <circle cx="59" cy="26" r="1.8" fill="#3fbf7f" stroke="none" />
        </g>,
      );
      mouth = <path d="M40,60 Q50,66 60,60 Q55,62 50,62 Q45,62 40,60 Z" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;
      break;
    case "sleepy":
      behind.push(
        <g key="n" stroke={ink} strokeWidth="1.5">
          <path d="M32,30 C33,14 58,8 72,14 C80,18 84,26 86,34 C78,26 70,22 66,30 Z" fill="#6aa7e0" />
          <path d="M33,30 C45,27 57,27 67,30" fill="none" stroke="#fff" strokeWidth="3" />
          <circle cx="86" cy="36" r="4" fill="#fff" />
        </g>,
      );
      eyes = closedEyes(false);
      mouth = <ellipse cx="50" cy="62" rx="3" ry="3.6" fill="#5a2020" stroke={ink} strokeWidth="1.5" />;
      front.push(
        <g key="z" fill="#cfe7ff" stroke="#3b6fa0" strokeWidth="0.6" fontWeight="900" fontFamily="Exo 2, sans-serif">
          <text x="14" y="22" fontSize="11">z</text>
          <text x="6" y="12" fontSize="8">z</text>
        </g>,
      );
      break;
    case "golden":
      behind.push(
        <g key="halo">
          <circle cx="50" cy="55" r="46" fill="url(#frog-glow)" />
          <path
            d="M50,4 l3.2,7 7.6,0.8 -5.7,5.1 1.6,7.5 -6.7,-3.9 -6.7,3.9 1.6,-7.5 -5.7,-5.1 7.6,-0.8 Z"
            fill="#fff4c2"
            stroke="#c98a12"
            strokeWidth="1.3"
          />
        </g>,
      );
      front.push(
        <g key="sp" fill="#fffbe0">
          <path d="M14,30 l1.5,4 4,1.5 -4,1.5 -1.5,4 -1.5,-4 -4,-1.5 4,-1.5 Z" />
          <path d="M86,62 l1.2,3 3,1.2 -3,1.2 -1.2,3 -1.2,-3 -3,-1.2 3,-1.2 Z" />
          <path d="M82,18 l1,2.5 2.5,1 -2.5,1 -1,2.5 -1,-2.5 -2.5,-1 2.5,-1 Z" />
        </g>,
      );
      break;
  }

  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden>
      {gold && (
        <defs>
          <radialGradient id="frog-glow">
            <stop offset="0" stopColor="#fff4c2" stopOpacity="0.95" />
            <stop offset="0.5" stopColor="#f5d37a" stopOpacity="0.35" />
            <stop offset="1" stopColor="#f5d37a" stopOpacity="0" />
          </radialGradient>
        </defs>
      )}
      <ellipse cx="50" cy="94" rx="28" ry="3.5" fill="#000" opacity="0.18" />
      {behind}
      {/* feet */}
      <g fill={skin} stroke={ink} strokeWidth="1.8">
        <ellipse cx="31" cy="90" rx="10" ry="4.5" />
        <ellipse cx="69" cy="90" rx="10" ry="4.5" />
      </g>
      {/* body and head */}
      <ellipse cx="50" cy="71" rx="29" ry="22" fill={skin} stroke={ink} strokeWidth="2" />
      <ellipse cx="50" cy="77" rx="17" ry="13" fill={belly} />
      <circle cx="32" cy="37" r="13" fill={skin} stroke={ink} strokeWidth="2" />
      <circle cx="68" cy="37" r="13" fill={skin} stroke={ink} strokeWidth="2" />
      <ellipse cx="50" cy="52" rx="33" ry="20" fill={skin} stroke={ink} strokeWidth="2" />
      <ellipse cx="50" cy="52" rx="31.5" ry="18.5" fill={skin} />
      <circle cx="32" cy="38" r="11.5" fill={skin} />
      <circle cx="68" cy="38" r="11.5" fill={skin} />
      {/* freckles and cheeks */}
      <g fill={shade}>
        <circle cx="45" cy="44" r="1.5" />
        <circle cx="54" cy="42" r="1.1" />
        <circle cx="50" cy="47" r="0.9" />
      </g>
      <ellipse cx="25" cy="57" rx="5" ry="3" fill="#f39aa4" opacity="0.75" />
      <ellipse cx="75" cy="57" rx="5" ry="3" fill="#f39aa4" opacity="0.75" />
      {/* little hands */}
      <g fill={skin} stroke={ink} strokeWidth="1.6">
        <ellipse cx="34" cy="82" rx="6" ry="4" />
        <ellipse cx="66" cy="82" rx="6" ry="4" />
      </g>
      {eyes}
      {mouth}
      {front}
    </svg>
  );
}

export default memo(FrogArt);
