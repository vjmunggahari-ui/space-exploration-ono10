// shots.js — deterministic screenshot scenes. Each scene plays the real
// rules forward from a fresh world with a fixed seed and a simple
// autopilot, so the same seed always gives the same frame. No DOM here:
// Node can run buildShotState to verify the autopilot before a browser
// ever opens. Scenes: start (title over the sector map), play (mid-flight
// with a scan pulse answering), end (sector chart complete).
import { CONFIG } from './config.js';
import { createGame } from './world.js';
import { stepGame, nearestUnchartedBody } from './physics.js';

// Steer toward the nearest uncharted body with a velocity-error (PD)
// controller: fast across open space, gentle near a survey ring. When
// fuel runs low, detour to the nearest helium cache first.
export function autopilotThrust(state) {
  const ship = state.ship;
  let target = nearestUnchartedBody(state);
  if (state.fuel < 35) {
    let bestCache = null;
    let bestDist = Infinity;
    for (const cache of state.sector.caches) {
      if (cache.collected) continue;
      const d = Math.hypot(cache.x - ship.x, cache.y - ship.y);
      if (d < bestDist) {
        bestDist = d;
        bestCache = cache;
      }
    }
    if (bestCache) target = bestCache;
  }
  if (!target) return { x: 0, y: 0 };
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: 0, y: 0 };
  const desiredSpeed = Math.min(240, dist * 0.55);
  const dvx = (dx / dist) * desiredSpeed - ship.vx;
  const dvy = (dy / dist) * desiredSpeed - ship.vy;
  const scale = 1 / CONFIG.thrustAccel;
  let tx = dvx * scale;
  let ty = dvy * scale;
  const mag = Math.hypot(tx, ty);
  if (mag > 1) {
    tx /= mag;
    ty /= mag;
  }
  if (mag < 0.03) return { x: 0, y: 0 };
  return { x: tx, y: ty };
}

function runAutopilot(state, steps, scanEverySteps) {
  for (let i = 0; i < steps; i++) {
    if (state.screen !== 'play') break;
    const scanRequested = scanEverySteps > 0 && i > 0 && i % scanEverySteps === 0;
    stepGame(state, autopilotThrust(state), scanRequested, CONFIG.stepDt);
  }
  return state;
}

export function buildShotState(scene, seed) {
  const state = createGame(seed);
  if (scene === 'start') {
    // Title screen over the live sector: ship parked, planets in view.
    state.screen = 'title';
    return state;
  }
  if (scene === 'play') {
    state.screen = 'play';
    // Fly ~11.5s, then fire the scan pulse and let it bloom for a moment.
    runAutopilot(state, 700, 420);
    stepGame(state, autopilotThrust(state), true, CONFIG.stepDt);
    runAutopilot(state, 18, 0);
    return state;
  }
  if (scene === 'end') {
    state.screen = 'play';
    runAutopilot(state, 15000, 420);
    if (state.screen !== 'end') {
      // Safety net: the autopilot should have finished the chart; if it
      // did not, the frame still shows a rich late-game state, not a lie.
      state.screen = 'play';
    }
    return state;
  }
  state.screen = 'title';
  return state;
}
