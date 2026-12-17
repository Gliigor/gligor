/**
 * Medal times for a track. Every day's track is different, so the medal times
 * are set from "par": how long a steady autopilot takes on that day's track.
 * Par is about 40 seconds, so the bands scale with each track.
 *
 *   Elite  — more than 7% faster than par
 *   Gold   — faster than par
 *   Silver — up to 23% slower than par
 *   Bronze — any finish
 */
import { HZ, newCar, step } from "./car";
import { botKeys } from "./bot";
import { Track } from "./track";

export type Medal = "elite" | "gold" | "silver" | "bronze";

export const MEDALS: { id: Medal; label: string; icon: string; color: string }[] = [
  { id: "elite", label: "Elite", icon: "💎", color: "#7dd3fc" },
  { id: "gold", label: "Gold", icon: "🥇", color: "#f5d37a" },
  { id: "silver", label: "Silver", icon: "🥈", color: "#d6dde6" },
  { id: "bronze", label: "Bronze", icon: "🥉", color: "#d9935a" },
];
export const medalInfo = (m: Medal) => MEDALS.find((x) => x.id === m)!;

export interface MedalTimes {
  par: number;
  /** Beat this (in ticks) for each medal; bronze is any finish. */
  elite: number;
  gold: number;
  silver: number;
}

const cache = new Map<string, number>();

/** The autopilot's time on this track, in ticks. */
export function parTicks(t: Track): number {
  const hit = cache.get(t.day);
  if (hit) return hit;
  const c = newCar(t);
  while (c.finished === null && c.tick < HZ * 300) step(t, c, botKeys(t, c, 1));
  const par = c.finished ?? HZ * 300;
  cache.set(t.day, par);
  if (cache.size > 8) cache.delete(cache.keys().next().value as string);
  return par;
}

export function medalTimes(par: number): MedalTimes {
  return { par, elite: Math.round(par * 0.93), gold: par, silver: Math.round(par * 1.23) };
}

export function medalFor(ticks: number, par: number): Medal {
  const m = medalTimes(par);
  return ticks < m.elite ? "elite" : ticks < m.gold ? "gold" : ticks < m.silver ? "silver" : "bronze";
}
