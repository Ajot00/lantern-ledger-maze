// missions.js — the 8 numbered vault-mazes of the flooded archive.
// Each mission adds ONE named twist on top of the last, so the mazes get
// harder for a reason the player can read on the mission strip:
//   1 First Light    learn the lantern
//   2 Locked Stacks  brass keys and locked gates
//   3 Sentry Row     patrolling sentries that snuff your oil
//   4 Low Oil        start with a half-empty lantern
//   5 Chalk Dust     a deep pocket of chalk marks
//   6 Flooded Floor  slow water tiles on the route
//   7 Dark Archive   a smaller pool of light
//   8 The Last Gate  everything at once, two keys deep
//
// Fields consumed by maze-gen.js (size, seed, braid, keys, flasks,
// sentries, flooded) and by main.js / lantern.js (oil, chalk, fog).

(function (root) {
  'use strict';

  var MISSIONS = [
    {
      n: 1, name: 'First Light', seed: 1201,
      w: 21, h: 15, braid: 0.10,
      keys: 0, sentries: 0, flasks: 1, flooded: 0,
      oil: 100, chalk: 6, fog: 1.0,
      twist: 'Reach the golden exit gate before the oil dies.',
      objective: 'Carry the lantern to the golden exit gate. Watch the oil: ' +
        'the light shrinks as it drains, and every wrong turn costs light.',
    },
    {
      n: 2, name: 'Locked Stacks', seed: 2202,
      w: 23, h: 15, braid: 0.10,
      keys: 1, sentries: 0, flasks: 1, flooded: 0,
      oil: 100, chalk: 6, fog: 1.0,
      twist: 'A brass key opens the locked gate on your route.',
      objective: 'Find the brass key, then unlock the iron gate. The key ' +
        'always waits on your side of the gate — the detour is the price.',
    },
    {
      n: 3, name: 'Sentry Row', seed: 3203,
      w: 25, h: 17, braid: 0.12,
      keys: 1, sentries: 2, flasks: 2, flooded: 0,
      oil: 100, chalk: 6, fog: 1.0,
      twist: 'Sentries patrol the stacks. A catch snuffs 25% of your oil.',
      objective: 'Red eyes mean a chase. Break line of sight around a corner ' +
        'or spend oil on a compass pulse and run for the gate.',
    },
    {
      n: 4, name: 'Low Oil', seed: 4204,
      w: 25, h: 17, braid: 0.12,
      keys: 1, sentries: 1, flasks: 3, flooded: 0,
      oil: 62, chalk: 6, fog: 0.92,
      twist: 'The lantern starts half empty. Flasks are the route now.',
      objective: 'You start at 62% oil, so the three flasks (+28% each) are ' +
        'not detours — they are the road. Plan the route around them.',
    },
    {
      n: 5, name: 'Chalk Dust', seed: 5205,
      w: 27, h: 17, braid: 0.16,
      keys: 1, sentries: 2, flasks: 2, flooded: 0,
      oil: 100, chalk: 14, fog: 1.0,
      twist: 'Fourteen chalk marks. This vault loops back on itself.',
      objective: 'Loops everywhere: chalk every junction you have tried ' +
        '(Shift + click) or you will pay oil to walk in circles.',
    },
    {
      n: 6, name: 'Flooded Floor', seed: 6206,
      w: 27, h: 19, braid: 0.14,
      keys: 1, sentries: 2, flasks: 2, flooded: 0.16,
      oil: 100, chalk: 8, fog: 0.95,
      twist: 'Floodwater slows your boots — and the oil keeps draining.',
      objective: 'Blue tiles are slow wading. A longer dry corridor often ' +
        'beats a short flooded one when the lantern is low.',
    },
    {
      n: 7, name: 'Dark Archive', seed: 7207,
      w: 29, h: 19, braid: 0.14,
      keys: 2, sentries: 3, flasks: 3, flooded: 0,
      oil: 100, chalk: 8, fog: 0.62,
      twist: 'The dark presses in: your light pool is barely half size.',
      objective: 'Two keys, three sentries, and a small pool of light. ' +
        'Trust the ledger map — it remembers what your eyes cannot see.',
    },
    {
      n: 8, name: 'The Last Gate', seed: 8208,
      w: 31, h: 21, braid: 0.16,
      keys: 2, sentries: 3, flasks: 3, flooded: 0.10,
      oil: 85, chalk: 10, fog: 0.8,
      twist: 'Every trick the archive knows, in one vault. Good luck, courier.',
      objective: 'Two locked gates, flooded stacks, sentries on patrol and ' +
        '85% oil. Everything you have learned, in one last run.',
    },
  ];

  function mission(n) {
    var m = MISSIONS[n - 1];
    if (!m) throw new Error('no mission ' + n);
    return m;
  }

  // Star rules, shown on the finish screen and kept in one place so the
  // HUD, the finish table and the README always agree: one star for
  // reaching the gate, one for beating par time, one for par steps.
  function starsFor(result) {
    var stars = 1;
    if (result.time <= result.parTime) stars += 1;
    if (result.steps <= result.parSteps) stars += 1;
    return stars;
  }

  root.LL = root.LL || {};
  root.LL.Missions = {
    all: MISSIONS,
    count: MISSIONS.length,
    maxStars: MISSIONS.length * 3,
    get: mission,
    starsFor: starsFor,
  };
})(typeof window !== 'undefined' ? window : globalThis);
