// Ember Coast Grand Prix — arcade car physics.
// A velocity-vector model: the engine pushes along the heading, steering
// rotates the heading, and lateral grip pulls the velocity back behind the
// car. With the handbrake the grip falls away and the tail slides out.
// The track edge is asphalt, then runoff, then a soft wall the car slides
// along instead of bouncing off.

import { PHYSICS } from './config.js';
import { nearestTrackPoint } from './track.js';

export function makeCar(driver, slot) {
  return {
    driver,
    x: slot.x,
    y: slot.y,
    angle: slot.angle,
    vx: 0,
    vy: 0,
    speed: 0, // forward speed along the heading (units/s)
    trackIndex: slot.trackIndex,
    lastDist: 0,
    totalDist: 0, // expanded distance from the start line (may be negative)
    lap: 1,
    lapStartTime: 0,
    lastLapTime: 0,
    lapTimes: [],
    nextCheckpoint: 0,
    finished: false,
    finishTime: 0,
    progress: 0,
    offTrack: false,
    scraping: false,
    drifting: false,
    driftAmount: 0,
  };
}

// input: { throttle: 0|1, brake: 0|1, steer: -1..1, handbrake: bool }
export function stepCar(car, input, track, dt) {
  const P = PHYSICS;
  // Steering rotates the heading. The velocity vector does NOT rotate with
  // it: it keeps its old direction, so the turn creates a sideways
  // (lateral) velocity that the tyres then have to scrub off. That lag is
  // what makes the car drift — with the handbrake the grip falls away and
  // the tail hangs out instead of following the nose.
  const steerRate = (P.steerRate / (1 + Math.abs(car.speed) / P.steerFalloff)) * (input.handbrake ? P.handbrakeSteer : 1);
  car.angle += input.steer * steerRate * dt * (car.speed >= 0 ? 1 : -1);

  // Split the (unchanged) velocity into forward and lateral parts behind
  // the new heading.
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  let fwd = car.vx * nx + car.vy * ny;
  let lat = car.vx * -ny + car.vy * nx;

  // Engine / brakes push along the heading.
  if (input.throttle) {
    if (fwd < P.maxSpeed) {
      const accel = P.engineAccel * Math.max(0, 1 - Math.max(0, fwd) / P.accelFalloff);
      fwd += accel * dt;
    }
  } else if (fwd > 0) {
    fwd -= P.rollingDrag * dt;
  }
  if (input.brake) {
    if (fwd > 1) fwd -= P.brakeDecel * dt;
    else if (fwd > -P.maxReverse) fwd -= P.engineAccel * 0.6 * dt;
  }
  // Drag.
  fwd -= fwd * P.drag * dt;

  // Grip pulls the lateral velocity back; the handbrake lets it slide.
  const grip = input.handbrake ? P.handbrakeGrip : car.offTrack ? P.offTrackGrip : P.grip;
  lat *= Math.exp(-grip * dt);

  // Recompose the velocity behind the heading.
  car.vx = nx * fwd + -ny * lat;
  car.vy = ny * fwd + nx * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = fwd;
  car.driftAmount = Math.abs(lat);
  car.drifting = input.handbrake && car.driftAmount > 80 && Math.abs(fwd) > 120;

  // Where are we relative to the road?
  const near = nearestTrackPoint(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const half = track.halfWidth;
  const wall = half + P.wallClearance;
  car.offTrack = Math.abs(near.lateral) > half;
  car.scraping = false;
  if (car.offTrack) {
    // Sand and grass drag the car down and cap its speed.
    const dragNow = P.offTrackDrag * dt;
    car.vx *= 1 - dragNow;
    car.vy *= 1 - dragNow;
    const s = Math.hypot(car.vx, car.vy);
    if (s > P.offTrackMaxSpeed) {
      car.vx *= P.offTrackMaxSpeed / s;
      car.vy *= P.offTrackMaxSpeed / s;
    }
    car.speed = car.vx * nx + car.vy * ny;
  }
  if (Math.abs(near.lateral) > wall) {
    // Soft wall: pin the car to the wall line and keep only the velocity
    // along the road, so it slides instead of bouncing or stopping.
    const sign = near.lateral > 0 ? 1 : -1;
    // Move back along the normal to the wall line.
    const px = near.point.x - near.point.ty * sign * wall;
    const py = near.point.y + near.point.tx * sign * wall;
    car.x = px;
    car.y = py;
    const tx = near.point.tx;
    const ty = near.point.ty;
    const along = car.vx * tx + car.vy * ty;
    car.vx = tx * along;
    car.vy = ty * along;
    car.speed = along;
    car.scraping = true;
    const after = nearestTrackPoint(track, car.x, car.y, car.trackIndex);
    car.trackIndex = after.index;
  }
}

// Simple elastic-ish push between two cars so they cannot overlap.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 46;
  if (d >= min || d === 0) return;
  const push = (min - d) / 2;
  const ux = dx / d;
  const uy = dy / d;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  // Exchange a little velocity along the line between them.
  const av = a.vx * ux + a.vy * uy;
  const bv = b.vx * ux + b.vy * uy;
  const swap = (av + bv) / 2;
  a.vx += ux * (swap - av) * 0.6;
  a.vy += uy * (swap - av) * 0.6;
  b.vx += ux * (swap - bv) * 0.6;
  b.vy += uy * (swap - bv) * 0.6;
}
