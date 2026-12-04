// physics.js — thrust + drift flight, and one fixed step of the whole game:
// fuel burn, survey progress, cache pickup, and the end conditions.
// Pure logic (no DOM), so Node can run the same steps the browser runs.
import { CONFIG } from './config.js';
import { addLogLine, computeScore } from './world.js';
import { stepScanPulse, trySurveyAndChart, collectCachesInRange } from './scan.js';

export function clampSpeed(ship) {
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }
}

// Thrust vector (tx, ty) is a unit-ish direction; burning fuel scales with it.
export function stepShip(ship, thrust, dt) {
  const mag = Math.hypot(thrust.x, thrust.y);
  ship.thrusting = mag > 0.01;
  if (ship.thrusting) {
    const nx = thrust.x / Math.max(mag, 0.0001);
    const ny = thrust.y / Math.max(mag, 0.0001);
    const accel = CONFIG.thrustAccel * Math.min(mag, 1);
    ship.vx += nx * accel * dt;
    ship.vy += ny * accel * dt;
    ship.angle = Math.atan2(ny, nx);
  }
  const drag = 1 - CONFIG.dragPerSecond * dt;
  ship.vx *= drag;
  ship.vy *= drag;
  clampSpeed(ship);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(20, Math.min(CONFIG.sectorWidth - 20, ship.x));
  ship.y = Math.max(20, Math.min(CONFIG.sectorHeight - 20, ship.y));
  return ship.thrusting ? CONFIG.fuelBurnPerSecond * Math.min(mag, 1) * dt : 0;
}

export function nearestUnchartedBody(state) {
  let best = null;
  let bestDist = Infinity;
  for (const body of state.sector.bodies) {
    if (body.charted) continue;
    const d = Math.hypot(body.x - state.ship.x, body.y - state.ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = body;
    }
  }
  return best;
}

// Asteroid positions are a pure function of the step count: base position
// plus drift, wrapped toroidally inside the sector. Same seed, same belt.
export function asteroidPosition(asteroid, step) {
  const t = step * CONFIG.stepDt;
  const w = CONFIG.sectorWidth;
  const h = CONFIG.sectorHeight;
  const x = (((asteroid.x + asteroid.vx * t) % w) + w) % w;
  const y = (((asteroid.y + asteroid.vy * t) % h) + h) % h;
  return { x, y };
}

// A hull scrape costs fuel and knocks the ship off course. A short
// cooldown after a hit stops one rock from draining the tank in a second.
export function checkAsteroidHits(state) {
  if (state.asteroidCooldown > 0) {
    state.asteroidCooldown -= 1;
    return;
  }
  for (const rock of state.sector.asteroids) {
    const pos = asteroidPosition(rock, state.step);
    const d = Math.hypot(pos.x - state.ship.x, pos.y - state.ship.y);
    if (d < rock.r + CONFIG.shipRadius) {
      state.fuel = Math.max(0, state.fuel - CONFIG.asteroidFuelLoss);
      state.asteroidCooldown = CONFIG.asteroidInvulnSteps;
      state.ship.vx = -state.ship.vx * 0.5;
      state.ship.vy = -state.ship.vy * 0.5;
      addLogLine(state, `Hull scrape in the rock belt — ${CONFIG.asteroidFuelLoss} fuel lost.`);
      return;
    }
  }
}

// One fixed 1/60s step. thrust is {x, y}; scanRequested fires a scan pulse.
export function stepGame(state, thrust, scanRequested, dt) {
  if (state.screen !== 'play') return;
  state.step += 1;

  if (scanRequested && !state.scan) {
    // A scan pulse costs fuel: seeing the sector is itself a route decision.
    state.scan = { x: state.ship.x, y: state.ship.y, age: 0 };
    state.fuel = Math.max(0, state.fuel - CONFIG.scanFuelCost);
    addLogLine(state, `Scan pulse fired — ${CONFIG.scanFuelCost} fuel.`);
  }

  const burn = stepShip(state.ship, thrust, dt);
  state.fuel -= burn + CONFIG.fuelIdlePerSecond * dt;
  if (state.fuel < 0) state.fuel = 0;

  stepScanPulse(state, dt);
  trySurveyAndChart(state, dt);
  collectCachesInRange(state);
  checkAsteroidHits(state);

  if (state.fuel <= 0) {
    state.screen = 'end';
    state.endReason = 'stranded';
    state.score = computeScore(state);
    addLogLine(state, 'Fuel exhausted — drifting dark. Rescue beacon lit.');
    return;
  }
  if (state.chartedCount >= state.sector.bodies.length) {
    state.screen = 'end';
    state.endReason = 'complete';
    state.score = computeScore(state);
    addLogLine(
      state,
      `Sector chart complete — ${state.chartedCount}/${state.sector.bodies.length} bodies, ${state.he3} He-3, ${state.relics} relics.`
    );
  }
}
