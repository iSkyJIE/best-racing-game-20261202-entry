// Ember Coast Grand Prix — boot and main loop.
// ?shot=start|play|drift|finish stages a screenshot instead of playing.
// Otherwise the game runs live from the title screen.

import { createRace, updateRace, handleKey, handleClick } from './game.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const race = createRace(canvas, seedParam ? Number(seedParam) : undefined);
window.__race = race;

const input = createInput(canvas);
const shot = params.get('shot');
if (shot) {
  stageShot(race, shot);
  race.frozen = true;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const code of input.pressed) {
    race.audio.resume();
    handleKey(race, code);
  }
  for (const c of input.clicks) {
    race.audio.resume();
    handleClick(race, c.x, c.y);
  }
  input.endFrame();
  updateRace(race, dt, input);
  render(race);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
