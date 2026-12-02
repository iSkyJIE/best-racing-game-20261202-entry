// Ember Coast Grand Prix — tunable parameters.
// Top-down 2D canvas racer: a coastal circuit in a 3600 x 2600 world.

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2600;

export const TRACK_WIDTH = 240;
export const TOTAL_LAPS = 3;
export const CHECKPOINT_COUNT = 8;
export const TRACK_SAMPLES_PER_SEGMENT = 60;

// The circuit, clockwise from the north straight. The west side folds back
// on itself into a tight hairpin at (400, 1620): the approach runs
// south-west down the hill, the tip turns the cars back north, and the exit
// climbs away to the north-east and rounds the top-left corner onto the
// start straight.
export const TRACK_CONTROL_POINTS = [
  [900, 620],
  [1150, 500],
  [1500, 460],
  [2300, 470],
  [2950, 650],
  [3220, 1050],
  [3080, 1500],
  [3220, 1950],
  [2750, 2280],
  [1950, 2300],
  [1250, 2220],
  [700, 2000],
  [400, 1620],
  [650, 1150],
  [880, 860],
];

// The start/finish line sits on this control point, mid-way along the
// north straight, so the grid forms on a straight.
export const START_CONTROL_POINT = 2;

// The four drivers. The player starts last on the grid (slot 3).
export const DRIVERS = [
  { name: 'YOU', number: 7, color: '#ff5347', dark: '#b3271f', isPlayer: true, skill: 1.0 },
  { name: 'MARLOWE', number: 12, color: '#14b8a6', dark: '#0a7a6e', isPlayer: false, skill: 1.0 },
  { name: 'OKAFOR', number: 23, color: '#f5a623', dark: '#b57708', isPlayer: false, skill: 0.995 },
  { name: 'VOSS', number: 31, color: '#8b5cf6', dark: '#5b34b8', isPlayer: false, skill: 0.99 },
];

// Arcade physics (speeds in world units/second; 1 unit/s ~ 0.42 km/h).
export const PHYSICS = {
  maxSpeed: 520,
  engineAccel: 520,
  accelFalloff: 700, // accel = engineAccel * (1 - speed / accelFalloff)
  brakeDecel: 720,
  maxReverse: 190,
  drag: 0.1, // proportional drag per second
  rollingDrag: 14, // extra decel while coasting
  offTrackDrag: 0.85, // extra proportional drag on sand/grass
  offTrackMaxSpeed: 260,
  steerRate: 3.0, // rad/s at standstill
  steerFalloff: 220, // steering fades as speed grows
  handbrakeSteer: 1.7, // steering multiplier with the handbrake
  grip: 9.0, // lateral velocity decay per second
  handbrakeGrip: 2.0, // lateral decay while drifting
  offTrackGrip: 5.0,
  wallClearance: 28, // runoff between the asphalt edge and the soft wall
  carLength: 44,
  carWidth: 22,
};

// AI driving.
export const AI = {
  baseLookahead: 26,
  lookaheadPerSpeed: 0.055,
  cornerScan: 70, // points scanned forward from the car for corner speed
  cornerBase: 125,
  cornerGain: 1400,
  cornerScale: 2600,
  rubberBand: 0.06, // +/- speed while chasing the player
  steerGain: 2.2,
  brakeMargin: 24,
  handbrakeAngle: 1.1, // handbrake when the target is this far off heading
  handbrakeSpeed: 260,
};

// Presentation.
export const COLORS = {
  sea: '#166b8a',
  seaDeep: '#0f4f6b',
  sand: '#e8d29a',
  sandLight: '#f0dcab',
  grass: '#7fae62',
  asphalt: '#3a3f4a',
  asphaltEdge: '#2c3038',
  kerbRed: '#d9392b',
  kerbWhite: '#f5f2e8',
  lineWhite: '#e8e6da',
  grandstand: '#8a6f4d',
  tyre: '#1c1e24',
  tree: '#3e7d3a',
  treeDark: '#2c5c2a',
  hudBg: 'rgba(12, 18, 28, 0.72)',
  hudText: '#f5f2e8',
  hudAccent: '#ffb347',
};
