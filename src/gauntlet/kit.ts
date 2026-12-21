import { useEffect, useRef, useState } from "react";
import type { GameProps, GameResult } from "./contract";

export { createRng } from "./rng";
export type { Rng } from "./rng";
export type { GameModule, GameProps, GameMeta, GameResult } from "./contract";

const typingInto = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
};

/**
 * Keyboard input for a game, active while the component is mounted.
 * Return true from the handler for keys you used: the shell then won't also
 * act on them (e.g. Enter won't press a focused button). Ignores keys typed
 * into form fields and keys held with Ctrl/Cmd/Alt, so browser shortcuts keep working.
 */
export function useGameKeys(handler: (e: KeyboardEvent) => boolean | void, active = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || typingInto(e.target)) return;
      if (ref.current(e) === true) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

/** Wraps onComplete so a game can't report twice (e.g. a double tap on the last move). */
export function useCompleteOnce(onComplete: GameProps["onComplete"]) {
  const done = useRef(false);
  const cb = useRef(onComplete);
  cb.current = onComplete;
  return (result: GameResult, revealMs = 0) => {
    if (done.current) return;
    done.current = true;
    cb.current(result, revealMs);
  };
}

/** Stop both the displayed clock and scoring at the last move. Only the screen change waits. */
export function useRoundFinish(round: string | number, settle: (result: GameResult, finishedAt: number) => void) {
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    setFinishedAt(null);
    return () => clearTimeout(timer.current);
  }, [round]);
  const complete: GameProps["onComplete"] = (result, revealMs = 0) => {
    const at = Date.now();
    setFinishedAt(at);
    if (revealMs > 0) timer.current = setTimeout(() => settle(result, at), revealMs);
    else settle(result, at);
  };
  return { finishedAt, complete };
}
