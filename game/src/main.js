// Lantern Labyrinth shell: boots the canvas, owns the screen state machine
// (title, play, pause, finish, victory, game over), turns world events into
// sound, and routes keyboard and mouse actions. Rules live in world.js.

import { VIEW } from './config.js';
import {
  EVENT_BUMP, EVENT_DEAD_END, EVENT_EXIT, EVENT_FLASK, EVENT_GATE_LOCKED,
  EVENT_GATE_OPEN, EVENT_KEY, EVENT_OIL_EMPTY, EVENT_SHARD, EVENT_STEP,
  createRun, fireCompassPulse, recordDepthResult, startDepth, toggleChalk,
  updateWorld,
} from './world.js';
import { cellAtPoint, drawBackground, drawMazeScene } from './render.js';
import {
  drawFinishCard, drawGameOverCard, drawHud, drawPauseCard, drawSidePanel,
  drawTitleCard, drawVictoryCard,
} from './ui.js';
import { createInput } from './input.js';
import { ensureAudio, isMuted, sounds, toggleMute } from './audio.js';
import { stageDemoScene } from './demo.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
const baseSeed = Number.isFinite(seedParam) && seedParam > 0
  ? Math.floor(seedParam)
  : Math.floor(Math.random() * 1000000000) + 1;

let run = createRun(baseSeed);
let screen = 'title';
let lastResult = null;
let buttons = [];
let animT = 0;
let lastTimestamp = null;
const frozen = Boolean(shotName);

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

function setScreen(next) {
  screen = next;
  const level = run.level;
  if (next === 'title') announce('Lantern Labyrinth. Press Enter or click Start the Descent.');
  else if (next === 'play') announce(`Depth ${level.spec.depth}, ${level.spec.name}. Find the teal exit.`);
  else if (next === 'pause') announce('Paused.');
  else if (next === 'finish') announce(`Depth cleared in ${Math.round(lastResult.time)} seconds.`);
  else if (next === 'victory') announce('All five depths charted. You win.');
  else if (next === 'gameover') announce('The lantern oil ran out. Retry this depth.');
}

function beginRun() {
  run = createRun(baseSeed);
  lastResult = null;
  startDepth(run, 0);
  setScreen('play');
}

function nextDepth() {
  if (run.depthIndex >= 4) {
    setScreen('victory');
    return;
  }
  startDepth(run, run.depthIndex + 1);
  setScreen('play');
}

function retryDepth() {
  startDepth(run, run.depthIndex);
  setScreen('play');
}

function playEventSounds(events) {
  if (events & EVENT_EXIT) sounds.exit();
  else if (events & EVENT_OIL_EMPTY) sounds.oilEmpty();
  else if (events & EVENT_GATE_OPEN) sounds.gateOpen();
  else if (events & EVENT_GATE_LOCKED) sounds.gateLocked();
  else if (events & EVENT_KEY) sounds.key();
  else if (events & EVENT_FLASK) sounds.flask();
  else if (events & EVENT_SHARD) sounds.shard();
  else if (events & EVENT_DEAD_END) sounds.deadEnd();
  else if (events & EVENT_BUMP) sounds.bump();
  else if (events & EVENT_STEP) sounds.step();
}

function handleAction(action) {
  ensureAudio();
  if (action === 'mute') {
    toggleMute();
    return;
  }
  if (action === 'pause') {
    if (screen === 'play') setScreen('pause');
    else if (screen === 'pause') setScreen('play');
    return;
  }
  if (action === 'pulse' && screen === 'play') {
    if (fireCompassPulse(run.level)) sounds.pulse();
    return;
  }
  if (action === 'retry' && (screen === 'gameover' || screen === 'pause' || screen === 'play')) {
    retryDepth();
    return;
  }
  if (action === 'confirm') {
    if (screen === 'title') beginRun();
    else if (screen === 'finish') nextDepth();
    else if (screen === 'victory') beginRun();
    else if (screen === 'gameover') retryDepth();
    else if (screen === 'pause') setScreen('play');
  }
}

function handleButton(id) {
  sounds.click();
  if (id === 'start' || id === 'again') beginRun();
  else if (id === 'next') nextDepth();
  else if (id === 'retry' || id === 'restart') retryDepth();
  else if (id === 'resume') setScreen('play');
  else if (id === 'pause') setScreen(screen === 'play' ? 'pause' : 'play');
  else if (id === 'mute') toggleMute();
  else if (id === 'pulse' && screen === 'play') {
    if (fireCompassPulse(run.level)) sounds.pulse();
  }
}

const input = createInput(canvas, {
  onAction: handleAction,
  onClick(x, y) {
    ensureAudio();
    const hit = buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit) {
      handleButton(hit.id);
      return;
    }
    if (screen === 'play' && toggleChalk(run.level, cellAtPoint(run.level, x, y))) {
      sounds.chalk();
    }
  },
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW.width * ratio);
  canvas.height = Math.round(VIEW.height * ratio);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function draw() {
  drawBackground(ctx);
  drawMazeScene(ctx, run, animT);
  drawHud(ctx, run);
  const sideButtons = drawSidePanel(ctx, run, isMuted());
  if (screen === 'play') buttons = sideButtons;
  else if (screen === 'title') buttons = drawTitleCard(ctx);
  else if (screen === 'pause') buttons = drawPauseCard(ctx, isMuted());
  else if (screen === 'finish') buttons = drawFinishCard(ctx, run, lastResult);
  else if (screen === 'victory') buttons = drawVictoryCard(ctx, run);
  else if (screen === 'gameover') buttons = drawGameOverCard(ctx, run);
}

function frame(timestamp) {
  if (lastTimestamp === null) lastTimestamp = timestamp;
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!frozen) {
    animT += dt;
    if (screen === 'play') {
      const events = updateWorld(run, dt, input.vector());
      if (events) playEventSounds(events);
      if (run.level.finished) {
        lastResult = recordDepthResult(run);
        setScreen('finish');
      } else if (run.level.oilEmpty) {
        setScreen('gameover');
      }
    }
  }
  draw();
  window.requestAnimationFrame(frame);
}

// Boot: an attract/demo scene when asked (?shot=...), otherwise the title
// card over a fresh Depth 1 — 00:00.0, 0 steps, full oil, nothing charted.
if (shotName) {
  const demo = stageDemoScene(shotName, run);
  lastResult = demo.result;
  animT = 1.35;
  setScreen(demo.screen);
} else {
  startDepth(run, 0);
  setScreen('title');
}
window.requestAnimationFrame(frame);
