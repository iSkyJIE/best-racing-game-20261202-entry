// Ember Coast Grand Prix — race state machine.
// Owns the cars, the lap/position rules, particles and the camera, and
// exposes the whole race as window.__race for the verification tools.
//
// Lap progress uses the expanded distance from the start line (totalDist):
// a car on the grid sits slightly behind the line, so its totalDist starts
// negative, and each lap adds exactly one track length. The finish order
// comes from totalDist alone — no extra (lap - 1) term on top of it, which
// used to double-count laps and produce impossible finish times.

import { DRIVERS, TOTAL_LAPS, CHECKPOINT_COUNT } from './config.js';
import { buildTrack, gridSlot, startLinePoint } from './track.js';
import { makeCar, stepCar, collideCars } from './physics.js';
import { aiDrive, autopilotDrive } from './ai.js';
import { createAudio } from './audio.js';
import { TRACK_CONTROL_POINTS, TRACK_SAMPLES_PER_SEGMENT, START_CONTROL_POINT } from './config.js';

export function formatTime(t) {
  if (!isFinite(t) || t <= 0) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRace(canvas, seed) {
  const track = buildTrack(TRACK_CONTROL_POINTS, TRACK_SAMPLES_PER_SEGMENT, START_CONTROL_POINT);
  const race = {
    canvas,
    track,
    state: 'title',
    cars: [],
    player: null,
    positions: [],
    results: [],
    raceTime: 0,
    countdownT: 0,
    bestLap: 0,
    particles: [],
    camera: { x: 0, y: 0, zoom: 0.8 },
    frozen: false,
    muted: false,
    rng: mulberry32(seed ?? ((Date.now() % 2147483647) + 1)),
    audio: null,
    buttons: [],
    lapFlash: 0,
  };
  race.audio = createAudio();
  resetRace(race);
  return race;
}

// Put every car on the grid and zero the clocks. The player takes the
// last slot, so the title screen shows POS 4/4.
export function resetRace(race) {
  const { track } = race;
  const start = startLinePoint(track);
  const lineDist = track.points[start.index].dist;
  const slotFor = (i) => (i === 0 ? 3 : i - 1);
  race.cars = DRIVERS.map((driver, i) => {
    const slot = slotFor(i);
    const car = makeCar(driver, gridSlot(track, start.index, slot));
    car.lastDist = track.points[car.trackIndex].dist;
    let total = car.lastDist - lineDist;
    if (total > track.length / 2) total -= track.length;
    if (total < -track.length / 2) total += track.length;
    car.totalDist = total - slot * 4; // stagger: no two cars share a distance
    car.progress = car.totalDist / track.length;
    return car;
  });
  race.player = race.cars[0];
  race.positions = [...race.cars];
  race.results = [];
  race.raceTime = 0;
  race.countdownT = 3.0;
  race.bestLap = 0;
  race.particles = [];
  race.lapFlash = 0;
  updatePositions(race);
  const s = track.points[track.startIndex];
  race.camera.x = s.x;
  race.camera.y = s.y;
  race.camera.zoom = 0.8;
}

export function startRace(race) {
  resetRace(race);
  race.state = 'countdown';
  race.countdownT = 3.0;
}

export function playerInputFromKeys(input) {
  return {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    handbrake: !!input.handbrake,
  };
}

function updatePositions(race) {
  const score = (c) => (c.finished ? 1e6 + (10000 - c.finishTime) : c.totalDist);
  race.positions = [...race.cars].sort((a, b) => score(b) - score(a));
}

function spawnParticles(race, car) {
  const p = race.particles;
  if (p.length > 500) return;
  const bx = car.x - Math.cos(car.angle) * 18;
  const by = car.y - Math.sin(car.angle) * 18;
  const rnd = race.rng;
  if (car.drifting) {
    for (let i = 0; i < 2; i++) {
      p.push({ x: bx + (rnd() - 0.5) * 14, y: by + (rnd() - 0.5) * 14, vx: (rnd() - 0.5) * 30, vy: (rnd() - 0.5) * 30, life: 0.9, maxLife: 0.9, size: 10 + rnd() * 8, color: 'smoke', kind: 'smoke' });
    }
  }
  if (car.offTrack && Math.abs(car.speed) > 80) {
    p.push({ x: bx, y: by, vx: (rnd() - 0.5) * 40, vy: (rnd() - 0.5) * 40, life: 0.7, maxLife: 0.7, size: 8 + rnd() * 6, color: 'dust', kind: 'dust' });
  }
  if (car.scraping) {
    for (let i = 0; i < 3; i++) {
      p.push({ x: car.x, y: car.y, vx: (rnd() - 0.5) * 260, vy: (rnd() - 0.5) * 260, life: 0.35, maxLife: 0.35, size: 2 + rnd() * 2, color: 'spark', kind: 'spark' });
    }
  }
}

function updateParticles(race, dt) {
  const p = race.particles;
  for (let i = p.length - 1; i >= 0; i--) {
    const pt = p[i];
    pt.life -= dt;
    if (pt.life <= 0) { p.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'smoke') pt.size += 26 * dt;
    if (pt.kind === 'confetti') { pt.vy += 60 * dt; pt.x += Math.sin(pt.life * 9 + pt.seed) * 24 * dt; }
  }
}

function burstConfetti(race, x, y) {
  const colors = ['#ff5347', '#ffd23f', '#14b8a6', '#8b5cf6', '#f5f2e8'];
  for (let i = 0; i < 90; i++) {
    const a = race.rng() * Math.PI * 2;
    const sp = 60 + race.rng() * 220;
    race.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 1.6 + race.rng() * 0.8, maxLife: 2.4,
      size: 3 + race.rng() * 4,
      color: colors[i % colors.length], kind: 'confetti',
      seed: race.rng() * 10,
    });
  }
}

