// save.js — localStorage progress: stars and best runs per vault.
// The ledger remembers even when the lantern does not. Everything is
// defensive: private-mode browsers that refuse storage simply play
// without a memory instead of breaking.

(function (root) {
  'use strict';

  var KEY = 'lantern-ledger-v1';
  var memory = null;

  function blank() {
    return { stars: {}, bestTime: {}, bestSteps: {}, lastMission: 1 };
  }

  function load() {
    if (memory) return memory;
    try {
      var raw = root.localStorage && root.localStorage.getItem(KEY);
      memory = raw ? Object.assign(blank(), JSON.parse(raw)) : blank();
    } catch (err) {
      memory = blank();
    }
    return memory;
  }

  function persist() {
    try {
      if (root.localStorage) root.localStorage.setItem(KEY, JSON.stringify(memory));
    } catch (err) {
      // Storage refused: keep playing from the in-memory copy.
    }
  }

  function starsFor(n) {
    return load().stars[n] || 0;
  }

  function totalStars() {
    var stars = load().stars, total = 0;
    Object.keys(stars).forEach(function (n) { total += stars[n]; });
    return total;
  }

  // Record a cleared vault. Only improvements are kept: the ledger
  // never lets a worse run erase a better one.
  function recordWin(n, result) {
    var data = load();
    var improved = false;
    if (result.stars > (data.stars[n] || 0)) {
      data.stars[n] = result.stars;
      improved = true;
    }
    if (data.bestTime[n] === undefined || result.time < data.bestTime[n]) {
      data.bestTime[n] = result.time;
      improved = true;
    }
    if (data.bestSteps[n] === undefined || result.steps < data.bestSteps[n]) {
      data.bestSteps[n] = result.steps;
      improved = true;
    }
    data.lastMission = n;
    persist();
    return improved;
  }

  function best(n) {
    var data = load();
    if (data.bestTime[n] === undefined) return null;
    return { time: data.bestTime[n], steps: data.bestSteps[n], stars: data.stars[n] || 0 };
  }

  root.LL = root.LL || {};
  root.LL.Save = {
    load: load,
    starsFor: starsFor,
    totalStars: totalStars,
    recordWin: recordWin,
    best: best,
  };
})(typeof window !== 'undefined' ? window : globalThis);
