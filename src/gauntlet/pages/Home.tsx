import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, Swords, Timer, SkipForward, Puzzle } from "lucide-react";
import { cleanCode, dailyCode, randomCode, storage } from "../race";
import { useGames } from "../useGames";
import { Frame } from "../ui/Frame";

export default function GauntletHome() {
  const navigate = useNavigate();
  const [name, setName] = useState(storage.name);
  const [code, setCode] = useState("");
  const games = useGames();
  const list = games.modules ? Object.values(games.modules).sort((a, b) => a.meta.title.localeCompare(b.meta.title)) : [];

  const go = (c: string) => {
    storage.setName(name.trim().slice(0, 16));
    navigate(`/gauntlet/race/${c}`);
  };

  return (
    <Frame>
      <section className="pt-8 pb-6 text-center">
        <p className="gx-eyebrow">A puzzle race through the forest</p>
        <h1 className="mt-2 text-5xl italic sm:text-6xl">The Gauntlet</h1>
        <p className="mx-auto mt-4 max-w-md text-gx-muted">
          A string of tiny puzzles, 30 to 60 seconds each. Send a friend the link: you both get the same puzzles in the same
          order, and the fastest total time wins.
        </p>
        <ul className="mt-5 flex flex-wrap justify-center gap-2 text-sm">
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <Timer size={14} className="text-gx-water" aria-hidden /> 5–10 minutes
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <Puzzle size={14} className="text-gx-water" aria-hidden /> {list.length || "…"} puzzle type{list.length === 1 ? "" : "s"}
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full border border-gx-line bg-gx-bg/50 px-3 py-1">
            <SkipForward size={14} className="text-gx-bad" aria-hidden /> Skip = +60s
          </li>
        </ul>
      </section>

      <section className="gx-card px-5 py-5">
        <label htmlFor="gx-home-name" className="gx-eyebrow">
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
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button className="gx-btn gx-btn-primary !py-3" onClick={() => go(randomCode())}>
            <Swords size={18} aria-hidden /> New race
          </button>
          <button className="gx-btn gx-btn-ghost !py-3" onClick={() => go(dailyCode())}>
            <CalendarDays size={18} aria-hidden /> Today's run
          </button>
        </div>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 4) go(code);
          }}
        >
          <label htmlFor="gx-join" className="sr-only">
            Race code
          </label>
          <input
            id="gx-join"
            className="gx-input !w-32 text-center font-gx-mono text-lg font-bold uppercase tracking-[0.3em]"
            value={code}
            placeholder="CODE"
            autoComplete="off"
            autoCapitalize="characters"
            onChange={(e) => setCode(cleanCode(e.target.value))}
          />
          <button type="submit" className="gx-btn gx-btn-ghost flex-1" disabled={code.length !== 4}>
            Join race
          </button>
        </form>
      </section>

      <section className="mt-6 px-1">
        <h2 className="text-xl">How a race works</h2>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-gx-muted">
          <li>Start a race and send the link (or the 4-letter code) to a friend.</li>
          <li>Play now together, or whenever you like: the puzzles are the same for everyone with that code.</li>
          <li>Each puzzle you skip or miss adds a minute. Lowest total time wins.</li>
          <li>When you finish, send your result link: your friend sees your time and splits after their run.</li>
        </ol>
      </section>

      <section className="mt-6 px-1">
        <h2 className="text-xl">Practice a single puzzle</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {list.map((m) => (
            <li key={m.meta.id}>
              <Link
                to={`/gauntlet/play/${m.meta.id}`}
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
            More puzzles are on their way: Minesweeper, Angle, Pairs, Mini Sudoku…
          </li>
        </ul>
      </section>
    </Frame>
  );
}
