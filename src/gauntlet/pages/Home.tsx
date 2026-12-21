import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Archive, Check, Play, Puzzle, SkipForward, Timer } from "lucide-react";
import { BASE_PATH, GAME_NAME } from "../brand";
import { buildPlan } from "../plan";
import { ARCHIVE_DAYS, codeOf, dailyIndex, dayLabel, formatTime, splitEmoji, storage } from "../race";
import { useGames } from "../useGames";
import { Frame } from "../ui/Frame";

export default function GauntletHome() {
  const navigate = useNavigate();
  const [name, setName] = useState(storage.name);
  const games = useGames();
  const list = games.modules ? Object.values(games.modules).sort((a, b) => a.meta.title.localeCompare(b.meta.title)) : [];
  const today = dailyIndex();
  const code = codeOf(today);
  const plan = useMemo(
    () => (games.modules ? buildPlan(code, Object.values(games.modules).map((m) => m.meta)) : []),
    [games.modules, code],
  );
  const best = storage.best(code);
  const result = plan.length ? storage.result(code, plan) : null;
  const inProgress = plan.length ? storage.run(code, plan) : null;
  const minutes = games.modules
    ? Math.round(plan.reduce((a, id) => a + (games.modules![id]?.meta.targetSeconds ?? 45), 0) / 60)
    : null;

  const open = (i: number) => {
    storage.setName(name.trim().slice(0, 16));
    navigate(`${BASE_PATH}/race/${codeOf(i)}`);
  };

  const archive = Array.from({ length: Math.min(ARCHIVE_DAYS, today) }, (_, k) => today - 1 - k);

  return (
    <Frame>
      <section className="pt-8 pb-6 text-center">
        <p className="gx-eyebrow">Today's puzzles · {dayLabel(today)}</p>
        <h1 className="mt-2 text-5xl italic sm:text-6xl">
          {GAME_NAME} <span className="text-gx-accent">#{today + 1}</span>
        </h1>
        <p className="mx-auto mt-4 max-w-md text-gx-muted">
          Every game once, back to back, the same for everyone today. The lower your total time, the better.
        </p>
        <ul className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <Puzzle size={14} className="text-gx-water" aria-hidden /> {plan.length || "…"} games
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <Timer size={14} className="text-gx-water" aria-hidden /> about {minutes ?? "…"} min
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <SkipForward size={14} className="text-gx-bad" aria-hidden /> Skip = +90s
          </li>
        </ul>
      </section>

      <section className="gx-card px-5 py-6 text-center">
        <p className="text-2xl tracking-[0.25em]" aria-label="Today's games in order">
          {plan.map((id) => games.modules?.[id]?.meta.icon ?? "•").join("") || "…"}
        </p>
        {result ? (
          <div className="mt-3">
            <p className="text-sm text-gx-good">
              <Check size={14} className="mr-1 inline" aria-hidden /> Done for today
            </p>
            <p className="mt-1 font-gx-mono text-4xl font-bold tabular-nums">{formatTime(best?.ms ?? 0)}</p>
            <p className="mt-1 text-xl tracking-[0.2em]">{result.splits.map(splitEmoji).join("")}</p>
          </div>
        ) : best ? (
          <p className="mt-3 text-sm text-gx-good">Best today: {formatTime(best.ms)}</p>
        ) : null}

        <label htmlFor="gx-home-name" className="gx-eyebrow mt-5 block text-left">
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
        <button className="gx-btn gx-btn-primary mt-4 w-full !py-3 text-base" onClick={() => open(today)}>
          <Play size={18} aria-hidden />
          {result ? "See today's results" : inProgress ? "Continue today's run" : `Play #${today + 1}`}
        </button>
        <p className="mt-2 text-xs text-gx-muted">A new set of puzzles every day at midnight.</p>
      </section>

      <Link to={`${BASE_PATH}/duel`} onClick={() => storage.setName(name.trim().slice(0, 16))}
        className="gx-card mt-4 flex items-center gap-3 border-gx-water/50 px-4 py-4 hover:bg-gx-water/10">
        <span aria-hidden className="text-3xl">⚔️</span>
        <span className="flex-1">
          <span className="block text-lg font-bold text-gx-accent">Best of three</span>
          <span className="text-sm text-gx-muted">Pick a puzzle each. A mystery third breaks a tie.</span>
        </span>
        <span className="text-xl text-gx-water" aria-hidden>→</span>
      </Link>

      <section className="mt-6 px-1">
        <h2 className="text-xl">How it works</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-gx-muted">
          <li>Each game starts with a 3, 2, 1. The clock runs while you play and stops between games.</li>
          <li>
            After each game you see your time for it and what it did to your total: green time off for a clean or quick
            solve, red time added for hints, slow solves and misses.
          </li>
          <li>Stuck? Skipping unlocks after 45 seconds and adds 90 seconds.</li>
          <li>Send a friend your result: they get the same puzzles and see your time when they finish.</li>
        </ol>
      </section>

      {archive.length > 0 && (
        <section className="mt-6 px-1">
          <h2 className="flex items-center gap-2 text-xl">
            <Archive size={18} className="text-gx-water" aria-hidden /> Archive
          </h2>
          <ul className="mt-3 grid gap-1.5">
            {archive.map((i) => {
              const b = storage.best(codeOf(i));
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => open(i)}
                    className="gx-card flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:border-gx-water/60"
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="w-10 font-gx-mono text-sm text-gx-accent">#{i + 1}</span>
                      <span className="text-sm">{dayLabel(i, { weekday: "short", day: "numeric", month: "short" })}</span>
                    </span>
                    <span className={`font-gx-mono text-sm tabular-nums ${b ? "text-gx-good" : "text-gx-muted"}`}>
                      {b ? `✓ ${formatTime(b.ms)}` : "Play"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-6 px-1">
        <h2 className="text-xl">Practice a single game</h2>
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
        </ul>
      </section>
    </Frame>
  );
}
