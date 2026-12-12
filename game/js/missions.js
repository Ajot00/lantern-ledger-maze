// missions.js — the eight numbered vault-mazes of the flooded archive.
// Each mission adds ONE named twist on top of the last, so the difficulty
// rises for a reason the player can read on the mission card before starting.

export const MISSIONS = [
  {
    id: 1,
    name: 'First Light',
    twist: 'Learn the lantern: oil drains, light shrinks, the map inks itself.',
    cols: 13, rows: 9,
    sentries: 0, gates: 0, flasks: 2,
    oilSeconds: 150, startOil: 100,
    chalk: 4, flooded: 0, darkFactor: 1,
    seed: 1201,
  },
  {
    id: 2,
    name: 'Locked Stacks',
    twist: 'A brass key and a locked gate. The key is never on the direct route.',
    cols: 15, rows: 11,
    sentries: 0, gates: 1, flasks: 2,
    oilSeconds: 175, startOil: 100,
    chalk: 4, flooded: 0, darkFactor: 1,
    seed: 1202,
  },
  {
    id: 3,
    name: 'Sentry Row',
    twist: 'Archive sentries patrol. A catch snuffs 25% of your oil.',
    cols: 17, rows: 11,
    sentries: 2, gates: 1, flasks: 3,
    oilSeconds: 195, startOil: 100,
    chalk: 5, flooded: 0, darkFactor: 1,
    seed: 1203,
  },
  {
    id: 4,
    name: 'Low Oil',
    twist: 'You start at 65% oil. Every wrong turn is paid for in light.',
    cols: 19, rows: 13,
    sentries: 1, gates: 1, flasks: 4,
    oilSeconds: 190, startOil: 65,
    chalk: 5, flooded: 0, darkFactor: 0.95,
    seed: 1204,
  },
  {
    id: 5,
    name: 'Chalk Dust',
    twist: 'Ten chalk marks. Mark the junctions you have already tried.',
    cols: 19, rows: 13,
    sentries: 2, gates: 1, flasks: 3,
    oilSeconds: 205, startOil: 100,
    chalk: 10, flooded: 0, darkFactor: 0.95,
    seed: 1205,
  },
  {
    id: 6,
    name: 'Flooded Floor',
    twist: 'Two locked gates, and flooded tiles slow your steps to a wade.',
    cols: 21, rows: 13,
    sentries: 2, gates: 2, flasks: 4,
    oilSeconds: 220, startOil: 100,
    chalk: 6, flooded: 0.09, darkFactor: 0.9,
    seed: 1206,
  },
  {
    id: 7,
    name: 'Dark Archive',
    twist: 'The lantern burns smaller here. Trust the parchment map.',
    cols: 23, rows: 15,
    sentries: 3, gates: 2, flasks: 4,
    oilSeconds: 230, startOil: 100,
    chalk: 6, flooded: 0.05, darkFactor: 0.62,
    seed: 1207,
  },
  {
    id: 8,
    name: 'The Last Gate',
    twist: 'Everything at once: two gates, three sentries, flood and dark.',
    cols: 25, rows: 15,
    sentries: 3, gates: 2, flasks: 5,
    oilSeconds: 255, startOil: 90,
    chalk: 8, flooded: 0.07, darkFactor: 0.78,
    seed: 1208,
  },
];

export function missionById(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

// Pars are derived from the true solution length of the seeded maze, so the
// finish screen always compares the run against a route that really exists.
export function parsFor(solutionSteps) {
  return {
    parSteps: Math.ceil(solutionSteps * 1.45),
    parTime: Math.ceil(solutionSteps / 3.6 + 22),
  };
}

// One star for getting out, one for beating par time, one for keeping at
// least 30% of the oil burning when the gate closes behind you.
export function starsFor(result, pars) {
  let stars = 1;
  if (result.time <= pars.parTime) stars += 1;
  if (result.oilLeft >= 30) stars += 1;
  return stars;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
