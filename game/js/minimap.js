// minimap.js — the parchment map that fills as you go. Explored
// corridors ink themselves onto cream parchment in sepia; unexplored
// vault stays blank. The same drawing serves the side-panel minimap
// and the big M-key overlay, only the scale changes.

import { TILE, tileAt, key } from './maze-gen.js';

const PARCHMENT = '#e9d9ae';
const PARCHMENT_EDGE = '#c9b183';
const INK_WALL = '#5a4632';
const INK_FLOOR = '#f4ead0';
const INK_FLOODED = '#9fc4c9';

export function exploredPercent(state) {
  const { maze, explored } = state;
  let seen = 0;
  for (const k of explored) {
    const [x, y] = k.split(',').map(Number);
    if (tileAt(maze, x, y) !== TILE.WALL) seen++;
  }
  return Math.min(100, Math.round((seen / maze.floorCount) * 100));
}

// Reveal tiles around the courier: the lantern inks what it lights.
export function revealAround(state, radius) {
  const { maze, explored, player } = state;
  const r = Math.ceil(radius);
  for (let y = player.tile.y - r; y <= player.tile.y + r; y++) {
    for (let x = player.tile.x - r; x <= player.tile.x + r; x++) {
      if (x < 0 || y < 0 || x >= maze.W || y >= maze.H) continue;
      const d = Math.hypot(x - player.tile.x, y - player.tile.y);
      if (d <= radius + 0.4) explored.add(key(x, y));
    }
  }
}

export function drawParchmentMap(ctx, state, width, height, time) {
  const { maze, explored, player } = state;
  ctx.save();
  // Parchment sheet with a burnt edge.
  ctx.fillStyle = PARCHMENT;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = PARCHMENT_EDGE;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.strokeStyle = 'rgba(122, 90, 52, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  const pad = 16;
  const scale = Math.min((width - pad * 2) / maze.W, (height - pad * 2) / maze.H);
  const ox = (width - maze.W * scale) / 2;
  const oy = (height - maze.H * scale) / 2;
  const px = (x) => ox + x * scale;
  const py = (y) => oy + y * scale;

  // Ink only what the lantern has lit. Blank parchment is the unknown.
  for (let y = 0; y < maze.H; y++) {
    for (let x = 0; x < maze.W; x++) {
      if (!explored.has(key(x, y))) continue;
      const t = tileAt(maze, x, y);
      if (t === TILE.WALL) {
        ctx.fillStyle = INK_WALL;
        ctx.fillRect(px(x), py(y), scale + 0.5, scale + 0.5);
      } else if (t === TILE.FLOODED) {
        ctx.fillStyle = INK_FLOODED;
        ctx.fillRect(px(x), py(y), scale + 0.5, scale + 0.5);
      } else if (t === TILE.GATE) {
        ctx.fillStyle = '#b8862e';
        ctx.fillRect(px(x), py(y), scale + 0.5, scale + 0.5);
      } else {
        ctx.fillStyle = INK_FLOOR;
        ctx.fillRect(px(x), py(y), scale + 0.5, scale + 0.5);
      }
    }
  }

  // Chalk marks the courier left on junctions.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = Math.max(1.4, scale * 0.16);
  ctx.lineCap = 'round';
  for (const mark of state.chalk) {
    if (!explored.has(key(mark.x, mark.y))) continue;
    const cx = px(mark.x) + scale / 2, cy = py(mark.y) + scale / 2;
    const r = scale * 0.34;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }

  // Keys and flasks only once their tile has been inked.
  for (const k of maze.keys) {
    if (k.taken || !explored.has(key(k.x, k.y))) continue;
    drawMapDot(ctx, px(k.x) + scale / 2, py(k.y) + scale / 2, scale, '#c9922e', 'K');
  }
  for (const f of maze.flasks) {
    if (f.taken || !explored.has(key(f.x, f.y))) continue;
    drawMapDot(ctx, px(f.x) + scale / 2, py(f.y) + scale / 2, scale, '#d97706', 'O');
  }

  // The exit is drawn in gold once seen, or while the compass pulse burns.
  const exitSeen = explored.has(key(maze.exit.x, maze.exit.y));
  if (exitSeen || state.lantern.compassActive(state.time)) {
    const cx = px(maze.exit.x) + scale / 2, cy = py(maze.exit.y) + scale / 2;
    const pulse = 1 + Math.sin(time * 4) * 0.18;
    ctx.fillStyle = '#e0a81c';
    ctx.beginPath();
    ctx.arc(cx, cy, scale * 0.62 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5410';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (scale >= 9) {
      ctx.fillStyle = '#4a3205';
      ctx.font = `bold ${Math.max(9, scale * 0.72)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('EXIT', cx, cy - scale * 0.95);
    }
  }

  // Start post and the courier, a teal dot with a lantern halo.
  ctx.fillStyle = '#5a4632';
  ctx.beginPath();
  ctx.arc(px(maze.start.x) + scale / 2, py(maze.start.y) + scale / 2,
    Math.max(2, scale * 0.22), 0, Math.PI * 2);
  ctx.fill();
  const pcx = px(player.x) + scale / 2, pcy = py(player.y) + scale / 2;
  const halo = ctx.createRadialGradient(pcx, pcy, 0, pcx, pcy, scale * 1.6);
  halo.addColorStop(0, 'rgba(255, 179, 64, 0.85)');
  halo.addColorStop(1, 'rgba(255, 179, 64, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(pcx, pcy, scale * 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.arc(pcx, pcy, Math.max(2.6, scale * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#083f3a';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawMapDot(ctx, cx, cy, scale, color, letter) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(3, scale * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60, 40, 10, 0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (scale >= 10) {
    ctx.fillStyle = '#fff7e0';
    ctx.font = `bold ${Math.max(8, scale * 0.55)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, cx, cy + 0.5);
  }
}
