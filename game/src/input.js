// Keyboard and mouse input. Driving is keys (arrows or WASD, Space to
// drift); every menu is a mouse click or the same keys. The game also reads
// the pointer position so buttons can highlight on hover.

export function makeInput() {
  return {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseClicked: false,
    clickedX: 0,
    clickedY: 0,
    pressed: new Set(), // keys pressed since the last frame was consumed
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  Enter: 'enter',
  KeyR: 'restart',
  KeyP: 'pause',
  KeyM: 'mute',
  Escape: 'escape',
};

export function attachInput(input, canvas, onFirstGesture) {
  let gestured = false;
  const gesture = () => {
    if (!gestured) {
      gestured = true;
      if (onFirstGesture) onFirstGesture();
    }
  };
  window.addEventListener('keydown', (e) => {
    gesture();
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'drift'].includes(action)) e.preventDefault();
    if (!e.repeat) input.pressed.add(action);
    input.keys.add(action);
  });
  window.addEventListener('keyup', (e) => {
    const action = KEYMAP[e.code];
    if (action) input.keys.delete(action);
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    gesture();
    const r = canvas.getBoundingClientRect();
    input.clickedX = (e.clientX - r.left) * (canvas.width / r.width);
    input.clickedY = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouseClicked = true;
  });
  window.addEventListener('blur', () => input.keys.clear());
}

export function drivingInput(input) {
  return {
    throttle: input.keys.has('up') ? 1 : 0,
    brake: input.keys.has('down') ? 1 : 0,
    steer: (input.keys.has('left') ? -1 : 0) + (input.keys.has('right') ? 1 : 0),
    drift: input.keys.has('drift'),
  };
}

// True once when the action was pressed (edge), then consumed.
export function wasPressed(input, action) {
  if (input.pressed.has(action)) {
    input.pressed.delete(action);
    return true;
  }
  return false;
}

// True once when the mouse was clicked inside the rectangle, then consumed.
export function clickedIn(input, x, y, w, h) {
  if (!input.mouseClicked) return false;
  const hit = input.clickedX >= x && input.clickedX <= x + w
    && input.clickedY >= y && input.clickedY <= y + h;
  if (hit) input.mouseClicked = false;
  return hit;
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouseClicked = false;
}
