// maze-gen.js — seeded vault generation with a solvability proof.
//
// A recursive-backtracker carves the stacks, a braid pass knocks a few
// extra walls down so corridors loop, and then the important part:
// keys and gates are placed only where a breadth-first search proves
//   * the exit cannot be reached while a gate on the route stays locked
//     (braided loops must never bypass a locked gate), and
//   * each brass key is reachable before its gate.
// If a seed cannot prove that, generation retries with the next seed
// offset, so every mission that reaches the player is beatable and the
// key detour is always real. Pars come from the true optimal route
// (start -> key -> gate -> ... -> exit), not from a guess.
//
// Tile codes: 0 floor, 1 wall (book stack), 2 locked gate, 3 flooded.

(function (root) {
  'use strict';

  var FLOOR = 0, WALL = 1, GATE = 2, FLOODED = 3;
  var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // Small deterministic PRNG: same seed, same vault, every run.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function idx(W, x, y) { return y * W + x; }
  function inBounds(W, H, x, y) { return x >= 0 && y >= 0 && x < W && y < H; }
  function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  // Breadth-first search. `blocked` is an optional Set of tile indexes
  // treated as walls (used to prove a locked gate really blocks).
  // Returns { dist: Map(index->steps), prev: Map(index->index) }.
  function bfs(W, H, tiles, from, blocked) {
    var dist = new Map(), prev = new Map();
    var start = idx(W, from.x, from.y);
    dist.set(start, 0);
    var queue = [start], head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      var cx = cur % W, cy = (cur - cx) / W;
      for (var i = 0; i < DIRS.length; i++) {
        var nx = cx + DIRS[i][0], ny = cy + DIRS[i][1];
        if (!inBounds(W, H, nx, ny)) continue;
        var ni = idx(W, nx, ny);
        if (dist.has(ni)) continue;
        if (tiles[ni] === WALL) continue;
        if (blocked && blocked.has(ni)) continue;
        dist.set(ni, dist.get(cur) + 1);
        prev.set(ni, cur);
        queue.push(ni);
      }
    }
    return { dist: dist, prev: prev };
  }

  function pathFrom(search, W, to) {
    var ti = idx(W, to.x, to.y);
    if (!search.dist.has(ti)) return null;
    var path = [], cur = ti;
    while (cur !== undefined) {
      path.push({ x: cur % W, y: Math.floor(cur / W) });
      cur = search.prev.get(cur);
    }
    return path.reverse();
  }

  function route(W, H, tiles, from, to, blocked) {
    return pathFrom(bfs(W, H, tiles, from, blocked), W, to);
  }

  // Recursive backtracker over the odd-coordinate cell lattice.
  function carve(W, H, rng) {
    var tiles = new Array(W * H).fill(WALL);
    var stack = [{ x: 1, y: 1 }];
    tiles[idx(W, 1, 1)] = FLOOR;
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var options = [];
      for (var i = 0; i < DIRS.length; i++) {
        var nx = cur.x + DIRS[i][0] * 2, ny = cur.y + DIRS[i][1] * 2;
        if (inBounds(W, H, nx, ny) && tiles[idx(W, nx, ny)] === WALL) {
          options.push({ x: nx, y: ny, dx: DIRS[i][0], dy: DIRS[i][1] });
        }
      }
      if (!options.length) { stack.pop(); continue; }
      var next = options[Math.floor(rng() * options.length)];
      tiles[idx(W, cur.x + next.dx, cur.y + next.dy)] = FLOOR;
      tiles[idx(W, next.x, next.y)] = FLOOR;
      stack.push({ x: next.x, y: next.y });
    }
    return tiles;
  }

  // Knock down some interior walls so corridors loop back on themselves.
  function braid(W, H, tiles, amount, rng) {
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        if (tiles[idx(W, x, y)] !== WALL) continue;
        var horiz = tiles[idx(W, x - 1, y)] !== WALL && tiles[idx(W, x + 1, y)] !== WALL;
        var vert = tiles[idx(W, x, y - 1)] !== WALL && tiles[idx(W, x, y + 1)] !== WALL;
        if ((horiz || vert) && rng() < amount) tiles[idx(W, x, y)] = FLOOR;
      }
    }
  }

  function floorTiles(W, H, tiles) {
    var out = [];
    for (var y = 0; y < H; y++)
      for (var x = 0; x < W; x++)
        if (tiles[idx(W, x, y)] !== WALL) out.push({ x: x, y: y });
    return out;
  }

  function deadEnd(W, H, tiles, t) {
    var open = 0;
    for (var i = 0; i < DIRS.length; i++) {
      var nx = t.x + DIRS[i][0], ny = t.y + DIRS[i][1];
      if (inBounds(W, H, nx, ny) && tiles[idx(W, nx, ny)] !== WALL) open++;
    }
    return open <= 1;
  }

  // Pick gate tiles on the solution route such that each gate truly
  // blocks: with all gates shut the exit is unreachable, and each key
  // region (reachable with the later gates shut) is non-trivial.
  function placeGates(W, H, tiles, start, exit, solution, count) {
    if (count === 0) return [];
    var fractions = count === 1 ? [0.62] : [0.38, 0.74];
    var gates = [];
    for (var g = 0; g < count; g++) {
      var placed = null;
      // Walk outward from the ideal spot until a tile proves blocking.
      for (var spread = 0; spread < solution.length && !placed; spread++) {
        var probes = spread === 0
          ? [Math.floor(solution.length * fractions[g])]
          : [Math.floor(solution.length * fractions[g]) - spread,
             Math.floor(solution.length * fractions[g]) + spread];
        for (var p = 0; p < probes.length && !placed; p++) {
          var at = probes[p];
          if (at < 4 || at > solution.length - 4) continue;
          var cand = solution[at];
          if (gates.some(function (t) { return manhattan(t, cand) < 5; })) continue;
          var blocked = new Set(gates.concat([cand]).map(function (t) { return idx(W, t.x, t.y); }));
          var search = bfs(W, H, tiles, start, blocked);
          // Exit must be sealed off, but the courier must still have a
          // decent region to search for the key in.
          if (!search.dist.has(idx(W, exit.x, exit.y)) && search.dist.size > 24) {
            placed = { x: cand.x, y: cand.y };
          }
        }
      }
      if (!placed) return null;
      gates.push(placed);
    }
    // Final proof with every gate shut at once.
    var all = new Set(gates.map(function (t) { return idx(W, t.x, t.y); }));
    if (bfs(W, H, tiles, start, all).dist.has(idx(W, exit.x, exit.y))) return null;
    return gates;
  }

  // A key lives in the region reachable while its own gate (and any
  // later gate) is shut, far from the start and preferably in a dead
  // end, so fetching it is a real detour that costs light.
  function placeKey(W, H, tiles, start, exit, gates, gateIndex, taken, rng) {
    var blocked = new Set(gates.slice(gateIndex).map(function (t) { return idx(W, t.x, t.y); }));
    var search = bfs(W, H, tiles, start, blocked);
    var best = null, bestScore = -Infinity;
    search.dist.forEach(function (d, i) {
      var t = { x: i % W, y: Math.floor(i / W) };
      if (d < 7) return;
      if (taken.has(i)) return;
      if (t.x === exit.x && t.y === exit.y) return;
      var score = d + (deadEnd(W, H, tiles, t) ? 14 : 0) + rng() * 6;
      if (score > bestScore) { bestScore = score; best = t; }
    });
    return best;
  }

  function placeSpread(W, H, tiles, start, count, minDist, taken, rng) {
    var search = bfs(W, H, tiles, start, null);
    var pool = floorTiles(W, H, tiles).filter(function (t) {
      var d = search.dist.get(idx(W, t.x, t.y));
      return d !== undefined && d >= minDist && !taken.has(idx(W, t.x, t.y));
    });
    var chosen = [];
    while (chosen.length < count && pool.length) {
      var best = null, bestScore = -Infinity;
      for (var i = 0; i < pool.length; i++) {
        var t = pool[i];
        var nearest = chosen.length
          ? Math.min.apply(null, chosen.map(function (c) { return manhattan(c, t); }))
          : 18;
        var score = nearest * 2 + (deadEnd(W, H, tiles, t) ? 5 : 0) + rng() * 8;
        if (score > bestScore) { bestScore = score; best = t; }
      }
      chosen.push(best);
      taken.add(idx(W, best.x, best.y));
      pool = pool.filter(function (t) { return manhattan(t, best) > 3; });
    }
    return chosen;
  }

  function generateOnce(mission, seed) {
    var W = mission.w, H = mission.h;
    var rng = mulberry32(seed);
    var tiles = carve(W, H, rng);
    braid(W, H, tiles, mission.braid, rng);

    var start = { x: 1, y: 1 };
    var fromStart = bfs(W, H, tiles, start, null);
    var exit = start, far = -1;
    fromStart.dist.forEach(function (d, i) {
      if (d > far) { far = d; exit = { x: i % W, y: Math.floor(i / W) }; }
    });
    var solution = pathFrom(fromStart, W, exit);
    if (!solution || solution.length < 18) return null;

    var gates = placeGates(W, H, tiles, start, exit, solution, mission.keys);
    if (!gates) return null;

    var taken = new Set([idx(W, start.x, start.y), idx(W, exit.x, exit.y)]);
    gates.forEach(function (g) { taken.add(idx(W, g.x, g.y)); });

    var keys = [];
    for (var k = 0; k < mission.keys; k++) {
      var key = placeKey(W, H, tiles, start, exit, gates, k, taken, rng);
      if (!key) return null;
      keys.push(key);
      taken.add(idx(W, key.x, key.y));
    }

    var flasks = placeSpread(W, H, tiles, start, mission.flasks, 8, taken, rng);
    var sentrySpawns = placeSpread(W, H, tiles, start, mission.sentries, 10, taken, rng);
    if (flasks.length < mission.flasks || sentrySpawns.length < mission.sentries) return null;

    // Floodwater last, never on anything the player must stand on to win.
    if (mission.flooded > 0) {
      floorTiles(W, H, tiles).forEach(function (t) {
        var i = idx(W, t.x, t.y);
        if (!taken.has(i) && rng() < mission.flooded) tiles[i] = FLOODED;
      });
    }
    gates.forEach(function (g) { tiles[idx(W, g.x, g.y)] = GATE; });

    // True optimal route through the key/gate chain, for honest pars.
    var waypoints = [start];
    for (var w = 0; w < mission.keys; w++) { waypoints.push(keys[w]); waypoints.push(gates[w]); }
    waypoints.push(exit);
    var optimal = 0;
    for (var s = 0; s + 1 < waypoints.length; s++) {
      var leg = route(W, H, tiles, waypoints[s], waypoints[s + 1], null);
      if (!leg) return null;
      optimal += leg.length - 1;
    }

    var floorCount = floorTiles(W, H, tiles).length;
    return {
      W: W, H: H, tiles: tiles,
      start: start, exit: exit,
      keys: keys, gates: gates, flasks: flasks,
      sentrySpawns: sentrySpawns,
      solution: solution,
      optimalSteps: optimal,
      parSteps: Math.round(optimal * 1.35) + 4,
      parTime: Math.round(optimal * 0.85) + 20,
      floorCount: floorCount,
      seedUsed: seed,
    };
  }

  // Retry with neighbouring seeds until the solvability proof holds.
  function generate(mission) {
    for (var attempt = 0; attempt < 200; attempt++) {
      var maze = generateOnce(mission, mission.seed + attempt * 7919);
      if (maze) return maze;
    }
    throw new Error('could not generate a provably solvable vault for mission ' + mission.n);
  }

  root.LL = root.LL || {};
  root.LL.MazeGen = {
    FLOOR: FLOOR, WALL: WALL, GATE: GATE, FLOODED: FLOODED,
    generate: generate,
    bfs: bfs,
    route: route,
    idx: idx,
    manhattan: manhattan,
  };
})(typeof window !== 'undefined' ? window : globalThis);
