// Canvas rendering of the maze itself: stone walls, corridors that turn
// gold as they are charted, the teal exit portal, items, the brass gate,
// chalk marks, the compass pulse and the lantern keeper. All art is drawn
// in code; there are no image or font assets.

import { FONT_DISPLAY, FONT_TEXT, LAYOUT, PALETTE, RULES, VIEW } from './config.js';
import { tileHash } from './rng.js';
import { cellIndex, gateTile, isWallTile, tileSize } from './maze-gen.js';

export function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawPanel(ctx, x, y, w, h, fill, stroke) {
  roundRectPath(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

export function drawLabel(ctx, text, x, y, size, color, align = 'left', font = FONT_TEXT, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

// Where the tile grid sits inside the maze panel for this depth.
export function mazeGeometry(level) {
  const panel = LAYOUT.mazePanel;
  const inner = { x: panel.x + 18, y: panel.y + 18, w: panel.w - 36, h: panel.h - 36 };
  const { tw, th } = tileSize(level.maze);
  const tile = Math.min(inner.w / tw, inner.h / th);
  return {
    tile,
    tw,
    th,
    x: inner.x + (inner.w - tile * tw) / 2,
    y: inner.y + (inner.h - tile * th) / 2,
  };
}

export function cellAtPoint(level, px, py) {
  const geo = mazeGeometry(level);
  const tx = Math.floor((px - geo.x) / geo.tile);
  const ty = Math.floor((py - geo.y) / geo.tile);
  return { x: Math.floor(tx / 2), y: Math.floor(ty / 2) };
}

function tileExplored(level, tx, ty) {
  const maze = level.maze;
  const cells = [];
  if (tx % 2 === 1 && ty % 2 === 1) cells.push([(tx - 1) / 2, (ty - 1) / 2]);
  else if (tx % 2 === 1) cells.push([(tx - 1) / 2, ty / 2 - 1], [(tx - 1) / 2, ty / 2]);
  else if (ty % 2 === 1) cells.push([tx / 2 - 1, (ty - 1) / 2], [tx / 2, (ty - 1) / 2]);
  return cells.some(([cx, cy]) => cx >= 0 && cy >= 0 && cx < maze.cols && cy < maze.rows
    && level.explored.has(cellIndex(maze, cx, cy)));
}

function drawCorridorsAndWalls(ctx, level, geo) {
  const maze = level.maze;
  for (let ty = 0; ty < geo.th; ty += 1) {
    for (let tx = 0; tx < geo.tw; tx += 1) {
      const px = geo.x + tx * geo.tile;
      const py = geo.y + ty * geo.tile;
      if (isWallTile(maze, tx, ty) && !(maze.gate && maze.gate.locked
        && gateTile(maze).tx === tx && gateTile(maze).ty === ty)) {
        ctx.fillStyle = PALETTE.wall;
        ctx.fillRect(px, py, geo.tile + 0.5, geo.tile + 0.5);
        // Stone speckle, plus a lit edge on every side where stone meets a
        // corridor, so the un-walked route traces clearly even small.
        const speck = tileHash(tx, ty);
        if (speck > 0.55) {
          ctx.fillStyle = 'rgba(154,168,194,0.16)';
          ctx.fillRect(px + geo.tile * (0.2 + speck * 0.5), py + geo.tile * 0.35,
            Math.max(1.5, geo.tile * 0.09), Math.max(1.5, geo.tile * 0.09));
        }
        const edge = Math.max(1.5, geo.tile * 0.09);
        ctx.fillStyle = PALETTE.wallEdge;
        if (!isWallTile(maze, tx, ty - 1)) ctx.fillRect(px, py, geo.tile + 0.5, edge);
        if (!isWallTile(maze, tx, ty + 1)) ctx.fillRect(px, py + geo.tile - edge, geo.tile + 0.5, edge);
        if (!isWallTile(maze, tx - 1, ty)) ctx.fillRect(px, py, edge, geo.tile + 0.5);
        if (!isWallTile(maze, tx + 1, ty)) ctx.fillRect(px + geo.tile - edge, py, edge, geo.tile + 0.5);
      } else {
        const explored = tileExplored(level, tx, ty);
        ctx.fillStyle = explored
          ? (tileHash(tx * 3, ty * 3) > 0.5 ? PALETTE.explored : '#e2b95c')
          : (tileHash(tx * 3, ty * 3) > 0.5 ? PALETTE.corridorDim : '#3a4e73');
        ctx.fillRect(px, py, geo.tile + 0.5, geo.tile + 0.5);
        if (explored) {
          ctx.fillStyle = 'rgba(255,243,205,0.35)';
          ctx.fillRect(px, py, geo.tile + 0.5, Math.max(1, geo.tile * 0.07));
        }
      }
    }
  }
  ctx.strokeStyle = 'rgba(244,169,60,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(geo.x - 1, geo.y - 1, geo.tile * geo.tw + 2, geo.tile * geo.th + 2);
}

function cellCentrePx(geo, cell) {
  return {
    x: geo.x + (cell.x * 2 + 1.5) * geo.tile,
    y: geo.y + (cell.y * 2 + 1.5) * geo.tile,
  };
}

function drawPillLabel(ctx, text, cx, cy, fill, color) {
  ctx.font = `800 13px ${FONT_TEXT}`;
  const w = ctx.measureText(text).width + 22;
  roundRectPath(ctx, cx - w / 2, cy - 12, w, 24, 12);
  ctx.fillStyle = fill;
  ctx.fill();
  drawLabel(ctx, text, cx, cy + 0.5, 13, color, 'center');
  return w;
}

function drawExitPortal(ctx, level, geo, animT) {
  const centre = cellCentrePx(geo, level.maze.exit);
  const pulse = 1 + Math.sin(animT * 3.2) * 0.09;
  const glow = ctx.createRadialGradient(centre.x, centre.y, 2, centre.x, centre.y, geo.tile * 2.6);
  glow.addColorStop(0, 'rgba(47,212,196,0.75)');
  glow.addColorStop(1, 'rgba(47,212,196,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, geo.tile * 2.6, 0, Math.PI * 2);
  ctx.fill();
  for (let ring = 3; ring >= 1; ring -= 1) {
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, geo.tile * 0.3 * ring * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = ring === 1 ? '#d9fffa' : PALETTE.teal;
    ctx.lineWidth = Math.max(2, geo.tile * 0.11);
    ctx.stroke();
  }
  ctx.fillStyle = '#eafffc';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, geo.tile * 0.16 * pulse, 0, Math.PI * 2);
  ctx.fill();
  // The exit label sits inside the maze, clear of the portal rings.
  drawPillLabel(ctx, 'EXIT', centre.x - Math.max(geo.tile * 2.5, 50), centre.y,
    PALETTE.tealDeep, '#eafffc');
}

function drawStartMarker(ctx, level, geo) {
  const centre = cellCentrePx(geo, level.maze.start);
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, geo.tile * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Offset far enough that the pill never half-covers the start marker.
  drawPillLabel(ctx, 'START', centre.x + Math.max(geo.tile * 2.7, 54), centre.y,
    'rgba(16,24,39,0.88)', PALETTE.cream);
}

export function drawKeyIcon(ctx, x, y, size, color = PALETTE.brass) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.16);
  ctx.beginPath();
  ctx.arc(x - size * 0.32, y, size * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + size * 0.62, y);
  ctx.moveTo(x + size * 0.42, y);
  ctx.lineTo(x + size * 0.42, y + size * 0.3);
  ctx.moveTo(x + size * 0.62, y);
  ctx.lineTo(x + size * 0.62, y + size * 0.38);
  ctx.stroke();
}

export function drawFlaskIcon(ctx, x, y, size) {
  ctx.fillStyle = PALETTE.amber;
  roundRectPath(ctx, x - size * 0.3, y - size * 0.05, size * 0.6, size * 0.62, size * 0.18);
  ctx.fill();
  ctx.fillRect(x - size * 0.12, y - size * 0.42, size * 0.24, size * 0.4);
  ctx.fillStyle = PALETTE.cream;
  ctx.fillRect(x - size * 0.16, y - size * 0.52, size * 0.32, size * 0.14);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(x - size * 0.18, y + size * 0.08, size * 0.12, size * 0.4);
}

export function drawShardIcon(ctx, x, y, size, animT = 0) {
  const bob = Math.sin(animT * 2.4 + x * 0.05) * size * 0.06;
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.55 + bob);
  ctx.lineTo(x + size * 0.34, y + bob);
  ctx.lineTo(x, y + size * 0.55 + bob);
  ctx.lineTo(x - size * 0.34, y + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.55 + bob);
  ctx.lineTo(x + size * 0.16, y - size * 0.05 + bob);
  ctx.lineTo(x - size * 0.16, y - size * 0.05 + bob);
  ctx.closePath();
  ctx.fill();
}

