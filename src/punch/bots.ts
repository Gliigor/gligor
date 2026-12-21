import type { Battle, Body, Input } from "./model";
import { BODY_RADIUS, HOP_COOLDOWN, HOP_TIME, PUNCH_COOLDOWN, REACH, STUN_TIME, WINDUP } from "./sim";

const names = ["Biff", "Boba", "Jab", "Mochi", "Duke", "Taffy", "Bonk"];

export function botName(taken: string[]): string {
  const free = names.filter(name => !taken.some(n => n.toLowerCase() === name.toLowerCase()));
  return free[Math.floor(Math.random() * free.length)] ?? `Frog ${taken.length + 1}`;
}

// Button probabilities are per simulation tick, independent of the display frame rate.
const levels = {
  easy:   { speed: 0.62, attack: 0.042, reach: 0.91, dodge: 0.025, lead: 0 },
  normal: { speed: 0.81, attack: 0.091, reach: 1.02, dodge: 0.100, lead: 7 },
  hard:   { speed: 0.96, attack: 0.210, reach: 1.07, dodge: 0.165, lead: WINDUP },
};

const idle = (): Input => ({ x: 0, y: 0, punch: false, hop: false });

export function botInput(battle: Battle, seat: number, skill: keyof typeof levels): Input {
  const { t, bodies, radius } = battle;
  const me = bodies[seat];
  if (t < 0 || battle.winners || !me || me.outAt !== null ||
      t - me.hitAt < STUN_TIME || t - me.hopAt < HOP_TIME) return idle();

  // Rotate the search order so a tie in a symmetrical opening doesn't target seat zero.
  let rival: Body | undefined;
  let distance = Infinity;
  for (let i = 1; i < bodies.length; i++) {
    const other = bodies[(seat + i) % bodies.length];
    if (other.outAt !== null) continue;
    const d = Math.hypot(other.x - me.x, other.y - me.y);
    if (d < distance) {
      rival = other;
      distance = d;
    }
  }
  if (!rival) return idle();

  const { speed, attack, reach, dodge, lead } = levels[skill];
  const dx = (rival.x - me.x) / (distance || 1);
  const dy = (rival.y - me.y) / (distance || 1);
  const r = Math.hypot(me.x, me.y);
  const room = radius - r;
  // Each swing changes the circling pattern without giving one spawn a permanent advantage.
  const side = Math.sin(t / 37 + Math.max(0, me.swingAt) * 1.35);
  const threatAge = t - rival.swingAt;
  const cornered = room < 3 * BODY_RADIUS;

  // Read a visible wind-up, never another player's inputs. Hop across the line
  // of attack, bending inward when there's little room for a sideways landing.
  if (threatAge >= 5 && threatAge < WINDUP && distance < REACH * 1.15 &&
      dx * rival.ax + dy * rival.ay < -0.7 && t - me.hopAt >= HOP_COOLDOWN &&
      t - me.swingAt >= PUNCH_COOLDOWN / 2 && Math.random() < dodge * (cornered ? 2 : 1)) {
    const sign = side < 0 ? -1 : 1;
    const inward = cornered ? 2 / (r || 1) : 0;
    const x = -dy * sign - me.x * inward;
    const y = dx * sign - me.y * inward;
    const len = Math.hypot(x, y);
    return { x: x / len, y: y / len, punch: false, hop: true };
  }

  const ready = t - me.swingAt >= PUNCH_COOLDOWN;
  // A more experienced boxer can start the punch as an approaching rival runs into reach.
  const incoming = Math.max(0, -dx * rival.vx - dy * rival.vy);
  if (ready && distance < REACH * reach + incoming * lead && Math.random() < attack) {
    return { x: dx, y: dy, punch: true, hop: false };
  }

  // Step around a rival between swings. Near the rim, regain center even if
  // it means abandoning a chase, especially as the lily shrinks.
  const close = distance < REACH * 1.2;
  const forward = !close ? 1 : ready ? 0.72 : -0.09;
  const flank = (close ? 0.75 : 0.38) * side;
  const inward = Math.max(0, 1.85 - room / (1.8 * BODY_RADIUS)) / (r || 1);
  const x = dx * forward - dy * flank - me.x * inward;
  const y = dy * forward + dx * flank - me.y * inward;
  const scale = speed / Math.max(0.65, Math.hypot(x, y));
  return { x: x * scale, y: y * scale, punch: false, hop: false };
}
