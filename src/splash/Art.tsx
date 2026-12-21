import { paint } from "./palette";
import "./art.css";

type ArtProps = { className?: string };
const ink = "#0e343a";
const icon = { width: "100%", height: "100%", "aria-hidden": true, focusable: false } as const;

const smiles = [
  "M41 57Q60 63 79 57Q76 72 60 72Q45 72 41 57Z",
  "M39 57Q56 69 80 55",
  "M45 57Q60 64 75 57Q59 76 45 57Z",
  "M40 57Q52 65 60 57Q69 65 80 57",
  "M43 57Q56 66 77 56",
  "M38 55Q54 67 82 56",
  "M42 57Q60 62 78 57Q61 80 42 57Z",
  "M39 55Q62 70 81 55",
];

function Hat({ i }: { i: number }) {
  switch (i) {
    case 0:
      return <g>
        <path fill="#ffd33e" d="M43 21 39 6 53 12 60 2 68 12 81 6 77 21Q61 17 43 21Z" />
        <path fill="#ff7260" stroke="none" d="m60 8 4 5-4 4-4-4z" />
      </g>;
    case 1:
      return <g transform="translate(91 16)" strokeWidth="2.5">
        {[0, 72, 144, 216, 288].map(a => <ellipse key={a} cy="-8" rx="5" ry="6.5" transform={`rotate(${a})`} fill="#fff6d5" />)}
        <circle r="6" fill="#ffbc26" />
      </g>;
    case 2:
      return <g>
        <path d="M24 19Q28 1 50 4Q72 3 82 16Q46 14 24 19Z" fill="#14978b" />
        <path d="M52 5Q44 7 41 15" fill="none" stroke="#64d5b6" />
        <path d="M10 24Q24 10 72 16Q38 24 10 24Z" fill="#ffe173" />
      </g>;
    case 3:
      return <g fill="#ff89b9" transform="translate(38 15) rotate(-14)">
        <path d="M0 0Q-21-24-15 8Q-12 14 0 4Q20 21 16-8Q14-14 0 0Z" />
        <circle r="5" fill="#ffdc60" />
      </g>;
    case 4:
      return <g fill="#6dd95b">
        <path d="M60 19Q57 0 39 4Q41 19 60 19ZM60 19Q62 2 82 3Q77 19 60 19Z" />
        <path d="M59 20 48 10M62 18 72 10" stroke="#238452" strokeWidth="2.5" />
      </g>;
    case 5:
      return <g strokeWidth="4.5">
        <path d="M49 34Q60 27 71 34" fill="none" />
        {[35, 85].map(x => <circle key={x} cx={x} cy="34" r="18" fill="#9de8ff" fillOpacity=".18" stroke="#39355a" />)}
      </g>;
    case 6:
      return <path d="M87 2 93 10 103 10 97 18 100 28 89 24 81 30 81 20 72 14 83 11Z" fill="#ffda42" />;
    default:
      return <g>
        <path d="M32 18 56 2 87 14 76 21 42 21Z" fill="#f7ffff" />
        <path d="M56 2 64 17" stroke="#7395a9" strokeWidth="2.5" />
        <path d="M29 14 88 12 81 21 39 23Z" fill="#acdcff" />
      </g>;
  }
}

