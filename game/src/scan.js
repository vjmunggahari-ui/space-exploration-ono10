// scan.js — the scan pulse that answers, the survey that charts a body,
// and the helium caches. Every discovery writes a line to the log and
// changes the next move: fuel, Helium-3, or a relic.
import { CONFIG } from './config.js';
import { addLogLine } from './world.js';

export function bodyDistance(state, body) {
  return Math.hypot(body.x - state.ship.x, body.y - state.ship.y);
}

// A scan pulse expands from the ship; every body it reaches is revealed:
// its name appears on the map and the log records what the pulse found.
export function stepScanPulse(state, dt) {
  if (!state.scan) return;
  state.scan.age += dt;
  const radius = (state.scan.age / CONFIG.scanSeconds) * CONFIG.scanRange;
  for (const body of state.sector.bodies) {
    if (body.revealed) continue;
    const d = Math.hypot(body.x - state.scan.x, body.y - state.scan.y);
    if (d <= radius + body.radius) {
      body.revealed = true;
      addLogLine(state, `Scan resolved ${body.name} — ${body.blurb}.`);
    }
  }
  if (state.scan.age >= CONFIG.scanSeconds) state.scan = null;
}

// Hold station inside a body's survey ring and the survey completes:
// the body is charted, its Helium-3 is banked, its fuel cache is tapped,
// and a relic is recovered where one hides.
export function trySurveyAndChart(state, dt) {
  let target = null;
  for (const body of state.sector.bodies) {
    if (body.charted) continue;
    if (bodyDistance(state, body) <= body.radius + CONFIG.surveyRange) {
      target = body;
      break;
    }
  }
  if (!target) {
    state.surveyTargetId = null;
    state.surveyProgress = 0;
    return;
  }
  if (state.surveyTargetId !== target.id) {
    state.surveyTargetId = target.id;
    state.surveyProgress = 0;
  }
  state.surveyProgress += dt / CONFIG.surveySeconds;
  if (state.surveyProgress >= 1) {
    target.charted = true;
    target.revealed = true;
    state.chartedCount += 1;
    state.he3 += target.he3;
    const fuelBefore = state.fuel;
    state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.fuelRefuelOnChart);
    let line = `Charted ${target.name} — +${target.he3} Helium-3, tanks ${Math.round(fuelBefore)}→${Math.round(state.fuel)}.`;
    if (target.relic) {
      state.relics += 1;
      line += ' RELIC RECOVERED — a Precursor shard, warm to the touch.';
    }
    addLogLine(state, line);
    state.surveyTargetId = null;
    state.surveyProgress = 0;
  }
}

// Fly through a helium cache and its fuel is yours — the detour that
// saves a long route, if you spotted it on the scan.
export function collectCachesInRange(state) {
  for (const cache of state.sector.caches) {
    if (cache.collected) continue;
    const d = Math.hypot(cache.x - state.ship.x, cache.y - state.ship.y);
    if (d <= 42) {
      cache.collected = true;
      state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.fuelCacheAmount);
      state.he3 += 25;
      addLogLine(state, `Helium cache tapped — +${CONFIG.fuelCacheAmount} fuel, +25 Helium-3.`);
    }
  }
}
