// minimap.js — the ledger map: parchment that inks itself as you walk.
//
// Every corridor the lantern light touches is drawn onto the parchment
// in brown ink; unexplored vault stays blank paper. The small map in
// the side panel and the big map (M) share one drawing routine, so
// what you learn at a glance is exactly what you study up close:
// chalk marks, brass keys, locked gates and the golden exit appear
// once their tiles have been inked — the map remembers, it does not
// cheat.

(function (root) {
  'use strict';

  var INK_RADIUS = 4.1;   // tiles of lantern light that ink the parchment

  function create() {
    return { explored: new Set(), inkedFloor: 0 };
  }

  // Ink everything the light currently touches. Returns true when new
  // floor was inked, so the HUD percentage can refresh.
  function ink(game) {
    var map = game.map, maze = game.maze, p = game.player;
    var changed = false;
    var r = Math.ceil(INK_RADIUS);
    for (var y = p.y - r; y <= p.y + r; y++) {
      for (var x = p.x - r; x <= p.x + r; x++) {
        if (x < 0 || y < 0 || x >= maze.W || y >= maze.H) continue;
        var dx = x + 0.5 - p.px, dy = y + 0.5 - p.py;
        if (dx * dx + dy * dy > INK_RADIUS * INK_RADIUS) continue;
        var i = y * maze.W + x;
        if (!map.explored.has(i)) {
          map.explored.add(i);
          if (maze.tiles[i] !== root.LL.MazeGen.WALL) {
            map.inkedFloor += 1;
            changed = true;
          }
        }
      }
    }
    return changed;
  }

  function percent(game) {
    return Math.round((game.map.inkedFloor / game.maze.floorCount) * 100);
  }

  function isExplored(game, x, y) {
    return game.map.explored.has(y * game.maze.W + x);
  }

  // Parchment base with a soft vignette and a few fibre flecks, drawn
  // deterministically so the paper does not shimmer between frames.
  function parchment(ctx, w, h) {
    var grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, '#f7ead0');
    grad.addColorStop(0.75, '#efdcb4');
    grad.addColorStop(1, '#e2c892');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(146, 110, 58, 0.16)';
    for (var i = 0; i < 46; i++) {
      var fx = ((i * 173) % 97) / 97 * w;
      var fy = ((i * 269) % 89) / 89 * h;
      ctx.fillRect(fx, fy, 2.2, 1.1);
    }
  }

  function draw(ctx, w, h, game, big) {
    var maze = game.maze, MG = root.LL.MazeGen;
    parchment(ctx, w, h);

    var margin = big ? 18 : 8;
    var tile = Math.min((w - margin * 2) / maze.W, (h - margin * 2) / maze.H);
    var ox = (w - tile * maze.W) / 2;
    var oy = (h - tile * maze.H) / 2;
    function px(x) { return ox + x * tile; }
    function py(y) { return oy + y * tile; }

    // Inked tiles: corridors in brown ink, stacks as pale blocks,
    // floodwater washed blue, gates barred in rust.
    for (var y = 0; y < maze.H; y++) {
      for (var x = 0; x < maze.W; x++) {
        if (!isExplored(game, x, y)) continue;
        var t = maze.tiles[y * maze.W + x];
        if (t === MG.WALL) {
          ctx.fillStyle = 'rgba(122, 92, 52, 0.20)';
          ctx.fillRect(px(x), py(y), tile, tile);
        } else if (t === MG.FLOODED) {
          ctx.fillStyle = '#7fb2c9';
          ctx.fillRect(px(x), py(y), tile, tile);
        } else if (t === MG.GATE) {
          ctx.fillStyle = '#a63d2a';
          ctx.fillRect(px(x), py(y), tile, tile);
        } else {
          ctx.fillStyle = '#4a3517';
          ctx.fillRect(px(x), py(y), tile, tile);
        }
      }
    }

    function marker(x, y, drawFn) {
      if (isExplored(game, x, y)) drawFn(px(x) + tile / 2, py(y) + tile / 2);
    }

    // Start: a small ink ring where the courier entered.
    marker(maze.start.x, maze.start.y, function (cx, cy) {
      ctx.strokeStyle = '#fdf6e3';
      ctx.lineWidth = Math.max(1.4, tile * 0.14);
      ctx.beginPath();
      ctx.arc(cx, cy, tile * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Chalk marks: white crosses the player left behind.
    game.player.marks.forEach(function (i) {
      var x = i % maze.W, y = Math.floor(i / maze.W);
      var cx = px(x) + tile / 2, cy = py(y) + tile / 2, r = tile * 0.34;
      ctx.strokeStyle = '#8a6a30';
      ctx.lineWidth = Math.max(2, tile * 0.22);
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
      ctx.strokeStyle = '#fffdf4';
      ctx.lineWidth = Math.max(1.2, tile * 0.13);
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
    });

    // Brass keys still waiting, and oil flasks.
    game.keysLeft.forEach(function (key) {
      marker(key.x, key.y, function (cx, cy) {
        ctx.fillStyle = '#e8a51c';
        ctx.strokeStyle = '#7a4d05';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.6, tile * 0.3), 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      });
    });
    game.flasksLeft.forEach(function (flask) {
      marker(flask.x, flask.y, function (cx, cy) {
        ctx.fillStyle = '#d97b16';
        var s = Math.max(3, tile * 0.34);
        ctx.fillRect(cx - s / 2, cy - s / 2, s, s);
      });
    });

    // Sentries the parchment knows about: red eyes on paper.
    game.sentries.forEach(function (sentry) {
      marker(sentry.x, sentry.y, function (cx, cy) {
        ctx.fillStyle = '#c1271b';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2.6, tile * 0.3), 0, Math.PI * 2);
        ctx.fill();
      });
    });

    // The golden exit: a star once inked, and it also shines through
    // the parchment during the opening glow and compass pulses.
    var exitKnown = isExplored(game, maze.exit.x, maze.exit.y) ||
      game.lantern.glow > 0 || game.lantern.pulse > 0;
    if (exitKnown) {
      var ex = px(maze.exit.x) + tile / 2, ey = py(maze.exit.y) + tile / 2;
      var R = Math.max(5, tile * 0.62), r2 = R * 0.45;
      ctx.fillStyle = '#e8a51c';
      ctx.strokeStyle = '#7a4d05';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (var s = 0; s < 10; s++) {
        var ang = -Math.PI / 2 + s * Math.PI / 5;
        var rad = s % 2 === 0 ? R : r2;
        var vx = ex + Math.cos(ang) * rad, vy = ey + Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      if (big) {
        ctx.fillStyle = '#7a4d05';
        ctx.font = '800 13px "Segoe UI", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('EXIT', ex, ey - R - 5);
      }
    }

    // The courier: amber dot with a dark ring, always on the map.
    var cxp = px(game.player.px - 0.5) + tile / 2;
    var cyp = py(game.player.py - 0.5) + tile / 2;
    ctx.fillStyle = '#ffb84d';
    ctx.strokeStyle = '#2a1a02';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cxp, cyp, Math.max(3.4, tile * 0.36), 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Compass needle on the parchment while a pulse lasts.
    if (game.lantern.pulse > 0) {
      var gx = px(maze.exit.x) + tile / 2, gy = py(maze.exit.y) + tile / 2;
      ctx.strokeStyle = 'rgba(166, 61, 42, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cxp, cyp);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  root.LL = root.LL || {};
  root.LL.Minimap = {
    create: create,
    ink: ink,
    percent: percent,
    isExplored: isExplored,
    draw: draw,
  };
})(typeof window !== 'undefined' ? window : globalThis);
