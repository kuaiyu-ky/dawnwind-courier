// Keyboard, mouse and touch steering, normalised to two axes plus buttons.
// Mouse: pointer offset from screen centre is the stick. Keys add on top.
// Touch: drag distance from where the finger landed is the stick.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let pointer = null; // {x, y} in [-1, 1] from centre, mouse only
  let touch = null; // {id, ox, oy, x, y}

  const press = (code) => {
    if (code === 'Enter' || code === 'Space') actions |= ACTION_CONFIRM;
    if (code === 'KeyP' || code === 'Escape') actions |= ACTION_PAUSE;
    if (code === 'KeyR') actions |= ACTION_RESTART;
    if (code === 'KeyM') actions |= ACTION_MUTE;
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) press(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer = {
      x: clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1),
      y: clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1),
    };
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      touch = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
    } else {
      actions |= ACTION_CONFIRM;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (touch && e.pointerId === touch.id) {
      touch.x = clamp((e.clientX - touch.ox) / 140, -1, 1);
      touch.y = clamp((e.clientY - touch.oy) / 140, -1, 1);
    }
  });
  const endTouch = (e) => {
    if (touch && e.pointerId === touch.id) touch = null;
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  const held = (...codes) => codes.some((c) => keys.has(c));

  return {
    /** Steering axes: roll -1..1 (right positive), pitch -1..1 (climb positive). */
    axes() {
      let roll = 0;
      let pitch = 0;
      if (pointer) {
        // Dead zone in the middle so straight flight needs no precision.
        roll += Math.sign(pointer.x) * Math.max(0, Math.abs(pointer.x) - 0.08) * 1.35;
        pitch += -Math.sign(pointer.y) * Math.max(0, Math.abs(pointer.y) - 0.08) * 1.35;
      }
      if (touch) {
        roll += touch.x * 1.2;
        pitch += -touch.y * 1.2;
      }
      if (held('KeyA', 'ArrowLeft')) roll -= 1;
      if (held('KeyD', 'ArrowRight')) roll += 1;
      if (held('KeyW', 'ArrowUp')) pitch += 1;
      if (held('KeyS', 'ArrowDown')) pitch -= 1;
      return { roll: clamp(roll, -1, 1), pitch: clamp(pitch, -1, 1) };
    },
    boost: () => held('ShiftLeft', 'ShiftRight'),
    brake: () => held('Space'),
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
