// Attract/demo scenes behind ?shot=cover|gate|finish|title, used for the
// screenshots and as a deterministic demo of each screen. Normal play never
// touches this file. Each scene walks a real route cell by cell through the
// same accounting the rules use — steps, time, oil drain, dead-end burns,
// flask refills, shard pulses, key pickup, gate opening — so the frame is
// a state real play can produce, with stats derived from the walk rather
// than set by hand. The only staged choices are which route to walk, where
// to stop, and (for the gate scene) freezing a fired pulse mid-flight.

import { RULES, deadEndOilCost } from './config.js';
import { bfsPath, cellCenterTile, cellIndex, neighboursOf } from './maze-gen.js';
import { fireCompassPulse, recordDepthResult, startDepth } from './world.js';

// Seconds per cell walked: full speed covers a two-tile cell in about
// 0.45s; real keepers slow for corners, so the demo walks at a human pace.
const SECONDS_PER_CELL = (2 / RULES.playerSpeed) * 1.9;

function sameCell(a, b) {
  return a.x === b.x && a.y === b.y;
}

// Walk `route` (route[0] is where the keeper already stands) applying the
// run's accounting for every cell entered, exactly as enterCell does.
function applyWalk(level, route) {
  const maze = level.maze;
  for (let i = 1; i < route.length; i += 1) {
    const cell = route[i];
    if (cell.x !== route[i - 1].x) level.player.facing = cell.x > route[i - 1].x ? 1 : -1;
    level.steps += 1;
    level.time += SECONDS_PER_CELL;
    level.oil = Math.max(0, level.oil - level.spec.oilDrain * SECONDS_PER_CELL);
    level.explored.add(cellIndex(maze, cell.x, cell.y));
    const key = cellIndex(maze, cell.x, cell.y);
    const isDeadEnd = maze.deadEnds.some((c) => sameCell(c, cell));
    if (isDeadEnd && !level.visitedDeadEnds.has(key)) {
      level.visitedDeadEnds.add(key);
      level.oil = Math.max(0, level.oil - deadEndOilCost(level.spec.depth));
    }
    maze.shards.forEach((shard, index) => {
      if (sameCell(shard, cell) && !level.shardsTaken.has(index)) {
        level.shardsTaken.add(index);
        level.pulsesLeft += 1;
      }
    });
    maze.flasks.forEach((flask, index) => {
      if (sameCell(flask, cell) && !level.flasksTaken.has(index)) {
        level.flasksTaken.add(index);
        level.oil = Math.min(RULES.oilMax, level.oil + RULES.flaskOil);
      }
    });
    if (maze.key && !level.keyTaken && sameCell(maze.key, cell)) {
      level.keyTaken = true;
      level.hasKey = true;
    }
    if (maze.gate && maze.gate.locked && level.hasKey
      && (sameCell(maze.gate.a, cell) || sameCell(maze.gate.b, cell))) {
      maze.gate.locked = false;
    }
    if (sameCell(maze.exit, cell)) level.finished = true;
  }
  const last = route[route.length - 1];
  const tile = cellCenterTile(last);
  level.player.x = tile.tx + 0.5;
  level.player.y = tile.ty + 0.5;
  level.cell = { ...last };
  level.message = '';
  level.messageTimer = 0;
}