// One simulation step: drive every car, resolve collisions, count laps.
// Does not change race.state; the caller decides when the race is over.
export function tickRace(race, dt, opts = {}) {
  const { track } = race;
  race.raceTime += dt;
  const playerProgress = race.player.totalDist / track.length;
  for (const car of race.cars) {
    if (car.finished) continue;
    let input;
    if (car.driver.isPlayer) {
      input = opts.autopilot
        ? autopilotDrive(car, track, dt, opts.playerSpeedFactor ?? 1)
        : opts.playerInput ?? { throttle: 0, brake: 0, steer: 0, handbrake: false };
    } else {
      input = aiDrive(car, track, dt, playerProgress);
    }
    stepCar(car, input, track, dt);
  }
  if (opts.collide !== false) {
    for (let i = 0; i < race.cars.length; i++) {
      for (let j = i + 1; j < race.cars.length; j++) collideCars(race.cars[i], race.cars[j]);
    }
  }
  // Lap tracking from the expanded distance.
  for (const car of race.cars) {
    if (car.finished) continue;
    const d = track.points[car.trackIndex].dist;
    let delta = d - car.lastDist;
    if (delta > track.length / 2) delta -= track.length;
    if (delta < -track.length / 2) delta += track.length;
    car.lastDist = d;
    car.totalDist += delta;
    car.progress = car.totalDist / track.length;
    // Checkpoints within the current lap.
    const lapDist = car.totalDist - (car.lap - 1) * track.length;
    while (car.nextCheckpoint < CHECKPOINT_COUNT && lapDist >= track.checkpoints[car.nextCheckpoint]) {
      car.nextCheckpoint++;
      if (car.driver.isPlayer) race.audio.checkpoint();
    }
    if (car.totalDist >= car.lap * track.length) {
      const lapTime = race.raceTime - car.lapStartTime;
      car.lastLapTime = lapTime;
      car.lapTimes.push(lapTime);
      car.lapStartTime = race.raceTime;
      car.nextCheckpoint = 0;
      car.lap++;
      if (car.driver.isPlayer) {
        race.lapFlash = 1.2;
        if (!race.bestLap || lapTime < race.bestLap) race.bestLap = lapTime;
      }
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.raceTime;
        if (car.driver.isPlayer) burstConfetti(race, car.x, car.y);
      }
    }
    spawnParticles(race, car);
  }
  updateParticles(race, dt);
  updatePositions(race);
  if (race.lapFlash > 0) race.lapFlash -= dt;
}

