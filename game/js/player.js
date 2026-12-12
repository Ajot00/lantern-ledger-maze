// player.js — the night courier: glide movement, collision, chalk.
//
// Movement answers at once: a key press starts the glide into the next
// tile immediately, a held key chains tile to tile, and a tap still
// completes the full tile (so careful players can inch junction to
// junction). Walls thud, locked gates rattle, a brass key turns in the
// lock as you step through. Floodwater slows the glide while the oil
// keeps draining — that is the flooded floor's whole argument.
//
// The module reports what happened through game.events ('step',
// 'thud', 'gate-locked', 'gate-open', 'arrived') and lets main.js own
// scoring, pickups and sound.

(function (root) {
  'use strict';

  var STEP_SECONDS = 0.16;    // one dry tile
  var FLOOD_SECONDS = 0.32;   // one flooded tile: slow wading
  var KNOCK_SECONDS = 0.26;   // sentry knockback slide

  function create(maze, mission) {
    return {
      x: maze.start.x,
      y: maze.start.y,
      px: maze.start.x + 0.5,   // smooth position, in tile units
      py: maze.start.y + 0.5,
      faceX: 1,
      faceY: 0,
      glide: null,              // {fromX, fromY, toX, toY, t, dur}
      keysHeld: 0,
      chalkLeft: mission.chalk,
      marks: new Set(),         // tile indexes with a chalk mark
      path: [],                 // queued tiles from a click-to-walk
      invuln: 0,                // seconds of post-catch grace
      bump: 0,                  // wall-bump squash timer for render
    };
  }

  function tileAt(maze, x, y) {
    if (x < 0 || y < 0 || x >= maze.W || y >= maze.H) return root.LL.MazeGen.WALL;
    return maze.tiles[y * maze.W + x];
  }

  function passable(maze, x, y) {
    return tileAt(maze, x, y) !== root.LL.MazeGen.WALL;
  }

  // Try to start gliding one tile. Returns true if the courier moved.
  function tryStep(game, dx, dy) {
    var p = game.player, maze = game.maze;
    var MG = root.LL.MazeGen;
    p.faceX = dx; p.faceY = dy;
    var nx = p.x + dx, ny = p.y + dy;
    var tile = tileAt(maze, nx, ny);

    if (tile === MG.WALL) {
      p.bump = 0.18;
      game.events.push({ type: 'thud', x: nx, y: ny });
      return false;
    }
    if (tile === MG.GATE) {
      if (p.keysHeld <= 0) {
        p.bump = 0.18;
        game.events.push({ type: 'gate-locked', x: nx, y: ny });
        return false;
      }
      // The brass key turns as you step through; the gate stays open.
      p.keysHeld -= 1;
      maze.tiles[ny * maze.W + nx] = MG.FLOOR;
      game.gatesOpen += 1;
      game.events.push({ type: 'gate-open', x: nx, y: ny });
    }

    p.glide = {
      fromX: p.x, fromY: p.y, toX: nx, toY: ny,
      t: 0, dur: tile === MG.FLOODED ? FLOOD_SECONDS : STEP_SECONDS,
      flooded: tile === MG.FLOODED,
    };
    p.x = nx; p.y = ny;
    return true;
  }

  // Advance the glide; when idle, follow the click-path or held keys.
  function update(game, dt, held) {
    var p = game.player;
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.bump > 0) p.bump = Math.max(0, p.bump - dt);

    if (p.glide) {
      var g = p.glide;
      g.t += dt;
      var k = Math.min(1, g.t / g.dur);
      // Ease-out: fast off the mark, gentle into the tile.
      var e = 1 - (1 - k) * (1 - k);
      p.px = g.fromX + 0.5 + (g.toX - g.fromX) * e;
      p.py = g.fromY + 0.5 + (g.toY - g.fromY) * e;
      if (k >= 1) {
        p.px = g.toX + 0.5;
        p.py = g.toY + 0.5;
        p.glide = null;
        game.events.push({ type: 'arrived', x: p.x, y: p.y, flooded: g.flooded, knock: !!g.knock });
      }
      return;
    }

    if (p.path.length) {
      var next = p.path[0];
      var dx = Math.sign(next.x - p.x), dy = Math.sign(next.y - p.y);
      if (dx === 0 && dy === 0) { p.path.shift(); return; }
      if (tryStep(game, dx, dy)) p.path.shift();
      else p.path = [];
      return;
    }

    if (held && (held.dx !== 0 || held.dy !== 0)) {
      tryStep(game, held.dx, held.dy);
    }
  }

  // A sentry catch shoves the courier back along open floor, away from
  // the red eyes, and grants a breath of grace to run.
  function knockback(game, fromX, fromY) {
    var p = game.player, maze = game.maze;
    var dx = Math.sign(p.x - Math.round(fromX));
    var dy = Math.sign(p.y - Math.round(fromY));
    if (dx === 0 && dy === 0) dx = -p.faceX;
    if (Math.abs(p.x - fromX) >= Math.abs(p.y - fromY)) dy = 0; else dx = 0;

    var tx = p.x, ty = p.y;
    for (var i = 0; i < 2; i++) {
      var nx = tx + dx, ny = ty + dy;
      if (!passable(maze, nx, ny)) break;
      if (tileAt(maze, nx, ny) === root.LL.MazeGen.GATE) break;
      tx = nx; ty = ny;
    }
    p.path = [];
    p.glide = {
      fromX: p.px - 0.5, fromY: p.py - 0.5, toX: tx, toY: ty,
      t: 0, dur: KNOCK_SECONDS, flooded: false, knock: true,
    };
    p.x = tx; p.y = ty;
    p.invuln = 2.0;
  }

  // Chalk: mark a junction you have tried, or wipe your own mark off.
  // Marks are limited per mission; wiping refunds the chalk.
  function toggleChalk(game, x, y) {
    var p = game.player, maze = game.maze;
    if (!passable(maze, x, y)) return 'wall';
    var i = y * maze.W + x;
    if (p.marks.has(i)) {
      p.marks.delete(i);
      p.chalkLeft += 1;
      return 'wiped';
    }
    if (p.chalkLeft <= 0) return 'empty';
    p.marks.add(i);
    p.chalkLeft -= 1;
    return 'marked';
  }

  root.LL = root.LL || {};
  root.LL.Player = {
    create: create,
    update: update,
    tryStep: tryStep,
    knockback: knockback,
    toggleChalk: toggleChalk,
    tileAt: tileAt,
    passable: passable,
  };
})(typeof window !== 'undefined' ? window : globalThis);
