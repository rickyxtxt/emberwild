# emberwild

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/rickyxtxt/emberwild/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/rickyxtxt/emberwild/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**EMBERWILD** — an original 2D top-down survival game that plays offline in a desktop browser. You wash up on a seeded island of pines, rocks and berry bushes: move with WASD or the arrow keys, aim with the mouse and click to swing your axe — chop wood, crack stone, pick berries, eat to keep hunger at bay, and spend your resources before dark on a campfire (light, cooking, and a ward the beasts will not cross) and wooden walls. A 190-second day/night cycle drives the clock in the HUD: by day the ember wolves roam, by night they hunt in packs, and every dawn you survive adds to your score. Health and hunger bars, a four-slot inventory, title, pause and game-over screens, and a days-survived score make it a complete game; all art is drawn in code and all sound is synthesized with WebAudio oscillators. `main.ts` hands the game in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 to play. To build the hand-in dossier instead: `MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
