// Ember Coast Grand Prix — the spline track.
// A closed Catmull-Rom spline through the control points, sampled into a
// dense polyline. Every point carries its distance along the lap, its
// tangent and its curvature, so the physics, the AI and the renderer all
// work from the same centreline.

import { TRACK_WIDTH } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// Build the sampled centreline. Returns { points, length, checkpoints,
// hairpinIndex, startIndex } where points[i] = { x, y, dist, tx, ty,
// angle, curvature }.
export function buildTrack(controlPoints, samplesPerSegment, startControlPoint = 2) {
  const n = controlPoints.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      raw.push(catmullRom(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }
  const count = raw.length;
  const points = [];
  let dist = 0;
  for (let i = 0; i < count; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % count];
    if (i > 0) dist += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    points.push({ x, y, dist, tx: 0, ty: 0, angle: 0, curvature: 0 });
  }
  const length = dist + Math.hypot(raw[0][0] - raw[count - 1][0], raw[0][1] - raw[count - 1][1]);
  // Tangents and curvature from neighbouring points.
  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const next = points[(i + 1) % count];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / d;
    points[i].ty = dy / d;
    points[i].angle = Math.atan2(dy, dx);
    const aPrev = Math.atan2(points[i].y - prev.y, points[i].x - prev.x);
    const aNext = Math.atan2(next.y - points[i].y, next.x - points[i].x);
    const chord = (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) + Math.hypot(next.x - points[i].x, next.y - points[i].y)) / 2 || 1;
    points[i].curvature = wrapAngle(aNext - aPrev) / chord;
  }
  // Eight checkpoints, evenly spaced along the lap.
  const checkpoints = [];
  for (let k = 0; k < 8; k++) checkpoints.push((k / 8) * length);
  // The hairpin tip: the sampled point nearest the west hairpin control point.
  let hairpinIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i++) {
    const d = Math.hypot(points[i].x - 400, points[i].y - 1620);
    if (d < best) { best = d; hairpinIndex = i; }
  }
  return { points, length, checkpoints, hairpinIndex, startIndex: startControlPoint * samplesPerSegment, halfWidth: TRACK_WIDTH / 2 };
}

// The start/finish line sits on the start control point, mid-way along the
// north straight. Grid slots sit behind it.
export function startLinePoint(track) {
  const p = track.points[track.startIndex];
  return { index: track.startIndex, x: p.x, y: p.y, angle: p.angle };
}

// A grid slot: two rows of two, 60 units apart, staggered across the road.
// Returns { x, y, angle, trackIndex } for the car's spawn.
export function gridSlot(track, startIndex, slot) {
  const count = track.points.length;
  const row = Math.floor(slot / 2); // 0 = front row, 1 = back row
  const col = slot % 2; // 0 = left, 1 = right
  const back = (row + 1) * 6; // ~60 units behind the line per row
  const index = (((startIndex - back) % count) + count) % count;
  const p = track.points[index];
  const lateral = col === 0 ? -48 : 48;
  return {
    x: p.x - p.ty * lateral,
    y: p.y + p.tx * lateral,
    angle: p.angle,
    trackIndex: index,
  };
}

// Nearest centreline point to (x, y), searching an asymmetric window around
// the hint index: 16 points back, 48 ahead, wrapping across the lap
// boundary. The asymmetry matters at the hairpin: a symmetric window lets
// the nearest point jump onto the leg the car already left, and the AI
// turns around and drives back up the wrong leg. With the window biased
// forward the nearest point can only move on.
export function nearestTrackPoint(track, x, y, hintIndex) {
  const points = track.points;
  const count = points.length;
  let bestIndex = hintIndex;
  let bestD2 = Infinity;
  for (let k = -16; k <= 48; k++) {
    const i = (((hintIndex + k) % count) + count) % count;
    const dx = x - points[i].x;
    const dy = y - points[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; bestIndex = i; }
  }
  const p = points[bestIndex];
  const dx = x - p.x;
  const dy = y - p.y;
  // Signed lateral offset: positive to the left of the direction of travel.
  const lateral = dx * -p.ty + dy * p.tx;
  const along = dx * p.tx + dy * p.ty;
  return { index: bestIndex, point: p, lateral, along, dist: Math.hypot(dx, dy) };
}
