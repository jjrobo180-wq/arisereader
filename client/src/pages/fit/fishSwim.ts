// How Water's pet swims (the owner, Jan 2, 2027: "movement of the fish looks fake"). Before this the pet was a point
// sliding straight at its target at one speed, flipping to face the other way in one frame, with a canned animation
// playing on top. Now it swims like a fish:
//  - it has a heading, not just a position: it turns with a limited turn rate (a damped spring on its yaw), passing
//    through facing you, and while it turns it hardly moves sideways (a real fish turns, then goes);
//  - it swims in bursts of tail beats and then glides with its tail held still, slowing in the water (burst and coast);
//  - the tail beats faster and wider the faster it swims; hovering, it only sculls with its pectoral fins and holds
//    its place with small corrections;
//  - it pitches nose up or down toward where it's going, and banks into turns;
//  - startled, it darts (a fast burst with a hard bend), then calms.
// The body's bending (a wave travelling from head to tail, the head moving little and the tail most) is spineOffset,
// which the 3D fish's shader does the same way (WaterScene.ts / fishModel.ts). Nothing here allocates while swimming.

export type Swimmer = {
  /** Where its middle is, in screen points. */
  x: number; y: number;
  /** Which way it faces: +PI/2 right, -PI/2 left, 0 toward you. */
  yaw: number; yawVel: number;
  /** Nose up is positive (radians). */
  pitch: number;
  /** Banking into a turn (radians). */
  roll: number;
  /** Speed along its heading, points a second. */
  speed: number;
  /** The tail beat: phase (radians), frequency (beats a second) and amplitude (a share of its length). */
  phase: number; freq: number; amp: number;
  /** The body curved into a turn, -1..1. */
  bend: number;
  /** The pectoral fins' sculling phase (radians) and how hard they scull (0.55 swimming … 1 hovering). */
  fin: number; scull: number;
  /** Seconds left in this burst of tail beats, and in the glide after it. */
  burst: number; coast: number;
  /** A happy shimmy after being petted (1 → 0). */
  shimmy: number;
  /** Smoothed velocity in screen points a second (what the screen sees). */
  vx: number; vy: number;
};

export type SwimGoal = {
  x: number; y: number;
  /** 0 calm … 1 darting. */
  urgency: number;
  /** Stop and hover when it gets there. */
  hover: boolean;
};

export type SwimRoom = { left: number; top: number; right: number; bottom: number };

export function newSwimmer(x: number, y: number, face: -1 | 1 = -1): Swimmer {
  return { x, y, yaw: face * Math.PI / 2, yawVel: 0, pitch: 0, roll: 0, speed: 0, phase: 0, freq: 1, amp: 0.02, bend: 0, fin: 0, scull: 1, burst: 0, coast: 0, shimmy: 0, vx: 0, vy: 0 };
}

/** Which way it faces on screen: 1 right, -1 left. */
export const facing = (s: Swimmer): -1 | 1 => (s.yaw >= 0 ? 1 : -1);

/** The tail-beat envelope along the body, s = 0 at the nose to 1 at the tip of the tail: a fish (carangiform) keeps
 *  its head nearly still and puts most of the motion in its back third. */
export function spineEnvelope(s: number): number {
  return 0.08 - 0.25 * s + 1.17 * s * s;
}

/** Sideways offset of the spine at s (a share of the body's length): a wave travelling from head to tail, plus the
 *  curve of a turn. The 3D fish's vertex shader uses the same numbers. */
