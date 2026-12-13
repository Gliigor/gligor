import { useEffect, useMemo, useRef, useState } from "react";
import { Delete, CornerDownLeft } from "lucide-react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { MAX_TRIES, Mark, WORD_LENGTH, isValidGuess, letterMarks, pickAnswer, score } from "./logic";
import "./wordle.css";

const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

const markClass: Record<Mark, string> = {
  hit: "gx-wordle-hit",
  near: "gx-wordle-near",
  miss: "gx-wordle-miss",
};

export default function Wordle({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const answer = useMemo(() => pickAnswer(seed), [seed]);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [over, setOver] = useState<"won" | "lost" | null>(null);
  const complete = useCompleteOnce(onComplete);
  const keys = useMemo(() => letterMarks(guesses, answer), [guesses, answer]);
  const currentRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shake || reducedMotion) return;
    currentRow.current?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 360, easing: "ease" },
    );
  }, [shake, reducedMotion]);

  const flash = (text: string, bad = false) => {
    setMessage(text);
    if (bad) setShake((n) => n + 1);
  };

  const type = (ch: string) => {
    if (over) return;
    setMessage(null);
    setCurrent((c) => (c.length < WORD_LENGTH ? c + ch : c));
  };
  const back = () => {
    if (over) return;
    setMessage(null);
    setCurrent((c) => c.slice(0, -1));
  };
  const submit = () => {
    if (over) return;
    if (current.length < WORD_LENGTH) return flash("Not enough letters", true);
    if (!isValidGuess(current)) return flash("Not in word list", true);
    const next = [...guesses, current];
    setGuesses(next);
    setCurrent("");
    const hits = score(current, answer).filter((m) => m === "hit").length;
    onProgress?.(hits / WORD_LENGTH);
    const reveal = reducedMotion ? 150 : 120 * WORD_LENGTH + 450;
    if (current === answer) {
      setOver("won");
      flash(["Genius", "Magnificent", "Impressive", "Splendid", "Great", "Phew"][next.length - 1]);
      // Bonus for a quick solve, a little time added for a slow one.
      complete({ success: true, adjustSeconds: [-15, -15, -15, -5, 5, 15][next.length - 1] }, reveal);
    } else if (next.length >= MAX_TRIES) {
      setOver("lost");
      flash(`The word was ${answer.toUpperCase()}`);
      complete({ success: false, detail: `The word was ${answer.toUpperCase()}`, adjustSeconds: 60 }, reveal + 1300);
    }
  };

  useGameKeys((e) => {
    if (e.key === "Enter") return submit(), true;
    if (e.key === "Backspace") return back(), true;
    if (/^[a-zA-Z]$/.test(e.key)) return type(e.key.toLowerCase()), true;
  }, !over);

  const rows = Array.from({ length: MAX_TRIES }, (_, r) => {
    if (r < guesses.length) return { word: guesses[r], marks: score(guesses[r], answer), done: true };
    if (r === guesses.length) return { word: current, marks: null, done: false };
    return { word: "", marks: null, done: false };
  });
  const lastRow = guesses.length - 1;

  return (
    <div className="gx-wordle flex flex-col items-center gap-2 select-none" data-motion={reducedMotion ? "reduce" : "ok"}>
      <div className="grid gap-[6px]" role="grid" aria-label="Guesses">
        {rows.map((row, r) => (
          <div key={r} ref={r === guesses.length ? currentRow : undefined} role="row" className="flex gap-[6px]">
            {Array.from({ length: WORD_LENGTH }, (_, i) => {
              const ch = row.word[i] ?? "";
              const mark = row.marks?.[i];
              return (
                <div
                  key={i}
                  role="gridcell"
                  aria-label={ch ? `${ch.toUpperCase()}${mark ? ` ${mark === "hit" ? "correct" : mark === "near" ? "wrong spot" : "not in word"}` : ""}` : "empty"}
                  className={[
                    "gx-wordle-tile flex items-center justify-center rounded-[10px] border-2 font-gx-mono font-bold uppercase",
                    mark ? markClass[mark] : ch ? "border-gx-muted/70 text-gx-text" : "border-gx-line text-gx-text",
                    row.done && r === lastRow ? "gx-wordle-flip" : "",
                    !row.done && ch ? "gx-wordle-pop" : "",
                  ].join(" ")}
                  style={{ ["--i" as string]: i }}
                >
                  {ch}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <p className="h-5 text-sm font-semibold text-gx-accent" role="status" aria-live="polite">
        {message}
      </p>

      <div className="flex w-full flex-col items-center gap-[6px]" aria-label="Keyboard">
        {ROWS.map((row, r) => (
          <div key={row} className="flex w-full justify-center gap-[5px]">
            {r === 2 && (
              <button type="button" className="gx-wordle-key gx-wordle-wide" onClick={submit} aria-label="Enter">
                <CornerDownLeft size={18} />
              </button>
            )}
            {row.split("").map((ch) => (
              <button
                type="button"
                key={ch}
                className={`gx-wordle-key ${keys[ch] ? markClass[keys[ch]] : ""}`}
                data-state={keys[ch] ?? "untried"}
                aria-label={`${ch.toUpperCase()} ${keys[ch] === "hit" ? "correct" : keys[ch] === "near" ? "wrong spot" : keys[ch] === "miss" ? "not in word" : "untried"}`}
                onClick={() => type(ch)}
              >
                {ch}
              </button>
            ))}
            {r === 2 && (
              <button type="button" className="gx-wordle-key gx-wordle-wide" onClick={back} aria-label="Backspace">
                <Delete size={18} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
