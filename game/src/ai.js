// Ember Coast Grand Prix — AI drivers.
// Pure pursuit: steer toward a point ahead on the centreline, with the
// look-ahead shrinking when the target is far off the heading (so the car
// never tries to cut across the hairpin), and a corner target speed scanned
// forward from the car's own position (so a bend between the car and the
// look-ahead point is never missed). A little rubber-banding keeps the
// pack together: a car behind the player runs up to 6% faster, a car ahead
// up to 6% slower.

import { AI, PHYSICS } from './config.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Corner target speed from the worst curvature in the next AI.cornerScan
// points, scanned forward from the car's own position.
function cornerTargetSpeed(car, track) {
  const points = track.points;
  const count = points.length;
  let worst = 0;
  for (let i = 0; i < AI.cornerScan; i++) {
    const c = Math.abs(points[(car.trackIndex + i) % count].curvature);
    if (c > worst) worst = c;
  }
  return Math.min(PHYSICS.maxSpeed, AI.cornerBase + AI.cornerGain / (1 + worst * AI.cornerScale));
}

// Drive one car. playerProgress is the player's progress in laps
// (totalDist / track length); pass null to disable rubber-banding.
// speedFactor scales the target speed (used by the player's autopilot).
export function aiDrive(car, track, dt, playerProgress = null, speedFactor = 1) {
  const points = track.points;
  const count = points.length;
  const speed = Math.abs(car.speed);

  // Adaptive look-ahead: shorten it until the target is roughly ahead.
  let lookahead = AI.baseLookahead + speed * AI.lookaheadPerSpeed;
  let diff = 0;
  for (;;) {
    const target = points[(car.trackIndex + Math.floor(lookahead)) % count];
    diff = wrapAngle(Math.atan2(target.y - car.y, target.x - car.x) - car.angle);
    if (Math.abs(diff) <= 1.4 || lookahead <= 8) break;
    lookahead = Math.max(8, lookahead * 0.6);
  }

  let want = cornerTargetSpeed(car, track) * car.driver.skill * speedFactor;
  if (playerProgress !== null) {
    const mine = car.totalDist / track.length;
    want *= 1 + AI.rubberBand * clamp(playerProgress - mine, -1, 1);
  }
  return {
    throttle: speed < want ? 1 : 0,
    brake: speed > want + AI.brakeMargin ? 1 : 0,
    steer: clamp(diff * AI.steerGain, -1, 1),
    handbrake: Math.abs(diff) > AI.handbrakeAngle && speed > AI.handbrakeSpeed,
  };
}

// The player's autopilot (demo mode): the same AI, no rubber-banding.
export function autopilotDrive(car, track, dt, speedFactor = 1) {
  return aiDrive(car, track, dt, null, speedFactor);
}
