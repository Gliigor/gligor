import { useEffect, useRef } from "react";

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
export function useCompleteOnce(onComplete: (r: { success: boolean; detail?: string }) => void) {
  const done = useRef(false);
  const cb = useRef(onComplete);
  cb.current = onComplete;
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  return (result: { success: boolean; detail?: string }, delayMs = 0) => {
    if (done.current) return;
    done.current = true;
    if (delayMs > 0) timer.current = setTimeout(() => cb.current(result), delayMs);
    else cb.current(result);
  };
}