export function Frog({ seat, className, reaction }: ArtProps & { seat: number; reaction?: "dizzy" | "starry" }) {
  const i = seat % paint.length;
  const [body, light, shadow] = paint[i];
  return (
    <svg {...icon} className={className} viewBox="0 0 120 100" stroke={ink} strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round" fill={body}>
      <path d="M41 63Q14 53 11 73Q10 84 23 85L12 91Q11 97 25 96L49 90H72L99 96Q111 98 108 92L98 84Q116 80 107 65Q100 55 79 62Z" />
      <ellipse cx="60" cy="73" rx="33" ry="22" fill={shadow} />
      <ellipse cx="60" cy="80" rx="23" ry="13" fill="#fff2bd" stroke="none" />
      <path d="M25 60Q23 79 35 87Q27 99 48 96Q51 92 43 86L42 66M95 60Q96 79 85 87Q93 99 72 96Q68 92 77 86L78 66" />
      <path d="M16 39C11 10 38 1 53 19Q60 17 67 19C84 1 109 12 104 39C134 87-14 87 16 39Z" />
      <path d="M18 40Q17 8 43 17L51 26Q60 21 69 26Q85 6 99 24L101 39Q116 61 71 63H47Q6 61 18 40Z" fill={light} stroke="none" />
      <g className={reaction ? undefined : "splash-eyes"} style={{ animationDelay: `${-i * .67}s` }}>
        {[35, 85].map(x => (
          <g key={x}>
            <ellipse cx={x} cy="34" rx="16" ry="17" fill="#fffceb" />
            {reaction === "dizzy" ? (
              <path d={`M${x} 34c3-6 8 1 3 4-9 5-14-10-4-13 12-5 19 14 6 20`} fill="none" strokeWidth="3.4" />
            ) : reaction === "starry" ? (
              <path d={`M${x} 21l4 8 9 2-7 6 2 9-8-5-8 5 2-9-7-6 9-2Z`} fill="#ffcb36" strokeWidth="2.5"/>
            ) : <>
              <ellipse cx={x + (x === 35 ? 3 : -3)} cy="35" rx="8.5" ry="11" fill="#0c2832" stroke="none" />
              <circle cx={x} cy="31" r="3.6" fill="white" stroke="none" />
            </>}
          </g>
        ))}
      </g>
      <path d="M20 55q6-2 12 0M88 55q6-2 12 0" stroke="#fb7980" strokeWidth="6.5" />
      <path d="M56 48v1M64 48v1" strokeWidth="2.8" />
      {reaction === "dizzy" ? (
        <path d="M41 64q5-9 10-3t10 0 10 0 9 0" fill="none" />
      ) : <path d={smiles[i]} strokeWidth="3.3" fill={i === 0 || i === 2 || i === 6 ? "#7d2d39" : "none"} />}
      {i === 0 && reaction !== "dizzy" && <path d="M49 68Q59 62 71 68Q62 74 49 68Z" fill="#ff8694" stroke="none" />}
      <Hat i={i} />
    </svg>
  );
}

const pad = "M95 62 156 26C203 72 149 117 88 117C-24 117-17 6 88 6Q124 6 148 19Z";
const angles = [-6, 6, -2, 7, -6, 4, 8, -4, 3];

export function Lily({ index, className }: ArtProps & { index: number }) {
  return (
    <svg {...icon} className={className} viewBox="0 0 180 127" strokeLinecap="round" strokeLinejoin="round">
      <g transform={`rotate(${angles[index % angles.length]} 90 63)`}>
        <path d={pad} transform="translate(0 7)" fill="#27794b" stroke="#073c39" strokeWidth="5" />
        <path d={pad} fill={["#b1e961", "#96e75a", "#a7ea57"][index % 3]} stroke="#103f36" strokeWidth="4" />
        <path d="M8 67C38 113 136 109 168 67Q158 113 97 115Q29 117 8 67Z" fill="#56b948" />
        <path d="M94 62 117 18M94 62 54 16M94 62 20 50M94 62 44 94M94 62 106 100M94 62 151 80" stroke="#5ebe44" strokeWidth="3.5" opacity=".73" />
        <path d="M22 42Q45 10 99 14" stroke="#e1ff9e" strokeWidth="7" fill="none" />
        <ellipse cx="34" cy="75" rx="7.5" ry="5.5" fill="#69c950" />
        <ellipse cx="34" cy="72" rx="7" ry="5" fill="#dfffb0" />
        <ellipse cx="45" cy="81" rx="3.6" ry="2.7" fill="#f0ffd6" />
      </g>
    </svg>
  );
}

