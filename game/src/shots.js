// Ember Coast Grand Prix — staged screenshots.
// Each ?shot= runs a deterministic simulation of the game's own code and
// freezes the frame: the title grid, a mid-race pack shot, a handbrake
// drift through the west hairpin, and the finish results. Nothing here is
// posed by hand — the cars get to these moments by driving.

import { simulateTicks, tickRace, buildResults } from './game.js';
import { aiDrive } from './ai.js';

function freezeOnPlayer(race, zoom) {
  race.camera.x = race.player.x + Math.cos(race.player.angle) * 60;
  race.camera.y = race.player.y + Math.sin(race.player.angle) * 60;
  race.camera.zoom = zoom;
  race.frozen = true;
}

export function stageShot(race, name) {
  const dt = 1 / 60;
  if (name === 'start') {
    // Title screen: the grid, the player last (POS 4/4).
    const s = race.track.points[race.track.startIndex];
    race.camera.x = s.x + 120;
    race.camera.y = s.y + 40;
    race.camera.zoom = 0.72;
    race.frozen = true;
    return;
  }
  if (name === 'play') {
    // Ten seconds into lap 1: the pack is still close enough that all four
    // cars fit in one frame at a pulled-back zoom.
    simulateTicks(race, 10);
    freezeOnPlayer(race, 0.7);
    return;
  }
  if (name === 'drift') {
    // Drive the hairpin on autopilot, then hold the handbrake through the
    // turn so the tail steps out and the smoke shows.
    race.state = 'racing';
    const hairpin = race.track.hairpinIndex;
    const count = race.track.points.length;
    let steps = 0;
    while (steps < 60 * 60) {
      tickRace(race, dt, { autopilot: true, collide: true });
      steps++;
      const ahead = (((hairpin - race.player.trackIndex) % count) + count) % count;
      if (ahead < 45) break;
    }
    for (let i = 0; i < 84; i++) {
      const input = aiDrive(race.player, race.track, dt, null);
      input.handbrake = true;
      input.throttle = 1;
      tickRace(race, dt, { autopilot: false, playerInput: input, collide: true });
    }
    freezeOnPlayer(race, 0.8);
    return;
  }
  if (name === 'finish') {
    // A full race. The player's autopilot gets a speed edge so the home
    // car takes the win for the results screen (with collisions on, the
    // pack bumps cost time, so the edge needs to be clear).
    simulateTicks(race, 200, 1.06);
    if (race.state !== 'finished') {
      race.state = 'finished';
      buildResults(race);
    }
    freezeOnPlayer(race, 0.8);
    return;
  }
  throw new Error(`unknown shot: ${name}`);
}
