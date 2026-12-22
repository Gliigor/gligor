export const HZ = 60;
export const COUNTDOWN = 3 * HZ;
export const DURATION = 35 * HZ;
export const RADIUS = 408;

export interface Vec { x: number; y: number }

// A press lasts one simulation tick. Moving with no new button press is continuous.
export interface Input extends Vec {
  punch: boolean;
  hop: boolean;
}

export interface Body extends Vec {
  vx: number;
  vy: number;
  // Unit facing and locked direction of the current punch.
  fx: number;
  fy: number;
  ax: number;
  ay: number;
  // Tick of each event. Start at -999, except outAt which is null until eliminated.
  swingAt: number;
  hitAt: number;
  hopAt: number;
  outAt: number | null;
  // Seat of last hitter, for credit on ring-outs.
  lastHit: number | null;
  hits: number;
  kos: number;
}

export interface Battle {
  // Tick starts at -COUNTDOWN. Live play starts at zero. Positions relative to center.
  t: number;
  radius: number;
  bodies: Body[];
  // null while fighting, seat indices of surviving players at the end. [] for a wipe.
  winners: number[] | null;
}
