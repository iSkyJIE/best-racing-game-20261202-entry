// Ember Coast Grand Prix — keyboard and mouse input.
// Arrows/WASD drive, Space is the handbrake, P pauses, R restarts,
// M mutes, Enter starts. Menu buttons are clickable. Key presses are
// queued as edge events so the game can react once per press; the held
// state is read every frame for driving.

export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
    pressed: [],
    clicks: [],
  };
  const held = new Set();
  function sync() {
    input.up = held.has('ArrowUp') || held.has('KeyW');
    input.down = held.has('ArrowDown') || held.has('KeyS');
    input.left = held.has('ArrowLeft') || held.has('KeyA');
    input.right = held.has('ArrowRight') || held.has('KeyD');
    input.handbrake = held.has('Space');
  }
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      held.add(e.code);
      input.pressed.push(e.code);
    }
    sync();
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
    sync();
  });
  window.addEventListener('blur', () => {
    held.clear();
    sync();
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    const sx = canvas.width / r.width;
    const sy = canvas.height / r.height;
    input.clicks.push({ x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy });
  });
  // Drain the edge queues at the end of a frame.
  input.endFrame = () => {
    input.pressed.length = 0;
    input.clicks.length = 0;
  };
  return input;
}
