// sentries.js — the archive wardens. They patrol the stacks at a walk,
// and when the courier's lantern comes within their chase radius they
// hunt along the corridors. A catch snuffs 25% of the oil and knocks
// the courier back; the sentry then stands stunned, eyes dim, while
// you slip away. The red ring on the floor is the chase radius itself,
// so the threat reads in a still frame.

import { TILE, tileAt, bfsPath } from './maze-gen.js';

export const CHASE_RADIUS = 5; // tiles, Manhattan
const PATROL_SPEED = 2.3;
const CHASE_SPEED = 3.5;

export class Sentry {
  constructor(spawn, index) {
    this.tile = { ...spawn };
    this.pos = { x: spawn.x, y: spawn.y };
    this.from = { ...spawn };
    this.to = null;
    this.progress = 0;
    this.index = index;
    this.state = 'patrol'; // patrol | chase | stunned
    this.stunFor = 0;
    this.lastDir = { x: 0, y: 1 };
    this.wanderTarget = null;
    this.repathIn = 0;
  }

  get x() { return this.pos.x; }
  get y() { return this.pos.y; }

  distanceTo(player) {
    return Math.abs(player.x - this.x) + Math.abs(player.y - this.y);
  }

  update(dt, maze, player, rand) {
    if (this.stunFor > 0) {
      this.stunFor -= dt;
      this.state = 'stunned';
      this.pos = { ...this.tile };
      this.to = null;
      return;
    }
    const dist = this.distanceTo(player);
    const wasChasing = this.state === 'chase';
    this.state = dist <= CHASE_RADIUS ? 'chase' : 'patrol';
    if (this.state === 'chase' && !wasChasing) this.repathIn = 0;

    if (!this.to) {
      const next = this.pickNextTile(maze, player, rand);
      if (next) {
        this.from = { ...this.tile };
        this.to = next;
        this.progress = 0;
        this.lastDir = { x: next.x - this.tile.x, y: next.y - this.tile.y };
      }
    }
    if (!this.to) return;
    const speed = this.state === 'chase' ? CHASE_SPEED : PATROL_SPEED;
    this.progress += speed * dt;
    if (this.progress >= 1) {
      this.tile = { ...this.to };
      this.pos = { ...this.tile };
      this.to = null;
      this.progress = 0;
    } else {
      this.pos = {
        x: this.from.x + (this.to.x - this.from.x) * this.progress,
        y: this.from.y + (this.to.y - this.from.y) * this.progress,
      };
    }
  }

  pickNextTile(maze, player, rand) {
    if (this.state === 'chase') {
      // Hunt along real corridors. Locked gates bar sentries too, so a
      // gate you have not opened yet is also a wall that protects you.
      const path = bfsPath(maze, this.tile, player.tile, false);
      if (path && path.length > 1) return path[1];
    }
    // Patrol: head for a wandering post, replanned every few seconds,
    // otherwise drift without doubling back unless the stack ends.
    this.repathIn -= 1;
    if (!this.wanderTarget || this.repathIn <= 0
      || (this.wanderTarget.x === this.tile.x && this.wanderTarget.y === this.tile.y)) {
      this.wanderTarget = randomFloorTile(maze, rand, this.tile);
      this.repathIn = 14;
    }
    if (this.wanderTarget) {
      const path = bfsPath(maze, this.tile, this.wanderTarget, false);
      if (path && path.length > 1) return path[1];
    }
    const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: this.tile.x + dx, y: this.tile.y + dy, dx, dy }))
      .filter((n) => {
        const t = tileAt(maze, n.x, n.y);
        return t !== TILE.WALL && t !== TILE.GATE;
      });
    if (!options.length) return null;
    const forward = options.filter(
      (n) => !(n.dx === -this.lastDir.x && n.dy === -this.lastDir.y),
    );
    const pool = forward.length ? forward : options;
    const pick = pool[Math.floor(rand() * pool.length)];
    return { x: pick.x, y: pick.y };
  }

  stun(seconds) {
    this.stunFor = seconds;
    this.state = 'stunned';
    this.to = null;
    this.pos = { ...this.tile };
  }
}

function randomFloorTile(maze, rand, near) {
  for (let tries = 0; tries < 40; tries++) {
    const x = 1 + Math.floor(rand() * (maze.W - 2));
    const y = 1 + Math.floor(rand() * (maze.H - 2));
    const t = tileAt(maze, x, y);
    if (t === TILE.WALL || t === TILE.GATE) continue;
    const d = Math.abs(x - near.x) + Math.abs(y - near.y);
    if (d >= 6 && d <= 22) return { x, y };
  }
  return null;
}
