/** A simple autopilot, used by the tests to check every daily track can be driven. */
import { Car, KEY_DOWN, KEY_LEFT, KEY_RIGHT, KEY_UP, forwardSpeed } from "./car";
import { DS, Track } from "./track";

const STEER = 2.7;
/** Fastest speed the car can hold through a bend of this radius. */
const cornerSpeed = (r: number) => (-1 + Math.sqrt(1 + (4 * STEER * r) / 18)) * 9 * 0.92;

export function botKeys(t: Track, c: Car, skill = 1): number {
  const v = forwardSpeed(c);
  const look = 10 + Math.max(0, v) * 0.35;
  const i = Math.min(t.n - 1, c.seg + Math.round(look / DS));
  // Aim at a point on the centre line ahead.
  const dx = t.x[i] - c.x;
  const dz = t.z[i] - c.z;
  let diff = Math.atan2(dz, dx) - c.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  let keys = 0;
  if (diff > 0.03) keys |= KEY_RIGHT;
  if (diff < -0.03) keys |= KEY_LEFT;
  // Slow down for the tightest bend within braking distance.
  const reach = Math.min(t.n - 2, c.seg + Math.round((20 + (v * v) / (2 * 30)) / DS));
  let target = 99;
  for (let j = c.seg; j < reach; j++) {
    const k = Math.abs(t.h[j + 1] - t.h[j]) / DS;
    if (k > 1e-6) {
      const dist = (j - c.seg) * DS;
      const vc = cornerSpeed(1 / k) * skill;
      target = Math.min(target, Math.sqrt(vc * vc + 2 * 30 * dist));
    }
  }
  if (v < target - 0.5) keys |= KEY_UP;
  else if (v > target + 1.5) keys |= KEY_DOWN;
  return keys;
}