export function buildResults(race) {
  const rows = race.cars.map((car) => {
    let time = car.finishTime;
    if (!car.finished) {
      // Estimate: remaining distance at a typical 300 units/s.
      const remaining = TOTAL_LAPS * race.track.length - car.totalDist;
      time = race.raceTime + Math.max(0, remaining) / 300;
    }
    return { car, time, finished: car.finished };
  });
  rows.sort((a, b) => a.time - b.time);
  race.results = rows;
  return rows;
}

function updateCamera(race, dt) {
  const cam = race.camera;
  let tx;
  let ty;
  let tz = 0.9;
  if (race.state === 'title') {
    const s = race.track.points[race.track.startIndex];
    tx = s.x + 120;
    ty = s.y + 40;
    tz = 0.78;
  } else {
    tx = race.player.x + Math.cos(race.player.angle) * 90;
    ty = race.player.y + Math.sin(race.player.angle) * 90;
  }
  const k = 1 - Math.exp(-4.5 * dt);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.zoom += (tz - cam.zoom) * k;
}

// The live frame step: state machine around tickRace.
export function updateRace(race, dt, input) {
  if (race.frozen) return;
  switch (race.state) {
    case 'title':
      break;
    case 'countdown': {
      race.countdownT -= dt;
      race.audio.engine(0, dt, true);
      if (race.countdownT <= 0) {
        race.state = 'racing';
        race.raceTime = 0;
        for (const car of race.cars) car.lapStartTime = 0;
        race.audio.go();
      } else {
        const n = Math.ceil(race.countdownT);
        if (race._countBeep !== n) { race._countBeep = n; race.audio.beep(); }
      }
      break;
    }
    case 'racing': {
      tickRace(race, dt, { playerInput: playerInputFromKeys(input), collide: true });
      race.audio.engine(Math.abs(race.player.speed), dt, false);
      race.audio.skid(race.player.drifting);
      if (race.player.finished) {
        race.state = 'finished';
        buildResults(race);
        race.audio.finish();
      }
      break;
    }
    case 'paused':
      break;
    case 'finished':
      updateParticles(race, dt);
      break;
  }
  updateCamera(race, dt);
}

// Edge-triggered keys: Enter / P / R / M.
export function handleKey(race, code) {
  if (code === 'Enter' || code === 'NumpadEnter') {
    if (race.state === 'title') startRace(race);
    else if (race.state === 'finished') { resetRace(race); race.state = 'title'; }
  } else if (code === 'KeyP') {
    if (race.state === 'racing') race.state = 'paused';
    else if (race.state === 'paused') race.state = 'racing';
    else if (race.state === 'countdown') race.state = 'paused';
  } else if (code === 'KeyR') {
    if (race.state === 'racing' || race.state === 'paused' || race.state === 'finished' || race.state === 'countdown') startRace(race);
  } else if (code === 'KeyM') {
    race.muted = !race.muted;
    race.audio.setMuted(race.muted);
  }
}

// Clicks on the menu buttons (screen coordinates, set by the renderer).
export function handleClick(race, x, y) {
  for (const b of race.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      if (b.id === 'start' && race.state === 'title') startRace(race);
      else if (b.id === 'again' && race.state === 'finished') { resetRace(race); race.state = 'title'; }
      else if (b.id === 'resume' && race.state === 'paused') race.state = 'racing';
      return true;
    }
  }
  return false;
}

// Run the race headlessly for `seconds` (used by the screenshot staging):
// the player on autopilot, the rivals on AI, no car-car collisions —
// the same path the live game would take, just faster.
export function simulateTicks(race, seconds, playerSpeedFactor = 1) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  race.state = 'racing';
  for (let i = 0; i < steps; i++) {
    tickRace(race, dt, { autopilot: true, playerSpeedFactor, collide: true });
    if (race.cars.every((c) => c.finished)) break;
  }
  if (race.player.finished) {
    race.state = 'finished';
    buildResults(race);
  }
}
