// main.js — game loop and wiring: mission start, keyboard and mouse
// input, HUD numbers, pickups, gate unlocking, sentry catches, the win
// and oil-out overlays, and the mission strip. The run is timed and
// counted from the first step: TIME, STEPS, OIL, KEYS and MAP % are
// always on screen, and the finish screen judges them against par.

import { MISSIONS, missionById, parsFor, starsFor, formatTime } from './missions.js';
import { TILE, tileAt, generateMaze, mulberry32, key } from './maze-gen.js';
import { Player } from './player.js';
import { Sentry } from './sentries.js';
import { Lantern } from './lantern.js';
import { drawScene, mazeLayout } from './render.js';
import { drawParchmentMap, exploredPercent, revealAround } from './minimap.js';
import { Sound } from './audio.js';
import { loadSave, recordWin, starsOf, totalStars } from './save.js';

const board = document.getElementById('board');
const ctx = board.getContext('2d');
const minimap = document.getElementById('minimap');
const minimapCtx = minimap.getContext('2d');
const bigmapCanvas = document.getElementById('bigmap-canvas');
const bigmapCtx = bigmapCanvas.getContext('2d');
const sound = new Sound();
const save = loadSave();

const el = (id) => document.getElementById(id);
const hud = {
  mission: el('mission-line'), time: el('hud-time'), steps: el('hud-steps'),
  oil: el('hud-oil'), oilFill: el('oil-fill'), oilStat: el('oil-stat'),
  keys: el('hud-keys'), map: el('hud-map'), stars: el('hud-stars'),
  objective: el('objective'), twist: el('twist'), chalkLeft: el('chalk-left'),
  banner: el('banner'), bannerKicker: el('banner-kicker'),
  bannerTitle: el('banner-title'), bannerTwist: el('banner-twist'),
  toast: el('toast'), overlay: el('overlay'),
  overlayKicker: el('overlay-kicker'), overlayTitle: el('overlay-title'),
  overlayStars: el('overlay-stars'), overlayTable: el('overlay-table'),
  bigmap: el('bigmap'), strip: el('mission-strip'),
};

let state = null;
let heldDirs = []; // most recent first
let toastUntil = 0;
let bannerUntil = 0;

function startMission(id) {
  const mission = missionById(id);
  const maze = generateMaze(mission);
  const pars = parsFor(maze.solution.length - 1);
  state = {
    mission, maze, pars,
    player: new Player(maze),
    sentries: maze.sentrySpawns.map((s, i) => new Sentry(s, i)),
    lantern: new Lantern(mission),
    explored: new Set(),
    chalk: [],
    chalkLeft: mission.chalk,
    keysHeld: 0,
    steps: 0,
    time: 0,
    status: 'playing', // playing | won | lost | paused
    mapOpen: false,
    invuln: 0,
    flash: 0,
    shake: 0,
    exitGlowUntil: 3.2, // the gate glows through fog at the start
    rand: mulberry32(mission.seed * 31 + 7),
    result: null,
  };
  heldDirs = [];
  revealAround(state, state.lantern.radiusTiles(0));
  hud.mission.textContent = `MISSION ${mission.id}/8 · ${mission.name}`;
  hud.twist.textContent = mission.twist;
  hud.objective.textContent = mission.gates > 0
    ? `Find ${mission.gates === 1 ? 'the brass key' : 'the brass keys'}, open the gate${mission.gates > 1 ? 's' : ''}, reach the gold EXIT.`
    : 'Reach the gold EXIT gate before the oil runs out.';
  hud.bannerKicker.textContent = `MISSION ${mission.id} OF 8`;
  hud.bannerTitle.textContent = mission.name;
  hud.bannerTwist.textContent = mission.twist;
  hud.banner.classList.remove('hidden');
  bannerUntil = performance.now() + 3400;
  hud.overlay.classList.add('hidden');
  hud.bigmap.classList.add('hidden');
  showToast(`Mission ${mission.id}: ${mission.name} — oil ${mission.startOil}%`);
  buildStrip();
  updateHud();
}

