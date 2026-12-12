// Solvability proof for every depth: the exit is reachable, the brass key
// is reachable without crossing its locked gate, and opening the gate
// keeps the exit reachable. Plus the tool economy: pulse trail, shard
// charges, flask and dead-end oil values, and the gate's cell rule.
// Run: node tests/maze.test.mjs
import assert from 'node:assert/strict';
import { DEPTHS, RULES, deadEndOilCost } from '../game/src/config.js';
import { seedForDepth } from '../game/src/rng.js';
import {
  bfsPath, cellCenterTile, cellIndex, gateTile, generateMaze,
} from '../game/src/maze-gen.js';
import {
  EVENT_GATE_LOCKED, EVENT_GATE_OPEN, createRun, fireCompassPulse,
  startDepth, updateWorld,
} from '../game/src/world.js';

let checked = 0;
for (const baseSeed of [1, 7, 42, 12345, 987654321]) {
  for (const spec of DEPTHS) {
    const maze = generateMaze(spec, seedForDepth(baseSeed, spec.depth));
    const label = `seed ${baseSeed} depth ${spec.depth}`;
    assert.ok(maze.solution.length > 4, `${label}: solution exists`);
    assert.ok(bfsPath(maze, maze.start, maze.exit), `${label}: exit reachable`);
    assert.equal(maze.shards.length, spec.shards, `${label}: shard count`);
    assert.equal(maze.flasks.length, spec.flasks, `${label}: flask count`);
    const spots = [...maze.shards, ...maze.flasks, ...(maze.key ? [maze.key] : [])];
    const unique = new Set(spots.map((c) => `${c.x},${c.y}`));
    assert.equal(unique.size, spots.length, `${label}: items never share a cell`);
    if (spec.gate) {
      assert.ok(maze.gate, `${label}: gate placed`);
      assert.ok(maze.key, `${label}: key placed`);
      assert.ok(
        bfsPath(maze, maze.start, maze.key, maze.gate),
        `${label}: key reachable without crossing the locked gate`,
      );
      assert.equal(
        bfsPath(maze, maze.start, maze.exit, maze.gate),
        null,
        `${label}: locked gate truly blocks the exit`,
      );
      maze.gate.locked = false;
      assert.ok(bfsPath(maze, maze.start, maze.exit), `${label}: exit reachable once gate opens`);
    } else {
      assert.equal(maze.gate, null, `${label}: depth 1 has no gate`);
    }
    checked += 1;
  }
}
console.log(`maze.test: ${checked} depth/seed combinations solvable, key-before-gate order holds`);

// --- Tool economy and gate rule (Depth 2, seed 7) ---
assert.equal(RULES.flaskOil, 18, 'flask refills +18');
assert.equal(deadEndOilCost(1), 4, 'dead-end cost on Depth 1 is 3+1');
assert.equal(deadEndOilCost(5), 8, 'dead-end cost on Depth 5 is 3+5');

function freshLevel() {
  const run = createRun(7);
  return { run, level: startDepth(run, 1) };
}

// Teleport the keeper into a cell and let one zero-length frame register it.
function enter(run, level, cell) {
  const tile = cellCenterTile(cell);
  level.player.x = tile.tx + 0.5;
  level.player.y = tile.ty + 0.5;
  return updateWorld(run, 0, { x: 0, y: 0 });
}

{
  // Pulse lights the next six true-route cells, toward the key while the
  // gate is locked and the key is not held.
  const { level } = freshLevel();
  const before = level.pulsesLeft;
  assert.ok(fireCompassPulse(level), 'pulse fires');
  assert.equal(level.pulsesLeft, before - 1, 'pulse spends one charge');
  assert.equal(level.pulseTrail.length, RULES.pulseTrailCells, 'trail lights six cells');
  let from = level.cell;
  for (const cell of level.pulseTrail) {
    assert.equal(Math.abs(cell.x - from.x) + Math.abs(cell.y - from.y), 1,
      'trail cells form a connected route');
    from = cell;
  }
  const keyDist = (c) => bfsPath(level.maze, c, level.maze.key, level.maze.gate).length;
  assert.ok(keyDist(from) < keyDist(level.cell), 'trail heads toward the key');
}

{
  // Shard grants +1 pulse; flask refills exactly +18; a first dead end on
  // Depth 2 burns 3+2 = 5 oil.
  const { run, level } = freshLevel();
  const pulses = level.pulsesLeft;
  enter(run, level, level.maze.shards[0]);
  assert.equal(level.pulsesLeft, pulses + 1, 'shard grants +1 pulse');
  level.oil = 50;
  // Flask cells are dead ends; mark it visited so only the refill counts.
  level.visitedDeadEnds.add(cellIndex(level.maze, level.maze.flasks[0].x, level.maze.flasks[0].y));
  enter(run, level, level.maze.flasks[0]);
  assert.equal(level.oil, 68, 'flask refills +18');
  const itemCells = new Set([...level.maze.shards, ...level.maze.flasks, level.maze.key]
    .map((c) => `${c.x},${c.y}`));
  const deadEnd = level.maze.deadEnds.find((c) => !itemCells.has(`${c.x},${c.y}`));
  level.oil = 100;
  enter(run, level, deadEnd);
  assert.equal(level.oil, 95, 'Depth 2 dead end burns 5 oil');
}

{
  // Gate: proximity to the bars does nothing; standing in a gate cell
  // without the key rattles it; with the key it opens.
  const { run, level } = freshLevel();
  const tile = gateTile(level.maze);
  level.hasKey = true;
  // Beside the gate tile, within the old proximity box but in neither
  // gate cell: must not open.
  level.player.x = tile.tx + 0.5 + (level.maze.gate.a.x !== level.maze.gate.b.x ? 0 : 1.1);
  level.player.y = tile.ty + 0.5 + (level.maze.gate.a.x !== level.maze.gate.b.x ? 1.1 : 0);
  updateWorld(run, 0, { x: 0, y: 0 });
  assert.ok(level.maze.gate.locked, 'passing near the gate does not open it');
  level.hasKey = false;
  level.bumpCooldown = 0;
  const lockedEvents = enter(run, level, level.maze.gate.a);
  assert.ok(lockedEvents & EVENT_GATE_LOCKED, 'gate cell without key rattles');
  assert.ok(level.maze.gate.locked, 'gate stays locked without the key');
  level.hasKey = true;
  const openEvents = updateWorld(run, 0, { x: 0, y: 0 });
  assert.ok(openEvents & EVENT_GATE_OPEN, 'gate cell with key opens');
  assert.equal(level.maze.gate.locked, false, 'gate is open');
}

console.log('maze.test: pulse trail, shard/flask/dead-end values, gate cell rule hold');
