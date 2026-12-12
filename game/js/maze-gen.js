// maze-gen.js — seeded vault generation: recursive backtracker, braided
// loops that never bypass a locked gate, keys hidden off the direct route,
// oil flasks in dead ends, sentry posts far from the courier's start.
//
// Tiles: 0 floor, 1 wall (book stack), 2 locked gate, 3 flooded floor.

export const TILE = { FLOOR: 0, WALL: 1, GATE: 2, FLOODED: 3 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const key = (x, y) => `${x},${y}`;

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.W && y < maze.H;
}

export function tileAt(maze, x, y) {
  if (!inBounds(maze, x, y)) return TILE.WALL;
  return maze.tiles[y * maze.W + x];
}

// Breadth-first path over tiles. Gates count as passable only when the
// caller says the courier could open them (or is planning with a key).
export function bfsPath(maze, from, to, gatesPassable = false) {
  const { W, H, tiles } = maze;
  const prev = new Map();
  const seen = new Set([key(from.x, from.y)]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      const path = [cur];
      let k = key(cur.x, cur.y);
      while (prev.has(k)) {
        const p = prev.get(k);
        path.unshift(p);
        k = key(p.x, p.y);
      }
      return path;
    }
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = tiles[ny * W + nx];
      if (t === TILE.WALL) continue;
      if (t === TILE.GATE && !gatesPassable) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

// Distance field from a tile, used for placement and sentry brains.
export function bfsDistances(maze, from, gatesPassable = false) {
  const { W, H, tiles } = maze;
  const dist = new Map([[key(from.x, from.y), 0]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(key(cur.x, cur.y));
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = tiles[ny * W + nx];
      if (t === TILE.WALL) continue;
      if (t === TILE.GATE && !gatesPassable) continue;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

function carveCells(cols, rows, rand) {
  // Perfect maze over cells, then expanded to a tile grid.
  const visited = new Set(['0,0']);
  const stack = [{ cx: 0, cy: 0 }];
  const passages = new Set();
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => ({ cx: cur.cx + dx, cy: cur.cy + dy, dx, dy }))
      .filter((n) => n.cx >= 0 && n.cy >= 0 && n.cx < cols && n.cy < rows
        && !visited.has(`${n.cx},${n.cy}`));
    if (!options.length) { stack.pop(); continue; }
    const next = options[Math.floor(rand() * options.length)];
    passages.add(key(cur.cx * 2 + 1 + next.dx, cur.cy * 2 + 1 + next.dy));
    visited.add(`${next.cx},${next.cy}`);
    stack.push(next);
  }
  return passages;
}

export function generateMaze(mission) {
  const rand = mulberry32(mission.seed);
  const W = mission.cols * 2 + 1;
  const H = mission.rows * 2 + 1;
  const tiles = new Array(W * H).fill(TILE.WALL);
  const passages = carveCells(mission.cols, mission.rows, rand);
  for (let cy = 0; cy < mission.rows; cy++) {
    for (let cx = 0; cx < mission.cols; cx++) {
      tiles[(cy * 2 + 1) * W + (cx * 2 + 1)] = TILE.FLOOR;
    }
  }
  for (const p of passages) {
    const [x, y] = p.split(',').map(Number);
    tiles[y * W + x] = TILE.FLOOR;
  }
  const maze = { W, H, tiles, mission };
  const start = { x: 1, y: 1 };
  // The exit is the farthest floor tile from the start, so the way out is
  // always worth finding and never a short stroll.
  const distFromStart = bfsDistances(maze, start, true);
  let exit = start, best = -1;
  for (const [k, d] of distFromStart) {
    if (d > best) { best = d; const [x, y] = k.split(',').map(Number); exit = { x, y }; }
  }
  maze.start = start;
  maze.exit = exit;

  // Locked gates sit ON the solution route. With gates blocked the exit
  // must be unreachable, before and after braiding loops into the maze.
  const solution = bfsPath(maze, start, exit, true);
  const gateTiles = [];
  if (mission.gates > 0 && solution) {
    const fractions = mission.gates === 1 ? [0.62] : [0.42, 0.74];
    for (const f of fractions) {
      const idx = Math.min(solution.length - 3, Math.max(4, Math.floor(solution.length * f)));
      const g = solution[idx];
      if (tiles[g.y * W + g.x] === TILE.FLOOR && !gateTiles.some((t) => t.x === g.x && t.y === g.y)) {
        tiles[g.y * W + g.x] = TILE.GATE;
        gateTiles.push({ x: g.x, y: g.y, open: false });
      }
    }
  }
  maze.gates = gateTiles;

  braidLoops(maze, rand);
  maze.solution = bfsPath(maze, start, exit, true) || solution;
  maze.keys = placeKeys(maze, rand);
  maze.flasks = placeFlasks(maze, rand, mission.flasks);
  maze.sentrySpawns = placeSentries(maze, rand, mission.sentries);
  if (mission.flooded > 0) floodTiles(maze, rand, mission.flooded);
  maze.floorCount = tiles.filter((t) => t !== TILE.WALL).length;
  return maze;
}

// Knock out some interior walls to make loops and route choices, but never
// a wall whose removal would let the courier walk around a locked gate.
function braidLoops(maze, rand) {
  const { W, H, tiles } = maze;
  const candidates = [];
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (tiles[y * W + x] !== TILE.WALL) continue;
      const horiz = tiles[y * W + x - 1] !== TILE.WALL && tiles[y * W + x + 1] !== TILE.WALL;
      const vert = tiles[(y - 1) * W + x] !== TILE.WALL && tiles[(y + 1) * W + x] !== TILE.WALL;
      if (horiz !== vert) candidates.push({ x, y });
    }
  }
  shuffle(candidates, rand);
  let opened = 0;
  const target = Math.floor(candidates.length * 0.16);
  for (const c of candidates) {
    if (opened >= target) break;
    tiles[c.y * W + c.x] = TILE.FLOOR;
    const bypass = maze.gates.length > 0 && bfsPath(maze, maze.start, maze.exit, false);
    if (bypass) {
      tiles[c.y * W + c.x] = TILE.WALL; // would defeat a gate: keep the wall
    } else {
      opened++;
    }
  }
}

