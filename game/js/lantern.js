// lantern.js — the oil, the light, and the compass.
//
// Oil is the timer you can see. It drains with time and with every
// step, so a wrong turn literally costs light: the pool of light
// around the courier shrinks as the percentage falls. Flasks refill
// it, a sentry catch snuffs a quarter of it, and the compass pulse
// trades 4% for a brief arrow to the exit gate. When the oil hits
// zero the run is over — the archive keeps the dark.

(function (root) {
  'use strict';

  var DRAIN_PER_SECOND = 0.45;  // percent of oil, just for standing in the dark
  var DRAIN_PER_STEP = 0.10;    // percent per tile walked
  var FLASK_REFILL = 28;        // percent per oil flask
  var COMPASS_COST = 4;         // percent per compass pulse
  var CATCH_COST = 25;          // percent snuffed by a sentry catch
  var PULSE_SECONDS = 2.6;      // how long the compass arrow stays lit
  var EXIT_GLOW_SECONDS = 3.0;  // the gate glows through fog at mission start

  function create(mission) {
    return {
      oil: mission.oil,
      fog: mission.fog,
      pulse: 0,            // seconds of compass arrow remaining
      glow: EXIT_GLOW_SECONDS,
      flicker: 0,          // brief sputter after a thud or a catch
      lowWarned: false,
    };
  }

  function clampOil(lantern) {
    lantern.oil = Math.max(0, Math.min(100, lantern.oil));
    return lantern.oil;
  }

  // Advance time-based drain and timers. Returns true the moment the
  // oil runs dry, so main.js can end the run exactly once.
  function tick(lantern, dt) {
    var wasLit = lantern.oil > 0;
    lantern.oil -= DRAIN_PER_SECOND * dt;
    if (lantern.pulse > 0) lantern.pulse = Math.max(0, lantern.pulse - dt);
    if (lantern.glow > 0) lantern.glow = Math.max(0, lantern.glow - dt);
    if (lantern.flicker > 0) lantern.flicker = Math.max(0, lantern.flicker - dt);
    clampOil(lantern);
    return wasLit && lantern.oil <= 0;
  }

  function spendStep(lantern) {
    lantern.oil -= DRAIN_PER_STEP;
    clampOil(lantern);
    return lantern.oil <= 0;
  }

  function refill(lantern) {
    lantern.oil += FLASK_REFILL;
    clampOil(lantern);
    if (lantern.oil > 25) lantern.lowWarned = false;
    return lantern.oil;
  }

  // A sentry catch: a quarter of the lantern, gone in one hiss.
  function snuff(lantern) {
    lantern.oil -= CATCH_COST;
    lantern.flicker = 0.7;
    clampOil(lantern);
    return lantern.oil <= 0;
  }

  function sputter(lantern) {
    lantern.flicker = Math.max(lantern.flicker, 0.28);
  }

  // Compass pulse: pay oil, get an arrow. Refused when it would kill
  // the lantern outright — the compass never spends your last drop.
  function compass(lantern) {
    if (lantern.oil <= COMPASS_COST) return false;
    lantern.oil -= COMPASS_COST;
    lantern.pulse = PULSE_SECONDS;
    clampOil(lantern);
    return true;
  }

  // Light radius in tiles. Full oil lights most of the screen; a dying
  // lantern barely shows the next junction. Mission fog scales it
  // (the Dark Archive presses in at 0.62).
  function radiusTiles(lantern, now) {
    var base = 3.1 + 5.6 * (lantern.oil / 100);
    var breathe = 1 + Math.sin(now * 2.3) * 0.015;
    var sputterDip = lantern.flicker > 0
      ? 1 - 0.35 * Math.abs(Math.sin(now * 31)) * Math.min(1, lantern.flicker * 2)
      : 1;
    return base * lantern.fog * breathe * sputterDip;
  }

  function isLow(lantern) {
    return lantern.oil <= 25;
  }

  // One low-oil warning per descent below the threshold.
  function takeLowWarning(lantern) {
    if (isLow(lantern) && !lantern.lowWarned && lantern.oil > 0) {
      lantern.lowWarned = true;
      return true;
    }
    return false;
  }

  root.LL = root.LL || {};
  root.LL.Lantern = {
    create: create,
    tick: tick,
    spendStep: spendStep,
    refill: refill,
    snuff: snuff,
    sputter: sputter,
    compass: compass,
    radiusTiles: radiusTiles,
    isLow: isLow,
    takeLowWarning: takeLowWarning,
    FLASK_REFILL: FLASK_REFILL,
    COMPASS_COST: COMPASS_COST,
    CATCH_COST: CATCH_COST,
  };
})(typeof window !== 'undefined' ? window : globalThis);
