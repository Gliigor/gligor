import { useEffect, useState } from "react";
import { formatTime } from "../race";

/** Live race clock: time since `startedAt` plus penalties. Only this component re-renders each tick. */
export function Clock({ startedAt, penaltyMs, className = "" }: { startedAt: number; penaltyMs: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  return (
    <span className={`font-gx-mono tabular-nums ${className}`} aria-label="Race time" role="timer">
      {formatTime(Math.max(0, Math.max(0, now - startedAt) + penaltyMs))}
    </span>
  );
}