function buildStrip() {
  hud.strip.innerHTML = '';
  for (const m of MISSIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mission-btn' + (state && m.id === state.mission.id ? ' current' : '');
    const stars = starsOf(save, m.id);
    btn.innerHTML = `<span class="m-num">${m.id}</span>`
      + `<span class="m-name">${m.name}</span>`
      + `<span class="m-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
    btn.title = `Mission ${m.id}: ${m.name} — ${m.twist}`;
    btn.addEventListener('click', () => { sound.ensure(); startMission(m.id); });
    hud.strip.appendChild(btn);
  }
}

function showToast(text, seconds = 2.6) {
  hud.toast.textContent = text;
  hud.toast.classList.remove('hidden');
  toastUntil = performance.now() + seconds * 1000;
}

function updateHud() {
  if (!state) return;
  hud.time.textContent = formatTime(state.time);
  hud.steps.textContent = String(state.steps);
  const oil = Math.ceil(state.lantern.oil);
  hud.oil.textContent = `${oil}%`;
  hud.oilFill.style.width = `${state.lantern.oil}%`;
  hud.oilStat.classList.toggle('low', state.lantern.low);
  hud.keys.textContent = String(state.keysHeld);
  hud.map.textContent = `${exploredPercent(state)}%`;
  hud.stars.textContent = `${totalStars(save)}/24`;
  hud.chalkLeft.textContent = String(state.chalkLeft);
}

function onArrive(tile) {
  const { maze } = state;
  state.steps += 1;
  state.lantern.spendStep();
  const type = tileAt(maze, tile.x, tile.y);
  sound.step(type === TILE.FLOODED);
  revealAround(state, state.lantern.radiusTiles(state.time));

  // Locked gate: stepping in with a key grinds it open for good.
  if (type === TILE.GATE) {
    const gate = maze.gates.find((g) => g.x === tile.x && g.y === tile.y && !g.open);
    if (gate && state.keysHeld > 0) {
      gate.open = true;
      state.keysHeld -= 1;
      maze.tiles[tile.y * maze.W + tile.x] = TILE.FLOOR;
      sound.gateOpen();
      showToast('Gate unlocked — the way to the EXIT is open');
    }
  }
  for (const k of maze.keys) {
    if (!k.taken && k.x === tile.x && k.y === tile.y) {
      k.taken = true;
      state.keysHeld += 1;
      sound.keyPickup();
      showToast('Brass key taken — find the locked gate');
    }
  }
  for (const f of maze.flasks) {
    if (!f.taken && f.x === tile.x && f.y === tile.y) {
      f.taken = true;
      state.lantern.refill(28);
      sound.flask();
      showToast('Oil flask +28% — the light grows');
    }
  }
  if (tile.x === maze.exit.x && tile.y === maze.exit.y) winRun();
}

function onBump(kind) {
  state.lantern.bump();
  state.shake = Math.max(state.shake, 0.35);
  sound.bump();
  if (kind === 'gate') showToast('Locked gate — you need a brass key');
}

function checkCatch() {
  if (state.invuln > 0 || state.status !== 'playing') return;
  for (const s of state.sentries) {
    if (s.state === 'stunned') continue;
    const d = Math.hypot(s.x - state.player.x, s.y - state.player.y);
    if (d < 0.55) {
      state.lantern.snuff();
      state.flash = 0.8;
      state.shake = 1;
      state.invuln = 2.6;
      s.stun(1.6);
      state.player.knockBack(5);
      revealAround(state, state.lantern.radiusTiles(state.time));
      sound.snuff();
      showToast('Sentry catch! Oil snuffed −25%');
      if (state.lantern.empty) loseRun();
      break;
    }
  }
}

function winRun() {
  if (state.status !== 'playing') return;
  state.status = 'won';
  const result = {
    time: state.time,
    steps: state.steps,
    oilLeft: Math.round(state.lantern.oil),
    map: exploredPercent(state),
  };
  const stars = starsFor(result, state.pars);
  state.result = { ...result, stars };
  recordWin(save, state.mission.id, result, stars);
  sound.win();
  hud.overlayKicker.textContent = `MISSION ${state.mission.id} OF 8 · VAULT CLEARED`;
  hud.overlayTitle.textContent = `${state.mission.name} — gate closed behind you`;
  hud.overlayStars.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  hud.overlayTable.innerHTML = [
    ['Time', `${formatTime(result.time)} · par ${formatTime(state.pars.parTime)}`],
    ['Steps', `${result.steps} · par ${state.pars.parSteps}`],
    ['Oil left', `${result.oilLeft}%`],
    ['Map inked', `${result.map}%`],
  ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  el('btn-next').textContent = state.mission.id < 8 ? 'Next mission' : 'Back to Mission 1';
  hud.overlay.classList.remove('hidden');
  buildStrip();
  updateHud();
}

function loseRun() {
  if (state.status !== 'playing') return;
  state.status = 'lost';
  sound.lose();
  hud.overlayKicker.textContent = `MISSION ${state.mission.id} OF 8 · LANTERN OUT`;
  hud.overlayTitle.textContent = 'The oil ran dry in the stacks';
  hud.overlayStars.textContent = '☆☆☆';
  hud.overlayTable.innerHTML = [
    ['Time', formatTime(state.time)],
    ['Steps', String(state.steps)],
    ['Map inked', `${exploredPercent(state)}%`],
    ['Lesson', 'Wrong turns cost light'],
  ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
  el('btn-next').textContent = 'Try again';
  hud.overlay.classList.remove('hidden');
  updateHud();
}

function update(dt) {
  if (!state || state.status !== 'playing' || state.mapOpen) return;
  state.time += dt;
  state.lantern.drain(dt);
  state.invuln = Math.max(0, state.invuln - dt);
  state.flash = Math.max(0, state.flash - dt * 1.6);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  if (state.lantern.low && !state.lantern.warnedLow && !state.lantern.empty) {
    state.lantern.warnedLow = true;
    sound.warn();
    showToast('Oil low — find a flask or the EXIT');
  }
  const held = heldDirs.length ? heldDirs[0] : null;
  state.player.update(dt, state.maze, held, state.keysHeld, { onArrive, onBump });
  if (state.status !== 'playing') return; // won mid-step
  for (const s of state.sentries) s.update(dt, state.maze, state.player, state.rand);
  checkCatch();
  if (state.lantern.empty && state.status === 'playing') loseRun();
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  update(dt);
  if (state) {
    drawScene(ctx, state, board.width, board.height, now / 1000);
    drawParchmentMap(minimapCtx, state, minimap.width, minimap.height, now / 1000);
    if (state.mapOpen) {
      drawParchmentMap(bigmapCtx, state, bigmapCanvas.width, bigmapCanvas.height, now / 1000);
    }
    updateHud();
  }
  if (now > toastUntil) hud.toast.classList.add('hidden');
  if (now > bannerUntil) hud.banner.classList.add('hidden');
  requestAnimationFrame(frame);
}

// ---------- Input ----------
const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

window.addEventListener('keydown', (e) => {
  if (!state) return;
  sound.ensure();
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    state.player.stopAuto();
    heldDirs = [KEY_DIRS[e.code], ...heldDirs.filter((d) => d !== KEY_DIRS[e.code])];
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    if (state.status === 'playing' && state.lantern.compassPulse(state.time)) {
      sound.compass();
      showToast('Compass pulse — follow the gold arrow (−4% oil)');
    }
  } else if (e.code === 'KeyM') {
    state.mapOpen = !state.mapOpen;
    hud.bigmap.classList.toggle('hidden', !state.mapOpen);
  } else if (e.code === 'KeyR') {
    startMission(state.mission.id);
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.status === 'playing') {
      state.status = 'paused';
      showToast('Paused — press P to carry on', 10);
    } else if (state.status === 'paused') {
      state.status = 'playing';
      toastUntil = 0;
    }
  } else if (e.code === 'Enter' && state.status === 'won') {
    startMission(state.mission.id < 8 ? state.mission.id + 1 : 1);
  } else if (/^Digit[1-8]$/.test(e.code)) {
    startMission(Number(e.code.slice(5)));
  }
});

window.addEventListener('keyup', (e) => {
  if (KEY_DIRS[e.code]) heldDirs = heldDirs.filter((d) => d !== KEY_DIRS[e.code]);
});

board.addEventListener('click', (e) => {
  if (!state || state.status !== 'playing') return;
  sound.ensure();
  const rect = board.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (board.width / rect.width);
  const py = (e.clientY - rect.top) * (board.height / rect.height);
  const { tile, ox, oy } = mazeLayout(state.maze, board.width, board.height, state.player);
  const tx = Math.floor((px - ox) / tile);
  const ty = Math.floor((py - oy) / tile);
  if (tx < 0 || ty < 0 || tx >= state.maze.W || ty >= state.maze.H) return;
  if (tileAt(state.maze, tx, ty) === TILE.WALL) return;
  if (e.shiftKey) {
    // Chalk: mark a junction you have tried, so the dark cannot fool you.
    const existing = state.chalk.findIndex((c) => c.x === tx && c.y === ty);
    if (existing >= 0) {
      state.chalk.splice(existing, 1);
      state.chalkLeft += 1;
    } else if (state.chalkLeft > 0) {
      state.chalk.push({ x: tx, y: ty });
      state.chalkLeft -= 1;
      sound.chalk();
    } else {
      showToast('No chalk left in the pouch');
    }
    updateHud();
    return;
  }
  if (!state.player.walkTo(state.maze, { x: tx, y: ty }, state.explored, state.keysHeld)) {
    showToast('The map has not inked a route there yet');
  }
});

el('btn-next').addEventListener('click', () => {
  sound.ensure();
  if (state.status === 'lost') startMission(state.mission.id);
  else startMission(state.mission.id < 8 ? state.mission.id + 1 : 1);
});
el('btn-replay').addEventListener('click', () => {
  sound.ensure();
  startMission(state.mission.id);
});

// A small read-only summary for play-testing tools: where things stand,
// never a way to move them. The game itself is played with keys and mouse.
window.LanternLedger = {
  summary() {
    if (!state) return null;
    return {
      mission: state.mission.id,
      status: state.status,
      time: Math.round(state.time * 10) / 10,
      steps: state.steps,
      oil: Math.round(state.lantern.oil),
      keysHeld: state.keysHeld,
      map: exploredPercent(state),
      player: { ...state.player.tile },
      exit: { ...state.maze.exit },
      keys: state.maze.keys.filter((k) => !k.taken).map((k) => ({ x: k.x, y: k.y })),
      gates: state.maze.gates.filter((g) => !g.open).map((g) => ({ x: g.x, y: g.y })),
      flasks: state.maze.flasks.filter((f) => !f.taken).map((f) => ({ x: f.x, y: f.y })),
      sentries: state.sentries.map((s) => ({
        x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10, state: s.state,
      })),
      maze: { W: state.maze.W, H: state.maze.H, tiles: [...state.maze.tiles] },
    };
  },
};

startMission(1);
requestAnimationFrame(frame);
