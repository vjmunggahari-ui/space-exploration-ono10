// input.js — keyboard + mouse state. Thrust keys, the scan key, and a
// click-to-steer target the ship flies toward. No network, no storage.
export function createInput() {
  return {
    keys: new Set(),
    clickTarget: null,
    scanQueued: false,
    enterQueued: false,
    restartQueued: false,
  };
}

export function attachInput(input, canvas) {
  const down = (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    input.keys.add(event.key.toLowerCase());
    if (event.key === ' ') input.scanQueued = true;
    if (event.key === 'Enter') input.enterQueued = true;
    if (event.key.toLowerCase() === 'r') input.restartQueued = true;
  };
  const up = (event) => input.keys.delete(event.key.toLowerCase());
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clickTarget = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });
  window.addEventListener('blur', () => input.keys.clear());
}

// Reads the held keys into a thrust vector for this frame.
export function thrustFromInput(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('w') || input.keys.has('arrowup')) y -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) y += 1;
  if (input.keys.has('a') || input.keys.has('arrowleft')) x -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) x += 1;
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    x /= mag;
    y /= mag;
  }
  return { x, y };
}

export function takeScanQueued(input) {
  const queued = input.scanQueued;
  input.scanQueued = false;
  return queued;
}

export function takeEnterQueued(input) {
  const queued = input.enterQueued;
  input.enterQueued = false;
  return queued;
}

export function takeRestartQueued(input) {
  const queued = input.restartQueued;
  input.restartQueued = false;
  return queued;
}
