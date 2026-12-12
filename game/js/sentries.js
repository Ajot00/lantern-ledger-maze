// sentries.js — the archive's red-eyed patrols.
//
// Sentries walk the stacks on patrol routes. Step within five tiles
// and the eyes flare: the chase ring on the floor turns red and the
// sentry runs the corridors after you, pathfinding around corners
// (locked gates bar them too — they have no keys). A catch snuffs
// 25% of your oil and knocks you back; then the sentry pauses,
// satisfied, giving you a breath to run. Break away past eight tiles
// and it forgets you, returning to its rounds.

(function (root) {
  'use strict';

  var CHASE_RANGE = 5.2;     // tiles: eyes flare inside this
  var FORGET_RANGE = 8.5;    // tiles: chase cools beyond this
  var PATROL_SPEED = 1.7;    // tiles per second
  var CHASE_SPEED = 3.0;     // tiles per second — slower than a sprint
  var CATCH_DIST = 0.5;      // tiles between centres

  function create(maze) {
    return maze.sentrySpawns.map(function (spawn, i) {
      return {
        x: spawn.x, y: spawn.y,
        px: spawn.x + 0.5, py: spawn.y + 0.5,
        homeX: spawn.x, homeY: spawn.y,
        state: 'patrol',
        path: [],
        repath: i * 0.17,     // stagger the thinking
        pause: 0,             // satisfied pause after a catch
        seed: 977 + i * 131,
      };
    });
  }

  function gateBlocked(maze) {
    var blocked = new Set();
    maze.tiles.forEach(function (t, i) {
      if (t === root.LL.MazeGen.GATE) blocked.add(i);
    });
    return blocked;
  }

  function routeTo(game, sentry, tx, ty) {
    var maze = game.maze;
    var path = root.LL.MazeGen.route(
      maze.W, maze.H, maze.tiles,
      { x: Math.floor(sentry.px), y: Math.floor(sentry.py) },
      { x: tx, y: ty },
      gateBlocked(maze)
    );
    sentry.path = path ? path.slice(1) : [];
  }

  // Patrol target: a floor tile a good walk from home, chosen with a
  // per-sentry deterministic wobble so patrols feel alive, not random.
  function patrolTarget(game, sentry) {
    var maze = game.maze;
    sentry.seed = (sentry.seed * 1103515245 + 12345) % 2147483648;
    var floors = [];
    for (var y = 1; y < maze.H - 1; y++) {
      for (var x = 1; x < maze.W - 1; x++) {
        var t = maze.tiles[y * maze.W + x];
        if (t === root.LL.MazeGen.WALL || t === root.LL.MazeGen.GATE) continue;
        var d = Math.abs(x - sentry.homeX) + Math.abs(y - sentry.homeY);
        if (d >= 4 && d <= 13) floors.push({ x: x, y: y });
      }
    }
    if (!floors.length) return { x: sentry.homeX, y: sentry.homeY };
    return floors[sentry.seed % floors.length];
  }

  function distToPlayer(game, sentry) {
    var dx = sentry.px - game.player.px;
    var dy = sentry.py - game.player.py;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function update(game, dt) {
    game.sentries.forEach(function (sentry) {
      if (sentry.pause > 0) {
        sentry.pause = Math.max(0, sentry.pause - dt);
        return;
      }

      var dist = distToPlayer(game, sentry);
      if (sentry.state === 'patrol' && dist <= CHASE_RANGE && game.status === 'playing') {
        sentry.state = 'chase';
        sentry.repath = 0;
        game.events.push({ type: 'chase-start', x: sentry.x, y: sentry.y });
      } else if (sentry.state === 'chase' && dist > FORGET_RANGE) {
        sentry.state = 'patrol';
        sentry.path = [];
        sentry.repath = 0;
      }

      sentry.repath -= dt;
      if (sentry.state === 'chase') {
        if (sentry.repath <= 0) {
          routeTo(game, sentry, game.player.x, game.player.y);
          sentry.repath = 0.35;
        }
      } else if (!sentry.path.length && sentry.repath <= 0) {
        var target = patrolTarget(game, sentry);
        routeTo(game, sentry, target.x, target.y);
        sentry.repath = 0.6;
      }

      // Walk the path tile-centre to tile-centre.
      var speed = sentry.state === 'chase' ? CHASE_SPEED : PATROL_SPEED;
      var budget = speed * dt;
      while (budget > 0 && sentry.path.length) {
        var next = sentry.path[0];
        var tx = next.x + 0.5, ty = next.y + 0.5;
        var dx = tx - sentry.px, dy = ty - sentry.py;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d <= budget) {
          sentry.px = tx; sentry.py = ty;
          sentry.x = next.x; sentry.y = next.y;
          sentry.path.shift();
          budget -= d;
        } else {
          sentry.px += (dx / d) * budget;
          sentry.py += (dy / d) * budget;
          budget = 0;
        }
      }
      sentry.x = Math.floor(sentry.px);
      sentry.y = Math.floor(sentry.py);

      // The catch: one hiss, a quarter of the lantern, a shove.
      if (game.status === 'playing' &&
          game.player.invuln <= 0 &&
          distToPlayer(game, sentry) <= CATCH_DIST) {
        sentry.state = 'patrol';
        sentry.path = [];
        sentry.pause = 1.8;
        game.events.push({ type: 'catch', x: sentry.px, y: sentry.py });
      }
    });
  }

  root.LL = root.LL || {};
  root.LL.Sentries = {
    create: create,
    update: update,
    CHASE_RANGE: CHASE_RANGE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
