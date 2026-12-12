// lantern.js — the oil is the timer you can see. It drains with time and
// with every step, so a wrong turn literally costs light: the radius of
// the courier's light pool shrinks as the oil falls. Flasks refill it,
// a sentry catch snuffs a quarter of it, and the compass pulse that
// points to the exit burns a little oil too.

export class Lantern {
  constructor(mission) {
    this.mission = mission;
    this.oil = mission.startOil; // percent, 0..100
    this.flicker = 0; // seconds of bump-flicker left
    this.compassUntil = -1; // game-time when the compass arrow fades
    this.warnedLow = false;
  }

  get empty() {
    return this.oil <= 0;
  }

  get low() {
    return this.oil <= 25;
  }

  // Light radius in tiles. Full oil lights a generous pool; the last of
  // the oil leaves barely the tile under your feet and the next junction.
  radiusTiles(time) {
    const base = 2.1 + 4.6 * (this.oil / 100);
    const dark = base * this.mission.darkFactor;
    const breathing = 1 + Math.sin(time * 2.3) * 0.02;
    const flicker = this.flicker > 0 ? 1 - Math.random() * 0.22 : 1;
    return Math.max(1.5, dark * breathing * flicker);
  }

  drain(dt) {
    const perSecond = 100 / this.mission.oilSeconds;
    this.oil = Math.max(0, this.oil - perSecond * dt);
    if (this.flicker > 0) this.flicker = Math.max(0, this.flicker - dt);
  }

  spendStep() {
    this.oil = Math.max(0, this.oil - 0.055);
  }

  refill(amount) {
    this.oil = Math.min(100, this.oil + amount);
    if (this.oil > 30) this.warnedLow = false;
  }

  snuff() {
    this.oil = Math.max(0, this.oil - 25);
    this.flicker = 0.7;
  }

  bump() {
    this.flicker = Math.max(this.flicker, 0.28);
  }

  // Space: burn 4% oil for a two-second arrow to the exit gate.
  compassPulse(now) {
    if (this.oil <= 4) return false;
    this.oil -= 4;
    this.compassUntil = now + 2.2;
    return true;
  }

  compassActive(now) {
    return now < this.compassUntil;
  }
}
