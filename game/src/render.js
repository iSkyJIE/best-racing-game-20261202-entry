// Ember Coast Grand Prix — all drawing.
// A canvas renderer: sea and sand, the kerbed asphalt ribbon, grandstands,
// tyre stacks and trees, the four cars, particles, the HUD (lap, position,
// time, best lap, speed, minimap) and the title / countdown / results
// screens. Nothing is loaded from the network; every shape is drawn.

import { WORLD_WIDTH, WORLD_HEIGHT, TRACK_WIDTH, TOTAL_LAPS, COLORS } from './config.js';
import { formatTime } from './game.js';

const VIEW_W = 1280;
const VIEW_H = 720;

function buildDecor(race) {
  const { track } = race;
  const rnd = race.rng;
  const pts = track.points;
  const decor = { trees: [], tyres: [], stands: [], kerbs: [], patches: [] };

  // Kerb dashes along both edges, alternating red and white.
  const half = TRACK_WIDTH / 2;
  for (let i = 0; i < pts.length; i += 4) {
    const a = pts[i];
    const b = pts[(i + 2) % pts.length];
    const red = Math.floor(i / 4) % 2 === 0;
    for (const side of [-1, 1]) {
      const off = half + 5;
      decor.kerbs.push({
        x1: a.x - a.ty * side * off, y1: a.y + a.tx * side * off,
        x2: b.x - b.ty * side * off, y2: b.y + b.tx * side * off,
        color: red ? COLORS.kerbRed : COLORS.kerbWhite,
      });
    }
  }

  // Trees: scattered where they clear the road by a wide margin.
  const nearTrack = (x, y, clearance) => {
    for (let i = 0; i < pts.length; i += 6) {
      const dx = x - pts[i].x;
      const dy = y - pts[i].y;
      if (dx * dx + dy * dy < clearance * clearance) return true;
    }
    return false;
  };
  let tries = 0;
  while (decor.trees.length < 64 && tries < 800) {
    tries++;
    const x = 140 + rnd() * (WORLD_WIDTH - 280);
    const y = 140 + rnd() * (WORLD_HEIGHT - 280);
    if (!nearTrack(x, y, 250)) decor.trees.push({ x, y, r: 16 + rnd() * 14 });
  }
  // Sand patches on the beach, away from the road.
  tries = 0;
  while (decor.patches.length < 26 && tries < 400) {
    tries++;
    const x = 100 + rnd() * (WORLD_WIDTH - 200);
    const y = 100 + rnd() * (WORLD_HEIGHT - 200);
    if (!nearTrack(x, y, 210)) decor.patches.push({ x, y, r: 40 + rnd() * 90 });
  }

  // Tyre stacks outside the sharpest corners.
  const used = new Set();
  for (let i = 0; i < pts.length; i += 8) {
    if (Math.abs(pts[i].curvature) < 0.0035) continue;
    const key = Math.floor(i / 120);
    if (used.has(key)) continue;
    used.add(key);
    const p = pts[i];
    const side = pts[i].curvature > 0 ? -1 : 1; // outside of the bend
    const off = half + 60;
    decor.tyres.push({ x: p.x - p.ty * side * off, y: p.y + p.tx * side * off });
    if (decor.tyres.length >= 8) break;
  }

  // Grandstands along the start straight, on the outside (north side).
  for (const idx of [96, 156, 216]) {
    const p = pts[idx];
    const off = -(half + 110);
    decor.stands.push({
      x: p.x - p.ty * off, y: p.y + p.tx * off,
      angle: p.angle, w: 190, h: 64,
    });
  }
  return decor;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTrack(ctx, race) {
  const { track } = race;
  const pts = track.points;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerb base, then the kerb dashes, then the asphalt.
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = COLORS.kerbWhite;
  ctx.lineWidth = TRACK_WIDTH + 18;
  ctx.stroke();
  ctx.lineWidth = 7;
  for (const k of race.decor.kerbs) {
    ctx.strokeStyle = k.color;
    ctx.beginPath();
    ctx.moveTo(k.x1, k.y1);
    ctx.lineTo(k.x2, k.y2);
    ctx.stroke();
  }
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = COLORS.asphaltEdge;
  ctx.lineWidth = TRACK_WIDTH + 2;
  ctx.stroke();
  ctx.strokeStyle = COLORS.asphalt;
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  // Centre dashes.
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.strokeStyle = COLORS.lineWhite;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 38]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Checkered start line.
  const s = pts[track.startIndex];
  const cell = 15;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 16; col++) {
      const lat = -TRACK_WIDTH / 2 + col * cell;
      const along = (row - 1) * cell;
      const x = s.x + s.tx * along - s.ty * lat;
      const y = s.y + s.ty * along + s.tx * lat;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111318' : '#f5f2e8';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.angle);
      ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
      ctx.restore();
    }
  }
}