// Find a short wrong-turn detour off the route: out to a nearby dead end
// and back, the way a curious keeper walks. Never routes through the key
// cell, so scenes staged before the key pickup stay before it.
function findDetour(level, route, fromFrac, toFrac, preferShard) {
  const maze = level.maze;
  const onRoute = new Set(route.map((c) => cellIndex(maze, c.x, c.y)));
  const itemCells = new Set([...maze.shards, ...maze.flasks]
    .map((c) => cellIndex(maze, c.x, c.y)));
  const shardCells = new Set(maze.shards.map((c) => cellIndex(maze, c.x, c.y)));
  let best = null;
  const firstAnchor = Math.floor(route.length * fromFrac);
  const lastAnchor = Math.floor(route.length * toFrac);
  for (let anchor = firstAnchor; anchor <= lastAnchor; anchor += 1) {
    const start = route[anchor];
    const parent = new Map([[cellIndex(maze, start.x, start.y), null]]);
    const queue = [{ cell: start, depth: 0 }];
    for (let head = 0; head < queue.length; head += 1) {
      const { cell, depth } = queue[head];
      if (depth > 0 && neighboursOf(maze, cell.x, cell.y).length === 1) {
        const cells = [];
        let cursor = cell;
        while (cursor && !sameCell(cursor, start)) {
          cells.unshift(cursor);
          cursor = parent.get(cellIndex(maze, cursor.x, cursor.y));
        }
        const endKey = cellIndex(maze, cell.x, cell.y);
        let score = Math.abs(cells.length - 2) * 5 + anchor * 0.01;
        if (preferShard && shardCells.has(endKey)) score -= 100;
        if (!preferShard && cells.some((c) => itemCells.has(cellIndex(maze, c.x, c.y)))) score += 50;
        if (!best || score < best.score) best = { anchor, cells, score };
        continue;
      }
      if (depth >= 4) continue;
      for (const next of neighboursOf(maze, cell.x, cell.y)) {
        const key = cellIndex(maze, next.x, next.y);
        if (parent.has(key) || onRoute.has(key)) continue;
        if (maze.key && sameCell(maze.key, next)) continue;
        parent.set(key, cell);
        queue.push({ cell: next, depth: depth + 1 });
      }
    }
  }
  return best;
}

function insertDetour(level, route, fromFrac, toFrac, preferShard) {
  const detour = findDetour(level, route, fromFrac, toFrac, preferShard);
  if (!detour) return route;
  const back = detour.cells.slice(0, -1).reverse();
  route.splice(detour.anchor + 1, 0, ...detour.cells, ...back, route[detour.anchor]);
  return route;
}

function gateIndex(level) {
  return level.maze.solution.findIndex((c) => sameCell(c, level.maze.gate.a));
}

// Cover: Depth 2 mid-run, before the key pickup — the glowing key and the
// locked gate are both in frame, a quarter of the map charted gold, one
// wrong turn already burned into the oil.
function demoCover(run) {
  const level = startDepth(run, 1);
  const upto = level.maze.gate ? gateIndex(level) - 3 : Math.floor(level.maze.solution.length * 0.55);
  const route = level.maze.solution.slice(0, upto);
  insertDetour(level, route, 0.3, 0.9, false);
  applyWalk(level, route);
  for (const frac of [0.25, 0.5]) {
    const cell = route[Math.floor(route.length * frac)];
    level.chalk.add(cellIndex(level.maze, cell.x, cell.y));
  }
  return { screen: 'play', result: null };
}

// Gate: Depth 3, standing in the gate's own cell without the key, a real
// compass pulse fired and frozen half a second in — route trail lit toward
// the key, ring still close around the keeper.
function demoGate(run) {
  const level = startDepth(run, 2);
  const route = level.maze.solution.slice(0, gateIndex(level) + 1);
  insertDetour(level, route, 0.25, 0.85, true);
  applyWalk(level, route);
  fireCompassPulse(level);
  level.pulseTimer = RULES.pulseSeconds - 0.5; // freeze the pulse mid-flight
  return { screen: 'play', result: null };
}

// Finish: Depth 2 walked in full — detour to the key, gate opened, exit
// reached, with two shard detours along the way.
function demoFinish(run) {
  const level = startDepth(run, 1);
  const maze = level.maze;
  const toKey = bfsPath(maze, maze.start, maze.key, maze.gate);
  const toGate = bfsPath(maze, maze.key, maze.gate.a, maze.gate);
  const route = [...toKey, ...toGate.slice(1), ...maze.solution.slice(gateIndex(level) + 1)];
  insertDetour(level, route, 0.15, 0.55, true);
  insertDetour(level, route, 0.6, 0.95, true);
  applyWalk(level, route);
  const result = recordDepthResult(run);
  return { screen: 'finish', result };
}

// Title: a fresh Depth 1 behind the card — 00:00.0, 0 steps, full oil,
// nothing charted yet, exactly as a new run opens.
function demoTitle(run) {
  startDepth(run, 0);
  return { screen: 'title', result: null };
}

export function stageDemoScene(name, run) {
  if (name === 'gate') return demoGate(run);
  if (name === 'finish') return demoFinish(run);
  if (name === 'title') return demoTitle(run);
  return demoCover(run);
}
