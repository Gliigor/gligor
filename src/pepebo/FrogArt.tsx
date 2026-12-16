// The Pepebo card frogs: one original round little frog in thirteen moods.
// 1 mopey · 2 sobbing · 3 hopeful · 4 smug · 5 proud (flag) · 6 furious ·
// 7 nervous · 8 bling · 9 frazzled (coffee) · 10 meh · 11 flexing ·
// 12 crying with laughter · wild: the golden lucky frog.
import { memo, ReactNode } from "react";

export type FrogLook =
  | "mopey"
  | "sobbing"
  | "hopeful"
  | "smug"
  | "proud"
  | "furious"
  | "nervous"
  | "bling"
  | "frazzled"
  | "meh"
  | "flex"
  | "lol"
  | "golden";

export const LOOKS: FrogLook[] = [
  "mopey",
  "sobbing",
  "hopeful",
  "smug",
  "proud",
  "furious",
  "nervous",
  "bling",
  "frazzled",
  "meh",
  "flex",
  "lol",
];

export const LOOK_NAME: Record<FrogLook, string> = {
  mopey: "Mopey",
  sobbing: "Puddles",
  hopeful: "Please?",
  smug: "Smugsy",
  proud: "Flag Day",
  furious: "Rage Quit",
  nervous: "Sweaty",
  bling: "Big Bucks",
  frazzled: "Monday",
  meh: "Meh",
  flex: "Swole",
  lol: "LOL",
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

  // Eyelids drawn over the top of each eye down to `y` (37 = half shut), and brows.
  const lids = (y: number) => (
    <g fill={skin} stroke={ink} strokeWidth="1.8">
      {[32, 68].map((x) => {
        const half = Math.sqrt(Math.max(0, 9.5 * 9.5 - (37 - y) * (37 - y)));
        return <path key={x} d={`M${x - half},${y} A9.5,9.5 0 ${y > 37 ? 1 : 0} 1 ${x + half},${y} Z`} />;
      })}
    </g>
  );
  const brows = (kind: "sad" | "angry" | "up") => (
    <g fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round">
      {kind === "sad" && (
        <>
          <path d="M23,27 Q31,25 39,21" />
          <path d="M77,27 Q69,25 61,21" />
        </>
      )}
      {kind === "angry" && (
        <>
          <path d="M22,22 L40,29" />
          <path d="M78,22 L60,29" />
        </>
      )}
      {kind === "up" && (
        <>
          <path d="M24,24 Q32,19 40,23" />
          <path d="M60,19 Q68,14 77,19" />
        </>
      )}
    </g>
  );
  const teeth = (y = 57, h = 13) => (
    <g>
      <path
        d={`M36,${y} Q50,${y + 3} 64,${y} Q62,${y + h} 50,${y + h} Q38,${y + h} 36,${y} Z`}
        fill="#fffdf2"
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d={`M37,${y + h / 2} Q50,${y + h / 2 + 2} 63,${y + h / 2} M43,${y + 1} V${y + h - 1} M50,${y + 1.5} V${y + h} M57,${y + 1} V${y + h - 1}`}
        fill="none"
        stroke={ink}
        strokeWidth="1"
      />
    </g>
  );
  let hands: ReactNode = (
    <g fill={skin} stroke={ink} strokeWidth="1.6">
      <ellipse cx="34" cy="82" rx="6" ry="4" />
      <ellipse cx="66" cy="82" rx="6" ry="4" />
    </g>
  );
  let cheeks = 0.75;

  switch (look) {
    case "mopey":
      eyes = (
        <g>
          {openEyes(0, 3)}
          {lids(33)}
          {brows("sad")}
        </g>
      );
      mouth = <path d="M40,65 Q50,58 60,65" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;
      cheeks = 0.3;
      break;
    case "sobbing":
      eyes = (
        <g>
          {closedEyes(false)}
          {brows("sad")}
        </g>
      );
      mouth = (
        <path d="M40,66 Q42,58 50,59 Q58,58 60,66 Q55,63 50,64 Q45,63 40,66 Z" fill="#5a2020" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      );
      front.push(
        <g key="t" fill="none" stroke="#5fc0ee" strokeWidth="3.2" strokeLinecap="round" opacity="0.9">
          <path d="M28,41 C26,52 31,58 27,68 C24,76 29,82 27,90" />
          <path d="M72,41 C74,52 69,58 73,68 C76,76 71,82 73,90" />
          <path d="M35,41 C35,50 38,56 37,62" strokeWidth="2.2" />
          <path d="M65,41 C65,50 62,56 63,62" strokeWidth="2.2" />
        </g>,
      );
      break;
    case "hopeful":
      eyes = (
        <g>
          {[32, 68].map((x) => (
            <g key={x}>
              <circle cx={x} cy={37} r={9.5} fill="#fff" stroke={ink} strokeWidth="1.8" />
              <circle cx={x + 1} cy={38} r={6.6} fill="#151a12" />
              <circle cx={x + 3} cy={35} r={2.4} fill="#fff" />
              <circle cx={x - 1.5} cy={41} r={1.2} fill="#fff" />
            </g>
          ))}
          {brows("sad")}
        </g>
      );
      mouth = <path d="M44,61 Q50,64 56,61" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />;
      hands = (
        <g fill={skin} stroke={ink} strokeWidth="1.6">
          <path d="M44,82 C42,74 44,66 48,64 C50,66 50,74 50,82 Z" />
          <path d="M56,82 C58,74 56,66 52,64 C50,66 50,74 50,82 Z" />
        </g>
      );
      front.push(
        <g key="sp" fill="#fff6c8" stroke="#d9a520" strokeWidth="0.8">
          <path d="M15,22 l1.4,3.6 3.6,1.4 -3.6,1.4 -1.4,3.6 -1.4,-3.6 -3.6,-1.4 3.6,-1.4 Z" />
          <path d="M86,18 l1,2.6 2.6,1 -2.6,1 -1,2.6 -1,-2.6 -2.6,-1 2.6,-1 Z" />
        </g>,
      );
      break;
    case "smug":
      eyes = (
        <g>
          {openEyes(2.5, 1)}
          {lids(36)}
          <path d="M60,22 Q68,17 77,21" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
      mouth = <path d="M39,61 Q50,65 63,56" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />;
      hands = (
        <g fill={skin} stroke={ink} strokeWidth="1.6">
          <ellipse cx="34" cy="82" rx="6" ry="4" />
          <path d="M66,84 C70,78 70,72 65,69 C60,68 57,72 59,75 C61,77 63,79 62,84 Z" />
        </g>
      );
      break;
    case "proud":
      eyes = closedEyes(true);
      mouth = <path d="M40,59 Q50,68 60,59" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;
      behind.push(
        <g key="f">
          <path d="M80,88 L84,30" stroke="#7a5230" strokeWidth="2.4" strokeLinecap="round" />
          {["#e2463b", "#f39a2c", "#f5d33a", "#4cb84a", "#3a7bd5", "#8a4fc9"].map((c, i) => (
            <path key={c} d={`M84,${31 + i * 2.6} q8,-2 16,0 v2.7 q-8,-2 -16,0 Z`} fill={c} />
          ))}
        </g>,
      );
      hands = (
        <g fill={skin} stroke={ink} strokeWidth="1.6">
          <ellipse cx="34" cy="82" rx="6" ry="4" />
          <ellipse cx="80" cy="74" rx="5" ry="4.5" />
        </g>
      );
      break;
    case "furious":
      eyes = (
        <g>
          {[32, 68].map((x) => (
            <g key={x}>
              <circle cx={x} cy={37} r={9.5} fill="#fff" stroke={ink} strokeWidth="1.8" />
              <circle cx={x + (x < 50 ? 2 : -2)} cy={38} r={3} fill="#151a12" />
            </g>
          ))}
          {brows("angry")}
        </g>
      );
      mouth = (
        <g>
          <path d="M33,56 Q50,52 67,56 Q65,82 50,82 Q35,82 33,56 Z" fill="#3a1414" stroke={ink} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M40,76 Q50,66 62,72 Q66,76 74,74" fill="none" stroke="#e2463b" strokeWidth="4" strokeLinecap="round" />
        </g>
      );
      cheeks = 1;
      front.push(
        <g key="spit" fill="#bfe7f7">
          <circle cx="78" cy="66" r="1.8" />
          <circle cx="83" cy="62" r="1.3" />
          <circle cx="82" cy="70" r="1.1" />
        </g>,
        <g key="steam" fill="none" stroke="#e2463b" strokeWidth="2" strokeLinecap="round" opacity="0.8">
          <path d="M14,20 l4,4 M10,28 l6,1 M86,20 l-4,4 M90,28 l-6,1" />
        </g>,
      );
      break;
    case "nervous":
      eyes = (
        <g>
          {openEyes(3, 0)}
          {brows("up")}
        </g>
      );
      mouth = teeth(57, 11);
      front.push(
        <path key="sw" d="M83,30 C79,36 79,40 83,40 C87,40 87,36 83,30 Z" fill="#8fdcf7" stroke="#3b8fc0" strokeWidth="1" />,
      );
      break;
    case "bling":
      eyes = (
        <g>
          {openEyes(0, 1)}
          {lids(35)}
        </g>
      );
      mouth = <path d="M39,59 Q50,68 62,58" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />;
      front.push(
        <g key="ch">
          <path d="M30,64 Q50,84 70,64" fill="none" stroke="#e3b23c" strokeWidth="2.6" strokeDasharray="3 1.4" />
          <circle cx="50" cy="76" r="5.5" fill="#f5c84a" stroke="#8a5a0c" strokeWidth="1.4" />
          <text x="50" y="79" textAnchor="middle" fontSize="8" fontWeight="900" fill="#8a5a0c" fontFamily="Exo 2, sans-serif">
            $
          </text>
        </g>,
      );
      hands = (
        <g stroke={ink} strokeWidth="1.6">
          <ellipse cx="34" cy="82" rx="6" ry="4" fill={skin} />
          <ellipse cx="66" cy="82" rx="6" ry="4" fill={skin} />
          <rect x="28.5" y="78" width="6" height="7" rx="1.2" fill="#f5c84a" stroke="#8a5a0c" strokeWidth="1.2" />
          <rect x="30" y="79.5" width="3" height="4" fill="#fff6c8" stroke="none" />
        </g>
      );
      break;
    case "frazzled":
      eyes = (
        <g>
          {[32, 68].map((x) => (
            <g key={x}>
              <circle cx={x} cy={37} r={10.5} fill="#fff" stroke={ink} strokeWidth="1.8" />
              <circle cx={x} cy={37} r={2.4} fill="#151a12" />
            </g>
          ))}
          <path d="M26,49 Q32,52 38,49 M62,49 Q68,52 74,49" fill="none" stroke={shade} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
      mouth = <path d="M40,62 Q45,59 50,62 Q55,65 60,62" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />;
      hands = (
        <g fill={skin} stroke={ink} strokeWidth="1.6">
          <ellipse cx="20" cy="58" rx="5" ry="7" />
          <ellipse cx="80" cy="58" rx="5" ry="7" />
        </g>
      );
      front.push(
        <g key="mug" stroke={ink} strokeWidth="1.5">
          <path d="M84,80 q7,0 7,5 q0,5 -7,5" fill="none" strokeWidth="2" />
          <path d="M71,77 h14 l-1.5,15 h-11 Z" fill="#fbfbf7" />
          <ellipse cx="78" cy="77.5" rx="7" ry="1.8" fill="#6b3f1d" />
          <path d="M73,74 q2,-4 0,-7 q-2,-3 0,-6 M79,74 q2,-4 0,-7 q-2,-3 0,-6" fill="none" stroke="#9fb3a5" strokeWidth="1.5" strokeLinecap="round" />
        </g>,
      );
      break;
    case "meh":
      eyes = (
        <g>
          {openEyes(-3, 2)}
          {lids(39)}
        </g>
      );
      mouth = <path d="M42,62 L58,62" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />;
      cheeks = 0.25;
      break;
    case "flex":
      eyes = (
        <g>
          {openEyes(1, 0)}
          {lids(34)}
          {brows("angry")}
        </g>
      );
      mouth = <path d="M40,59 Q50,67 60,59" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />;
      behind.push(
        <g key="arm" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <polyline points="68,70 86,66 87,46" stroke={ink} strokeWidth="11" />
          <polyline points="68,70 86,66 87,46" stroke={skin} strokeWidth="7.5" />
          <circle cx="80" cy="61" r="6" fill={skin} stroke={ink} strokeWidth="1.8" />
          <rect x="80.5" y="33" width="13" height="13" rx="5" fill={skin} stroke={ink} strokeWidth="1.8" />
          <path d="M84,37 h6 M84,41 h6" stroke={ink} strokeWidth="1.2" />
        </g>,
      );
      hands = (
        <g fill={skin} stroke={ink} strokeWidth="1.6">
          <ellipse cx="34" cy="82" rx="6" ry="4" />
        </g>
      );
      break;
    case "lol":
      eyes = (
        <g fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M25,32 L37,37 L25,42" />
          <path d="M75,32 L63,37 L75,42" />
        </g>
      );
      mouth = teeth(55, 15);
      front.push(
        <g key="j" fill="#8fdcf7" stroke="#3b8fc0" strokeWidth="0.8">
          <path d="M16,36 c-4,3 -4,7 0,7 c4,0 4,-4 0,-7 Z" />
          <path d="M84,36 c-4,3 -4,7 0,7 c4,0 4,-4 0,-7 Z" />
          <circle cx="9" cy="30" r="1.8" />
          <circle cx="91" cy="30" r="1.8" />
        </g>,
      );
      cheeks = 1;
      break;
    case "golden":
      eyes = (
        <g>
          {openEyes(0, 0)}
        </g>
      );
      mouth = (
        <path d="M38,58 Q50,72 62,58 Q50,64 38,58 Z" fill="#7a3a12" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      );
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
      <ellipse cx="25" cy="57" rx="5" ry="3" fill="#f39aa4" opacity={cheeks} />
      <ellipse cx="75" cy="57" rx="5" ry="3" fill="#f39aa4" opacity={cheeks} />
      {/* little hands */}
      {hands}
      {eyes}
      {mouth}
      {front}
    </svg>
  );
}

export default memo(FrogArt);
