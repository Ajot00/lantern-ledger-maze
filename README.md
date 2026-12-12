# lantern-ledger-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Ajot00/lantern-ledger-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Ajot00/lantern-ledger-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

LANTERN LEDGER is a maze game about a night courier carrying the last lit lantern through 8 numbered vault-mazes of a flooded archive. The oil is the timer you can see: it drains with time and with every step, so a wrong turn literally costs light and the pool around you shrinks. Explored corridors ink themselves onto a parchment map that fills as you go. Brass keys open locked gates, chalk marks remember dead ends, a compass pulse points to the gold exit gate for 4% oil, oil flasks refill the lantern, and red-eyed sentries patrol the stacks — a catch snuffs 25% of your oil. Every run is timed and counted (TIME, STEPS, OIL, KEYS, MAP %) and judged against par for up to 3 stars per mission, 24 in all.

Missions: 1 First Light, 2 Locked Stacks (keys and gates), 3 Sentry Row (patrolling wardens), 4 Low Oil (start at 65%), 5 Chalk Dust (10 marks), 6 Flooded Floor (two gates, slow wading), 7 Dark Archive (small light radius), 8 The Last Gate (everything combined).

Controls: WASD or arrow keys to move, Space for a compass pulse, click to walk explored corridors, Shift+click to leave a chalk mark, M for the big parchment map, R to restart, P to pause, 1-8 to pick a mission.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080

The game is plain static files under `game/` (HTML, CSS and ES modules, no library, no network, all sound synthesized with WebAudio). `node main.ts` with `MAKEFUN_OUTPUT_DIR` set copies `game/` and `screenshots/` to the output and writes the dossier.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zcea1tn1&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
