// player.js — the night courier: smooth tile-to-tile glide that answers
// the instant a key is pressed, a trail of visited tiles (used for the
// sentry knockback), chalk marks, and click-to-walk along explored
// corridors. Flooded tiles slow the glide to a wade.

import { TILE, tileAt, bfsPath, key } from './maze-gen.js';

export const SPEED = 6.2; // tiles per second on dry stone
export const FLOOD_SPEED = 3.4;

export class Player {
  constructor(maze) {
    this.tile = { ...maze.start };
    this.pos = { x: maze.start.x, y: maze.start.y }; // float, tile units
    this.from = { ...maze.start };
    this.to = null; // tile being glided into
    this.progress = 0;
    this.facing = { x: 1, y: 0 };
    this.trail = [{ ...maze.start }];
    this.autoPath = [];
    this.bumpCooldown = 0;
    this.moving = false;
  }

  get x() { return this.pos.x; }
  get y() { return this.pos.y; }

  speedOn(maze) {
    return tileAt(maze, this.tile.x, this.tile.y) === TILE.FLOODED
      ? FLOOD_SPEED
      : SPEED;
  }

  // Try to start gliding into the neighbouring tile. Returns 'move',
  // 'gate' (locked, needs a key), 'wall', or 'busy'.
  tryStep(maze, dir, keysHeld) {
    if (this.to) return 'busy';
    const nx = this.tile.x + dir.x;
    const ny = this.tile.y + dir.y;
    const t = tileAt(maze, nx, ny);
    this.facing = { ...dir };
    if (t === TILE.WALL) return 'wall';
    if (t === TILE.GATE && keysHeld <= 0) return 'gate';
    this.from = { ...this.tile };
    this.to = { x: nx, y: ny };
    this.progress = 0;
    return 'move';
  }

  // Advance the glide. Calls onArrive(tile) when a new tile is entered.
  update(dt, maze, heldDir, keysHeld, hooks) {
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    if (!this.to) {
      let dir = heldDir;
      if (!dir && this.autoPath.length) {
        const next = this.autoPath[0];
        dir = { x: Math.sign(next.x - this.tile.x), y: Math.sign(next.y - this.tile.y) };
        if (dir.x === 0 && dir.y === 0) { this.autoPath.shift(); return; }
      }
      if (dir) {
        const result = this.tryStep(maze, dir, keysHeld);
        if (result === 'wall' || result === 'gate') {
          this.autoPath = [];
          if (this.bumpCooldown <= 0) {
            hooks.onBump(result);
            this.bumpCooldown = 0.32;
          }
        } else if (this.autoPath.length
          && this.to.x === this.autoPath[0].x && this.to.y === this.autoPath[0].y) {
          this.autoPath.shift();
        }
      }
    }
    this.moving = Boolean(this.to);
    if (!this.to) {
      this.pos = { ...this.tile };
      return;
    }
    const dist = Math.hypot(this.to.x - this.from.x, this.to.y - this.from.y) || 1;
    this.progress += (this.speedOn(maze) * dt) / dist;
    if (this.progress >= 1) {
      this.tile = { ...this.to };
      this.pos = { ...this.tile };
      this.to = null;
      this.progress = 0;
      this.trail.push({ ...this.tile });
      if (this.trail.length > 400) this.trail.shift();
      hooks.onArrive(this.tile);
      // Chain straight into the next held step so movement never stutters.
      this.update(0, maze, heldDir, keysHeld, hooks);
    } else {
      this.pos = {
        x: this.from.x + (this.to.x - this.from.x) * this.progress,
        y: this.from.y + (this.to.y - this.from.y) * this.progress,
      };
    }
  }

  // Click-to-walk: pathfind through corridors the parchment map has
  // already inked. The clicked tile itself may be one step into the dark.
  walkTo(maze, target, explored, keysHeld) {
    const passable = {
      W: maze.W, H: maze.H,
      tiles: maze.tiles.map((t, i) => {
        const x = i % maze.W, y = Math.floor(i / maze.W);
        if (t === TILE.WALL) return TILE.WALL;
        if (x === target.x && y === target.y) return TILE.FLOOR;
        if (x === this.tile.x && y === this.tile.y) return TILE.FLOOR;
        if (!explored.has(key(x, y))) return TILE.WALL;
        return t;
      }),
    };
    const path = bfsPath(passable, this.tile, target, keysHeld > 0);
    if (!path || path.length < 2) return false;
    this.autoPath = path.slice(1);
    return true;
  }

  stopAuto() {
    this.autoPath = [];
  }

  // A sentry catch knocks the courier back along their own trail.
  knockBack(stepsBack) {
    const idx = Math.max(0, this.trail.length - 1 - stepsBack);
    const dest = this.trail[idx];
    this.tile = { ...dest };
    this.pos = { ...dest };
    this.from = { ...dest };
    this.to = null;
    this.autoPath = [];
    this.trail = this.trail.slice(0, idx + 1);
    return dest;
  }
}
