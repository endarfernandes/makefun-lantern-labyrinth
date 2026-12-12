// The run itself: player movement with wall collision, lantern oil, the
// charted map, collectibles, the brass gate and the compass pulse.
// Rendering and input live elsewhere; this file only advances the rules.

import { DEPTHS, RULES, deadEndOilCost } from './config.js';
import { seedForDepth } from './rng.js';
import {
  bfsPath, cellCenterTile, cellIndex, generateMaze, isWallTile,
} from './maze-gen.js';

export const EVENT_STEP = 1;
export const EVENT_DEAD_END = 2;
export const EVENT_SHARD = 4;
export const EVENT_FLASK = 8;
export const EVENT_KEY = 16;
export const EVENT_GATE_OPEN = 32;
export const EVENT_GATE_LOCKED = 64;
export const EVENT_EXIT = 128;
export const EVENT_OIL_EMPTY = 256;
export const EVENT_BUMP = 512;

export function createRun(baseSeed) {
  return {
    baseSeed,
    depthIndex: 0,
    totalTime: 0,
    totalSteps: 0,
    totalShards: 0,
    results: [],
    level: null,
  };
}

export function startDepth(run, depthIndex) {
  const spec = DEPTHS[depthIndex];
  const maze = generateMaze(spec, seedForDepth(run.baseSeed, spec.depth));
  const startTile = cellCenterTile(maze.start);
  run.depthIndex = depthIndex;
  run.level = {
    spec,
    maze,
    player: { x: startTile.tx + 0.5, y: startTile.ty + 0.5, facing: 1, moving: false },
    cell: { ...maze.start },
    explored: new Set([cellIndex(maze, maze.start.x, maze.start.y)]),
    visitedDeadEnds: new Set(),
    chalk: new Set(),
    shardsTaken: new Set(),
    flasksTaken: new Set(),
    hasKey: false,
    keyTaken: false,
    oil: RULES.oilMax,
    time: 0,
    steps: 0,
    pulsesLeft: spec.pulses,
    pulseTimer: 0,
    pulseTrail: [],
    message: '',
    messageTimer: 0,
    bumpCooldown: 0,
    finished: false,
    oilEmpty: false,
  };
  return run.level;
}

export function chartedPercent(level) {
  // Floored, so a fresh depth with only the start cell charted reads 0%.
  return Math.floor((level.explored.size / (level.maze.cols * level.maze.rows)) * 100);
}

function say(level, text) {
  level.message = text;
  level.messageTimer = 2.6;
}

// Circle-versus-stone collision, one axis at a time so the keeper slides
// along walls instead of sticking to them.
function moveAxis(level, dx, dy) {
  const player = level.player;
  const radius = RULES.playerRadius;
  player.x += dx;
  player.y += dy;
  const minTx = Math.floor(player.x - radius);
  const maxTx = Math.floor(player.x + radius);
  const minTy = Math.floor(player.y - radius);
  const maxTy = Math.floor(player.y + radius);
  let hit = false;
  for (let ty = minTy; ty <= maxTy; ty += 1) {
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      if (!isWallTile(level.maze, tx, ty)) continue;
      const nearX = Math.max(tx, Math.min(player.x, tx + 1));
      const nearY = Math.max(ty, Math.min(player.y, ty + 1));
      const distX = player.x - nearX;
      const distY = player.y - nearY;
      if (distX * distX + distY * distY >= radius * radius) continue;
      hit = true;
      if (dx > 0) player.x = Math.min(player.x, tx - radius);
      else if (dx < 0) player.x = Math.max(player.x, tx + 1 + radius);
      if (dy > 0) player.y = Math.min(player.y, ty - radius);
      else if (dy < 0) player.y = Math.max(player.y, ty + 1 + radius);
    }
  }
  return hit;
}

function enterCell(run, level, cell) {
  let events = EVENT_STEP;
  level.steps += 1;
  level.explored.add(cellIndex(level.maze, cell.x, cell.y));
  const maze = level.maze;
  const deadKey = cellIndex(maze, cell.x, cell.y);
  const isDeadEnd = maze.deadEnds.some((c) => c.x === cell.x && c.y === cell.y);
  if (isDeadEnd && !level.visitedDeadEnds.has(deadKey)) {
    level.visitedDeadEnds.add(deadKey);
    const cost = deadEndOilCost(level.spec.depth);
    level.oil = Math.max(0, level.oil - cost);
    say(level, `Dead end — wrong turn burns ${cost} oil.`);
    events |= EVENT_DEAD_END;
  }
  maze.shards.forEach((shard, i) => {
    if (shard.x === cell.x && shard.y === cell.y && !level.shardsTaken.has(i)) {
      level.shardsTaken.add(i);
      level.pulsesLeft += 1; // a shard is worth a detour: it buys a pulse
      say(level, 'Ink shard pocketed — +1 compass pulse.');
      events |= EVENT_SHARD;
    }
  });
  maze.flasks.forEach((flask, i) => {
    if (flask.x === cell.x && flask.y === cell.y && !level.flasksTaken.has(i)) {
      level.flasksTaken.add(i);
      level.oil = Math.min(RULES.oilMax, level.oil + RULES.flaskOil);
      say(level, `Oil flask — lantern refilled +${RULES.flaskOil}.`);
      events |= EVENT_FLASK;
    }
  });
  if (maze.key && !level.keyTaken && maze.key.x === cell.x && maze.key.y === cell.y) {
    level.keyTaken = true;
    level.hasKey = true;
    say(level, 'Brass key found. The locked gate will open now.');
    events |= EVENT_KEY;
  }
  if (cell.x === maze.exit.x && cell.y === maze.exit.y) {
    level.finished = true;
    events |= EVENT_EXIT;
  }
  return events;
}

