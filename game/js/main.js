// main.js — game loop, states, input and HUD wiring.
//
// One run at a time: a mission generates its vault, the courier walks,
// the lantern drains, the parchment inks, sentries hunt. This file
// owns the clock and the score (time, steps, oil, map), turns module
// events into sound, toasts and floating text, and decides the two
// endings — the golden gate, or the dark. A read-only summary is
// exposed for play-testing tools; it cannot change the game.

(function () {
  'use strict';

  var LL = window.LL;
  var $ = function (id) { return document.getElementById(id); };

  var board = $('board');
  var ctx = board.getContext('2d');
  var minimapCtx = $('minimap').getContext('2d');
  var bigmapCtx = $('bigmap-canvas').getContext('2d');

  var game = null;
  var held = {};            // direction keys currently down
  var pendingTap = null;    // buffered tap, so short presses still step
  var pendingTapAge = 0;
  var toastUntil = 0;
  var bannerUntil = 0;
  var lastThudAt = 0;
  var lastAlarmAt = 0;
  var clock = 0;            // seconds since page load, for animation

  var DIRS = {
    ArrowUp: [0, -1], KeyW: [0, -1],
    ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0],
    ArrowRight: [1, 0], KeyD: [1, 0],
  };

  function fmtTime(seconds) {
    var s = Math.floor(seconds);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function toast(text) {
    var el = $('toast');
    el.textContent = text;
    el.classList.remove('hidden');
    toastUntil = clock + 2.4;
  }

  function floater(x, y, text, color) {
    game.floaters.push({ x: x, y: y, text: text, color: color, t: 1.4 });
  }

  // ---------------------------------------------------------- missions

  function buildMissionStrip() {
    var strip = $('missions');
    strip.innerHTML = '';
    LL.Missions.all.forEach(function (m) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mission-btn' + (game && game.mission.n === m.n ? ' current' : '');
      var stars = LL.Save.starsFor(m.n);
      var starHtml = '';
      for (var i = 0; i < 3; i++) {
        starHtml += i < stars ? '★' : '<span class="dim">★</span>';
      }
      btn.innerHTML =
        '<span class="m-num">MISSION ' + m.n + '/8</span>' +
        '<span class="m-name">' + m.name + '</span>' +
        '<span class="m-stars">' + starHtml + '</span>';
      btn.addEventListener('click', function () {
        LL.Sound.unlock();
        startMission(m.n);
      });
      strip.appendChild(btn);
    });
  }

  function startMission(n) {
    var mission = LL.Missions.get(n);
    var maze = LL.MazeGen.generate(mission);
    game = {
      mission: mission,
      maze: maze,
      player: LL.Player.create(maze, mission),
      lantern: LL.Lantern.create(mission),
      sentries: LL.Sentries.create(maze),
      map: LL.Minimap.create(),
      keysLeft: maze.keys.map(function (k) { return { x: k.x, y: k.y }; }),
      flasksLeft: maze.flasks.map(function (f) { return { x: f.x, y: f.y }; }),
      gatesOpen: 0,
      status: 'playing',       // playing | won | lost
      paused: false,
      bigMap: false,
      time: 0,
      steps: 0,
      events: [],
      floaters: [],
      exitDist: 0,
      result: null,
    };
    held = {};
    pendingTap = null;
    updateExitDist();
    LL.Minimap.ink(game);

    $('banner-kicker').textContent = 'MISSION ' + n + ' OF 8';
    $('banner-title').textContent = mission.name;
    $('banner-twist').textContent = mission.twist;
    var banner = $('banner');
    banner.classList.remove('hidden', 'faded');
    bannerUntil = clock + 3.4;

    $('objective').textContent = mission.objective;
    $('hud-par-time').textContent = 'par ' + fmtTime(maze.parTime);
    $('hud-par-steps').textContent = 'par ' + maze.parSteps;
    $('finish').classList.add('hidden');
    $('dark').classList.add('hidden');
    $('paused').classList.add('hidden');
    $('bigmap').classList.add('hidden');
    buildMissionStrip();
    refreshHud();
  }

  function updateExitDist() {
    var search = LL.MazeGen.bfs(game.maze.W, game.maze.H, game.maze.tiles,
      { x: game.player.x, y: game.player.y }, null);
    var d = search.dist.get(game.maze.exit.y * game.maze.W + game.maze.exit.x);
    game.exitDist = d === undefined ? 0 : d;
  }

  // ---------------------------------------------------------- endings

  function winRun() {
    game.status = 'won';
    var result = {
      time: game.time,
      steps: game.steps,
      oil: Math.round(game.lantern.oil),
      map: LL.Minimap.percent(game),
      parTime: game.maze.parTime,
      parSteps: game.maze.parSteps,
    };
    result.stars = LL.Missions.starsFor(result);
    game.result = result;
    LL.Save.recordWin(game.mission.n, result);
    LL.Sound.win();

    $('finish-title').textContent =
      'Mission ' + game.mission.n + ' — ' + game.mission.name;
    var starHtml = '';
    for (var i = 0; i < 3; i++) {
      starHtml += i < result.stars ? '★' : '<span class="dim">★</span>';
    }
    $('finish-stars').innerHTML = starHtml;
    $('fin-time').textContent = fmtTime(result.time);
    $('fin-time-par').textContent = 'par ' + fmtTime(result.parTime) +
      (result.time <= result.parTime ? ' ✓' : '');
    $('fin-steps').textContent = result.steps;
    $('fin-steps-par').textContent = 'par ' + result.parSteps +
      (result.steps <= result.parSteps ? ' ✓' : '');
    $('fin-oil').textContent = result.oil + '%';
    $('fin-map').textContent = 'map ' + result.map + '% inked';
    $('finish-next').innerHTML = game.mission.n >= 8
      ? 'BACK TO VAULT 1&nbsp;&nbsp;⏎'
      : 'NEXT VAULT&nbsp;&nbsp;⏎';
    $('finish').classList.remove('hidden');
    buildMissionStrip();
    refreshHud();
  }

  function loseRun() {
    if (game.status !== 'playing') return;
    game.status = 'lost';
    LL.Sound.dark();
    $('dark').classList.remove('hidden');
  }

  // ---------------------------------------------------------- events

  function onArrived(ev) {
    var p = game.player;
    if (!ev.knock) {
      game.steps += 1;
      LL.Sound.step(ev.flooded);
      if (LL.Lantern.spendStep(game.lantern) &&
          !(p.x === game.maze.exit.x && p.y === game.maze.exit.y)) {
        loseRun();
        return;
      }
    }
    LL.Minimap.ink(game);
    updateExitDist();

    // Brass key pickup.
    for (var i = game.keysLeft.length - 1; i >= 0; i--) {
      var key = game.keysLeft[i];
      if (key.x === p.x && key.y === p.y) {
        game.keysLeft.splice(i, 1);
        p.keysHeld += 1;
        LL.Sound.key();
        floater(p.x, p.y, 'BRASS KEY', '#ffcf7a');
        toast('Brass key in hand. The locked gate will turn for you.');
      }
    }
    // Oil flask pickup.
    for (var j = game.flasksLeft.length - 1; j >= 0; j--) {
      var flask = game.flasksLeft[j];
      if (flask.x === p.x && flask.y === p.y) {
        game.flasksLeft.splice(j, 1);
        LL.Lantern.refill(game.lantern);
        LL.Sound.flask();
        floater(p.x, p.y, '+' + LL.Lantern.FLASK_REFILL + '% OIL', '#ffb84d');
      }
    }
    // The golden gate.
    if (p.x === game.maze.exit.x && p.y === game.maze.exit.y && game.status === 'playing') {
      winRun();
    }
  }

  function handleEvents() {
    var events = game.events;
    game.events = [];
    events.forEach(function (ev) {
      if (ev.type === 'arrived') {
        onArrived(ev);
      } else if (ev.type === 'thud') {
        if (clock - lastThudAt > 0.35) {
          lastThudAt = clock;
          LL.Sound.thud();
          LL.Lantern.sputter(game.lantern);
        }
      } else if (ev.type === 'gate-locked') {
        if (clock - lastThudAt > 0.35) {
          lastThudAt = clock;
          LL.Sound.gateLocked();
          toast('Locked. Somewhere behind you waits a brass key.');
        }
      } else if (ev.type === 'gate-open') {
        LL.Sound.gateOpen();
        floater(ev.x, ev.y, 'GATE OPEN', '#ffe08a');
        toast('The brass key turns. The way on is open.');
        updateExitDist();
      } else if (ev.type === 'chase-start') {
        if (clock - lastAlarmAt > 4) {
          lastAlarmAt = clock;
          LL.Sound.alarm();
          toast('Red eyes! A sentry has your scent — run.');
        }
      } else if (ev.type === 'catch') {
        var died = LL.Lantern.snuff(game.lantern);
        LL.Sound.snuff();
        floater(game.player.x, game.player.y,
          '−' + LL.Lantern.CATCH_COST + '% OIL', '#ff6b57');
        LL.Player.knockback(game, ev.x, ev.y);
        toast('Caught! The sentry snuffs a quarter of your oil.');
        if (died) loseRun();
      }
    });
  }

  // ---------------------------------------------------------- HUD

  function refreshHud() {
    if (!game) return;
    var oil = Math.round(game.lantern.oil);
    $('hud-mission').textContent = game.mission.n + '/8';
    $('hud-mission-name').textContent = game.mission.name;
    $('hud-time').textContent = fmtTime(game.time);
    $('hud-steps').textContent = game.steps;
    $('hud-oil').textContent = oil + '%';
    $('hud-oil').className = 'hud-value' + (LL.Lantern.isLow(game.lantern) ? ' low' : '');
    var fill = $('oil-fill');
    fill.style.width = oil + '%';
    fill.className = LL.Lantern.isLow(game.lantern) ? 'low' : '';
    $('hud-keys').textContent = game.player.keysHeld;
    $('hud-chalk').textContent = 'chalk ' + game.player.chalkLeft;
    var pct = LL.Minimap.percent(game);
    $('hud-map').textContent = pct + '%';
    $('minimap-pct').textContent = pct + '% inked';
    $('bigmap-pct').textContent = pct + '% inked';
    $('hud-stars').textContent = LL.Save.totalStars() + '/' + LL.Missions.maxStars;
  }

  // ---------------------------------------------------------- input

  function heldDir() {
    var order = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'KeyW', 'KeyS', 'KeyA', 'KeyD'];
    for (var i = 0; i < order.length; i++) {
      if (held[order[i]]) {
        var d = DIRS[order[i]];
        return { dx: d[0], dy: d[1] };
      }
    }
    return null;
  }

  function compassPulse() {
    if (game.status !== 'playing' || game.paused || game.bigMap) return;
    if (LL.Lantern.compass(game.lantern)) {
      updateExitDist();
      LL.Sound.compass();
      floater(game.player.x, game.player.y,
        '−' + LL.Lantern.COMPASS_COST + '% OIL', '#ffcf7a');
    } else {
      toast('Too little oil to spare for the compass.');
    }
  }

  function toggleBigMap() {
    if (game.status !== 'playing') return;
    game.bigMap = !game.bigMap;
    $('bigmap').classList.toggle('hidden', !game.bigMap);
    if (game.bigMap) $('toast').classList.add('hidden');
  }

  function togglePause() {
    if (game.status !== 'playing') return;
    game.paused = !game.paused;
    $('paused').classList.toggle('hidden', !game.paused);
  }

  document.addEventListener('keydown', function (e) {
    LL.Sound.unlock();
    if (DIRS[e.code]) {
      e.preventDefault();
      if (!e.repeat) {
        held[e.code] = true;
        pendingTap = { dx: DIRS[e.code][0], dy: DIRS[e.code][1] };
        pendingTapAge = 0;
        game.player.path = [];
      }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      compassPulse();
    } else if (e.code === 'KeyM') {
      toggleBigMap();
    } else if (e.code === 'KeyP') {
      togglePause();
    } else if (e.code === 'KeyR') {
      startMission(game.mission.n);
    } else if (e.code === 'Enter') {
      if (game.status === 'won') {
        startMission(game.mission.n >= 8 ? 1 : game.mission.n + 1);
      } else if (game.status === 'lost') {
        startMission(game.mission.n);
      }
    } else if (/^Digit[1-8]$/.test(e.code)) {
      startMission(Number(e.code.slice(5)));
    }
  });

  document.addEventListener('keyup', function (e) {
    delete held[e.code];
  });

  board.addEventListener('click', function (e) {
    LL.Sound.unlock();
    if (!game || game.status !== 'playing' || game.paused || game.bigMap) return;
    var rect = board.getBoundingClientRect();
    var cam = LL.Render.camera(game);
    var tx = Math.floor(cam.x + (e.clientX - rect.left) / LL.Render.TILE);
    var ty = Math.floor(cam.y + (e.clientY - rect.top) / LL.Render.TILE);
    if (tx < 0 || ty < 0 || tx >= game.maze.W || ty >= game.maze.H) return;

    if (e.shiftKey) {
      var result = LL.Player.toggleChalk(game, tx, ty);
      if (result === 'marked' || result === 'wiped') {
        LL.Sound.chalk();
        if (result === 'marked') floater(tx, ty, 'CHALK', '#fdf6e3');
      } else if (result === 'empty') {
        toast('Out of chalk. Wipe an old mark to reclaim a stick.');
      }
      refreshHud();
      return;
    }

    // Plain click: walk an inked route. The courier only pathfinds
    // through corridors the parchment already knows.
    var blocked = new Set();
    for (var y = 0; y < game.maze.H; y++) {
      for (var x = 0; x < game.maze.W; x++) {
        var i = y * game.maze.W + x;
        if (!game.map.explored.has(i)) blocked.add(i);
        if (game.maze.tiles[i] === LL.MazeGen.GATE && game.player.keysHeld <= 0) {
          blocked.add(i);
        }
      }
    }
    blocked.delete(game.player.y * game.maze.W + game.player.x);
    var path = LL.MazeGen.route(game.maze.W, game.maze.H, game.maze.tiles,
      { x: game.player.x, y: game.player.y }, { x: tx, y: ty }, blocked);
    if (path && path.length > 1) {
      game.player.path = path.slice(1);
    } else if (path === null) {
      toast('No inked route there yet. Walk it once to learn it.');
    }
  });

  $('finish-next').addEventListener('click', function () {
    LL.Sound.unlock();
    if (game.status === 'won') {
      startMission(game.mission.n >= 8 ? 1 : game.mission.n + 1);
    }
  });
  $('dark-retry').addEventListener('click', function () {
    LL.Sound.unlock();
    startMission(game.mission.n);
  });

  // ---------------------------------------------------------- loop

  var lastTs = null;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (lastTs === null) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    clock += dt;
    if (!game) return;

    var running = game.status === 'playing' && !game.paused && !game.bigMap;
    if (running) {
      game.time += dt;
      if (LL.Lantern.tick(game.lantern, dt)) loseRun();
      if (LL.Lantern.takeLowWarning(game.lantern)) {
        LL.Sound.alarm();
        toast('Oil at ' + Math.round(game.lantern.oil) + '%. Find a flask or the gate, fast.');
      }

      pendingTapAge += dt;
      if (pendingTapAge > 0.3) pendingTap = null;
      var dir = pendingTap || heldDir();
      var wasGliding = !!game.player.glide;
      LL.Player.update(game, dt, dir);
      if (pendingTap && !wasGliding && game.player.glide) pendingTap = null;
      LL.Sentries.update(game, dt);
      handleEvents();
      LL.Minimap.ink(game);
    }

    game.floaters = game.floaters.filter(function (f) {
      f.t -= dt;
      return f.t > 0;
    });

    if (clock > toastUntil) $('toast').classList.add('hidden');
    if (clock > bannerUntil) $('banner').classList.add('faded');

    LL.Render.draw(game, ctx, clock);
    LL.Minimap.draw(minimapCtx, 292, 168, game, false);
    if (game.bigMap) LL.Minimap.draw(bigmapCtx, 820, 452, game, true);
    refreshHud();
  }

  // Read-only window for play-testing: where things are, never a lever.
  window.LanternLedger = {
    summary: function () {
      if (!game) return null;
      return {
        mission: game.mission.n,
        status: game.status,
        time: Math.round(game.time * 10) / 10,
        steps: game.steps,
        oil: Math.round(game.lantern.oil),
        keysHeld: game.player.keysHeld,
        chalkLeft: game.player.chalkLeft,
        map: LL.Minimap.percent(game),
        player: { x: game.player.x, y: game.player.y },
        exit: { x: game.maze.exit.x, y: game.maze.exit.y },
        keys: game.keysLeft.map(function (k) { return { x: k.x, y: k.y }; }),
        gates: game.maze.gates.map(function (g) { return { x: g.x, y: g.y }; }),
        flasks: game.flasksLeft.map(function (f) { return { x: f.x, y: f.y }; }),
        sentries: game.sentries.map(function (s) {
          return { x: Math.round(s.px * 100) / 100, y: Math.round(s.py * 100) / 100, state: s.state };
        }),
        maze: { W: game.maze.W, H: game.maze.H, tiles: game.maze.tiles.slice() },
      };
    },
  };

  startMission(1);
  requestAnimationFrame(frame);
})();
