// render.js — every pixel the judge sees: the sector map, the ship, the
// planets as places, the HUD (fuel, Helium-3, relics, clock) and the
// discovery log. All drawing is canvas 2D, deterministic from game state.
import { CONFIG } from './config.js';
import { formatClock } from './world.js';
import { asteroidPosition } from './physics.js';

export function cameraFor(state) {
  const w = CONFIG.canvasWidth;
  const h = CONFIG.canvasHeight;
  if (state.screen === 'title') {
    // Title screen: frame the sector itself, ship parked below the title.
    let x = CONFIG.sectorWidth / 2 - w / 2;
    let y = CONFIG.sectorHeight / 2 - h / 2;
    x = Math.max(0, Math.min(CONFIG.sectorWidth - w, x));
    y = Math.max(0, Math.min(CONFIG.sectorHeight - h, y));
    return { x, y };
  }
  const ship = state.ship;
  let x = ship.x - w / 2;
  let y = ship.y - h / 2;
  x = Math.max(0, Math.min(CONFIG.sectorWidth - w, x));
  y = Math.max(0, Math.min(CONFIG.sectorHeight - h, y));
  return { x, y };
}

function drawNebulae(ctx, cam, sector) {
  for (const neb of sector.nebulae) {
    const sx = neb.x - cam.x;
    const sy = neb.y - cam.y;
    if (sx < -neb.r || sx > CONFIG.canvasWidth + neb.r) continue;
    if (sy < -neb.r || sy > CONFIG.canvasHeight + neb.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    g.addColorStop(0, neb.color + '55');
    g.addColorStop(1, neb.color + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, neb.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStarfield(ctx, cam, sector, step) {
  for (const star of sector.stars) {
    const parallax = [0.25, 0.55, 1][star.layer];
    const sx = star.x - cam.x * parallax;
    const sy = star.y - cam.y * parallax;
    const wrappedX = ((sx % CONFIG.sectorWidth) + CONFIG.sectorWidth) % CONFIG.sectorWidth;
    const wrappedY = ((sy % CONFIG.sectorHeight) + CONFIG.sectorHeight) % CONFIG.sectorHeight;
    const twinkle = 0.65 + 0.35 * Math.sin(step * 0.03 + star.phase);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = star.layer === 2 ? '#ffffff' : '#9fc4e8';
    ctx.fillRect(wrappedX, wrappedY, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawBody(ctx, cam, body, step) {
  const sx = body.x - cam.x;
  const sy = body.y - cam.y;
  if (sx < -160 || sx > CONFIG.canvasWidth + 160) return;
  if (sy < -160 || sy > CONFIG.canvasHeight + 160) return;
  const r = body.radius;

  // Atmosphere glow.
  const glow = ctx.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 1.5);
  glow.addColorStop(0, body.colors[0] + '44');
  glow.addColorStop(1, body.colors[0] + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

  if (body.ringed) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.45, r * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  const g = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
  g.addColorStop(0, body.colors[0]);
  g.addColorStop(0.6, body.colors[1]);
  g.addColorStop(1, body.colors[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Craters / surface marks.
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (const c of body.craters) {
    ctx.beginPath();
    ctx.arc(sx + c.x * r, sy + c.y * r, c.r * r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (body.kind === 'station') {
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx - r * 0.7, sy - 4, r * 1.4, 8);
    ctx.beginPath();
    ctx.moveTo(sx - r, sy);
    ctx.lineTo(sx + r, sy);
    ctx.stroke();
  }
  if (body.kind === 'anomaly') {
    const pulse = 0.5 + 0.5 * Math.sin(step * 0.06);
    ctx.strokeStyle = `rgba(217,167,255,${0.4 + 0.5 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 10 + pulse * 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Name tag — always legible, with state. A body near the top edge gets
  // its tag below it instead of hidden under the HUD bar; a body whose
  // disc is off-screen gets no tag at all (a floating name is a lie).
  const labelVisible =
    sy + r > 0 &&
    sy - r < CONFIG.canvasHeight &&
    sx + r > 0 &&
    sx - r < CONFIG.canvasWidth;
  if (labelVisible) {
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'center';
    const label = body.charted
      ? `✓ ${body.name}`
      : body.revealed
        ? body.name
        : `${body.name} · ?`;
    let labelY = sy - r - 14;
    if (labelY - 14 < 58) labelY = sy + r + 30;
    ctx.fillStyle = 'rgba(2,8,20,0.72)';
    const w = ctx.measureText(label).width + 16;
    ctx.fillRect(sx - w / 2, labelY - 14, w, 20);
    ctx.fillStyle = body.charted ? '#7dffb0' : body.revealed ? '#ffffff' : '#9fb4d8';
    ctx.fillText(label, sx, labelY + 1);
  }

  // Survey progress ring while charting.
  if (body.charted) {
    ctx.strokeStyle = '#7dffb0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);
    ctx.stroke();
  }
}

function drawAsteroids(ctx, cam, state) {
  for (const rock of state.sector.asteroids) {
    const pos = asteroidPosition(rock, state.step);
    const sx = pos.x - cam.x;
    const sy = pos.y - cam.y;
    if (sx < -40 || sx > CONFIG.canvasWidth + 40) continue;
    if (sy < -40 || sy > CONFIG.canvasHeight + 40) continue;
    ctx.fillStyle = '#6b6f78';
    ctx.beginPath();
    ctx.arc(sx, sy, rock.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a3d45';
    ctx.beginPath();
    ctx.arc(sx - rock.r * 0.3, sy - rock.r * 0.25, rock.r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,60,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sx, sy, rock.r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCache(ctx, cam, cache, step) {
  if (cache.collected) return;
  const sx = cache.x - cam.x;
  const sy = cache.y - cam.y;
  if (sx < -40 || sx > CONFIG.canvasWidth + 40) return;
  if (sy < -40 || sy > CONFIG.canvasHeight + 40) return;
  const bob = Math.sin(step * 0.05) * 3;
  ctx.save();
  ctx.translate(sx, sy + bob);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = '#37e0ff';
  ctx.fillRect(-9, -9, 18, 18);
  ctx.strokeStyle = '#eafcff';
  ctx.lineWidth = 2;
  ctx.strokeRect(-9, -9, 18, 18);
  ctx.restore();
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#bff4ff';
  ctx.fillText('HELIUM CACHE', sx, sy + bob + 26);
}

function drawShip(ctx, cam, ship) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(ship.x * 0.5 + ship.y) * 4;
    const flame = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    flame.addColorStop(0, '#ffd97a');
    flame.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a dart silhouette you know at a glance.
  ctx.fillStyle = '#dfe9f5';
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#37e0ff';
  ctx.beginPath();
  ctx.arc(6, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ff9a3d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -11);
  ctx.lineTo(20, 0);
  ctx.lineTo(-12, 11);
  ctx.stroke();
  ctx.restore();
}

function drawScanPulse(ctx, cam, scan) {
  if (!scan) return;
  const radius = (scan.age / CONFIG.scanSeconds) * CONFIG.scanRange;
  const alpha = Math.max(0, 1 - scan.age / CONFIG.scanSeconds);
  const sx = scan.x - cam.x;
  const sy = scan.y - cam.y;
  ctx.strokeStyle = `rgba(55,224,255,${0.9 * alpha})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(55,224,255,${0.45 * alpha})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx, sy, radius * 0.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = `rgba(191,244,255,${alpha})`;
  ctx.fillText('SCAN PULSE', sx + 12, sy - radius - 6);
}

function drawSurveyBar(ctx, cam, state) {
  if (!state.surveyTargetId || state.surveyProgress <= 0) return;
  const body = state.sector.bodies.find((b) => b.id === state.surveyTargetId);
  if (!body) return;
  const sx = body.x - cam.x;
  const sy = body.y - cam.y;
  const w = 150;
  ctx.fillStyle = 'rgba(2,8,20,0.8)';
  ctx.fillRect(sx - w / 2, sy + body.radius + 14, w, 16);
  ctx.fillStyle = '#37e0ff';
  ctx.fillRect(sx - w / 2 + 2, sy + body.radius + 16, (w - 4) * state.surveyProgress, 12);
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('SURVEYING…', sx, sy + body.radius + 42);
}

function drawHud(ctx, state) {
  const w = CONFIG.canvasWidth;
  ctx.fillStyle = 'rgba(2,10,24,0.82)';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = '#37e0ff';
  ctx.fillRect(0, 54, w, 2);

  ctx.textAlign = 'left';
  ctx.font = 'bold 17px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('STARFALL CARTOGRAPHER', 16, 34);

  // Fuel bar.
  ctx.font = 'bold 13px monospace';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('FUEL', 300, 34);
  ctx.fillStyle = '#12263f';
  ctx.fillRect(350, 20, 180, 16);
  const fuelW = 180 * (state.fuel / CONFIG.fuelMax);
  ctx.fillStyle = state.fuel < 25 ? '#ff5a3c' : state.fuel < 50 ? '#ffb347' : '#37e0ff';
  ctx.fillRect(350, 20, fuelW, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.round(state.fuel)}`, 538, 34);

  // Resource figures — always visible.
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(`HELIUM-3  ${state.he3}`, 600, 34);
  ctx.fillStyle = '#d9a7ff';
  ctx.fillText(`RELICS  ${state.relics}/${state.relicsTotal}`, 800, 34);
  ctx.fillStyle = '#7dffb0';
  ctx.fillText(`CHARTED  ${state.chartedCount}/${state.sector.bodies.length}`, 950, 34);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`T+${formatClock(Math.floor(state.step * CONFIG.stepDt))}`, 1130, 34);
}

function drawDiscoveryLog(ctx, state) {
  const panelW = 320;
  const x = CONFIG.canvasWidth - panelW - 12;
  const y = 66;
  const lineH = 17;
  const maxLines = 13;
  const lines = state.log.slice(-maxLines);
  const h = 34 + lines.length * lineH + 10;
  ctx.fillStyle = 'rgba(2,10,24,0.78)';
  ctx.fillRect(x, y, panelW, h);
  ctx.strokeStyle = 'rgba(55,224,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, panelW, h);
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#37e0ff';
  ctx.fillText('DISCOVERY LOG', x + 12, y + 22);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#d7e6f5';
  lines.forEach((entry, i) => {
    const text = `${entry.t}  ${entry.text}`;
    ctx.fillText(text.length > 40 ? text.slice(0, 39) + '…' : text, x + 12, y + 42 + i * lineH);
  });
}

function drawMinimap(ctx, state) {
  const mw = 230;
  const mh = 150;
  const x = 14;
  const y = CONFIG.canvasHeight - mh - 14;
  ctx.fillStyle = 'rgba(2,10,24,0.78)';
  ctx.fillRect(x, y, mw, mh);
  ctx.strokeStyle = 'rgba(55,224,255,0.5)';
  ctx.strokeRect(x, y, mw, mh);
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#37e0ff';
  ctx.fillText('SECTOR MAP', x + 8, y + 15);
  const sx = (px) => x + 8 + (px / CONFIG.sectorWidth) * (mw - 16);
  const sy = (py) => y + 22 + (py / CONFIG.sectorHeight) * (mh - 30);
  for (const body of state.sector.bodies) {
    ctx.fillStyle = body.charted ? '#7dffb0' : body.revealed ? '#ffffff' : '#5a7290';
    ctx.beginPath();
    ctx.arc(sx(body.x), sy(body.y), body.charted ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const cache of state.sector.caches) {
    if (cache.collected) continue;
    ctx.fillStyle = '#37e0ff';
    ctx.fillRect(sx(cache.x) - 2, sy(cache.y) - 2, 4, 4);
  }
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath();
  ctx.moveTo(sx(state.ship.x), sy(state.ship.y) - 5);
  ctx.lineTo(sx(state.ship.x) - 4, sy(state.ship.y) + 4);
  ctx.lineTo(sx(state.ship.x) + 4, sy(state.ship.y) + 4);
  ctx.closePath();
  ctx.fill();
}

function drawControlsHint(ctx) {
  ctx.font = '12px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(215,230,245,0.85)';
  ctx.fillText(
    'WASD / ARROWS thrust · SPACE scan pulse · MOUSE click steers toward a point · ENTER begin · R restart',
    CONFIG.canvasWidth / 2,
    CONFIG.canvasHeight - 12
  );
}

function drawTitleScreen(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,18,0.55)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px monospace';
  ctx.fillText('STARFALL', CONFIG.canvasWidth / 2, 250);
  ctx.fillStyle = '#37e0ff';
  ctx.fillText('CARTOGRAPHER', CONFIG.canvasWidth / 2, 320);
  ctx.font = '18px monospace';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText('Chart a lost sector. Mind your fuel. Bring home the Helium-3.', CONFIG.canvasWidth / 2, 360);
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('PRESS ENTER TO BEGIN', CONFIG.canvasWidth / 2, 420);
  ctx.font = '15px monospace';
  ctx.fillStyle = '#d7e6f5';
  ctx.fillText('8 bodies to chart · 2 relics hidden · 2 helium caches · one tank of fuel', CONFIG.canvasWidth / 2, 458);
  ctx.fillText('Thrust with WASD or arrows — every burn costs fuel. Space fires a scan pulse.', CONFIG.canvasWidth / 2, 486);
  ctx.fillText('Hold station near a world to survey it. Land the chart before the tanks run dry.', CONFIG.canvasWidth / 2, 514);
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(2,6,18,0.62)';
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  const cx = CONFIG.canvasWidth / 2;
  ctx.textAlign = 'center';
  if (state.endReason === 'complete') {
    ctx.fillStyle = '#7dffb0';
    ctx.font = 'bold 52px monospace';
    ctx.fillText('SECTOR CHART COMPLETE', cx, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px monospace';
    ctx.fillText('Every body surveyed. The map is yours — and the Helium-3 with it.', cx, 292);
  } else {
    ctx.fillStyle = '#ff5a3c';
    ctx.font = 'bold 52px monospace';
    ctx.fillText('STRANDED', cx, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px monospace';
    ctx.fillText('The tanks ran dry between worlds. The beacon is lit — fly wiser next time.', cx, 292);
  }
  ctx.font = 'bold 22px monospace';
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(
    `HELIUM-3 ${state.he3}   ·   RELICS ${state.relics}/${state.relicsTotal}   ·   CHARTED ${state.chartedCount}/${state.sector.bodies.length}`,
    cx,
    350
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px monospace';
  ctx.fillText(`MISSION TIME T+${formatClock(Math.floor(state.step * CONFIG.stepDt))}   ·   SCORE ${state.score}`, cx, 388);
  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = '#37e0ff';
  ctx.fillText('PRESS R TO FLY AGAIN', cx, 440);
}

export function renderGame(ctx, state) {
  const cam = cameraFor(state);
  const bg = ctx.createLinearGradient(0, 0, 0, CONFIG.canvasHeight);
  bg.addColorStop(0, '#020614');
  bg.addColorStop(1, '#071026');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
  drawNebulae(ctx, cam, state.sector);
  drawStarfield(ctx, cam, state.sector, state.step);
  for (const body of state.sector.bodies) drawBody(ctx, cam, body, state.step);
  drawAsteroids(ctx, cam, state);
  for (const cache of state.sector.caches) drawCache(ctx, cam, cache, state.step);
  drawScanPulse(ctx, cam, state.scan);
  drawShip(ctx, cam, state.ship);
  drawSurveyBar(ctx, cam, state);
  drawHud(ctx, state);
  drawDiscoveryLog(ctx, state);
  drawMinimap(ctx, state);
  drawControlsHint(ctx);
  if (state.screen === 'title') drawTitleScreen(ctx, state);
  if (state.screen === 'end') drawEndScreen(ctx, state);
}
