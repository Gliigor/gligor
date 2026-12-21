import { useState } from "react";
import type { GameModule } from "../contract";
import { raceReplay } from "../replay";
import type { Split } from "../race";

const seconds = (ms: number) => `${ms / 1000}s`;
const position = (gap: number) => gap ? `${seconds(Math.abs(gap))} ${gap > 0 ? "ahead" : "behind"}` : "Level";

export function RaceReplay({ mine, theirs, name, modules }: {
  mine: Split[];
  theirs: Split[];
  name: string;
  modules: Record<string, GameModule>;
}) {
  const { points, largest, lastPass } = raceReplay(mine, theirs);
  const [selection, setSelection] = useState<number | null>(null);
  if (!points.length) return null;
  const index = selection ?? (lastPass >= 0 ? lastPass : largest >= 0 ? largest : points.length - 1);
  const point = points[index];
  // Plot each clock relative to their midpoint so even a close finish is legible.
  const max = Math.max(1, ...points.map((p) => Math.abs(p.gap)));
  const x = (i: number) => 320 * (i + 0.5) / points.length;
  const y = (gap: number, side: "mine" | "theirs") => 53 + (side === "mine" ? -43 : 43) * gap / max;
  const title = (i: number) => modules[points[i].id]?.meta.title ?? points[i].id;
  const marker = (i: number, text: string) => i >= 0 && (
    <button type="button" onClick={() => setSelection(i)}
      className="rounded-lg bg-gx-bg/50 px-2 py-1.5 text-left text-xs text-gx-muted hover:bg-gx-water/10">
      {text} <b className="text-gx-text">· {i + 1}. {title(i)}</b>
    </button>
  );
  return (
    <section aria-label={`Race replay against ${name}`} className="mb-4 rounded-2xl border border-gx-line bg-gx-bg/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
        <h4 className="font-semibold text-gx-text">Race replay</h4>
        <div className="flex gap-3">
          <span className="text-gx-accent">● You</span>
          <span className="break-all text-gx-water">◆ {name}</span>
        </div>
      </div>
      <p className="mt-1 text-xs text-gx-muted">Cumulative gap · higher line leads</p>
      <div className="relative my-1">
        <svg viewBox="0 0 320 108" preserveAspectRatio="none" className="h-28 w-full" aria-hidden>
          {[10, 53, 96].map((h) => <path key={h} d={`M0 ${h}H320`} className="stroke-gx-line" strokeDasharray="3 4" />)}
          <path d={`M${x(index)} 0V108`} className="stroke-gx-muted" strokeDasharray="2 3" />
          {(["mine", "theirs"] as const).map((side) => (
            <g key={side} className={side === "mine" ? "text-gx-accent" : "text-gx-water"}>
              <polyline points={`0,53 ${points.map((p, i) => `${x(i)},${y(p.gap, side)}`).join(" ")}`}
                stroke="currentColor" strokeWidth={2} fill="none" strokeLinejoin="round" />
              {points.map((p, i) => (
                <g key={i} transform={`translate(${x(i)} ${y(p.gap, side)})`} fill="currentColor">
                  {side === "mine" ? <circle r={i === index ? 5 : 3} /> : <path d="M0 -4L4 0L0 4L-4 0Z" />}
                </g>
              ))}
            </g>
          ))}
        </svg>
        <div className="absolute inset-0 flex" role="group" aria-label="Explore rounds">
          {points.map((p, i) => (
            <button type="button" key={i} aria-pressed={index === i}
              aria-label={`Round ${i + 1}, ${title(i)}, ${position(p.gap)}`}
              onClick={() => setSelection(i)}
              className={`flex-1 rounded-md hover:bg-white/5 focus-visible:outline focus-visible:outline-gx-water ${index === i ? "bg-white/5" : ""}`} />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {marker(largest, "Biggest swing")}
        {marker(lastPass, "Last pass")}
      </div>
      <div aria-live="polite" className="mt-2 text-sm">
        <p className="flex flex-wrap justify-between gap-x-2">
          <b>{index + 1}. {title(index)}</b>
          <b className={point.gap >= 0 ? "text-gx-good" : "text-gx-bad"}>{position(point.gap)}</b>
        </p>
        <p className="mt-1 text-xs text-gx-muted">
          Split · <span className="text-gx-accent">{seconds(point.mySplit)}</span> vs <span className="text-gx-water">{seconds(point.theirSplit)}</span>
          {point.swing !== 0 && ` · ${seconds(Math.abs(point.swing))} ${point.swing > 0 ? "gained" : "lost"}`}
        </p>
      </div>
    </section>
  );
}
