// Lantern Labyrinth — shared design tokens and depth table.
// One palette, one type system, one layout grid: every screen obeys these.

export const VIEW = { width: 1280, height: 800 };

export const PALETTE = {
  ink: '#101827',        // page background, deep ink-navy
  inkDeep: '#0b111e',    // recessed panels
  wall: '#131e33',       // maze stone, kept dark so corridors trace over it
  wallEdge: '#5d739e',   // lit stone edge where wall meets corridor
  corridorDim: '#41567e',// unexplored corridor, clearly lighter than stone
  parchment: '#f0dfb8',  // map paper
  parchmentDim: '#cdbb8d',
  explored: '#e9c46a',   // charted corridor gold
  exploredSoft: '#d9a94e',
  amber: '#f4a93c',      // lantern amber, primary accent
  amberBright: '#ffd27a',
  teal: '#2fd4c4',       // exit portal, secondary accent
  tealDeep: '#0e7c74',
  cream: '#f7efdc',      // primary text
  slate: '#9aa8c2',      // muted text
  brass: '#d8a94e',
  danger: '#e4572e',
};

export const FONT_DISPLAY = 'Georgia, "Times New Roman", serif';
export const FONT_TEXT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

// Five seeded depths. Each is harder for a stated reason: a bigger maze,
// more loops to mislead, faster oil drain, and (from depth 2) a locked
// brass gate whose key hides on a detour.
export const DEPTHS = [
  { depth: 1, name: 'The Threshold', cols: 15, rows: 11, braid: 0.06, oilDrain: 0.42, shards: 3, flasks: 2, gate: false, pulses: 3 },
  { depth: 2, name: 'Brass and Bone', cols: 18, rows: 13, braid: 0.12, oilDrain: 0.48, shards: 4, flasks: 2, gate: true, pulses: 3 },
  { depth: 3, name: 'The Drowned Stair', cols: 21, rows: 15, braid: 0.16, oilDrain: 0.54, shards: 4, flasks: 3, gate: true, pulses: 3 },
  { depth: 4, name: 'Ink Galleries', cols: 24, rows: 17, braid: 0.2, oilDrain: 0.6, shards: 5, flasks: 3, gate: true, pulses: 2 },
  { depth: 5, name: 'The Last Lantern', cols: 27, rows: 19, braid: 0.24, oilDrain: 0.66, shards: 5, flasks: 3, gate: true, pulses: 2 },
];

export const RULES = {
  oilMax: 100,
  deadEndOilBase: 3,     // wrong-turn cost is base + depth (see below)
  flaskOil: 18,          // a flask helps, but never erases a bad route
  playerSpeed: 4.4,      // tiles per second; one cell is two tiles
  playerRadius: 0.34,    // in tiles
  pulseSeconds: 2.5,     // how long the compass route trail stays lit
  pulseTrailCells: 6,    // true-route cells a pulse lights ahead of you
};

// A wrong turn burns oil the first time you enter a dead end, and the
// deeper the floor, the more it burns: 4 on Depth 1 up to 8 on Depth 5.
export function deadEndOilCost(depth) {
  return RULES.deadEndOilBase + depth;
}

// Screen layout: one focal maze, one broadcast HUD strip, one map panel.
export const LAYOUT = {
  hud: { x: 20, y: 16, w: 1240, h: 58 },
  mazePanel: { x: 20, y: 88, w: 916, h: 692 },
  sidePanel: { x: 952, y: 88, w: 308, h: 692 },
};

export function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = Math.floor(total % 60);
  const tenths = Math.floor((total * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}
