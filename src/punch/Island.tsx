import { memo, useId } from "react";
import { RADIUS } from "./model";
import "./island.css";

const frame = {
  viewBox: "0 0 1000 740", preserveAspectRatio: "none", className: "pp-island",
  "aria-hidden": true, focusable: false,
} as const;

const sparkles = [
  [218, 87, 9], [287, 96, 4], [141, 224, 5], [62, 270, 9], [89, 279, 4],
  [22, 439, 6], [159, 564, 8], [208, 637, 5], [326, 683, 9], [359, 679, 4],
  [607, 715, 5], [744, 681, 7], [904, 500, 9], [926, 483, 4], [961, 307, 7],
  [837, 134, 10], [854, 149, 4], [680, 45, 6], [668, 37, 3], [401, 15, 7],
];

const Lagoon = memo(function Lagoon() {
  const id = useId();
  return <>
    <defs>
      <radialGradient id={id+"water"} cx=".44" cy=".34" r=".78">
        <stop stopColor="#67f7df"/><stop offset=".51" stopColor="#16c9d8"/>
        <stop offset=".83" stopColor="#0087bd"/><stop offset="1" stopColor="#195196"/>
      </radialGradient>
      <linearGradient id={id+"sun"} x2=".4" y2="1">
        <stop stopColor="#ebffc1" stopOpacity=".35"/><stop offset="1" stopColor="#fff" stopOpacity="0"/>
      </linearGradient>
      <pattern id={id+"light"} width="289" height="190" patternUnits="userSpaceOnUse">
        <path d="M-2 70Q39 76 72 57T176 63T292 70M73 57Q98 27 96-3M96 193Q89 156 42 134T-3 102M95 181Q159 147 195 150T289 102M230 75Q168 105 195 150"
          stroke="#ccfff5" strokeWidth="4" fill="none"/>
        <path d="M24 87Q58 85 80 70Q57 101 24 87M210 31Q230 56 282 50Q230 68 210 31M160 162L202 161L191 188Z" fill="#dffff6"/>
      </pattern>
      <g id={id+"pad"}>
        <ellipse cy="11" rx="86" ry="56" fill="#005e87" opacity=".52"/>
        <path d="M76-21C103 32 40 62-8 57C-85 55-122-19-43-47Q26-68 65-34L15-6Z" fill="#007967" stroke="#103952" strokeWidth="5"/>
        <path d="M76-21C85 26 29 45-10 44C-71 41-112-18-43-47Q26-68 65-34L15-6Z" fill="#4bd97a" stroke="#0c7d6e" strokeWidth="3"/>
        <path d="M-71-19Q-36-68 44-42Q-28-55-71-19" fill="#d6ff83"/>
        <path d="M-14-4L-35 19M-17-10L-52-18M0-3L20 18" fill="none" stroke="#20b678" strokeWidth="5"/>
        <ellipse cx="-48" cy="1" rx="8" ry="5" fill="#c5ffae"/>
      </g>
      <g id={id+"bloom"}>
        <g stroke="#52235f" strokeWidth="3.5" strokeLinejoin="round">
          <path fill="#ff689b" d="M0 26Q-48 23-62-34Q-33-39-17-23L0-63Q25-46 23-25Q37-41 63-33Q52 18 0 26Z"/>
          <path fill="#ffbcbc" d="M0 27Q-22 26-32-45Q-10-39 0-15Q10-45 34-50Q25 19 0 27Z"/>
          <path fill="#ff4380" d="M0 31Q-50 32-76-9Q-50-23-22-7Q0-4 27-9Q58-24 76-5Q57 30 0 31Z"/>
          <ellipse rx="26" ry="16" fill="#ffbc38"/>
          <path fill="#ff8caa" d="M0 41Q-33 27-51-6Q-30-11-12 3Q12 12 43-10Q41 27 0 41Z"/>
        </g>
        <path d="M-16-5Q-6-13 9-8" fill="none" stroke="#fff09d" strokeWidth="6"/>
        <path d="M-39 1Q-23 4-9 23Q-26 21-39 1" fill="#ffe9e5"/>
      </g>
      <g id={id+"bank"}>
        <path d="M0 0H254Q218 52 137 50Q181 75 175 130Q105 131 66 93Q76 157 0 211Z" fill="#055989" opacity=".53"/>
        <g stroke="#073859" strokeWidth="4" strokeLinejoin="round">
          <path fill="#109073" d="M29-12Q117-41 251 4Q184 34 115 31Q174 58 172 114Q87 113 40 50Q68 139-3 196L-17-17Z"/>
          <path fill="#20c886" d="M-10-8Q132-16 172 111Q145 112 112 84L119 65L95 74Q30 58-10-8"/>
          <path fill="#84df59" d="M-8-10Q91-32 173 25Q124 39 100 29L82 13L82 31Q14 26-8-10Z"/>
          <path fill="#69de67" d="M-8-11Q42 24 37 80L16 79L32 100Q30 124 1 140L-6 129Z"/>
        </g>
        <path d="M16 4Q107 20 166 106Q82 27 16 4M29 2L149 20Q84 3 29 2M3 30L12 111Q20 63 3 30" fill="#daff8f"/>
      </g>
    </defs>
    <path fill={`url(#${id}water)`} d="M0 0H1000V740H0Z"/>
    <path fill={`url(#${id}light)`} opacity=".095" d="M0 0H1000V740H0Z"/>
    <path fill={`url(#${id}sun)`} d="M65 0H220L468 740H413ZM234 0H311L488 740H478ZM550 0H683L643 740H573ZM790 0H945L681 740H676Z"/>
    <g fill="none" stroke="#c4ffff" strokeWidth="4" opacity=".52">
      <path d="M-28 171Q53 225 167 180M22 209Q57 222 98 215M743 56Q812 90 849 53M861 226Q933 264 1032 200M943 251L982 241M826 603Q900 652 1024 590M921 642L972 636M7 550Q47 592 137 574M68 599L103 599M277 710Q412 738 475 723"/>
      <ellipse cx="35" cy="351" rx="6" ry="4"/><ellipse cx="41" cy="367" rx="12" ry="8"/>
      <ellipse cx="965" cy="423" rx="9" ry="6"/><ellipse cx="950" cy="411" rx="4" ry="3"/>
    </g>
    <g className="pp-water-plants">
      <use href={"#"+id+"pad"} transform="translate(98 132) rotate(-19) scale(1.03)"/>
      <use href={"#"+id+"pad"} transform="translate(194 58) rotate(12) scale(.47)"/>
      <use href={"#"+id+"pad"} transform="translate(943 163) rotate(14) scale(-1.16 1.16)"/>
      <use href={"#"+id+"pad"} transform="translate(941 557) rotate(-18) scale(.74)"/>
      <use href={"#"+id+"pad"} transform="translate(815 658) rotate(18) scale(-.56 .56)"/>
      <use href={"#"+id+"pad"} transform="translate(27 532) rotate(24) scale(-.82 .82)"/>
      <use href={"#"+id+"bloom"} transform="translate(92 108) rotate(12) scale(.9)"/>
      <use href={"#"+id+"bloom"} transform="translate(951 539) rotate(-7) scale(.6)"/>
    </g>
    <use href={"#"+id+"bank"} transform="scale(.62)"/>
    <use href={"#"+id+"bank"} transform="translate(1000 0) scale(-1 1)"/>
    <use href={"#"+id+"bank"} transform="translate(0 740) scale(1.1 -1.1)"/>
    <use href={"#"+id+"bank"} transform="translate(1000 740) scale(-.73 -.73)"/>
    <use href={"#"+id+"bloom"} transform="translate(95 668) rotate(-23) scale(.8)"/>
    <use href={"#"+id+"bloom"} transform="translate(920 61) rotate(28) scale(.56)"/>
    {sparkles.map(([x,y,r], i) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${r})`}>
        <path className={r > 6 ? "pp-glint" : undefined} style={{ animationDelay: -i * .43 + "s" }} d="M0-1.4Q.05-.1 1 0Q.05.1 0 1.4Q-.05.1-1 0Q-.05-.1 0-1.4" fill="#fffed4"/>
      </g>
    ))}
  </>;
});

// Local units keep the entire surface, including the warning stripe, locked to the hit radius.
const Court = memo(function Court({ danger }: { danger: boolean }) {
  const id = useId();
  return <>
    <defs>
      <radialGradient id={id+"leaf"} cx=".4" cy=".35" r=".65">
        <stop stopColor="#9bef89"/><stop offset=".72" stopColor="#52db89"/><stop offset="1" stopColor="#20ba85"/>
      </radialGradient>
      <linearGradient id={id+"lip"} x2="0" y2="1">
        <stop stopColor="#daff81"/><stop offset=".58" stopColor="#96ec47"/><stop offset="1" stopColor="#69d532"/>
      </linearGradient>
    </defs>
    <ellipse cy="46" rx="454" ry="419" fill="#004b92" opacity=".41"/>
    <g stroke="#cffff4" fill="none" strokeLinecap="round">
      <ellipse cy="19" rx="436" ry="434" strokeWidth="7" strokeDasharray="121 35 100 65 60 226" opacity=".5"/>
      <path d="M-462 34Q-459 104-428 168M347 319Q394 265 405 241M443 121Q464 62 461 36M-307 364Q-354 330-364 308"
        opacity=".6" strokeWidth="5"/>
    </g>
    <path d="M-408 0V35A408 408 0 0 0 408 35V0Z" fill="#067c65" stroke="#102c50" strokeWidth="9"/>
    <path d="M-396 26A396 396 0 0 0 396 26" stroke="#39af54" strokeWidth="20" fill="none" strokeDasharray="120 20 32 12"/>
    <circle r="408" fill={`url(#${id}lip)`} stroke="#102c50" strokeWidth="8"/>
    <path d="M-401 0A401 401 0 0 1 401 0" stroke="#efffba" strokeWidth="6" fill="none"/>
    <circle r="383" stroke={danger ? "#fc5953" : "#149860"} strokeWidth="23" fill="none"/>
    <circle r="383" stroke={danger ? "#ffeb70" : "#faff9f"} strokeWidth="17" strokeDasharray="40.1" fill="none"/>
    <circle r="369" fill={`url(#${id}leaf)`} stroke="#159862" strokeWidth="6"/>
    {Array.from({ length: 12 }, (_, i) => <g key={i} transform={`rotate(${30*i})`}>
      <path d="M-7-110Q-32-258-92-356Q-26-287-7-110" fill="#139768" opacity=".17"/>
      <path d="M-5-110Q-28-267-92-356Q-9-268-5-110" fill="#dcffb4" opacity=".23"/>
      <path d="M-84-353Q-25-369 81-354L56-244Z" fill={i%2 ? "#effeab" : "#169473"} opacity=".065"/>
    </g>)}
    <g stroke="#efffd0" strokeWidth="5" fill="none" opacity=".59">
      <circle r="340"/>
      <circle r="115"/>
      <path d="M-339 0H-294M339 0H294M0-339V-294M0 339V294" strokeWidth="8"/>
      <path d="M-315-26L-292 0L-315 26M315-26L292 0L315 26M-26-315L0-292L26-315M-26 315L0 292L26 315"/>
    </g>
    <g fill="#efffc5" opacity=".43">
      <path d="M-115-36L-226-52L-205-26L-122-18M-119-8L-196-14L-177 5L-120 6M-116 17L-166 16L-146 35L-111 32M115-36L226-52L205-26L122-18M119-8L196-14L177 5L120 6M116 17L166 16L146 35L111 32"/>
      <path fillRule="evenodd" d="M0-99L28-40L98-31L48 16L60 83L0 51L-60 83L-48 16L-98-31L-28-40ZM-9-36L-25 6H-7L-17 36L28-7H6L25-36Z"/>
    </g>
  </>;
});

export function Water() {
  return <svg {...frame}><Lagoon/></svg>;
}

export const Island = memo(function Island({ radius }: { radius: number }) {
  const scale = radius / 408;
  return <svg {...frame}>
    <Lagoon/>
    <g transform={`translate(500 370) scale(${scale} ${scale * .76})`}>
      <Court danger={radius < RADIUS}/>
    </g>
  </svg>;
});