// Key i must be reachable while gates i..end are still locked, and it is
// placed far from the solution route so fetching it is a real detour.
function placeKeys(maze, rand) {
  const keys = [];
  const onSolution = new Set((maze.solution || []).map((p) => key(p.x, p.y)));
  for (let i = 0; i < maze.gates.length; i++) {
    const saved = maze.gates.map((g) => maze.tiles[g.y * maze.W + g.x]);
    maze.gates.forEach((g, j) => {
      maze.tiles[g.y * maze.W + g.x] = j < i ? TILE.FLOOR : TILE.GATE;
    });
    const dist = bfsDistances(maze, maze.start, false);
    maze.gates.forEach((g, j) => { maze.tiles[g.y * maze.W + g.x] = saved[j]; });
    let pick = null, pickScore = -1;
    for (const [k, d] of dist) {
      const [x, y] = k.split(',').map(Number);
      if (x === maze.start.x && y === maze.start.y) continue;
      if (x === maze.exit.x && y === maze.exit.y) continue;
      if (keys.some((kk) => kk.x === x && kk.y === y)) continue;
      const detour = onSolution.has(k) ? 0 : 14;
      const score = d + detour + rand() * 6;
      if (score > pickScore) { pickScore = score; pick = { x, y, taken: false }; }
    }
    if (pick) keys.push(pick);
  }
  return keys;
}

function deadEnds(maze) {
  const ends = [];
  for (let y = 1; y < maze.H - 1; y++) {
    for (let x = 1; x < maze.W - 1; x++) {
      if (tileAt(maze, x, y) === TILE.WALL) continue;
      const open = DIRS.filter(([dx, dy]) => tileAt(maze, x + dx, y + dy) !== TILE.WALL).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}

function placeFlasks(maze, rand, count) {
  const taken = new Set([
    key(maze.start.x, maze.start.y), key(maze.exit.x, maze.exit.y),
    ...maze.keys.map((k) => key(k.x, k.y)),
    ...maze.gates.map((g) => key(g.x, g.y)),
  ]);
  const spots = deadEnds(maze).filter((p) => !taken.has(key(p.x, p.y)));
  shuffle(spots, rand);
  const flasks = [];
  for (const s of spots) {
    if (flasks.length >= count) break;
    if (flasks.some((f) => Math.abs(f.x - s.x) + Math.abs(f.y - s.y) < 8)) continue;
    flasks.push({ x: s.x, y: s.y, taken: false });
  }
  return flasks;
}

function placeSentries(maze, rand, count) {
  if (!count) return [];
  const dist = bfsDistances(maze, maze.start, true);
  const spots = [];
  for (const [k, d] of dist) {
    if (d < 16) continue;
    const [x, y] = k.split(',').map(Number);
    if (x === maze.exit.x && y === maze.exit.y) continue;
    spots.push({ x, y, d });
  }
  shuffle(spots, rand);
  const spawns = [];
  for (const s of spots) {
    if (spawns.length >= count) break;
    if (spawns.some((p) => Math.abs(p.x - s.x) + Math.abs(p.y - s.y) < 12)) continue;
    spawns.push({ x: s.x, y: s.y });
  }
  return spawns;
}

function floodTiles(maze, rand, fraction) {
  const protectedTiles = new Set([
    key(maze.start.x, maze.start.y), key(maze.exit.x, maze.exit.y),
    ...maze.keys.map((k) => key(k.x, k.y)),
  ]);
  for (let y = 1; y < maze.H - 1; y++) {
    for (let x = 1; x < maze.W - 1; x++) {
      const i = y * maze.W + x;
      if (maze.tiles[i] !== TILE.FLOOR) continue;
      if (protectedTiles.has(key(x, y))) continue;
      if (rand() < fraction) maze.tiles[i] = TILE.FLOODED;
    }
  }
}

function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