// Advance one frame. `input` is {x, y} in -1..1; returns an event bitmask
// so the shell can play sounds without the rules knowing about audio.
export function updateWorld(run, dt, input) {
  const level = run.level;
  if (!level || level.finished || level.oilEmpty) return 0;
  let events = 0;
  level.time += dt;
  level.oil = Math.max(0, level.oil - level.spec.oilDrain * dt);
  if (level.pulseTimer > 0) {
    level.pulseTimer = Math.max(0, level.pulseTimer - dt);
    if (level.pulseTimer === 0) level.pulseTrail = [];
  }
  if (level.messageTimer > 0) level.messageTimer -= dt;
  if (level.bumpCooldown > 0) level.bumpCooldown -= dt;
  if (level.oil <= 0) {
    level.oilEmpty = true;
    return EVENT_OIL_EMPTY;
  }

  const length = Math.hypot(input.x, input.y);
  level.player.moving = length > 0.01;
  if (level.player.moving) {
    const speed = (RULES.playerSpeed * dt) / Math.max(1, length);
    if (input.x !== 0) level.player.facing = input.x > 0 ? 1 : -1;
    const hitX = moveAxis(level, input.x * speed, 0);
    const hitY = moveAxis(level, 0, input.y * speed);
    if ((hitX || hitY) && level.bumpCooldown <= 0) {
      level.bumpCooldown = 0.35;
      events |= EVENT_BUMP;
    }
  }

  const maze = level.maze;
  const cell = {
    x: Math.floor((level.player.x - 0.5) / 2),
    y: Math.floor((level.player.y - 0.5) / 2),
  };
  const clamped = {
    x: Math.max(0, Math.min(maze.cols - 1, cell.x)),
    y: Math.max(0, Math.min(maze.rows - 1, cell.y)),
  };
  if (clamped.x !== level.cell.x || clamped.y !== level.cell.y) {
    level.cell = clamped;
    events |= enterCell(run, level, clamped);
  }

  // The brass gate: standing in one of its two cells with the key swings
  // it open; standing there without the key, it rattles and tells you
  // what to look for. Merely passing near the bars does nothing.
  if (maze.gate && maze.gate.locked) {
    const atGate = (clamped.x === maze.gate.a.x && clamped.y === maze.gate.a.y)
      || (clamped.x === maze.gate.b.x && clamped.y === maze.gate.b.y);
    if (atGate && level.hasKey) {
      maze.gate.locked = false;
      say(level, 'The brass gate swings open.');
      events |= EVENT_GATE_OPEN;
    } else if (atGate && level.bumpCooldown <= 0) {
      level.bumpCooldown = 1.2;
      say(level, 'Locked brass gate. A key hides on a detour.');
      events |= EVENT_GATE_LOCKED;
    }
  }
  return events;
}

// The compass pulse is the tool that changes a route: it lights the next
// few cells of the true route ahead of you — to the key first while the
// gate is locked and you do not hold it, otherwise to the exit — on top
// of the ring and arrow that point at the portal.
export function fireCompassPulse(level) {
  if (!level || level.pulsesLeft <= 0 || level.pulseTimer > 0) return false;
  level.pulsesLeft -= 1;
  level.pulseTimer = RULES.pulseSeconds;
  const maze = level.maze;
  const toKey = Boolean(maze.gate && maze.gate.locked && !level.hasKey && maze.key);
  const path = bfsPath(maze, level.cell, toKey ? maze.key : maze.exit,
    toKey ? maze.gate : null);
  level.pulseTrail = path ? path.slice(1, 1 + RULES.pulseTrailCells) : [];
  say(level, toKey
    ? 'Compass pulse — the route to the key lights up.'
    : 'Compass pulse — the route to the exit lights up.');
  return true;
}

// Mouse tool: chalk a cell to mark a route you have tried, click again to rub it out.
export function toggleChalk(level, cell) {
  if (!level || cell.x < 0 || cell.y < 0 || cell.x >= level.maze.cols || cell.y >= level.maze.rows) {
    return false;
  }
  const key = cellIndex(level.maze, cell.x, cell.y);
  if (level.chalk.has(key)) level.chalk.delete(key);
  else level.chalk.add(key);
  return true;
}

// Star rating for a finished depth: speed against the solution length,
// plus shards as the tie-breaker a careful keeper earns.
export function rateDepth(level) {
  const solution = level.maze.solution.length;
  const par = solution * 2.4;
  let stars = 1;
  if (level.time <= par && level.steps <= solution * 2.2) stars = 3;
  else if (level.time <= par * 1.7) stars = 2;
  return stars;
}

export function recordDepthResult(run) {
  const level = run.level;
  const result = {
    depth: level.spec.depth,
    name: level.spec.name,
    time: level.time,
    steps: level.steps,
    shards: level.shardsTaken.size,
    shardsTotal: level.maze.shards.length,
    charted: chartedPercent(level),
    stars: rateDepth(level),
  };
  run.results.push(result);
  run.totalTime += result.time;
  run.totalSteps += result.steps;
  run.totalShards += result.shards;
  return result;
}
