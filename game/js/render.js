// render.js — draws the flooded archive: book-stack walls with readable
// spines, stone corridors, the gold exit gate, brass keys, oil flasks,
// chalk marks, red-eyed sentries with their chase rings, the courier in
// a pool of lantern light, and the darkness the oil is holding back.
// The exit beacon and sentry eyes glow through the fog, so the goal and
// the threat stay findable in a still frame.

import { TILE, tileAt } from './maze-gen.js';
import { CHASE_RADIUS } from './sentries.js';

const SPINE_COLORS = ['#9c4a38', '#3a7285', '#8a743a', '#4f8563', '#73406a',
  '#a87236', '#406887', '#8c3d45', '#647c2a', '#8f6c48'];

// The camera follows the courier at a fixed tile size, so actors, gates
// and the chase ring read at a glance; the parchment map holds the whole
// vault. ox/oy are the pixel offset of tile (0,0), negative when scrolled.
export const TILE_PX = 36;

export function mazeLayout(maze, width, height, focus) {
  const tile = TILE_PX;
  const viewX = width / tile;
  const viewY = height / tile;
  const camX = clamp(focus.x + 0.5 - viewX / 2, 0, Math.max(0, maze.W - viewX));
  const camY = clamp(focus.y + 0.5 - viewY / 2, 0, Math.max(0, maze.H - viewY));
  return { tile, ox: -camX * tile, oy: -camY * tile, camX, camY };
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// The stacks and stone floor never move, so they are painted once onto an
// offscreen layer per mission (and repainted when a gate grinds open).
// Each frame then only draws actors, items, light and fog.
let staticLayer = { maze: null, tile: 0, openGates: -1, canvas: null };

function drawStaticLayer(state, tile) {
  const { maze } = state;
  const openGates = maze.gates.filter((g) => g.open).length;
  if (staticLayer.maze === maze && staticLayer.tile === tile
    && staticLayer.openGates === openGates && staticLayer.canvas) {
    return staticLayer.canvas;
  }
  const canvas = document.createElement('canvas');
  canvas.width = maze.W * tile;
  canvas.height = maze.H * tile;
  const g = canvas.getContext('2d');
  for (let y = 0; y < maze.H; y++) {
    for (let x = 0; x < maze.W; x++) {
      const t = tileAt(maze, x, y);
      if (t === TILE.WALL) drawStack(g, x * tile, y * tile, tile, x, y);
      else drawFloor(g, x * tile, y * tile, tile, x, y, t, 0);
    }
  }
  staticLayer = { maze, tile, openGates, canvas };
  return canvas;
}

export function drawScene(ctx, state, width, height, time) {
  const { maze, player, sentries, lantern } = state;
  const { tile, ox, oy } = mazeLayout(maze, width, height, player);
  const X = (x) => ox + x * tile;
  const Y = (y) => oy + y * tile;

  ctx.fillStyle = '#04101a';
  ctx.fillRect(0, 0, width, height);

  const shake = state.shake > 0 ? (Math.random() - 0.5) * 4 * state.shake : 0;
  ctx.save();
  ctx.translate(shake, shake * 0.6);

  ctx.drawImage(drawStaticLayer(state, tile), ox, oy);

  drawExit(ctx, state, X(maze.exit.x), Y(maze.exit.y), tile, time);
  for (const gate of maze.gates) {
    if (!gate.open) drawGate(ctx, X(gate.x), Y(gate.y), tile, state.keysHeld > 0, time);
  }
  for (const k of maze.keys) if (!k.taken) drawKey(ctx, X(k.x), Y(k.y), tile, time);
  for (const f of maze.flasks) if (!f.taken) drawFlask(ctx, X(f.x), Y(f.y), tile, time);
  for (const mark of state.chalk) drawChalk(ctx, X(mark.x), Y(mark.y), tile);

  // Chase rings under the actors: the red circle is the danger itself.
  for (const s of sentries) {
    if (s.state === 'stunned') continue;
    const cx = X(s.x) + tile / 2, cy = Y(s.y) + tile / 2;
    const chasing = s.state === 'chase';
    ctx.strokeStyle = chasing ? 'rgba(255, 59, 48, 0.75)' : 'rgba(255, 59, 48, 0.28)';
    ctx.lineWidth = chasing ? 2.4 : 1.6;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -time * (chasing ? 26 : 8);
    ctx.beginPath();
    ctx.arc(cx, cy, CHASE_RADIUS * tile, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (chasing) {
      ctx.fillStyle = 'rgba(255, 59, 48, 0.07)';
      ctx.beginPath();
      ctx.arc(cx, cy, CHASE_RADIUS * tile, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const s of sentries) drawSentry(ctx, X(s.x), Y(s.y), tile, s, time);
  drawCourier(ctx, X(player.x), Y(player.y), tile, player, time, state.invuln > 0);

  // Darkness: a radial pool of lantern light, shrinking with the oil.
  const pcx = X(player.x) + tile / 2, pcy = Y(player.y) + tile / 2;
  const radiusPx = lantern.radiusTiles(time) * tile;
  const fog = ctx.createRadialGradient(pcx, pcy, radiusPx * 0.32, pcx, pcy, radiusPx);
  fog.addColorStop(0, 'rgba(3, 10, 16, 0)');
  fog.addColorStop(0.62, 'rgba(3, 10, 16, 0.13)');
  fog.addColorStop(1, 'rgba(3, 10, 16, 0.5)');
  ctx.fillStyle = fog;
  ctx.fillRect(-8, -8, width + 16, height + 16);
  // Warm tint inside the pool so the light itself is visible.
  const warm = ctx.createRadialGradient(pcx, pcy, 0, pcx, pcy, radiusPx);
  warm.addColorStop(0, 'rgba(255, 179, 64, 0.30)');
  warm.addColorStop(0.7, 'rgba(255, 150, 40, 0.12)');
  warm.addColorStop(1, 'rgba(255, 150, 40, 0)');
  ctx.fillStyle = warm;
  ctx.fillRect(-8, -8, width + 16, height + 16);

  // Through the fog: the gold beacon of the exit, and sentry eyes.
  drawExitBeacon(ctx, X(maze.exit.x) + tile / 2, Y(maze.exit.y) + tile / 2, tile, time,
    state.time < state.exitGlowUntil || lantern.compassActive(state.time));
  for (const s of sentries) {
    if (s.state === 'stunned') continue;
    drawEyes(ctx, X(s.x) + tile / 2, Y(s.y) + tile / 2, tile, s.state === 'chase', time);
  }
  drawCourierLantern(ctx, pcx, pcy, tile, player, time);

  if (lantern.compassActive(state.time)) {
    drawCompass(ctx, state, pcx, pcy,
      X(maze.exit.x) + tile / 2, Y(maze.exit.y) + tile / 2, tile);
  }
  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255, 59, 48, ${Math.min(0.32, state.flash * 0.4)})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (lantern.low && state.status === 'playing') {
    const pulse = 0.1 + Math.sin(time * 5) * 0.05;
    const edge = ctx.createRadialGradient(width / 2, height / 2, height * 0.42,
      width / 2, height / 2, height * 0.78);
    edge.addColorStop(0, 'rgba(180, 30, 20, 0)');
    edge.addColorStop(1, `rgba(180, 30, 20, ${pulse + 0.12})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawFloor(ctx, x, y, tile, gx, gy, type, time) {
  const checker = (gx + gy) % 2 === 0;
  ctx.fillStyle = checker ? '#305664' : '#284a57';
  ctx.fillRect(x, y, tile, tile);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
  if (hash2(gx, gy) > 0.86) {
    ctx.fillStyle = 'rgba(233, 217, 174, 0.10)';
    ctx.fillRect(x + tile * 0.2, y + tile * 0.42, tile * 0.6, tile * 0.16);
  }
  if (type === TILE.FLOODED) {
    ctx.fillStyle = 'rgba(38, 110, 140, 0.55)';
    ctx.fillRect(x, y, tile, tile);
    ctx.strokeStyle = `rgba(170, 220, 235, ${0.35 + Math.sin(time * 2 + gx) * 0.15})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x + tile * 0.15, y + tile * 0.62);
    ctx.quadraticCurveTo(x + tile * 0.5, y + tile * 0.5, x + tile * 0.85, y + tile * 0.62);
    ctx.stroke();
  }
}

// A wall tile is a book stack: dark shelf, coloured spines, gilt bands.
function drawStack(ctx, x, y, tile, gx, gy) {
  ctx.fillStyle = '#122e3a';
  ctx.fillRect(x, y, tile, tile);
  const books = 4;
  const bw = tile / books;
  for (let i = 0; i < books; i++) {
    const h = hash2(gx * 7 + i, gy * 13);
    const inset = 1 + h * 2;
    ctx.fillStyle = SPINE_COLORS[Math.floor(h * SPINE_COLORS.length) % SPINE_COLORS.length];
    ctx.fillRect(x + i * bw + 0.7, y + inset, bw - 1.4, tile - inset * 2);
    ctx.fillStyle = 'rgba(255, 215, 120, 0.55)';
    ctx.fillRect(x + i * bw + 1.6, y + tile * 0.24, bw - 3.2, 1.6);
    ctx.fillRect(x + i * bw + 1.6, y + tile * 0.72, bw - 3.2, 1.6);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(x + i * bw + 0.7, y + tile - inset - 2.4, bw - 1.4, 2.4);
  }
  ctx.fillStyle = 'rgba(120, 200, 210, 0.10)';
  ctx.fillRect(x, y, tile, 2);
}

function drawExit(ctx, state, x, y, tile, time) {
  const cx = x + tile / 2, cy = y + tile / 2;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, tile * 1.5);
  glow.addColorStop(0, 'rgba(255, 205, 80, 0.55)');
  glow.addColorStop(1, 'rgba(255, 205, 80, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - tile, y - tile, tile * 3, tile * 3);
  // Golden arch with an open door of light.
  ctx.fillStyle = '#8a5f14';
  ctx.fillRect(x + tile * 0.12, y + tile * 0.05, tile * 0.76, tile * 0.95);
  ctx.fillStyle = '#ffd75e';
  ctx.beginPath();
  ctx.moveTo(x + tile * 0.24, y + tile);
  ctx.lineTo(x + tile * 0.24, y + tile * 0.34);
  ctx.quadraticCurveTo(cx, y - tile * 0.08, x + tile * 0.76, y + tile * 0.34);
  ctx.lineTo(x + tile * 0.76, y + tile);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.moveTo(x + tile * 0.36, y + tile);
  ctx.lineTo(x + tile * 0.36, y + tile * 0.4);
  ctx.quadraticCurveTo(cx, y + tile * 0.08, x + tile * 0.64, y + tile * 0.4);
  ctx.lineTo(x + tile * 0.64, y + tile);
  ctx.closePath();
  ctx.fill();
  if (tile >= 15) {
    ctx.fillStyle = '#3a2803';
    ctx.font = `bold ${Math.max(9, tile * 0.44)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', cx, y - tile * 0.14);
  }
}

function drawExitBeacon(ctx, cx, cy, tile, time, bright) {
  const r = tile * (bright ? 1.7 : 1.05) * (1 + Math.sin(time * 3.2) * 0.12);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  glow.addColorStop(0, bright ? 'rgba(255, 215, 94, 0.85)' : 'rgba(255, 205, 80, 0.5)');
  glow.addColorStop(1, 'rgba(255, 205, 80, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2.4, tile * 0.13), 0, Math.PI * 2);
  ctx.fill();
}

function drawGate(ctx, x, y, tile, hasKey, time) {
  ctx.fillStyle = '#3d2c10';
  ctx.fillRect(x, y, tile, tile);
  ctx.fillStyle = '#c9922e';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(x + tile * (0.12 + i * 0.22), y + tile * 0.06, tile * 0.1, tile * 0.88);
  }
  ctx.fillRect(x + tile * 0.04, y + tile * 0.2, tile * 0.92, tile * 0.09);
  ctx.fillRect(x + tile * 0.04, y + tile * 0.72, tile * 0.92, tile * 0.09);
  // Padlock: green glint when the courier carries a key.
  const cx = x + tile / 2, cy = y + tile / 2;
  ctx.fillStyle = hasKey ? '#2f9e6e' : '#5a4632';
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8d9b0';
  ctx.lineWidth = Math.max(1.4, tile * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.1, tile * 0.13, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.055, 0, Math.PI * 2);
  ctx.fill();
  if (tile >= 15) {
    ctx.fillStyle = '#ffd75e';
    ctx.font = `bold ${Math.max(9, tile * 0.42)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('LOCKED', cx, y - tile * 0.14);
  }
}

function drawKey(ctx, x, y, tile, time) {
  const cx = x + tile / 2, cy = y + tile / 2 + Math.sin(time * 3 + x) * tile * 0.05;
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, tile * 0.8);
  glow.addColorStop(0, 'rgba(255, 205, 80, 0.5)');
  glow.addColorStop(1, 'rgba(255, 205, 80, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - tile * 0.4, y - tile * 0.4, tile * 1.8, tile * 1.8);
  ctx.strokeStyle = '#e0a81c';
  ctx.lineWidth = Math.max(2, tile * 0.13);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - tile * 0.16, cy, tile * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + tile * 0.34, cy);
  ctx.moveTo(cx + tile * 0.24, cy);
  ctx.lineTo(cx + tile * 0.24, cy + tile * 0.16);
  ctx.moveTo(cx + tile * 0.34, cy);
  ctx.lineTo(cx + tile * 0.34, cy + tile * 0.2);
  ctx.stroke();
}

function drawFlask(ctx, x, y, tile, time) {
  const cx = x + tile / 2, cy = y + tile / 2 + Math.sin(time * 2.4 + y) * tile * 0.04;
  ctx.fillStyle = 'rgba(255, 150, 40, 0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, tile * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.moveTo(cx - tile * 0.09, cy - tile * 0.3);
  ctx.lineTo(cx + tile * 0.09, cy - tile * 0.3);
  ctx.lineTo(cx + tile * 0.2, cy + tile * 0.05);
  ctx.quadraticCurveTo(cx + tile * 0.24, cy + tile * 0.3, cx, cy + tile * 0.3);
  ctx.quadraticCurveTo(cx - tile * 0.24, cy + tile * 0.3, cx - tile * 0.2, cy + tile * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffb340';
  ctx.fillRect(cx - tile * 0.15, cy + tile * 0.02, tile * 0.3, tile * 0.2);
  ctx.fillStyle = '#e8d9b0';
  ctx.fillRect(cx - tile * 0.1, cy - tile * 0.38, tile * 0.2, tile * 0.1);
}

function drawChalk(ctx, x, y, tile) {
  const cx = x + tile / 2, cy = y + tile / 2, r = tile * 0.26;
  ctx.strokeStyle = 'rgba(245, 240, 225, 0.92)';
  ctx.lineWidth = Math.max(1.8, tile * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
  ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
  ctx.stroke();
}

function drawCourier(ctx, x, y, tile, player, time, invulnerable) {
  const cx = x + tile / 2, cy = y + tile / 2;
  const bob = player.moving ? Math.sin(time * 14) * tile * 0.03 : 0;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.36, tile * 0.3, tile * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  if (invulnerable && Math.floor(time * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Teal cloak, cream hood, amber scarf: the courier reads at a glance.
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.moveTo(cx, cy - tile * 0.42 + bob);
  ctx.quadraticCurveTo(cx + tile * 0.36, cy - tile * 0.1, cx + tile * 0.3, cy + tile * 0.36);
  ctx.quadraticCurveTo(cx, cy + tile * 0.46, cx - tile * 0.3, cy + tile * 0.36);
  ctx.quadraticCurveTo(cx - tile * 0.36, cy - tile * 0.1, cx, cy - tile * 0.42 + bob);
  ctx.fill();
  ctx.fillStyle = '#f2e3c2';
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.2 + bob, tile * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#134e4a';
  ctx.beginPath();
  ctx.arc(cx + player.facing.x * tile * 0.05, cy - tile * 0.2 + bob + player.facing.y * tile * 0.04,
    tile * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(cx - tile * 0.2, cy - tile * 0.02 + bob, tile * 0.4, tile * 0.1);
  ctx.globalAlpha = 1;
}

function drawCourierLantern(ctx, cx, cy, tile, player, time) {
  const lx = cx + player.facing.x * tile * 0.42 + tile * 0.18;
  const ly = cy + player.facing.y * tile * 0.3 + tile * 0.14;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, tile * 0.85);
  glow.addColorStop(0, 'rgba(255, 205, 100, 0.95)');
  glow.addColorStop(1, 'rgba(255, 160, 40, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(lx, ly, tile * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d2c10';
  ctx.fillRect(lx - tile * 0.11, ly - tile * 0.16, tile * 0.22, tile * 0.32);
  ctx.fillStyle = '#ffd75e';
  ctx.fillRect(lx - tile * 0.07, ly - tile * 0.1, tile * 0.14, tile * 0.2);
}

function drawSentry(ctx, x, y, tile, sentry, time) {
  const cx = x + tile / 2, cy = y + tile / 2;
  const sway = Math.sin(time * 3 + sentry.index * 2) * tile * 0.03;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + tile * 0.38, tile * 0.32, tile * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tall dark warden with a pointed hood and a brass mask slit.
  ctx.fillStyle = sentry.state === 'stunned' ? '#3a3f4a' : '#1c1420';
  ctx.beginPath();
  ctx.moveTo(cx + sway, cy - tile * 0.58);
  ctx.quadraticCurveTo(cx + tile * 0.4, cy - tile * 0.18, cx + tile * 0.34, cy + tile * 0.4);
  ctx.quadraticCurveTo(cx, cy + tile * 0.5, cx - tile * 0.34, cy + tile * 0.4);
  ctx.quadraticCurveTo(cx - tile * 0.4, cy - tile * 0.18, cx + sway, cy - tile * 0.58);
  ctx.fill();
  ctx.strokeStyle = sentry.state === 'chase' ? 'rgba(255, 59, 48, 0.8)' : 'rgba(160, 90, 90, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#c9922e';
  ctx.fillRect(cx - tile * 0.16 + sway, cy - tile * 0.34, tile * 0.32, tile * 0.07);
  if (sentry.state === 'chase') {
    ctx.fillStyle = '#ff3b30';
    ctx.font = `bold ${Math.max(13, tile * 0.62)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', cx, cy - tile * 0.68);
  }
  if (sentry.state === 'stunned') {
    ctx.fillStyle = '#e8d9b0';
    ctx.font = `bold ${Math.max(10, tile * 0.4)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('z z', cx + tile * 0.3, cy - tile * 0.5);
  }
}

function drawEyes(ctx, cx, cy, tile, chasing, time) {
  const spread = tile * 0.14;
  const r = Math.max(2.2, tile * (chasing ? 0.105 : 0.08));
  const glow = ctx.createRadialGradient(cx, cy - tile * 0.22, 0, cx, cy - tile * 0.22, tile * 0.55);
  glow.addColorStop(0, chasing ? 'rgba(255, 59, 48, 0.5)' : 'rgba(255, 59, 48, 0.3)');
  glow.addColorStop(1, 'rgba(255, 59, 48, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy - tile * 0.22, tile * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff4438';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * spread, cy - tile * 0.22, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCompass(ctx, state, pcx, pcy, ecx, ecy, tile) {
  const angle = Math.atan2(ecy - pcy, ecx - pcx);
  const len = tile * 2.6;
  const tipX = pcx + Math.cos(angle) * len;
  const tipY = pcy + Math.sin(angle) * len;
  ctx.strokeStyle = '#ffd75e';
  ctx.fillStyle = '#ffd75e';
  ctx.lineWidth = Math.max(3, tile * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pcx + Math.cos(angle) * tile * 0.7, pcy + Math.sin(angle) * tile * 0.7);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tipX + Math.cos(angle) * tile * 0.42, tipY + Math.sin(angle) * tile * 0.42);
  ctx.lineTo(tipX + Math.cos(angle + 2.5) * tile * 0.34, tipY + Math.sin(angle + 2.5) * tile * 0.34);
  ctx.lineTo(tipX + Math.cos(angle - 2.5) * tile * 0.34, tipY + Math.sin(angle - 2.5) * tile * 0.34);
  ctx.closePath();
  ctx.fill();
  const dist = Math.abs(state.maze.exit.x - state.player.tile.x)
    + Math.abs(state.maze.exit.y - state.player.tile.y);
  ctx.font = `bold ${Math.max(12, tile * 0.55)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a3';
  ctx.fillText(`EXIT ${dist}`, tipX, tipY - tile * 0.5);
}
