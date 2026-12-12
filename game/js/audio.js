// audio.js — every sound is synthesised with WebAudio; no assets.
// The archive should sound like paper, brass and held breath:
// soft steps, a felt dead-end thud, chalk scratch, key chime, gate
// clank, flask glug, sentry snuff, and a small major arpeggio when
// the exit gate takes you. Audio unlocks on the first key or click,
// as browsers require, and failures are silent by design.

(function (root) {
  'use strict';

  var ctx = null;
  var master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch (err) {
      return false;
    }
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, delay) {
    if (!ensure()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 800;
    var gain = ctx.createGain();
    gain.gain.value = vol || 0.2;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  var stepFlip = false;

  var Sound = {
    unlock: function () { ensure(); },

    step: function (flooded) {
      stepFlip = !stepFlip;
      if (flooded) {
        noise(0.14, 0.10, 500);
        tone(stepFlip ? 210 : 180, 0.1, 'sine', 0.05, 90);
      } else {
        noise(0.05, 0.05, 1400);
        tone(stepFlip ? 140 : 118, 0.06, 'triangle', 0.06, 70);
      }
    },

    // A dead end you can feel coming: low thud plus a lantern sputter.
    thud: function () {
      tone(82, 0.16, 'sine', 0.32, 48);
      noise(0.1, 0.12, 420);
    },

    chalk: function () {
      noise(0.16, 0.14, 3200);
      noise(0.1, 0.09, 2400, 0.07);
    },

    key: function () {
      tone(1318, 0.16, 'triangle', 0.2);
      tone(1975, 0.24, 'triangle', 0.16, null, 0.08);
    },

    gateLocked: function () {
      tone(196, 0.12, 'square', 0.08, 150);
      noise(0.08, 0.1, 900);
    },

    gateOpen: function () {
      noise(0.3, 0.16, 700);
      tone(392, 0.3, 'triangle', 0.18, 523, 0.05);
      tone(784, 0.34, 'triangle', 0.14, null, 0.18);
    },

    flask: function () {
      tone(520, 0.14, 'sine', 0.18, 780);
      tone(780, 0.18, 'sine', 0.15, 1040, 0.1);
    },

    compass: function () {
      tone(1046, 0.4, 'sine', 0.14, 1568);
      tone(2093, 0.3, 'sine', 0.06, null, 0.05);
    },

    // The sentry snuffs a quarter of your oil: a hiss and a drop.
    snuff: function () {
      noise(0.45, 0.3, 2600);
      tone(660, 0.5, 'sawtooth', 0.12, 110);
    },

    alarm: function () {
      tone(880, 0.14, 'square', 0.07);
      tone(880, 0.14, 'square', 0.07, null, 0.18);
    },

    win: function () {
      var notes = [523, 659, 784, 1046];
      notes.forEach(function (f, i) {
        tone(f, 0.42, 'triangle', 0.2, null, i * 0.13);
      });
      noise(0.5, 0.05, 4000, 0.1);
    },

    dark: function () {
      tone(392, 0.9, 'sine', 0.2, 98);
      noise(0.8, 0.12, 600);
    },
  };

  root.LL = root.LL || {};
  root.LL.Sound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
