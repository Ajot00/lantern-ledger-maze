// render.js — drawing the vault: book stacks, lantern light, actors.
//
// The camera follows the courier at a fixed 36px tile. Walls are book
// stacks with readable spines, floors are archive stone, floodwater
// shines blue, and the exit gate is always gold so the way out stays
// findable. Fog is a radial darkening that never exceeds half
// opacity — the maze must read in a still frame — while the warm
// lantern pool shrinks with the oil. Sentries carry a dashed chase
// ring on the floor so the threat reads before it moves.

(function (root) {
  'use strict';

  var TILE = 36;
  var VIEW_W = 880;
  var VIEW_H = 572;

  var SPINE_COLORS = ['#7a3b2e', '#2e5e4e', '#31517a', '#8a6a2a', '#5e2e4e', '#74624a', '#274156'];

  function hash(x, y, salt) {
    var h = (x * 374761393 + y * 668265263 + (salt || 0) * 2246822519) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >> 16)) >>> 0) / 4294967296;
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  // Camera in tile units, centred on the courier, clamped to the vault.
  function camera(game) {
    var maze = game.maze;
    return {
      x: clamp(game.player.px - VIEW_W / TILE / 2, 0, Math.max(0, maze.W - VIEW_W / TILE)),
      y: clamp(game.player.py - VIEW_H / TILE / 2, 0, Math.max(0, maze.H - VIEW_H / TILE)),
    };
  }

  function drawFloor(ctx, sx, sy, x, y, flooded, now) {
    var checker = (x + y) % 2 === 0;
    ctx.fillStyle = flooded ? '#173f57' : (checker ? '#1a4036' : '#173b32');
    ctx.fillRect(sx, sy, TILE, TILE);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
    if (flooded) {
      ctx.fillStyle = 'rgba(127,178,201,0.35)';
      var wave = Math.sin(now * 2.2 + x * 1.3 + y) * 2;
      ctx.fillRect(sx + 4, sy + TILE * 0.55 + wave, TILE - 8, 3);
      ctx.fillRect(sx + 8, sy + TILE * 0.78 - wave, TILE - 16, 2);
    } else if (hash(x, y, 7) > 0.82) {
      // A fallen page on the archive floor.
      ctx.fillStyle = 'rgba(240,220,178,0.5)';
      ctx.save();
      ctx.translate(sx + TILE / 2, sy + TILE / 2);
      ctx.rotate(hash(x, y, 8) * 1.2 - 0.6);
      ctx.fillRect(-7, -5, 14, 10);
      ctx.restore();
    }
  }

  function drawStack(ctx, sx, sy, x, y) {
    // The stack block: dark wood frame, rows of book spines, lit top.
    ctx.fillStyle = '#241a10';
    ctx.fillRect(sx, sy, TILE, TILE);
    var rows = 2;
    for (var r = 0; r < rows; r++) {
      var ry = sy + 3 + r * (TILE / rows);
      var rh = TILE / rows - 5;
      var bx = sx + 3;
      var shelfEnd = sx + TILE - 3;
      var i = 0;
      while (bx < shelfEnd - 3) {
        var bw = 4 + Math.floor(hash(x * 10 + i, y * 10 + r, 3) * 4);
        if (bx + bw > shelfEnd) bw = shelfEnd - bx;
        ctx.fillStyle = SPINE_COLORS[Math.floor(hash(x + i, y + r, 4) * SPINE_COLORS.length)];
        ctx.fillRect(bx, ry, bw - 1, rh);
        ctx.fillStyle = 'rgba(255,220,150,0.55)';
        ctx.fillRect(bx + 1, ry + 2, Math.max(1, bw - 3), 1.4);
        bx += bw;
        i++;
      }
      ctx.fillStyle = '#3a2a16';
      ctx.fillRect(sx + 2, ry + rh, TILE - 4, 2.4);
    }
    ctx.fillStyle = 'rgba(255,207,122,0.20)';
    ctx.fillRect(sx, sy, TILE, 3);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  }

  function drawGate(ctx, sx, sy, now) {
    ctx.fillStyle = '#1c2622';
    ctx.fillRect(sx, sy, TILE, TILE);
    ctx.fillStyle = '#46565e';
    for (var i = 0; i < 4; i++) ctx.fillRect(sx + 4 + i * 8, sy + 2, 4, TILE - 4);
    ctx.fillStyle = '#5b6b72';
    ctx.fillRect(sx + 2, sy + 6, TILE - 4, 4);
    ctx.fillRect(sx + 2, sy + TILE - 10, TILE - 4, 4);
    // Brass padlock, gently swinging.
    var swing = Math.sin(now * 2.4) * 0.08;
    ctx.save();
    ctx.translate(sx + TILE / 2, sy + TILE / 2);
    ctx.rotate(swing);
    ctx.strokeStyle = '#c9973f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -3, 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#e8a51c';
    ctx.fillRect(-7, -3, 14, 12);
    ctx.fillStyle = '#5e3d05';
    ctx.beginPath();
    ctx.arc(0, 2, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-1.1, 2, 2.2, 4.5);
    ctx.restore();
    // LOCKED label: the gate must read in a still frame.
    ctx.font = '800 9.5px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,20,17,0.85)';
    ctx.fillRect(sx + TILE / 2 - 21, sy - 13, 42, 13);
    ctx.fillStyle = '#ffb84d';
    ctx.fillText('LOCKED', sx + TILE / 2, sy - 3);
  }

  function drawExit(ctx, sx, sy, now, glow) {
    var pulse = 0.5 + 0.5 * Math.sin(now * 3.2);
    // Golden arch and door.
    var grad = ctx.createLinearGradient(sx, sy, sx, sy + TILE);
    grad.addColorStop(0, '#ffe08a');
    grad.addColorStop(1, '#d98a10');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx + 4, sy + TILE);
    ctx.lineTo(sx + 4, sy + 14);
    ctx.quadraticCurveTo(sx + TILE / 2, sy - 4, sx + TILE - 4, sy + 14);
    ctx.lineTo(sx + TILE - 4, sy + TILE);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7a4d05';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(122,77,5,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx + TILE / 2, sy + 6);
    ctx.lineTo(sx + TILE / 2, sy + TILE);
    ctx.stroke();
    ctx.fillStyle = '#7a4d05';
    ctx.beginPath();
    ctx.arc(sx + TILE / 2 - 5, sy + TILE * 0.58, 2.4, 0, Math.PI * 2);
    ctx.arc(sx + TILE / 2 + 5, sy + TILE * 0.58, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Light spilling from the doorway.
    ctx.fillStyle = 'rgba(255,207,122,' + (0.20 + 0.14 * pulse + glow * 0.2) + ')';
    ctx.beginPath();
    ctx.ellipse(sx + TILE / 2, sy + TILE + 6, TILE * 0.75, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '800 11px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(6,20,17,0.85)';
    ctx.fillRect(sx + TILE / 2 - 20, sy - 16, 40, 14);
    ctx.fillStyle = '#ffe08a';
    ctx.fillText('EXIT', sx + TILE / 2, sy - 5.5);
  }

  function drawKey(ctx, cx, cy, now) {
    var bob = Math.sin(now * 3 + cx) * 2;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.rotate(-0.6);
    ctx.strokeStyle = '#e8a51c';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(-6, 0, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(11, 0);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(7, 0); ctx.lineTo(7, 5);
    ctx.moveTo(11, 0); ctx.lineTo(11, 6);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,207,122,0.35)';
    ctx.beginPath();
    ctx.arc(cx, cy + bob, 13 + Math.sin(now * 3 + cx) * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFlask(ctx, cx, cy, now) {
    var bob = Math.sin(now * 2.6 + cy) * 1.6;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.fillStyle = 'rgba(255,184,77,0.30)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a5a10';
    ctx.fillRect(-3, -12, 6, 5);
    var grad = ctx.createLinearGradient(0, -8, 0, 12);
    grad.addColorStop(0, '#ffc95e');
    grad.addColorStop(1, '#d97b16');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-3, -7);
    ctx.quadraticCurveTo(-9, -2, -8, 6);
    ctx.quadraticCurveTo(-7, 12, 0, 12);
    ctx.quadraticCurveTo(7, 12, 8, 6);
    ctx.quadraticCurveTo(9, -2, 3, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7a4d05';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(-5, -3, 2.6, 9);
    ctx.restore();
  }

  function drawChalk(ctx, sx, sy) {
    var cx = sx + TILE / 2, cy = sy + TILE / 2, r = 7.5;
    ctx.strokeStyle = 'rgba(253,246,227,0.92)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function drawSentry(ctx, sx, sy, sentry, now) {
    var chasing = sentry.state === 'chase';
    // Chase ring on the floor: the threat radius, readable in a still.
    ctx.strokeStyle = chasing ? 'rgba(255,59,48,0.55)' : 'rgba(255,59,48,0.16)';
    ctx.lineWidth = chasing ? 2.4 : 1.6;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, root.LL.Sentries.CHASE_RANGE * TILE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (chasing) {
      ctx.fillStyle = 'rgba(255,59,48,0.07)';
      ctx.beginPath();
      ctx.arc(sx, sy, root.LL.Sentries.CHASE_RANGE * TILE, 0, Math.PI * 2);
      ctx.fill();
    }

    var bob = Math.sin(now * (chasing ? 9 : 5) + sentry.homeX) * 1.8;
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.scale(1.22, 1.22);
    // Shadow and hooded robe.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, 15 - bob, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    var robe = ctx.createLinearGradient(0, -16, 0, 16);
    robe.addColorStop(0, chasing ? '#3a2430' : '#232c38');
    robe.addColorStop(1, '#10151d');
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(-11, 15);
    ctx.quadraticCurveTo(-12, -6, -6, -13);
    ctx.quadraticCurveTo(0, -19, 6, -13);
    ctx.quadraticCurveTo(12, -6, 11, 15);
    ctx.quadraticCurveTo(0, 11, -11, 15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = chasing ? 'rgba(255,59,48,0.7)' : 'rgba(120,140,160,0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Hood void and the red eyes.
    ctx.fillStyle = '#05070a';
    ctx.beginPath();
    ctx.ellipse(0, -8, 7, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    var eyeGlow = chasing ? 1 : 0.75 + 0.25 * Math.sin(now * 2 + sentry.homeY);
    ctx.fillStyle = 'rgba(255,59,48,' + eyeGlow + ')';
    ctx.shadowColor = '#ff3b30';
    ctx.shadowBlur = chasing ? 9 : 5;
    ctx.beginPath();
    ctx.arc(-3.2, -8, 2.3, 0, Math.PI * 2);
    ctx.arc(3.2, -8, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();

    if (chasing) {
      ctx.font = '800 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff3b30';
      ctx.strokeStyle = 'rgba(6,20,17,0.9)';
      ctx.lineWidth = 3.5;
      ctx.strokeText('!', sx, sy - 24 + bob);
      ctx.fillText('!', sx, sy - 24 + bob);
    }
  }

  function drawCourier(ctx, sx, sy, game, now) {
    var p = game.player;
    if (p.invuln > 0 && Math.floor(now * 9) % 2 === 0) ctx.globalAlpha = 0.45;
    var moving = !!p.glide;
    var bob = moving ? Math.abs(Math.sin(now * 16)) * 2.2 : Math.sin(now * 2.4) * 0.8;
    var squash = p.bump > 0 ? 1 - p.bump * 0.7 : 1;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(1.18, 1.18);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.scale(2 - squash > 1.12 ? 1.12 : 1 / squash, squash);
    ctx.translate(0, -bob);
    // Cloak in courier teal with a brass clasp.
    var cloak = ctx.createLinearGradient(0, -16, 0, 16);
    cloak.addColorStop(0, '#2e7d68');
    cloak.addColorStop(1, '#17473a');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-11, 15);
    ctx.quadraticCurveTo(-12, -4, -6, -12);
    ctx.quadraticCurveTo(0, -18, 6, -12);
    ctx.quadraticCurveTo(12, -4, 11, 15);
    ctx.quadraticCurveTo(0, 11.5, -11, 15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,122,0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Face in shadow under the hood, satchel strap across.
    ctx.fillStyle = '#0c1f1a';
    ctx.beginPath();
    ctx.ellipse(0, -8, 6.6, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3d9b0';
    ctx.beginPath();
    ctx.ellipse(p.faceX * 1.6, -7 + p.faceY * 1.2, 4.4, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -2);
    ctx.lineTo(8, 10);
    ctx.stroke();
    ctx.restore();

    // The lantern itself, held toward the facing side, swinging.
    var swing = Math.sin(now * (moving ? 7 : 2.6)) * 0.16;
    var lx = sx + p.faceX * 13 + Math.sin(swing) * 4;
    var ly = sy + 4 + p.faceY * 6 + Math.cos(swing) * 2;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(swing);
    var flame = 0.75 + 0.25 * Math.sin(now * 11) * Math.sin(now * 5.3);
    ctx.fillStyle = 'rgba(255,184,77,' + (0.35 * flame) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1a02';
    ctx.fillRect(-5, -8, 10, 3);
    ctx.fillRect(-5, 6, 10, 3);
    ctx.fillStyle = '#ffcf7a';
    ctx.fillRect(-4, -5, 8, 11);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.ellipse(0, 1, 2.6, 4 * flame, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a1a02';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-5, -8, 10, 17);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function draw(game, ctx, now) {
    var maze = game.maze, MG = root.LL.MazeGen;
    var cam = camera(game);
    function sx(x) { return (x - cam.x) * TILE; }
    function sy(y) { return (y - cam.y) * TILE; }

    ctx.fillStyle = '#0a1a17';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    var x0 = Math.max(0, Math.floor(cam.x)), x1 = Math.min(maze.W - 1, Math.ceil(cam.x + VIEW_W / TILE));
    var y0 = Math.max(0, Math.floor(cam.y)), y1 = Math.min(maze.H - 1, Math.ceil(cam.y + VIEW_H / TILE));

    for (var y = y0; y <= y1; y++) {
      for (var x = x0; x <= x1; x++) {
        var t = maze.tiles[y * maze.W + x];
        if (t === MG.WALL) drawStack(ctx, sx(x), sy(y), x, y);
        else drawFloor(ctx, sx(x), sy(y), x, y, t === MG.FLOODED, now);
      }
    }

    // Entrance rug where the courier came in.
    ctx.fillStyle = 'rgba(122,59,46,0.65)';
    ctx.fillRect(sx(maze.start.x) + 5, sy(maze.start.y) + 8, TILE - 10, TILE - 16);
    ctx.strokeStyle = 'rgba(255,207,122,0.6)';
    ctx.strokeRect(sx(maze.start.x) + 8.5, sy(maze.start.y) + 11.5, TILE - 17, TILE - 23);

    game.player.marks.forEach(function (i) {
      drawChalk(ctx, sx(i % maze.W), sy(Math.floor(i / maze.W)));
    });

    maze.gates.forEach(function (gate) {
      if (maze.tiles[gate.y * maze.W + gate.x] === MG.GATE) {
        drawGate(ctx, sx(gate.x), sy(gate.y), now);
      }
    });

    drawExit(ctx, sx(maze.exit.x), sy(maze.exit.y), now,
      Math.min(1, game.lantern.glow / 3 + game.lantern.pulse));

    game.flasksLeft.forEach(function (flask) {
      drawFlask(ctx, sx(flask.x) + TILE / 2, sy(flask.y) + TILE / 2, now);
    });
    game.keysLeft.forEach(function (key) {
      drawKey(ctx, sx(key.x) + TILE / 2, sy(key.y) + TILE / 2, now);
    });

    game.sentries.forEach(function (sentry) {
      drawSentry(ctx, sx(sentry.px - 0.5) + TILE / 2, sy(sentry.py - 0.5) + TILE / 2, sentry, now);
    });

    drawCourier(ctx, sx(game.player.px - 0.5) + TILE / 2, sy(game.player.py - 0.5) + TILE / 2, game, now);

    // --- Lantern light and fog ---
    var cx = sx(game.player.px - 0.5) + TILE / 2;
    var cy = sy(game.player.py - 0.5) + TILE / 2;
    var radius = root.LL.Lantern.radiusTiles(game.lantern, now) * TILE;

    var warm = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    warm.addColorStop(0, 'rgba(255,190,90,0.20)');
    warm.addColorStop(0.55, 'rgba(255,170,70,0.08)');
    warm.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    var fog = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius * 1.55);
    fog.addColorStop(0, 'rgba(3,10,9,0)');
    fog.addColorStop(0.62, 'rgba(3,10,9,0.18)');
    fog.addColorStop(1, 'rgba(3,10,9,0.44)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // The exit gate glows through the fog at mission start, and the
    // compass pulse relights it: a gold beacon wherever it lies.
    if (game.lantern.glow > 0 || game.lantern.pulse > 0) {
      var ex = clamp(sx(maze.exit.x) + TILE / 2, 34, VIEW_W - 34);
      var ey = clamp(sy(maze.exit.y) + TILE / 2, 34, VIEW_H - 34);
      var strength = Math.min(1, game.lantern.glow / 1.2 + game.lantern.pulse);
      var beacon = ctx.createRadialGradient(ex, ey, 0, ex, ey, 74);
      beacon.addColorStop(0, 'rgba(255,207,122,' + (0.34 * strength) + ')');
      beacon.addColorStop(1, 'rgba(255,207,122,0)');
      ctx.fillStyle = beacon;
      ctx.fillRect(ex - 80, ey - 80, 160, 160);
    }

    // Compass arrow: pay oil, get pointed at the gate, with distance.
    if (game.lantern.pulse > 0 && game.status === 'playing') {
      var gx = sx(maze.exit.x) + TILE / 2, gy = sy(maze.exit.y) + TILE / 2;
      var ang = Math.atan2(gy - cy, gx - cx);
      var ax = cx + Math.cos(ang) * 58, ay = cy + Math.sin(ang) * 58;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffcf7a';
      ctx.strokeStyle = '#2a1a02';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(-8, -9); ctx.lineTo(-3, 0); ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      var label = 'EXIT ' + game.exitDist;
      ctx.font = '800 15px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      var lw = ctx.measureText(label).width + 18;
      var lx2 = clamp(ax - Math.sin(ang) * 34, lw / 2 + 4, VIEW_W - lw / 2 - 4);
      var ly2 = clamp(ay + Math.cos(ang) * 34, 22, VIEW_H - 8);
      ctx.fillStyle = 'rgba(6,20,17,0.88)';
      ctx.beginPath();
      ctx.roundRect(lx2 - lw / 2, ly2 - 17, lw, 24, 8);
      ctx.fill();
      ctx.strokeStyle = '#c9973f';
      ctx.stroke();
      ctx.fillStyle = '#ffe9bb';
      ctx.fillText(label, lx2, ly2);
    }

    // Low-oil warning: the edges of vision close in red.
    if (root.LL.Lantern.isLow(game.lantern) && game.status === 'playing') {
      var warn = ctx.createRadialGradient(cx, cy, radius * 0.7, cx, cy, VIEW_W * 0.62);
      warn.addColorStop(0, 'rgba(160,30,20,0)');
      warn.addColorStop(1, 'rgba(160,30,20,' + (0.16 + 0.1 * Math.sin(now * 4)) + ')');
      ctx.fillStyle = warn;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // Floating event text: +28% OIL, -25% OIL, KEY, and friends.
    game.floaters.forEach(function (f) {
      var fx = sx(f.x - 0.5) + TILE / 2;
      var fy = sy(f.y - 0.5) + TILE / 2 - 26 - (1.4 - f.t) * 26;
      ctx.globalAlpha = Math.min(1, f.t / 0.5);
      ctx.font = '800 17px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(6,20,17,0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
      ctx.globalAlpha = 1;
    });
  }

  root.LL = root.LL || {};
  root.LL.Render = {
    draw: draw,
    camera: camera,
    TILE: TILE,
    VIEW_W: VIEW_W,
    VIEW_H: VIEW_H,
  };
})(typeof window !== 'undefined' ? window : globalThis);
