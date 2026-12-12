// Keyboard and mouse input. Held movement keys give a smooth vector;
// one-shot keys and clicks are reported to the shell as named actions.

import { VIEW } from './config.js';

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const ACTION_KEYS = {
  Space: 'pulse',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'retry',
  Enter: 'confirm',
};

export function createInput(canvas, handlers) {
  const held = new Set();

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (MOVE_KEYS[event.code]) held.add(event.code);
    const action = ACTION_KEYS[event.code];
    if (action && !event.repeat) handlers.onAction(action);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    const y = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    handlers.onClick(x, y);
  });

  return {
    vector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        x += MOVE_KEYS[code][0];
        y += MOVE_KEYS[code][1];
      }
      return { x, y };
    },
  };
}
