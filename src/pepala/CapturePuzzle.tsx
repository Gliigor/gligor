import { useEffect, useState } from "react";
import { ArrowLeft, Share2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Felt, btn } from "@/games/shell";
import { Board, Egg } from "./Board";
import { decodeCapture, encodeCapture, guessCapture } from "./capture";
import { Capture, newGame } from "./engine";

export function ShareCapture({ capture }: { capture: Capture }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const url = `${window.location.origin}${window.location.pathname}#/pepala?capture=${encodeCapture(capture)}`;
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Pepala", text: `Can you capture ${capture.eggs} eggs in one move?`, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  };

  return (
    <div className="mt-4 border-t border-white/15 pt-3">
      <p className="flex items-center justify-center gap-1 text-sm font-bold text-[#d9f5bd]">
        Match record · <Egg size={16} /> {capture.eggs} eggs
      </p>
      <p className="mt-1 text-xs text-[#cfe0c4]">Can a friend find the move that did it?</p>
      <button type="button" onClick={share} className={`${btn} mt-2 flex w-full items-center justify-center gap-2 border border-[#b7f27a]/50 text-sm text-[#d9f5bd]`}>
        <Share2 size={16} aria-hidden /> Share puzzle
      </button>
      <div role="status" className="text-xs text-[#b7f27a]">
        {status === "copied" && <p className="mt-2">Puzzle link copied</p>}
        {status === "manual" && (
          <label className="mt-2 block">
            Copy this puzzle link
            <input value={url} readOnly onFocus={e => e.target.select()} className="mt-1 w-full rounded-lg bg-black/30 p-2 text-base" />
          </label>
        )}
      </div>
    </div>
  );
}

function Challenge({ capture }: { capture: Capture }) {
  const [answer, setAnswer] = useState<ReturnType<typeof guessCapture>>(null);
  const original = capture.from % 7 + 1;
  const board = { ...newGame(), pits: capture.pits, seat: capture.seat };
  const title = answer
    ? answer.success
      ? answer.caught > capture.eggs ? "You beat the capture!" : "You matched it!"
      : "Not quite!"
    : `Capture ${capture.eggs} eggs or more`;

  return (
    <div className="space-y-3">
      <div role="status" className="rounded-2xl border border-[#b7f27a]/30 bg-black/25 px-3 py-2 text-center">
        <h1 className="text-xl font-black text-[#ffd54a]">{title}</h1>
        <p className="mt-1 text-sm text-[#d9f5bd]">
          {answer ? (
            <>
              Your pit {answer.pit % 7 + 1} captured <b>{answer.caught} eggs</b>.{" "}
              {answer.pit === capture.from
                ? "That was the original move."
                : <>The original move from <b>pit {original}</b> captured {capture.eggs} eggs.</>}
            </>
          ) : (
            <>Pick one pit on the right. Land the last egg in an empty pit on your side to take it and the eggs opposite.</>
          )}
        </p>
      </div>
      <Board
        v={board}
        seat={capture.seat}
        canPlay={!answer}
        puzzle={{ original: capture.from, guess: answer?.pit ?? null }}
        onSow={pit => setAnswer(previous => previous ?? guessCapture(capture, pit))}
      />
      {answer && <ShareCapture capture={capture} />}
    </div>
  );
}

export function CapturePuzzle({ token, background }: { token: string; background: string }) {
  const capture = decodeCapture(token);
  useEffect(() => {
    const title = document.title;
    document.title = "Pepala · Capture puzzle";
    return () => { document.title = title; };
  }, []);

  return (
    <Felt background={background}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <Link to="/play" className="flex min-h-11 items-center gap-1 text-sm text-[#d9f5bd]">
          <ArrowLeft size={16} aria-hidden /> Games
        </Link>
        <span className="text-sm font-bold text-[#b7f27a]">Pepala · One move</span>
      </div>
      {capture ? (
        <Challenge capture={capture} />
      ) : (
        <p role="alert" className="rounded-2xl bg-black/25 p-4 text-center">
          This puzzle link is incomplete or invalid. Ask your friend to share the puzzle again.
        </p>
      )}
    </Felt>
  );
}
