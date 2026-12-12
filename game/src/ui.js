// Broadcast-style interface: one HUD strip, a parchment map panel with a
// legend and tool buttons, and designed cards for title, pause, finish,
// victory and game over. Every draw returns its clickable buttons.

import { DEPTHS, FONT_DISPLAY, FONT_TEXT, LAYOUT, PALETTE, VIEW, formatTime } from './config.js';
import { cellIndex } from './maze-gen.js';
import { chartedPercent } from './world.js';
import {
  drawFlaskIcon, drawKeyIcon, drawLabel, drawPanel, drawShardIcon, roundRectPath,
} from './render.js';

export function drawButton(ctx, button, primary = false) {
  roundRectPath(ctx, button.x, button.y, button.w, button.h, button.h / 2);
  if (primary) {
    ctx.fillStyle = PALETTE.amber;
    ctx.fill();
    drawLabel(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1,
      17, '#241503', 'center');
  } else {
    ctx.fillStyle = 'rgba(247,239,220,0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,239,220,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawLabel(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 + 1,
      15, PALETTE.cream, 'center');
  }
  return button;
}

function hudSegment(ctx, label, value, x, y, valueColor = PALETTE.cream) {
  drawLabel(ctx, label, x, y - 13, 11, PALETTE.slate, 'left');
  drawLabel(ctx, value, x, y + 13, 24, valueColor, 'left', FONT_DISPLAY, 700);
}

export function drawHud(ctx, run) {
  const level = run.level;
  const hud = LAYOUT.hud;
  drawPanel(ctx, hud.x, hud.y, hud.w, hud.h, 'rgba(11,17,30,0.94)', 'rgba(244,169,60,0.45)');
  const midY = hud.y + hud.h / 2;
  drawLabel(ctx, 'LANTERN', hud.x + 22, midY - 12, 21, PALETTE.amberBright, 'left', FONT_DISPLAY, 700);
  drawLabel(ctx, 'LABYRINTH', hud.x + 22, midY + 13, 21, PALETTE.cream, 'left', FONT_DISPLAY, 700);
  const divider = (x) => {
    ctx.strokeStyle = 'rgba(154,168,194,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, hud.y + 10);
    ctx.lineTo(x, hud.y + hud.h - 10);
    ctx.stroke();
  };
  divider(hud.x + 168);
  hudSegment(ctx, `DEPTH — ${level.spec.name.toUpperCase()}`,
    `${level.spec.depth} / ${DEPTHS.length}`, hud.x + 188, midY);
  divider(hud.x + 430);
  hudSegment(ctx, 'TIME', formatTime(level.time), hud.x + 450, midY);
  divider(hud.x + 590);
  hudSegment(ctx, 'STEPS', String(level.steps), hud.x + 610, midY);
  divider(hud.x + 716);
  // Lantern oil: the run's clock you can feel.
  drawLabel(ctx, 'LANTERN OIL', hud.x + 736, midY - 13, 11, PALETTE.slate, 'left');
  const barX = hud.x + 736;
  const barW = 168;
  roundRectPath(ctx, barX, midY + 2, barW, 16, 8);
  ctx.fillStyle = 'rgba(154,168,194,0.25)';
  ctx.fill();
  const oilFrac = Math.max(0, Math.min(1, level.oil / 100));
  if (oilFrac > 0.01) {
    roundRectPath(ctx, barX, midY + 2, Math.max(16, barW * oilFrac), 16, 8);
    ctx.fillStyle = level.oil < 25 ? PALETTE.danger : PALETTE.amber;
    ctx.fill();
  }
  drawLabel(ctx, `${Math.ceil(level.oil)}%`, barX + barW + 10, midY + 11, 17,
    level.oil < 25 ? PALETTE.danger : PALETTE.amberBright, 'left');
  divider(hud.x + 964);
  drawShardIcon(ctx, hud.x + 988, midY + 8, 20);
  hudSegment(ctx, 'INK SHARDS',
    `${level.shardsTaken.size} / ${level.maze.shards.length}`, hud.x + 1008, midY);
  divider(hud.x + 1104);
  const keyText = !level.maze.gate ? '—'
    : level.hasKey && level.maze.gate.locked ? 'HELD'
      : !level.maze.gate.locked ? 'OPEN' : 'FIND IT';
  drawKeyIcon(ctx, hud.x + 1122, midY + 10, 22,
    keyText === 'FIND IT' ? PALETTE.slate : PALETTE.brass);
  hudSegment(ctx, 'BRASS KEY', keyText, hud.x + 1142, midY,
    keyText === 'HELD' ? PALETTE.amberBright : PALETTE.cream);
}

