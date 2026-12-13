import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Eye, Lightbulb, RotateCcw } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce } from "../../kit";
import { AGAIN_COST, FIRST_COST, REVEAL_COST, judge, makePuzzle, scoreOf } from "./logic";
import "./scramble.css";

const STEP_MS = 650;
const HOLD_MS = 1300;

export default function FireflyLetters({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const puzzle = useMemo(() => makePuzzle(seed), [seed]);
  const n = puzzle.order.length;
  const [lit, setLit] = useState(0); // how many letters have lit up in this showing
  const [showing, setShowing] = useState(true);
  const [plays, setPlays] = useState(0); // showings, to restart the sequence
  const [again, setAgain] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [first, setFirst] = useState(false);
  const [guess, setGuess] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [shake, setShake] = useState(0);
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const complete = useCompleteOnce(onComplete);

  // Light the letters one by one, hold, then let them fade.
  useEffect(() => {
    setShowing(true);
    setLit(0);
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let k = 1; k <= n; k++) timers.push(setTimeout(() => setLit(k), k * STEP_MS));
    timers.push(setTimeout(() => setShowing(false), n * STEP_MS + HOLD_MS));
    return () => timers.forEach(clearTimeout);
  }, [plays, n]);

  const ready = !showing || revealed;
  useEffect(() => {
    if (ready && !done) input.current?.focus({ preventScroll: true });
  }, [ready, done]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ready || done) return;
    const v = judge(puzzle, guess);
    if (v === "ok") {
      setDone(true);
      onProgress?.(1);
      setNote({ text: again || revealed || first ? "Got it!" : "Clean catch! 🌟" });
      complete({ success: true, detail: `The letters made ${puzzle.word.toUpperCase()}`, adjustSeconds: scoreOf(again, revealed, first) }, reducedMotion ? 200 : 800);
      return;
    }
    setShake((s) => s + 1);
    setNote({ text: v === "letters" ? `Use exactly these ${n} letters` : "Not a word we know — try another", bad: true });
  };

  const showAgain = () => {
    if (done || revealed) return;
    setAgain((a) => a + 1);
    setPlays((p) => p + 1);
  };
  const lettersVisible = revealed || showing;

  return (
    <div className="gx-scramble flex flex-col items-center gap-3" data-motion={reducedMotion ? "reduce" : "ok"}>
      <div className="gx-scramble-board" aria-label={lettersVisible ? `Letters: ${puzzle.order.slice(0, revealed ? n : lit).join(" ")}` : "The letters have gone dark"}>
        {puzzle.order.map((ch, i) => {
          const on = revealed || (showing && i < lit);
          return (
            <span
              key={`${plays}-${i}`}
              className="gx-scramble-fly"
              data-on={on}
              style={{ left: `${puzzle.spots[i].x}%`, top: `${puzzle.spots[i].y}%` }}
              aria-hidden
            >
              {ch}
            </span>
          );
        })}
        {!lettersVisible && <span className="gx-scramble-dark">{n} letters · type your word</span>}
      </div>

      <form onSubmit={submit} className="flex w-full max-w-xs gap-2">
        <input
          ref={input}
          key={shake}
          value={guess}
          onChange={(e) => setGuess(e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 8).toUpperCase())}
          disabled={!ready || done}
          placeholder={!ready ? "Watch the fireflies…" : first ? `${puzzle.word[0].toUpperCase()}…` : `${n}-letter word`}
          className={`gx-scramble-input min-w-0 flex-1 ${shake ? "gx-scramble-shake" : ""}`}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Your word"
        />
        <button type="submit" className="gx-btn gx-btn-primary !px-4" disabled={!ready || done || guess.length !== n}>
          Go
        </button>
      </form>

      <p className={`h-5 text-sm font-semibold ${note?.bad ? "text-gx-bad" : "text-gx-accent"}`} role="status" aria-live="polite">
        {note?.text}
      </p>

      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs" onClick={showAgain} disabled={done || revealed || showing}>
          <RotateCcw size={14} aria-hidden /> Show again <span className="text-gx-bad">+{AGAIN_COST}s</span>
        </button>
        <button
          type="button"
          className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs"
          onClick={() => setRevealed(true)}
          disabled={done || revealed}
        >
          <Eye size={14} aria-hidden /> Keep letters lit <span className="text-gx-bad">+{REVEAL_COST}s</span>
        </button>
        <button
          type="button"
          className="gx-btn gx-btn-ghost !px-3 !py-1.5 text-xs"
          onClick={() => setFirst(true)}
          disabled={done || first}
        >
          <Lightbulb size={14} aria-hidden /> First letter <span className="text-gx-bad">+{FIRST_COST}s</span>
        </button>
      </div>
    </div>
  );
}
