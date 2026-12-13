import { KeyboardEvent, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Play, Puzzle, SkipForward, Timer } from "lucide-react";
import { BASE_PATH, GAME_NAME } from "../brand";
import { buildPlan } from "../plan";
import { RUN_COUNT, cleanCode, codeOf, dailyIndex, formatTime, indexOf, storage } from "../race";
import { useGames } from "../useGames";
import { Frame } from "../ui/Frame";

const STRIP = 7;

/** "AAAB", "aaab", "#2" or "2" → run index; null if it isn't one. */
function parseJump(raw: string): number | null {
  const t = raw.trim();
  const num = t.replace(/^#/, "");
  if (/^\d{1,6}$/.test(num)) {
    const n = Number(num);
    return n >= 1 && n <= RUN_COUNT ? n - 1 : null;
  }
  const code = cleanCode(t);
  return code.length === 4 && /^[a-z]{4}$/i.test(t) ? indexOf(code) : null;
}

export default function GauntletHome() {
  const navigate = useNavigate();
  const [name, setName] = useState(storage.name);
  const [index, setIndex] = useState(() => storage.currentIndex());
  const [jump, setJump] = useState("");
  const games = useGames();
  const list = games.modules ? Object.values(games.modules).sort((a, b) => a.meta.title.localeCompare(b.meta.title)) : [];
  const today = dailyIndex();
  const code = codeOf(index);
  const best = storage.best(code);
  const plan = useMemo(
    () => (games.modules ? buildPlan(code, Object.values(games.modules).map((m) => m.meta)) : []),
    [games.modules, code],
  );
  const minutes = games.modules
    ? Math.round(plan.reduce((a, id) => a + (games.modules![id]?.meta.targetSeconds ?? 45), 0) / 60)
    : null;

  const select = (i: number) => setIndex(Math.min(RUN_COUNT - 1, Math.max(0, i)));
  const open = (i: number) => {
    storage.setName(name.trim().slice(0, 16));
    navigate(`${BASE_PATH}/race/${codeOf(i)}`);
  };
  const onCardKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    if (e.key === "ArrowLeft") select(index - 1);
    else if (e.key === "ArrowRight") select(index + 1);
    else return;
    e.preventDefault();
  };
  const jumpTo = parseJump(jump);
  const stripStart = Math.min(Math.max(0, index - Math.floor(STRIP / 2)), RUN_COUNT - STRIP);

  return (
    <Frame>
      <section className="pt-8 pb-6 text-center">
        <p className="gx-eyebrow">A puzzle race through the forest</p>
        <h1 className="mt-2 text-5xl italic sm:text-6xl">{GAME_NAME}</h1>
        <p className="mx-auto mt-4 max-w-md text-gx-muted">
          Numbered runs of tiny puzzles, 30 to 60 seconds each. Work through them one by one, or send a friend the link: same
          run, same puzzles, fastest total wins.
        </p>
        <ul className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <Timer size={14} className="text-gx-water" aria-hidden /> 5–10 minutes
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <Puzzle size={14} className="text-gx-water" aria-hidden /> {list.length || "…"} puzzle type{list.length === 1 ? "" : "s"}
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <SkipForward size={14} className="text-gx-bad" aria-hidden /> Skip = +90s
          </li>
        </ul>
      </section>

      <section className="gx-card px-4 py-5 sm:px-5" aria-label="Choose a run" onKeyDown={onCardKey}>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className="gx-btn gx-btn-ghost !h-12 !w-12 !p-0"
            onClick={() => select(index - 1)}
            disabled={index === 0}
            aria-label="Previous run"
          >
            <ChevronLeft size={22} aria-hidden />
          </button>
          <div className="min-w-0 text-center" aria-live="polite">
            <p className="gx-eyebrow">
              Run #{(index + 1).toLocaleString("en")}
              {index === today && <span className="ml-2 text-gx-accent">· today</span>}
            </p>
            <p className="mt-1 font-gx-mono text-5xl font-bold tracking-[0.3em] text-gx-accent">{code}</p>
            <p className={`mt-1 text-sm ${best ? "text-gx-good" : "text-gx-muted"}`}>
              {best ? (
                <>
                  <Check size={14} className="mr-1 inline" aria-hidden />
                  Completed · best {formatTime(best.ms)}
                </>
              ) : (
                "Not played yet"
              )}
            </p>
          </div>
          <button
            type="button"
            className="gx-btn gx-btn-ghost !h-12 !w-12 !p-0"
            onClick={() => select(index + 1)}
            disabled={index === RUN_COUNT - 1}
            aria-label="Next run"
          >
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>

        <p className="mt-3 text-center text-2xl tracking-[0.25em]" aria-label="Puzzles in this run">
          {plan.map((id) => games.modules?.[id]?.meta.icon ?? "•").join("") || "…"}
        </p>
        {minutes !== null && (
          <p className="text-center text-xs text-gx-muted">
            {plan.length} puzzles · about {minutes} min
          </p>
        )}

        <ol className="mt-4 grid grid-cols-7 gap-1" aria-label="Nearby runs">
          {Array.from({ length: STRIP }, (_, k) => {
            const i = stripStart + k;
            const done = !!storage.best(codeOf(i));
            const on = i === index;
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => select(i)}
                  aria-current={on ? "true" : undefined}
                  aria-label={`Run ${i + 1}, ${codeOf(i)}${done ? ", completed" : ""}`}
                  className={[
                    "flex w-full flex-col items-center rounded-lg border px-0.5 py-1.5 font-gx-mono text-[10px] leading-tight transition sm:text-xs",
                    on ? "border-gx-accent bg-gx-accent/15 text-gx-text" : "border-gx-line bg-gx-bg/40 text-gx-muted hover:border-gx-water/60",
                  ].join(" ")}
                >
                  <span className="font-bold">{codeOf(i)}</span>
                  <span className={done ? "text-gx-good" : i === today ? "text-gx-accent" : "opacity-50"} aria-hidden>
                    {done ? "✓" : i === today ? "★" : "·"}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <label htmlFor="gx-home-name" className="gx-eyebrow mt-5 block">
          Your name
        </label>
        <input
          id="gx-home-name"
          className="gx-input mt-2"
          value={name}
          maxLength={16}
          placeholder="e.g. Gligor"
          autoComplete="nickname"
          onChange={(e) => setName(e.target.value)}
        />

        <button className="gx-btn gx-btn-primary mt-4 w-full !py-3 text-base" onClick={() => open(index)}>
          <Play size={18} aria-hidden /> {best ? "Play" : "Start"} run #{(index + 1).toLocaleString("en")}
        </button>
        <p className="mt-2 text-center text-xs text-gx-muted">Racing a friend? Open the run and send them the link or the code.</p>

        <div className="mt-4 grid gap-2 sm:grid-cols-[auto_1fr]">
          <button className="gx-btn gx-btn-ghost" onClick={() => select(today)}>
            <CalendarDays size={16} aria-hidden /> Today's run · #{today + 1}
          </button>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (jumpTo !== null) {
                select(jumpTo);
                setJump("");
              }
            }}
          >
            <label htmlFor="gx-jump" className="sr-only">
              Run code or number
            </label>
            <input
              id="gx-jump"
              className="gx-input !py-2 text-center font-gx-mono uppercase"
              value={jump}
              placeholder="Code or #"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={7}
              onChange={(e) => setJump(e.target.value)}
            />
            <button type="submit" className="gx-btn gx-btn-ghost" disabled={jumpTo === null}>
              Go
            </button>
          </form>
        </div>
      </section>

      <section className="mt-6 px-1">
        <h2 className="text-xl">How it works</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-gx-muted">
          <li>Every 4-letter code is one run: AAAA is run #1, AAAB run #2, and so on up to ZZZZ.</li>
          <li>The same code gives everyone the same puzzles in the same order, so you can race a friend now or later.</li>
          <li>
            Clean solves take seconds off your clock; hints, slow solves and misses add some. Skipping unlocks after 45s and
            adds 90s. Lowest total time wins; your best per run is remembered here.
          </li>
          <li>Today's run moves one step along the sequence every day.</li>
        </ol>
      </section>

      <section className="mt-6 px-1">
        <h2 className="text-xl">Practice a single puzzle</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {list.map((m) => (
            <li key={m.meta.id}>
              <Link
                to={`${BASE_PATH}/play/${m.meta.id}`}
                className="gx-card flex items-center gap-3 px-4 py-3 transition hover:border-gx-water/60"
              >
                <span className="text-2xl" aria-hidden>
                  {m.meta.icon}
                </span>
                <span>
                  <span className="block font-semibold">{m.meta.title}</span>
                  <span className="block text-xs text-gx-muted">~{m.meta.targetSeconds}s</span>
                </span>
              </Link>
            </li>
          ))}
          <li className="rounded-[var(--gx-radius)] border border-dashed border-gx-line px-4 py-3 text-sm text-gx-muted">
            More puzzles are on their way…
          </li>
        </ul>
      </section>
    </Frame>
  );
}