function drawItems(ctx, level, geo, animT) {
  const maze = level.maze;
  maze.shards.forEach((shard, i) => {
    if (level.shardsTaken.has(i)) return;
    const c = cellCentrePx(geo, shard);
    drawShardIcon(ctx, c.x, c.y, geo.tile * 0.95, animT);
  });
  maze.flasks.forEach((flask, i) => {
    if (level.flasksTaken.has(i)) return;
    const c = cellCentrePx(geo, flask);
    drawFlaskIcon(ctx, c.x, c.y, geo.tile * 0.95);
  });
  if (maze.key && !level.keyTaken) {
    const c = cellCentrePx(geo, maze.key);
    const glow = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, geo.tile * 1.3);
    glow.addColorStop(0, 'rgba(255,210,122,0.8)');
    glow.addColorStop(1, 'rgba(255,210,122,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, geo.tile * 1.3, 0, Math.PI * 2);
    ctx.fill();
    drawKeyIcon(ctx, c.x, c.y, geo.tile * 1.05, '#8a5a12');
    drawPillLabel(ctx, 'KEY', c.x, c.y - geo.tile * 1.15, 'rgba(16,24,39,0.88)', PALETTE.amberBright);
  }
}

function drawGate(ctx, level, geo) {
  const maze = level.maze;
  if (!maze.gate) return;
  const tile = gateTile(maze);
  const px = geo.x + tile.tx * geo.tile;
  const py = geo.y + tile.ty * geo.tile;
  const horizontalPassage = maze.gate.a.x !== maze.gate.b.x;
  if (!maze.gate.locked) {
    ctx.strokeStyle = 'rgba(216,169,78,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 2, py + 2, geo.tile - 4, geo.tile - 4);
    return;
  }
  ctx.fillStyle = '#3a2c14';
  ctx.fillRect(px, py, geo.tile, geo.tile);
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = Math.max(2.5, geo.tile * 0.13);
  for (let bar = 0; bar < 3; bar += 1) {
    const offset = geo.tile * (0.22 + bar * 0.28);
    ctx.beginPath();
    if (horizontalPassage) {
      ctx.moveTo(px + offset, py - geo.tile * 0.25);
      ctx.lineTo(px + offset, py + geo.tile * 1.25);
    } else {
      ctx.moveTo(px - geo.tile * 0.25, py + offset);
      ctx.lineTo(px + geo.tile * 1.25, py + offset);
    }
    ctx.stroke();
  }
  // Padlock at the centre of the bars.
  const cx = px + geo.tile / 2;
  const cy = py + geo.tile / 2;
  ctx.fillStyle = PALETTE.amberBright;
  roundRectPath(ctx, cx - geo.tile * 0.26, cy - geo.tile * 0.05, geo.tile * 0.52, geo.tile * 0.44, 3);
  ctx.fill();
  ctx.strokeStyle = PALETTE.amberBright;
  ctx.lineWidth = Math.max(2, geo.tile * 0.1);
  ctx.beginPath();
  ctx.arc(cx, cy - geo.tile * 0.05, geo.tile * 0.2, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  ctx.beginPath();
  ctx.arc(cx, cy + geo.tile * 0.16, Math.max(1.6, geo.tile * 0.07), 0, Math.PI * 2);
  ctx.fill();
  const labelX = horizontalPassage ? cx : cx + geo.tile * 2.4;
  const labelY = horizontalPassage ? cy - geo.tile * 1.7 : cy;
  drawPillLabel(ctx, 'LOCKED GATE', labelX, labelY, 'rgba(58,44,20,0.94)', PALETTE.amberBright);
}

function drawChalk(ctx, level, geo) {
  ctx.strokeStyle = 'rgba(247,239,220,0.92)';
  ctx.lineWidth = Math.max(2, geo.tile * 0.12);
  ctx.lineCap = 'round';
  for (const key of level.chalk) {
    const cell = { x: key % level.maze.cols, y: Math.floor(key / level.maze.cols) };
    const c = cellCentrePx(geo, cell);
    const s = geo.tile * 0.42;
    ctx.beginPath();
    ctx.moveTo(c.x - s, c.y - s);
    ctx.lineTo(c.x + s, c.y + s);
    ctx.moveTo(c.x + s, c.y - s);
    ctx.lineTo(c.x - s, c.y + s);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

// The lit true-route trail a pulse leaves ahead of the keeper: a glowing
// teal line through the next cells, fading as the pulse timer runs out.
function drawPulseTrail(ctx, level, geo) {
  if (level.pulseTimer <= 0 || !level.pulseTrail || level.pulseTrail.length === 0) return;
  const fade = 0.3 + 0.7 * (level.pulseTimer / RULES.pulseSeconds);
  const points = [{
    x: geo.x + level.player.x * geo.tile,
    y: geo.y + level.player.y * geo.tile,
  }, ...level.pulseTrail.map((cell) => cellCentrePx(geo, cell))];
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, style] of [
    [geo.tile * 0.46, `rgba(47,212,196,${0.45 * fade})`],
    [geo.tile * 0.2, `rgba(217,255,250,${0.9 * fade})`],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(47,212,196,${0.95 * fade})`;
  for (const point of points.slice(1)) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, geo.tile * 0.17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
}

function drawCompassPulse(ctx, level, geo) {
  if (level.pulseTimer <= 0) return;
  const progress = 1 - level.pulseTimer / RULES.pulseSeconds;
  const playerPx = {
    x: geo.x + level.player.x * geo.tile,
    y: geo.y + level.player.y * geo.tile,
  };
  const exitPx = cellCentrePx(geo, level.maze.exit);
  const radius = geo.tile * (0.9 + progress * 6.5);
  ctx.strokeStyle = `rgba(47,212,196,${0.85 * (1 - progress) + 0.15})`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(playerPx.x, playerPx.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  const angle = Math.atan2(exitPx.y - playerPx.y, exitPx.x - playerPx.x);
  const ax = playerPx.x + Math.cos(angle) * radius;
  const ay = playerPx.y + Math.sin(angle) * radius;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-8, -10);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  drawPillLabel(ctx, 'EXIT THAT WAY', ax, ay - 26, PALETTE.tealDeep, '#eafffc');
}

function drawKeeper(ctx, level, geo, animT) {
  const px = geo.x + level.player.x * geo.tile;
  const py = geo.y + level.player.y * geo.tile;
  const size = geo.tile * 1.3; // big enough to find at thumbnail size
  const bob = level.player.moving ? Math.sin(animT * 11) * size * 0.045 : Math.sin(animT * 2) * size * 0.02;
  // Lantern light spilling over the charted gold.
  const glow = ctx.createRadialGradient(px, py, 2, px, py, geo.tile * 3.4);
  glow.addColorStop(0, 'rgba(255,196,86,0.5)');
  glow.addColorStop(0.55, 'rgba(244,169,60,0.18)');
  glow.addColorStop(1, 'rgba(244,169,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, geo.tile * 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Shadow, cloak, hood, face.
  ctx.fillStyle = 'rgba(6,10,18,0.45)';
  ctx.beginPath();
  ctx.ellipse(px, py + size * 0.52, size * 0.42, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath();
  ctx.moveTo(px, py - size * 0.62 + bob);
  ctx.quadraticCurveTo(px + size * 0.52, py - size * 0.1 + bob, px + size * 0.44, py + size * 0.52);
  ctx.lineTo(px - size * 0.44, py + size * 0.52);
  ctx.quadraticCurveTo(px - size * 0.52, py - size * 0.1 + bob, px, py - size * 0.62 + bob);
  ctx.fill();
  // Cream outline so the keeper reads against gold and stone alike.
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = Math.max(2, size * 0.07);
  ctx.stroke();
  ctx.fillStyle = '#96503c';
  ctx.beginPath();
  ctx.arc(px, py - size * 0.34 + bob, size * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(247,239,220,0.85)';
  ctx.lineWidth = Math.max(1.6, size * 0.05);
  ctx.stroke();
  ctx.fillStyle = '#f2c99b';
  ctx.beginPath();
  ctx.arc(px, py - size * 0.3 + bob, size * 0.23, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b1c12';
  ctx.beginPath();
  ctx.arc(px - size * 0.08, py - size * 0.32 + bob, Math.max(1.3, size * 0.035), 0, Math.PI * 2);
  ctx.arc(px + size * 0.08, py - size * 0.32 + bob, Math.max(1.3, size * 0.035), 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out toward the facing side.
  const lx = px + level.player.facing * size * 0.58;
  const ly = py + size * 0.08 + bob;
  ctx.strokeStyle = '#5a3a16';
  ctx.lineWidth = Math.max(1.6, size * 0.07);
  ctx.beginPath();
  ctx.moveTo(px + level.player.facing * size * 0.3, py + size * 0.05 + bob);
  ctx.lineTo(lx, ly - size * 0.22);
  ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRectPath(ctx, lx - size * 0.17, ly - size * 0.24, size * 0.34, size * 0.46, 3);
  ctx.fill();
  ctx.fillStyle = PALETTE.amberBright;
  roundRectPath(ctx, lx - size * 0.11, ly - size * 0.16, size * 0.22, size * 0.3, 2);
  ctx.fill();
}

export function drawBackground(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, '#141f33');
  gradient.addColorStop(1, PALETTE.ink);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function drawMazeScene(ctx, run, animT) {
  const level = run.level;
  const panel = LAYOUT.mazePanel;
  drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, PALETTE.inkDeep, 'rgba(154,168,194,0.35)');
  const geo = mazeGeometry(level);
  drawCorridorsAndWalls(ctx, level, geo);
  drawPulseTrail(ctx, level, geo);
  drawChalk(ctx, level, geo);
  drawItems(ctx, level, geo, animT);
  drawGate(ctx, level, geo);
  drawStartMarker(ctx, level, geo);
  drawExitPortal(ctx, level, geo, animT);
  drawCompassPulse(ctx, level, geo);
  drawKeeper(ctx, level, geo, animT);
  if (level.messageTimer > 0 && level.message) {
    ctx.font = `700 16px ${FONT_TEXT}`;
    const w = Math.min(panel.w - 60, ctx.measureText(level.message).width + 44);
    const x = panel.x + (panel.w - w) / 2;
    const y = panel.y + panel.h - 52;
    roundRectPath(ctx, x, y, w, 38, 19);
    ctx.fillStyle = 'rgba(11,17,30,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,169,60,0.65)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawLabel(ctx, level.message, panel.x + panel.w / 2, y + 20, 16, PALETTE.cream, 'center');
  }
}

export { FONT_DISPLAY, FONT_TEXT };
