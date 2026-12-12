// Procedural maze generation: a seeded recursive backtracker, braided with
// extra loops on deeper floors, plus fair placement of the key, locked gate,
// oil flasks and ink shards. Pure logic with no DOM, so node tests import it.

import { mulberry32, shuffleInPlace } from './rng.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

const DIRECTIONS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellCenterTile(cell) {
  return { tx: cell.x * 2 + 1, ty: cell.y * 2 + 1 };
}

// Open neighbours of a cell. `blockedEdge` optionally seals one passage
// (the locked gate) so reachability can be proven with and without it.
export function neighboursOf(maze, x, y, blockedEdge = null) {
  const walls = maze.walls[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRECTIONS) {
    if (walls & dir.wall) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    if (blockedEdge && isSameEdge(x, y, nx, ny, blockedEdge)) continue;
    out.push({ x: nx, y: ny });
  }
  return out;
}

export function isSameEdge(ax, ay, bx, by, edge) {
  return (edge.a.x === ax && edge.a.y === ay && edge.b.x === bx && edge.b.y === by)
    || (edge.a.x === bx && edge.a.y === by && edge.b.x === ax && edge.b.y === ay);
}

export function bfsPath(maze, from, to, blockedEdge = null) {
  const prev = new Map();
  const queue = [from];
  prev.set(cellIndex(maze, from.x, from.y), null);
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) break;
    for (const next of neighboursOf(maze, cell.x, cell.y, blockedEdge)) {
      const key = cellIndex(maze, next.x, next.y);
      if (prev.has(key)) continue;
      prev.set(key, cell);
      queue.push(next);
    }
  }
  if (!prev.has(cellIndex(maze, to.x, to.y))) return null;
  const path = [];
  let cursor = to;
  while (cursor) {
    path.push(cursor);
    cursor = prev.get(cellIndex(maze, cursor.x, cursor.y));
  }
  return path.reverse();
}

export function bfsDistances(maze, from, blockedEdge = null) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[cellIndex(maze, from.x, from.y)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const next of neighboursOf(maze, cell.x, cell.y, blockedEdge)) {
      const key = cellIndex(maze, next.x, next.y);
      if (dist[key] !== -1) continue;
      dist[key] = dist[cellIndex(maze, cell.x, cell.y)] + 1;
      queue.push(next);
    }
  }
  return dist;
}

function carvePassages(maze, rng) {
  const visited = new Array(maze.cols * maze.rows).fill(false);
  const stack = [{ x: 0, y: maze.rows - 1 }];
  visited[cellIndex(maze, 0, maze.rows - 1)] = true;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRECTIONS) {
      const nx = cell.x + dir.dx;
      const ny = cell.y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      if (!visited[cellIndex(maze, nx, ny)]) options.push({ dir, nx, ny });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rng() * options.length)];
    maze.walls[cellIndex(maze, cell.x, cell.y)] &= ~pick.dir.wall;
    maze.walls[cellIndex(maze, pick.nx, pick.ny)] &= ~pick.dir.opposite;
    visited[cellIndex(maze, pick.nx, pick.ny)] = true;
    stack.push({ x: pick.nx, y: pick.ny });
  }
}

// Braiding knocks extra walls out of dead ends, making loops that mislead:
// deeper floors braid more, so memory alone stops being enough.
function braidDeadEnds(maze, rng, braid) {
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (neighboursOf(maze, x, y).length !== 1) continue;
      if (rng() >= braid) continue;
      const closed = DIRECTIONS.filter((dir) => {
        const nx = x + dir.dx;
        const ny = y + dir.dy;
        return nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows
          && (maze.walls[cellIndex(maze, x, y)] & dir.wall) !== 0;
      });
      if (closed.length === 0) continue;
      const dir = closed[Math.floor(rng() * closed.length)];
      maze.walls[cellIndex(maze, x, y)] &= ~dir.wall;
      maze.walls[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
    }
  }
}

export function findDeadEnds(maze) {
  const dead = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (neighboursOf(maze, x, y).length === 1) dead.push({ x, y });
    }
  }
  return dead;
}