export function spineOffset(s: number, amp: number, phase: number, bend: number): number {
  const wave = amp * Math.max(0.02, spineEnvelope(s)) * Math.sin((2 * Math.PI * s) / 0.95 - phase);
  const d = s - 0.25;
  return wave + bend * 0.6 * d * d * (d > 0 ? 1 : 0.2);
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const HALF_PI = Math.PI / 2;

/** One step of swimming toward `goal`. `cruise` is its usual speed (points a second), `length` its length on screen. */
export function stepSwimmer(s: Swimmer, goal: SwimGoal, cruise: number, length: number, dt: number, room: SwimRoom, rand: () => number = Math.random): void {
  if (dt <= 0) return;
  const dx = goal.x - s.x, dy = goal.y - s.y;
  const dist = Math.hypot(dx, dy);
  const urg = clamp(goal.urgency, 0, 1);
  const near = dist < length * 0.32;
  const hovering = goal.hover && near;

  // which way to face: toward the goal when it's to one side; hovering, it keeps its side and looks about a little
  const side = Math.abs(dx) > length * 0.22 ? (dx > 0 ? 1 : -1) : (s.yaw >= 0 ? 1 : -1);
  const look = hovering ? Math.sin(s.fin * 0.11) * 0.28 : 0;
  const yawTarget = side * (HALF_PI - Math.abs(look));
  // a damped spring: quick to start, no snapping, faster when it's in a hurry
  const k = 16 + 46 * urg, c = 2 * Math.sqrt(k) * 0.9;
  s.yawVel += (k * (yawTarget - s.yaw) - c * s.yawVel) * dt;
  s.yawVel = clamp(s.yawVel, -(5 + 7 * urg), 5 + 7 * urg);
  s.yaw = clamp(s.yaw + s.yawVel * dt, -HALF_PI, HALF_PI);

  // pitch toward the goal (but a fish doesn't point straight up or down)
  const pitchTarget = near ? 0 : clamp(Math.atan2(-dy, Math.max(Math.abs(dx), length * 0.55)), -0.5, 0.5);
  s.pitch += (pitchTarget - s.pitch) * Math.min(1, dt * 2.6);

  // how fast it wants to go: slowing to arrive, quicker when excited
  const vmax = cruise * (1 + 1.7 * urg);
  const want = hovering ? 0 : Math.min(vmax, Math.sqrt(2 * (cruise * 1.1) * Math.max(0, dist - length * 0.12)));
  // burst and coast: beats until it's up to speed, then a glide until it has slowed
  if (s.burst > 0) {
    s.burst -= dt;
    s.speed += (want * 1.12 - s.speed) * Math.min(1, dt * (2.2 + 3 * urg));
    if (s.burst <= 0 && urg < 0.6) s.coast = 0.35 + rand() * 0.9;
  } else {
    s.coast -= dt;
    s.speed *= Math.exp(-dt * (hovering ? 2.4 : 0.75));
    if (want > s.speed * 1.25 + 6 && (s.coast <= 0 || urg > 0.5)) s.burst = urg > 0.5 ? 0.8 : 0.45 + rand() * 0.8;
  }
  if (want < s.speed) s.speed += (want - s.speed) * Math.min(1, dt * 1.6);
  s.speed = Math.max(0, s.speed);

  // it moves along its heading: mid-turn (facing you) it hardly moves sideways
  const sideways = Math.sin(s.yaw);
  const mvx = s.speed * Math.cos(s.pitch) * sideways;
  const mvy = -s.speed * Math.sin(s.pitch);
  let nx = s.x + mvx * dt, ny = s.y + mvy * dt;
  // hovering, or at the end of a turn, the fins hold it in place and nudge it the last little way
  if (near || Math.abs(sideways) < 0.5) {
    const hold = Math.min(1, dt * 1.2);
    nx += clamp(dx * hold, -18 * dt, 18 * dt);
    ny += clamp(dy * hold, -18 * dt, 18 * dt);
  }
  // gentle hovering bob from the fins
  if (hovering) ny += Math.sin(s.fin * 0.5) * 3 * dt;
  const cx = clamp(nx, room.left, room.right), cy = clamp(ny, room.top, room.bottom);
  if (cx !== nx || cy !== ny) s.speed *= Math.exp(-dt * 6);
  const ivx = (cx - s.x) / dt, ivy = (cy - s.y) / dt;
  s.vx += (ivx - s.vx) * Math.min(1, dt * 10); s.vy += (ivy - s.vy) * Math.min(1, dt * 10);
  s.x = cx; s.y = cy;

  animate(s, length, dt, s.burst > 0, urg, hovering);
}

/** Moved from outside (held by a finger, or gliding after a flick): it faces and pitches the way it's moved, and
 *  beats its tail hard while held (`struggling`). */
export function followSwimmer(s: Swimmer, x: number, y: number, length: number, dt: number, struggling: boolean): void {
  if (dt <= 0) return;
  const ivx = (x - s.x) / dt, ivy = (y - s.y) / dt;
  s.vx += (ivx - s.vx) * Math.min(1, dt * 8); s.vy += (ivy - s.vy) * Math.min(1, dt * 8);
  s.x = x; s.y = y;
  const v = Math.hypot(s.vx, s.vy);
  if (Math.abs(s.vx) > 25) {
    const target = (s.vx > 0 ? 1 : -1) * HALF_PI;
    const k = 30, c = 2 * Math.sqrt(k) * 0.9;
    s.yawVel += (k * (target - s.yaw) - c * s.yawVel) * dt;
  } else s.yawVel *= Math.exp(-dt * 6);
  s.yaw = clamp(s.yaw + s.yawVel * dt, -HALF_PI, HALF_PI);
  const pitchTarget = v > 30 ? clamp(Math.atan2(-s.vy, Math.abs(s.vx) + 20), -0.6, 0.6) : 0;
  s.pitch += (pitchTarget - s.pitch) * Math.min(1, dt * 4);
  s.speed = v;
  animate(s, length, dt, struggling, struggling ? 1 : 0, false);
}

/** A happy shimmy (after a pet). */
export function shimmy(s: Swimmer): void { s.shimmy = 1; }

/** Startled: a fast dart with a hard first stroke. */
export function startle(s: Swimmer): void {
  s.burst = 0.8; s.coast = 0;
  s.amp = Math.max(s.amp, 0.2);
  s.bend = s.yaw >= 0 ? -0.9 : 0.9;
}

/** The tail, the fins, the body's bend and the bank, from how it's swimming. */
function animate(s: Swimmer, length: number, dt: number, beating: boolean, urg: number, hovering: boolean): void {
  const bl = s.speed / Math.max(1, length); // body lengths a second
  // real fish: the tail beats about 1–2 times a second cruising and up to 4–6 darting; amplitude grows with speed
  const fTarget = beating ? 1.4 + 3.2 * Math.min(1.6, bl) + 1.6 * urg : hovering ? 1.1 : 0.9;
  const aTarget = beating ? 0.07 + 0.08 * Math.min(1, bl) + 0.06 * urg : hovering ? 0.018 : 0.01;
  s.freq += (fTarget - s.freq) * Math.min(1, dt * 4);
  s.amp += (aTarget - s.amp) * Math.min(1, dt * (beating ? 5 : 2.2));
  if (s.shimmy > 0) { s.shimmy = Math.max(0, s.shimmy - dt * 1.5); }
  const f = s.freq + s.shimmy * 5;
  s.phase = (s.phase + 2 * Math.PI * f * dt) % (Math.PI * 200);
  // pectorals scull hardest when it's slow
  // the pectorals never stop: they flutter all the time, and scull hardest when it's slow
  s.scull += ((bl < 0.35 ? 1 : 0.55) - s.scull) * Math.min(1, dt * 3);
  s.fin = (s.fin + 2 * Math.PI * (2.2 + s.scull * 1.0) * dt) % (Math.PI * 200);
  // the body curves into a turn, and it banks
  const bendTarget = clamp(-s.yawVel * 0.16, -0.9, 0.9);
  s.bend += (bendTarget - s.bend) * Math.min(1, dt * 7);
  const rollTarget = clamp(s.yawVel * 0.07, -0.35, 0.35) + Math.sin(s.phase * 0.5) * s.shimmy * 0.25;
  s.roll += (rollTarget - s.roll) * Math.min(1, dt * 5);
}
