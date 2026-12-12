// save.js — ledger of finished vaults: stars and best runs per mission,
// kept in localStorage so the mission strip remembers what you have lit.

const STORAGE_KEY = 'lantern-ledger-save-v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { missions: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.missions) {
      return { missions: {} };
    }
    return parsed;
  } catch {
    return { missions: {} };
  }
}

export function recordWin(save, missionId, result, stars) {
  const prev = save.missions[missionId] || {};
  save.missions[missionId] = {
    stars: Math.max(prev.stars || 0, stars),
    bestTime: prev.bestTime == null ? result.time : Math.min(prev.bestTime, result.time),
    bestSteps: prev.bestSteps == null ? result.steps : Math.min(prev.bestSteps, result.steps),
    wins: (prev.wins || 0) + 1,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Private mode or a full store: the run still counts on screen.
  }
  return save.missions[missionId];
}

export function starsOf(save, missionId) {
  const entry = save.missions[missionId];
  return entry ? entry.stars || 0 : 0;
}

export function totalStars(save) {
  return Object.values(save.missions).reduce((sum, m) => sum + (m.stars || 0), 0);
}
