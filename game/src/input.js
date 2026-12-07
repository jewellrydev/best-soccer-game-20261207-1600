// Keyboard + mouse, read once per frame. Movement keys give a unit vector,
// action keys are consumed as one-shot actions so a held Space does not shoot
// every frame, and the mouse reports canvas coordinates for aiming.
export const ACTION_SHOOT = 1;
export const ACTION_PASS = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_PAUSE = 8;
export const ACTION_SPRINT = 16;

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false, rightClicked: false };
  let scaleX = 1;
  let scaleY = 1;

  function setScale(sx, sy) {
    scaleX = sx;
    scaleY = sy;
  }

  function trackMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * scaleX;
    mouse.y = (event.clientY - rect.top) * scaleY;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (event) => {
    trackMouse(event);
    if (event.button === 0) mouse.clicked = true;
    if (event.button === 2) mouse.rightClicked = true;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('blur', () => held.clear());

  return {
    setScale,
    mouse,
    /** Unit movement vector from the keys currently held. */
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir[0];
          y += dir[1];
        }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    /** One-shot actions pressed since the last call; consumes them. */
    takeActions() {
      let actions = 0;
      if (pressed.has('Space')) actions |= ACTION_SHOOT;
      if (pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('KeyX')) actions |= ACTION_PASS;
      if (pressed.has('Enter') || pressed.has('Space')) actions |= ACTION_CONFIRM;
      if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
      if (mouse.clicked) {
        actions |= ACTION_SHOOT;
        mouse.clicked = false;
      }
      if (mouse.rightClicked) {
        actions |= ACTION_PASS;
        mouse.rightClicked = false;
      }
      // Only the action keys are consumed here: menu keys (1/2/3, T, S, W, R, M)
      // stay in `pressed` for takeKey to read later in the same frame.
      for (const code of ['Space', 'ShiftLeft', 'ShiftRight', 'KeyX', 'Enter', 'KeyP', 'Escape']) pressed.delete(code);
      return actions;
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    /** Single key taps the title screen consumes (menu navigation). */
    takeKey(code) {
      if (pressed.has(code)) {
        pressed.delete(code);
        return true;
      }
      return false;
    },
    flushKeys() {
      pressed.clear();
    },
  };
}
