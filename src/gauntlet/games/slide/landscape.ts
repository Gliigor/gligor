import { createRng } from "../../kit";

export function landscape(seed: string) {
  const rng = createRng(`slide:lake:${seed}`);
  const moon = rng.range(44, 230);
  const peaks = Array.from({ length: 8 }, (_, i) => `${i * 45},${rng.range(50, 108)}`).join(" ");
  const trees = Array.from({ length: 48 }, (_, i) => {
    const x = i * 6.5 - 3, y = 150 + 9 * Math.sin(i / 7), h = rng.range(12, 32);
    return `<path d="M${x} ${y - h}l-6 ${h}h12Z"/>`;
  }).join("");
  const ripples = Array.from({ length: 35 }, () =>
    `<path d="M${rng.int(300)} ${rng.range(159, 297)}h${rng.range(7, 42)}"/>`,
  ).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
    <defs><linearGradient id="sky" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#9bbbbf"/><stop offset="1" stop-color="#edd7a6"/></linearGradient>
    <linearGradient id="lake" x2="0" y2="1"><stop stop-color="#91b7ad"/><stop offset="1" stop-color="#426c75"/></linearGradient></defs>
    <rect width="300" height="160" fill="url(#sky)"/><circle cx="${moon}" cy="40" r="18" fill="#fff1c9"/>
    <polygon points="0,160 ${peaks} 315,160" fill="#718f99"/>
    <path d="M0 119Q60 70 109 103T215 108T300 95V161H0Z" fill="#547b7d"/>
    <rect y="148" width="300" height="152" fill="url(#lake)"/>
    <g fill="#345b58">${trees}</g><path d="M0 149Q65 169 129 150T230 146T300 156" fill="none" stroke="#355b59" stroke-width="5"/>
    <g stroke="#d5e1cc" opacity=".55" stroke-linecap="round">${ripples}</g>
    <path d="M0 227Q55 232 88 253T170 281Q102 275 86 282T0 292Z" fill="#416762"/>
    <path d="M0 253Q52 257 76 277T137 300H0Z" fill="#294d49"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