function drawMinimap(ctx, run, x, y, w) {
  const level = run.level;
  const maze = level.maze;
  drawPanel(ctx, x, y, w, 300, PALETTE.parchment, PALETTE.parchmentDim);
  drawLabel(ctx, 'PARCHMENT MAP', x + 16, y + 26, 13.5, '#4a3512', 'left');
  const charted = chartedPercent(level);
  roundRectPath(ctx, x + w - 112, y + 12, 96, 28, 14);
  ctx.fillStyle = '#4a3512';
  ctx.fill();
  drawLabel(ctx, `${charted}% CHARTED`, x + w - 64, y + 27, 12, PALETTE.parchment, 'center');
  const gridW = w - 36;
  const gridH = 196;
  const cell = Math.min(gridW / maze.cols, gridH / maze.rows);
  const gx = x + (w - cell * maze.cols) / 2;
  const gy = y + 52 + (gridH - cell * maze.rows) / 2;
  for (let cy = 0; cy < maze.rows; cy += 1) {
    for (let cx = 0; cx < maze.cols; cx += 1) {
      const explored = level.explored.has(cellIndex(maze, cx, cy));
      ctx.fillStyle = explored ? '#d9a94e' : 'rgba(74,53,18,0.13)';
      ctx.fillRect(gx + cx * cell, gy + cy * cell, cell, cell);
      const walls = maze.walls[cellIndex(maze, cx, cy)];
      ctx.strokeStyle = 'rgba(74,53,18,0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (walls & 1) { ctx.moveTo(gx + cx * cell, gy + cy * cell); ctx.lineTo(gx + (cx + 1) * cell, gy + cy * cell); }
      if (walls & 2) { ctx.moveTo(gx + (cx + 1) * cell, gy + cy * cell); ctx.lineTo(gx + (cx + 1) * cell, gy + (cy + 1) * cell); }
      if (walls & 4) { ctx.moveTo(gx + cx * cell, gy + (cy + 1) * cell); ctx.lineTo(gx + (cx + 1) * cell, gy + (cy + 1) * cell); }
      if (walls & 8) { ctx.moveTo(gx + cx * cell, gy + cy * cell); ctx.lineTo(gx + cx * cell, gy + (cy + 1) * cell); }
      ctx.stroke();
    }
  }
  const dot = (cellPos, color, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(gx + (cellPos.x + 0.5) * cell, gy + (cellPos.y + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(maze.exit, PALETTE.tealDeep, Math.max(3.5, cell * 0.34));
  if (maze.key && !level.keyTaken
    && level.explored.has(cellIndex(maze, maze.key.x, maze.key.y))) {
    dot(maze.key, '#8a5a12', Math.max(3, cell * 0.28));
  }
  ctx.strokeStyle = '#4a3512';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(gx + (maze.start.x + 0.5) * cell, gy + (maze.start.y + 0.5) * cell,
    Math.max(3.5, cell * 0.32), 0, Math.PI * 2);
  ctx.stroke();
  dot(level.cell, '#b3540e', Math.max(4, cell * 0.38));
  ctx.strokeStyle = '#fff7e0';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(gx + (level.cell.x + 0.5) * cell, gy + (level.cell.y + 0.5) * cell,
    Math.max(4, cell * 0.38), 0, Math.PI * 2);
  ctx.stroke();
  drawLabel(ctx, 'Gold fills in as you walk. Teal is the exit.',
    x + w / 2, y + 276, 13, '#6b5222', 'center', FONT_TEXT, 600);
}

function drawLegend(ctx, x, y, w) {
  drawPanel(ctx, x, y, w, 156, 'rgba(11,17,30,0.9)', 'rgba(154,168,194,0.3)');
  drawLabel(ctx, 'FIELD GUIDE', x + 18, y + 20, 13, PALETTE.slate, 'left');
  // Short lines only: every row must fit inside the panel with margin.
  const rows = [
    ['exit', 'Teal portal — the way out'],
    ['key', 'Key opens the locked gate'],
    ['flask', 'Flask refills oil +18'],
    ['shard', 'Shard grants +1 pulse'],
    ['pulse', 'Pulse lights the true route'],
    ['chalk', 'Click a cell to chalk it'],
  ];
  rows.forEach(([kind, text], i) => {
    const ry = y + 44 + i * 19.5;
    const ix = x + 30;
    if (kind === 'exit') {
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(ix, ry, 7.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(ix, ry, 3.2, 0, Math.PI * 2); ctx.stroke();
    } else if (kind === 'key') drawKeyIcon(ctx, ix, ry, 19);
    else if (kind === 'flask') drawFlaskIcon(ctx, ix, ry, 18);
    else if (kind === 'shard') drawShardIcon(ctx, ix, ry, 17);
    else if (kind === 'pulse') {
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(ix, ry, 7.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = PALETTE.teal;
      ctx.beginPath(); ctx.arc(ix, ry, 2.6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = PALETTE.cream;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ix - 5.5, ry - 5.5); ctx.lineTo(ix + 5.5, ry + 5.5);
      ctx.moveTo(ix + 5.5, ry - 5.5); ctx.lineTo(ix - 5.5, ry + 5.5);
      ctx.stroke();
    }
    drawLabel(ctx, text, x + 52, ry, 13, PALETTE.cream, 'left', FONT_TEXT, 600);
  });
}

export function drawSidePanel(ctx, run, muted) {
  const panel = LAYOUT.sidePanel;
  const level = run.level;
  drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, 'rgba(16,24,39,0.72)', 'rgba(154,168,194,0.28)');
  const x = panel.x + 20;
  const w = panel.w - 40;
  drawMinimap(ctx, run, x, panel.y + 20, w);
  drawLegend(ctx, x, panel.y + 332, w);
  const buttons = [];
  const pulseButton = {
    id: 'pulse', x, y: panel.y + 500, w, h: 48,
    label: `COMPASS PULSE · ${level.pulsesLeft} LEFT`,
  };
  buttons.push(drawButton(ctx, pulseButton, level.pulsesLeft > 0));
  const half = (w - 12) / 2;
  buttons.push(drawButton(ctx, { id: 'pause', x, y: panel.y + 560, w: half, h: 42, label: 'PAUSE  (P)' }));
  buttons.push(drawButton(ctx, {
    id: 'mute', x: x + half + 12, y: panel.y + 560, w: half, h: 42,
    label: muted ? 'SOUND OFF' : 'SOUND ON',
  }));
  drawLabel(ctx, 'WASD move · Space pulses · click chalks',
    panel.x + panel.w / 2, panel.y + 630, 13, PALETTE.slate, 'center', FONT_TEXT, 600);
  drawLabel(ctx, 'Wrong turns burn oil — deeper, more.',
    panel.x + panel.w / 2, panel.y + 654, 13, PALETTE.slate, 'center', FONT_TEXT, 600);
  return buttons;
}

function dimScene(ctx) {
  ctx.fillStyle = 'rgba(7,11,20,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

// Cards sit centred over the maze panel only, with the whole scene dimmed
// uniformly behind them, so they never straddle the side panel.
function cardShell(ctx, w, h) {
  dimScene(ctx);
  const panel = LAYOUT.mazePanel;
  const cx = panel.x + panel.w / 2;
  const x = cx - w / 2;
  const y = (VIEW.height - h) / 2;
  roundRectPath(ctx, x, y, w, h, 22);
  ctx.fillStyle = '#16213a';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,169,60,0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, w, h, cx };
}

function statRows(ctx, rows, cx, startY, rowH = 40) {
  rows.forEach(([label, value], i) => {
    const y = startY + i * rowH;
    drawLabel(ctx, label, cx - 190, y, 14, PALETTE.slate, 'left');
    drawLabel(ctx, value, cx + 190, y, 21, PALETTE.cream, 'right', FONT_DISPLAY, 700);
    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(154,168,194,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 190, y + rowH / 2);
      ctx.lineTo(cx + 190, y + rowH / 2);
      ctx.stroke();
    }
  });
}

function drawStars(ctx, cx, y, earned) {
  for (let i = 0; i < 3; i += 1) {
    const x = cx + (i - 1) * 64;
    const r = i === 1 ? 27 : 22;
    ctx.beginPath();
    for (let point = 0; point < 10; point += 1) {
      const radius = point % 2 === 0 ? r : r * 0.45;
      const angle = -Math.PI / 2 + (point * Math.PI) / 5;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = i < earned ? PALETTE.amber : 'rgba(154,168,194,0.3)';
    ctx.fill();
  }
}

export function drawTitleCard(ctx) {
  const card = cardShell(ctx, 720, 600);
  const cx = card.cx;
  drawLabel(ctx, 'A MAZE OF FIVE DEPTHS', cx, card.y + 48, 14, PALETTE.teal, 'center');
  drawLabel(ctx, 'Lantern Labyrinth', cx, card.y + 96, 58, PALETTE.cream, 'center', FONT_DISPLAY, 700);
  drawLabel(ctx, 'Chart each maze in gold. Mind the oil. Find the teal door.',
    cx, card.y + 140, 17, PALETTE.slate, 'center', FONT_TEXT, 600);
  const lines = [
    ['MOVE', 'WASD or arrow keys — corridors turn gold as you chart them.'],
    ['OIL', 'Wrong turns burn oil, more deeper down; flasks refill +18.'],
    ['KEY', 'From Depth 2, fetch the brass key before the locked gate.'],
    ['PULSE', 'Space lights the next cells of the true route.'],
    ['EXIT', 'Reach the teal EXIT before the oil runs out.'],
  ];
  lines.forEach(([tag, text], i) => {
    const y = card.y + 192 + i * 40;
    roundRectPath(ctx, card.x + 64, y - 15, 74, 30, 15);
    ctx.fillStyle = 'rgba(244,169,60,0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,169,60,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawLabel(ctx, tag, card.x + 101, y + 0.5, 13, PALETTE.amberBright, 'center');
    drawLabel(ctx, text, card.x + 158, y, 16, PALETTE.cream, 'left', FONT_TEXT, 600);
  });
  drawLabel(ctx, DEPTHS.map((d) => `${d.depth}. ${d.name}`).join('   ·   '),
    cx, card.y + 414, 13.5, PALETTE.slate, 'center', FONT_TEXT, 600);
  const start = { id: 'start', x: cx - 170, y: card.y + 448, w: 340, h: 58, label: 'START THE DESCENT' };
  drawButton(ctx, start, true);
  drawLabel(ctx, 'Click chalks a cell · shards add pulses · P pauses · M mutes',
    cx, card.y + 544, 13.5, PALETTE.slate, 'center', FONT_TEXT, 600);
  return [start];
}

export function drawFinishCard(ctx, run, result) {
  const card = cardShell(ctx, 580, 452);
  const cx = card.cx;
  drawLabel(ctx, `DEPTH ${result.depth} CLEARED`, cx, card.y + 46, 15, PALETTE.teal, 'center');
  drawLabel(ctx, result.name, cx, card.y + 88, 42, PALETTE.cream, 'center', FONT_DISPLAY, 700);
  drawStars(ctx, cx, card.y + 144, result.stars);
  statRows(ctx, [
    ['TIME', formatTime(result.time)],
    ['STEPS', String(result.steps)],
    ['INK SHARDS', `${result.shards} / ${result.shardsTotal}`],
    ['MAP CHARTED', `${result.charted}%`],
  ], cx, card.y + 204, 38);
  const last = result.depth >= DEPTHS.length;
  const next = {
    id: 'next', x: cx - 160, y: card.y + 362, w: 320, h: 56,
    label: last ? 'SEE THE DAWN' : `DESCEND TO DEPTH ${result.depth + 1}`,
  };
  drawButton(ctx, next, true);
  return [next];
}

export function drawVictoryCard(ctx, run) {
  const card = cardShell(ctx, 620, 580);
  const cx = card.cx;
  drawLabel(ctx, 'ALL FIVE DEPTHS CHARTED', cx, card.y + 50, 15, PALETTE.teal, 'center');
  drawLabel(ctx, 'The Last Lantern', cx, card.y + 94, 46, PALETTE.cream, 'center', FONT_DISPLAY, 700);
  drawLabel(ctx, 'You carried the light all the way down — and back up.',
    cx, card.y + 134, 16, PALETTE.slate, 'center', FONT_TEXT, 600);
  statRows(ctx, [
    ['TOTAL TIME', formatTime(run.totalTime)],
    ['TOTAL STEPS', String(run.totalSteps)],
    ['INK SHARDS', String(run.totalShards)],
  ], cx, card.y + 188);
  run.results.forEach((result, i) => {
    const y = card.y + 316 + i * 30;
    drawLabel(ctx, `Depth ${result.depth} — ${result.name}`, cx - 210, y, 14.5,
      PALETTE.cream, 'left', FONT_TEXT, 600);
    drawLabel(ctx, `${formatTime(result.time)} · ${result.steps} steps · ${'★'.repeat(result.stars)}`,
      cx + 210, y, 14.5, PALETTE.amberBright, 'right', FONT_TEXT, 700);
  });
  const again = { id: 'again', x: cx - 150, y: card.y + 486, w: 300, h: 54, label: 'PLAY AGAIN' };
  drawButton(ctx, again, true);
  return [again];
}

export function drawGameOverCard(ctx, run) {
  const card = cardShell(ctx, 560, 470);
  const cx = card.cx;
  const level = run.level;
  drawLabel(ctx, 'THE OIL IS GONE', cx, card.y + 56, 15, PALETTE.danger, 'center');
  drawLabel(ctx, 'The Lantern Dies', cx, card.y + 102, 44, PALETTE.cream, 'center', FONT_DISPLAY, 700);
  drawLabel(ctx, `Depth ${level.spec.depth} kept its secret — this time.`,
    cx, card.y + 144, 16, PALETTE.slate, 'center', FONT_TEXT, 600);
  statRows(ctx, [
    ['SURVIVED', formatTime(level.time)],
    ['STEPS', String(level.steps)],
    ['MAP CHARTED', `${chartedPercent(level)}%`],
  ], cx, card.y + 204);
  const retry = { id: 'retry', x: cx - 150, y: card.y + 352, w: 300, h: 54, label: 'RETRY THIS DEPTH' };
  drawButton(ctx, retry, true);
  return [retry];
}

export function drawPauseCard(ctx, muted) {
  const card = cardShell(ctx, 440, 420);
  const cx = card.cx;
  drawLabel(ctx, 'PAUSED', cx, card.y + 64, 40, PALETTE.cream, 'center', FONT_DISPLAY, 700);
  drawLabel(ctx, 'The lantern waits, patiently.', cx, card.y + 104, 15,
    PALETTE.slate, 'center', FONT_TEXT, 600);
  const buttons = [
    { id: 'resume', x: cx - 140, y: card.y + 140, w: 280, h: 52, label: 'RESUME' },
    { id: 'restart', x: cx - 140, y: card.y + 208, w: 280, h: 52, label: 'RESTART DEPTH' },
    {
      id: 'mute', x: cx - 140, y: card.y + 276, w: 280, h: 52,
      label: muted ? 'SOUND: OFF' : 'SOUND: ON',
    },
  ];
  drawButton(ctx, buttons[0], true);
  drawButton(ctx, buttons[1]);
  drawButton(ctx, buttons[2]);
  return buttons;
}