// Build one depth. The gate seals a passage on the solution route; the key
// is placed where it is provably reachable without crossing that gate, so
// every generated depth is solvable in the order: detour, key, gate, exit.
export function generateMaze(spec, seed) {
  const rng = mulberry32(seed);
  const maze = {
    cols: spec.cols,
    rows: spec.rows,
    walls: new Array(spec.cols * spec.rows).fill(WALL_N | WALL_E | WALL_S | WALL_W),
    start: { x: 0, y: spec.rows - 1 },
    exit: { x: spec.cols - 1, y: 0 },
    solution: [],
    deadEnds: [],
    gate: null,
    key: null,
    shards: [],
    flasks: [],
  };
  carvePassages(maze, rng);
  braidDeadEnds(maze, rng, spec.braid);
  maze.solution = bfsPath(maze, maze.start, maze.exit);
  maze.deadEnds = findDeadEnds(maze)
    .filter((c) => !(c.x === maze.start.x && c.y === maze.start.y)
      && !(c.x === maze.exit.x && c.y === maze.exit.y));
  const onSolution = new Set(maze.solution.map((c) => cellIndex(maze, c.x, c.y)));
  const taken = new Set([
    cellIndex(maze, maze.start.x, maze.start.y),
    cellIndex(maze, maze.exit.x, maze.exit.y),
  ]);

  if (spec.gate && maze.solution.length > 8) {
    // The gate must seal a bridge passage: one whose removal truly cuts the
    // exit off, so braided loops cannot sneak around the lock. Prefer a
    // bridge near three-fifths along the solution route.
    const ideal = Math.floor(maze.solution.length * 0.58);
    let at = -1;
    let bestGap = Infinity;
    for (let i = 2; i < maze.solution.length - 1; i += 1) {
      const edge = { a: maze.solution[i], b: maze.solution[i + 1] };
      if (bfsPath(maze, maze.start, maze.exit, edge) !== null) continue;
      const gap = Math.abs(i - ideal);
      if (gap < bestGap) {
        bestGap = gap;
        at = i;
      }
    }
    if (at === -1) at = Math.min(maze.solution.length - 2, Math.max(2, ideal));
    maze.gate = { a: maze.solution[at], b: maze.solution[at + 1], locked: true };
    const reach = bfsDistances(maze, maze.start, maze.gate);
    const candidates = [];
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const key = cellIndex(maze, x, y);
        if (taken.has(key) || reach[key] < 4) continue;
        const dead = neighboursOf(maze, x, y).length === 1;
        const score = reach[key] + (dead ? 14 : 0) - (onSolution.has(key) ? 40 : 0) + rng() * 6;
        candidates.push({ x, y, score });
      }
    }
    candidates.sort((p, q) => q.score - p.score);
    if (candidates.length > 0) {
      maze.key = { x: candidates[0].x, y: candidates[0].y };
      taken.add(cellIndex(maze, maze.key.x, maze.key.y));
    } else {
      maze.gate = null; // never ship an unsolvable lock
    }
  }

  const hidingPlaces = shuffleInPlace(rng, maze.deadEnds.slice())
    .sort((p, q) => Number(onSolution.has(cellIndex(maze, p.x, p.y)))
      - Number(onSolution.has(cellIndex(maze, q.x, q.y))));
  const spareCells = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!onSolution.has(cellIndex(maze, x, y))) spareCells.push({ x, y });
    }
  }
  shuffleInPlace(rng, spareCells);
  const spots = [...hidingPlaces, ...spareCells]
    .filter((c) => !taken.has(cellIndex(maze, c.x, c.y)));
  const uniqueSpots = [];
  const seenSpot = new Set();
  for (const spot of spots) {
    const key = cellIndex(maze, spot.x, spot.y);
    if (seenSpot.has(key)) continue;
    seenSpot.add(key);
    uniqueSpots.push(spot);
  }
  maze.flasks = uniqueSpots.slice(0, spec.flasks);
  maze.shards = uniqueSpots.slice(spec.flasks, spec.flasks + spec.shards);
  return maze;
}

// Tile view of the maze for movement and drawing: cells sit on odd tiles,
// passages on the tile between two cells, everything else is stone. A locked
// gate turns its passage tile back into a barrier.
export function tileSize(maze) {
  return { tw: maze.cols * 2 + 1, th: maze.rows * 2 + 1 };
}

export function isWallTile(maze, tx, ty) {
  const { tw, th } = tileSize(maze);
  if (tx < 0 || ty < 0 || tx >= tw || ty >= th) return true;
  const cellX = tx % 2 === 1;
  const cellY = ty % 2 === 1;
  if (cellX && cellY) return false;
  if (!cellX && !cellY) return true;
  if (cellX) { // horizontal passage between the cells above and below
    const cx = (tx - 1) / 2;
    const above = ty / 2 - 1;
    if (above < 0 || above >= maze.rows - 1) return true;
    if (maze.walls[cellIndex(maze, cx, above)] & WALL_S) return true;
    return gateBlocksTile(maze, tx, ty);
  }
  const cy = (ty - 1) / 2;
  const left = tx / 2 - 1;
  if (left < 0 || left >= maze.cols - 1) return true;
  if (maze.walls[cellIndex(maze, left, cy)] & WALL_E) return true;
  return gateBlocksTile(maze, tx, ty);
}

export function gateTile(maze) {
  if (!maze.gate) return null;
  return {
    tx: maze.gate.a.x + maze.gate.b.x + 1,
    ty: maze.gate.a.y + maze.gate.b.y + 1,
  };
}

function gateBlocksTile(maze, tx, ty) {
  if (!maze.gate || !maze.gate.locked) return false;
  const tile = gateTile(maze);
  return tile.tx === tx && tile.ty === ty;
}
