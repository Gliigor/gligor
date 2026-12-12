import type { Split } from "../race";

const OUTCOME_BG = { solved: "bg-gx-good", failed: "bg-gx-bad", skipped: "bg-gx-muted/50" } as const;

/** One segment per round; optional markers for live opponents. */
export function Progress({
  total,
  splits,
  icons,
  rivals = [],
}: {
  total: number;
  splits: Split[];
  icons?: string[];
  rivals?: { name: string; round: number }[];
}) {
  const current = splits.length;
  return (
    <div className="w-full" aria-label={`Puzzle ${Math.min(current + 1, total)} of ${total}`}>
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => {
          const s = splits[i];
          const here = rivals.filter((r) => Math.min(r.round, total - 1) === i);
          return (
            <div key={i} className="relative flex-1">
              <div
                className={[
                  "gx-seg h-2 rounded-full",
                  s ? OUTCOME_BG[s.outcome] : i === current ? "gx-seg-current bg-gx-water" : "bg-gx-line/70",
                ].join(" ")}
                title={icons?.[i]}
              />
              {here.length > 0 && (
                <span
                  className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gx-accent px-1.5 text-[10px] font-bold leading-4 text-gx-bg"
                  title={here.map((r) => r.name).join(", ")}
                >
                  {here[0].name.slice(0, 1).toUpperCase()}
                  {here.length > 1 ? `+${here.length - 1}` : ""}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