export function Fly({ className }: ArtProps) {
  return (
    <svg {...icon} className={className} viewBox="0 0 40 34" stroke={ink} strokeWidth="3.4" strokeLinecap="round">
      <path d="M18 18C-4 16 0-2 10 3Q17 5 18 18M22 18Q23 2 33 3C44 5 38 17 22 18" fill="#edffff" />
      <ellipse cx="20" cy="22" rx="11" ry="10" fill="#ffbc29" />
      <ellipse cx="20" cy="19" rx="8" ry="4" fill="#ffe97a" stroke="none" />
      <path d="M16 22v2M24 22v2" />
    </svg>
  );
}

export function Dragonfly({ className }: ArtProps) {
  return (
    <svg {...icon} className={className} viewBox="0 0 72 58" stroke={ink} strokeWidth="3.2" strokeLinejoin="round">
      <path d="M30 21Q29 51 36 56Q43 51 42 21Z" fill="#ffb824" />
      <path d="M30 34H42M31 43H41" />
      <g fill="#8ff8ff">
        <path d="M34 22C19-15-9 4 8 18Q13 23 34 22M38 22C53-15 81 4 64 18Q59 23 38 22" />
        <path d="M33 22C-9 19 8 54 24 35L33 22M39 22C81 19 64 54 48 35L39 22" fill="#92caff" />
        <path d="M11 8Q19 6 24 14M61 8Q53 6 48 14" fill="none" stroke="#fff" strokeLinecap="round" />
      </g>
      <circle cx="36" cy="18" r="12" fill="#ffe55e" />
      <path d="M32 15V19M40 15V19" strokeLinecap="round" />
    </svg>
  );
}

function Bank() {
  return (
    <svg viewBox="0 0 200 143" className="splash-bank">
      <path d="M0 143Q36 51 200 0H0Z" fill="#093c36" />
      {["#246d50", "#21844f", "#145e4e", "#55a84a", "#247260", "#3a9854", "#75b84c", "#3b9051"].map((color, i) => (
        <g key={color} transform={`translate(${i * 22 - 5} ${110 - i * 16}) rotate(${[54, 9, 90, 30, 75, 25, 89, 42][i]})`}>
          <path d="M0 10Q-34-23 0-65Q33-20 0 10Z" fill={color} stroke="#0b4b3b" strokeWidth="3" />
          <path d="M0 9V-47" stroke="#b1f884" opacity=".4" strokeWidth="3" />
        </g>
      ))}
      <g transform="translate(61 56)">
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d="M0 3Q-16-6 0-30Q16-6 0 3" fill={i % 2 ? "#ffd4dd" : "#ff8ba4"} stroke="#b65f81" strokeWidth="1.5" transform={`rotate(${45 * i})`} />
        ))}
        <circle r="10" fill="#ffbd39" />
        <circle r="5" fill="#ffe58b" />
      </g>
    </svg>
  );
}

export function Shore() {
  return (
    <div className="splash-shore" aria-hidden="true">
      <svg viewBox="0 0 620 444" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#8ae8e5" opacity=".26" strokeWidth="2" strokeLinecap="round">
          <path d="M122 52q10-4 20 0t20 0M388 78q10-4 20 0t20 0M60 178q10-4 20 0t20 0M242 262q10-4 20 0t20 0M450 374q10-4 20 0t20 0M498 190q10-4 20 0t20 0M102 327q10-4 20 0t20 0" />
          {Array.from({ length: 35 }, (_, i) => <circle key={i} cx={i * 89 % 611} cy={i * 43 % 437} r={1 + i % 4} />)}
        </g>
        <path fill="#fff297" opacity=".81" d="m92 146 2 7 6 2-6 1-2 8-2-8-6-1 6-2Zm132-89 2 6 5 2-5 1-2 7-2-7-5-1 5-2Zm126 289 2 5 4 2-4 1-2 6-2-6-4-1 4-2Zm171-66 2 7 6 2-6 1-2 8-2-8-6-1 6-2Z" />
      </svg>
      <Bank /><Bank /><Bank /><Bank />
    </div>
  );
}
