// main.js — the game loop and the screens. Interactive play runs on a
// fixed 1/60s step; a ?shot=start|play|end URL instead builds one frozen
// deterministic frame from shots.js and renders it (that is how the
// screenshots are taken: the same seed always gives the same frame).
import { CONFIG } from './config.js';
import { createGame, addLogLine } from './world.js';
import { stepGame } from './physics.js';
import { renderGame, cameraFor } from './render.js';
import {
  createInput,
  attachInput,
  thrustFromInput,
  takeScanQueued,
  takeEnterQueued,
  takeRestartQueued,
} from './input.js';
import {
  createAudio,
  ensureAudio,
  playScanSound,
  playChartSound,
  playRelicSound,
  setEngineHum,
} from './audio.js';
import { buildShotState } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || CONFIG.seed) || CONFIG.seed;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.canvasWidth;
canvas.height = CONFIG.canvasHeight;

const input = createInput();
attachInput(input, canvas);
const audio = createAudio();

let state;
let chartedBefore = 0;
let relicsBefore = 0;

// Steer toward a clicked point on the map: thrust in that direction,
// easing off as the ship arrives. Returns a thrust vector.
function thrustTowardClick(state) {
  if (!input.clickTarget) return null;
  const cam = cameraFor(state);
  const wx = input.clickTarget.x + cam.x;
  const wy = input.clickTarget.y + cam.y;
  const dx = wx - state.ship.x;
  const dy = wy - state.ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 40) {
    input.clickTarget = null;
    return { x: 0, y: 0 };
  }
  const strength = Math.min(1, dist / 240);
  return { x: (dx / dist) * strength, y: (dy / dist) * strength };
}

function tick() {
  if (state.screen === 'title') {
    if (takeEnterQueued(input)) {
      ensureAudio(audio);
      state.screen = 'play';
      addLogLine(state, 'Engines lit — survey run begins. Fuel is the route.');
    }
    return;
  }
  if (state.screen === 'end') {
    if (takeRestartQueued(input)) {
      state = createGame(seed);
      chartedBefore = 0;
      relicsBefore = 0;
    }
    return;
  }

  if (input.keys.size > 0) ensureAudio(audio);
  const clickThrust = thrustTowardClick(state);
  const thrust = clickThrust || thrustFromInput(input);
  const scanRequested = takeScanQueued(input);
  if (scanRequested) playScanSound(audio);

  stepGame(state, thrust, scanRequested, CONFIG.stepDt);

  if (state.chartedCount > chartedBefore) playChartSound(audio);
  if (state.relics > relicsBefore) playRelicSound(audio);
  chartedBefore = state.chartedCount;
  relicsBefore = state.relics;
  setEngineHum(audio, state.ship.thrusting);
}

if (shot) {
  // Screenshot mode: one frozen, deterministic frame.
  state = buildShotState(shot, seed);
  renderGame(ctx, state);
  const frozen = () => {
    renderGame(ctx, state);
    requestAnimationFrame(frozen);
  };
  requestAnimationFrame(frozen);
} else {
  state = createGame(seed);
  let last = performance.now();
  let acc = 0;
  const stepMs = CONFIG.stepDt * 1000;
  const frame = (now) => {
    requestAnimationFrame(frame);
    const elapsed = Math.min(100, now - last);
    last = now;
    acc += elapsed;
    let steps = 0;
    while (acc >= stepMs && steps < 5) {
      tick();
      acc -= stepMs;
      steps++;
    }
    if (steps === 5) acc = 0;
    renderGame(ctx, state);
  };
  requestAnimationFrame(frame);
}