function drawDecor(ctx, race) {
  const d = race.decor;
  // Sand patches.
  ctx.fillStyle = COLORS.sandLight;
  for (const p of d.patches) {
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r, p.r * 0.6, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Grandstands: a roofed block with seat rows.
  for (const s of d.stands) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = COLORS.grandstand;
    roundRect(ctx, -s.w / 2, -s.h / 2, s.w, s.h, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let r = 0; r < 3; r++) ctx.fillRect(-s.w / 2 + 10, -s.h / 2 + 10 + r * 16, s.w - 20, 7);
    ctx.fillStyle = '#5d4a33';
    ctx.fillRect(-s.w / 2 - 6, -s.h / 2 - 8, s.w + 12, 10);
    ctx.restore();
  }
  // Tyre stacks.
  for (const t of d.tyres) {
    for (const [dx, dy] of [[-11, -8], [11, -8], [0, 9]]) {
      ctx.fillStyle = COLORS.tyre;
      ctx.beginPath();
      ctx.arc(t.x + dx, t.y + dy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a3d46';
      ctx.beginPath();
      ctx.arc(t.x + dx, t.y + dy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Trees.
  for (const t of d.trees) {
    ctx.fillStyle = COLORS.treeDark;
    ctx.beginPath();
    ctx.arc(t.x + 3, t.y + 4, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.tree;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Soft shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 24, 13, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, -25, -14, 50, 28, 9);
    ctx.stroke();
  }
  ctx.fillStyle = car.driver.color;
  roundRect(ctx, -23, -12, 46, 24, 8);
  ctx.fill();
  ctx.strokeStyle = car.driver.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Nose stripe and windshield.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(8, -9, 4, 18);
  ctx.fillStyle = '#20242e';
  roundRect(ctx, -4, -9, 12, 18, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.driver.dark;
  ctx.fillRect(-24, -13, 5, 26);
  // Number.
  ctx.fillStyle = '#f5f2e8';
  ctx.beginPath();
  ctx.arc(-12, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1e24';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.driver.number), -12, 0.5);
  ctx.restore();
}

function drawParticles(ctx, race) {
  for (const p of race.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(210, 210, 205, ${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(214, 186, 130, ${0.55 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 190, 60, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.seed + p.life * 4);
      ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudBg;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
}

function drawHud(ctx, race) {
  const p = race.player;
  const pos = race.positions.indexOf(p) + 1;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap, position, times.
  panel(ctx, 18, 16, 250, 108);
  ctx.fillStyle = COLORS.hudText;
  ctx.textAlign = 'left';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 48);
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText(`POS ${pos}/4`, 150, 48);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`TIME ${formatTime(race.raceTime)}`, 34, 80);
  ctx.fillText(`BEST ${formatTime(race.bestLap)}`, 34, 106);
  // Speed, bottom-right.
  const kmh = Math.round(Math.abs(p.speed) * 0.42);
  panel(ctx, VIEW_W - 198, VIEW_H - 92, 180, 76);
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(String(kmh), VIEW_W - 66, VIEW_H - 38);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('km/h', VIEW_W - 30, VIEW_H - 38);
  // Minimap, top-right.
  const mw = 210;
  const mh = 150;
  const mx = VIEW_W - mw - 18;
  const my = 16;
  panel(ctx, mx, my, mw, mh);
  const scale = Math.min((mw - 24) / WORLD_WIDTH, (mh - 24) / WORLD_HEIGHT);
  const ox = mx + 12;
  const oy = my + 12;
  ctx.strokeStyle = 'rgba(245,242,232,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  race.track.points.forEach((pt, i) => {
    const x = ox + pt.x * scale;
    const y = oy + pt.y * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.driver.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c121c';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Hints, bottom-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(245,242,232,0.75)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Arrows / WASD drive · Space handbrake · P pause · R restart · M mute', 18, VIEW_H - 22);
  // Lap flash.
  if (race.lapFlash > 0 && race.state === 'racing') {
    ctx.globalAlpha = Math.min(1, race.lapFlash);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudAccent;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(p.lap, TOTAL_LAPS)}`, VIEW_W / 2, 150);
    ctx.globalAlpha = 1;
  }
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f2e8';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER COAST', VIEW_W / 2, 190);
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('GRAND PRIX', VIEW_W / 2, 262);
  ctx.fillStyle = 'rgba(245,242,232,0.9)';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('A seaside sprint · 3 laps · 4 cars · one coastal circuit', VIEW_W / 2, 308);
  const p = race.player;
  const pos = race.positions.indexOf(p) + 1;
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`You start at the back — POS ${pos}/4, car #7 — fight through the pack.`, VIEW_W / 2, 344);
  // Start button.
  const bw = 260;
  const bh = 62;
  const bx = VIEW_W / 2 - bw / 2;
  const by = 400;
  ctx.fillStyle = '#ff5347';
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('START RACE', VIEW_W / 2, by + 41);
  race.buttons = [{ id: 'start', x: bx, y: by, w: bw, h: bh }];
  ctx.fillStyle = 'rgba(245,242,232,0.75)';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Press Enter or click START · Arrows / WASD to drive · Space for handbrake drift', VIEW_W / 2, 500);
}

function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdownT);
  ctx.textAlign = 'center';
  ctx.fillStyle = n <= 0 ? '#7ee787' : COLORS.hudAccent;
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.fillText(n <= 0 ? 'GO!' : String(n), VIEW_W / 2, VIEW_H / 2 + 40);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const playerRow = race.results[0];
  const won = playerRow && playerRow.car.driver.isPlayer;
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd23f' : '#f5f2e8';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText(won ? 'YOU WIN!' : `FINISHED — P${race.results.findIndex((r) => r.car.driver.isPlayer) + 1}`, VIEW_W / 2, 130);
  ctx.fillStyle = 'rgba(245,242,232,0.9)';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Ember Coast Grand Prix · 3 laps', VIEW_W / 2, 168);
  // Standings table.
  const tw = 560;
  const tx = VIEW_W / 2 - tw / 2;
  let ty = 210;
  panel(ctx, tx, ty, tw, 52 + race.results.length * 44);
  ctx.textAlign = 'left';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = COLORS.hudAccent;
  ctx.fillText('POS', tx + 24, ty + 34);
  ctx.fillText('DRIVER', tx + 100, ty + 34);
  ctx.fillText('TIME', tx + 380, ty + 34);
  ctx.fillText('GAP', tx + 480, ty + 34);
  ty += 52;
  race.results.forEach((row, i) => {
    const y = ty + i * 44;
    ctx.fillStyle = row.car.driver.isPlayer ? 'rgba(255,83,71,0.18)' : 'transparent';
    if (row.car.driver.isPlayer) ctx.fillRect(tx + 8, y - 24, tw - 16, 40);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(String(i + 1), tx + 24, y + 6);
    ctx.fillStyle = row.car.driver.color;
    ctx.beginPath();
    ctx.arc(tx + 88, y - 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`${row.car.driver.name}  #${row.car.driver.number}`, tx + 108, y + 6);
    ctx.fillText(formatTime(row.time), tx + 380, y + 6);
    ctx.fillStyle = 'rgba(245,242,232,0.7)';
    ctx.fillText(i === 0 ? '—' : `+${(row.time - race.results[0].time).toFixed(2)}`, tx + 480, y + 6);
  });
  // Race again button.
  const bw = 260;
  const bh = 56;
  const bx = VIEW_W / 2 - bw / 2;
  const by = ty + race.results.length * 44 + 30;
  ctx.fillStyle = '#ff5347';
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('RACE AGAIN', VIEW_W / 2, by + 37);
  race.buttons = [{ id: 'again', x: bx, y: by, w: bw, h: bh }];
}

function drawPaused(ctx, race) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f2e8';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW_W / 2, 300);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('P to resume · R to restart', VIEW_W / 2, 340);
  const bw = 220;
  const bh = 54;
  const bx = VIEW_W / 2 - bw / 2;
  const by = 380;
  ctx.fillStyle = '#ff5347';
  roundRect(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.fillText('RESUME', VIEW_W / 2, by + 35);
  race.buttons = [{ id: 'resume', x: bx, y: by, w: bw, h: bh }];
}

export function render(race) {
  const ctx = race.canvas.getContext('2d');
  if (!race.decor) race.decor = buildDecor(race);
  const cam = race.camera;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Sea.
  const sea = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  sea.addColorStop(0, COLORS.seaDeep);
  sea.addColorStop(1, COLORS.sea);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // World space.
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  // Sand island.
  ctx.fillStyle = COLORS.sand;
  roundRect(ctx, 70, 70, WORLD_WIDTH - 140, WORLD_HEIGHT - 140, 300);
  ctx.fill();
  drawTrack(ctx, race);
  drawDecor(ctx, race);
  drawParticles(ctx, race);
  for (const car of [...race.cars].sort((a, b) => a.y - b.y)) drawCar(ctx, car, car.driver.isPlayer);
  ctx.restore();
  // Screen space.
  race.buttons = [];
  drawHud(ctx, race);
  if (race.state === 'title') drawTitle(ctx, race);
  else if (race.state === 'countdown') drawCountdown(ctx, race);
  else if (race.state === 'paused') drawPaused(ctx, race);
  else if (race.state === 'finished') drawResults(ctx, race);
}
