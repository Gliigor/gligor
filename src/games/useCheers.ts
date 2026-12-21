import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playApplause } from "./audio";
import type { Cheer, Social } from "./social";

/** A snapshot refresh must not cancel the expiry of hands already on screen. */
export function useClapRain() {
  const [rain, setRain] = useState<Cheer[]>([]);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer));
      pending.clear();
    };
  }, []);
  const show = useCallback((batch: Cheer[]) => {
    setRain((current) => [...current, ...batch].slice(-24));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setRain((current) => current.filter((cheer) => !batch.includes(cheer)));
    }, 2200);
    timers.current.add(timer);
  }, []);
  return [rain, show] as const;
}

/** Only play new cheers. Joining a table should not replay its history. */
export function useCheers(social: Social | undefined): Cheer[] {
  const cheers = useMemo(() => social?.cheers ?? [], [social?.cheers]);
  const last = cheers[cheers.length - 1]?.id ?? 0;
  const seen = useRef(last);
  const [fresh, show] = useClapRain();
  useEffect(() => {
    if (last <= seen.current) return;
    const added = cheers.filter((c) => c.id > seen.current);
    seen.current = last;
    added.forEach((c) => playApplause(c.by));
    show(added);
  }, [last, cheers, show]);
  return fresh;
}
