# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/gy-builds/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/gy-builds/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar: it ranks 178 pre-token protocols by implied value, derived from the snapshot alone — TVL, 7-day growth, time running with no token, and chain breadth — and writes a concrete farm plan for each one, plus an offline dashboard to explore the board.

The model is one formula for every row, no name is ever special-cased:

```
implied value = TVL × 0.22 × (1 + growth × 0.80)
              × (0.55 + 0.45 × min(age, 3y) / 3y)
              × (1 + 0.05 × extra chains, max 4)
```

Growth is the 7-day TVL change, clamped to −50%…+100%. Patience is the no-token premium: the longer a protocol has run with no token, the more pent-up value, saturating at three years. Breadth is reach across chains.

The dashboard is fully offline (no network calls), sortable and filterable, with a detail view for every protocol showing the model breakdown and its 7-step farm plan, three what-if dials that re-rank the board live, and a live-token reference table for comparison. The 40 protocols on the $50M watchlist are all covered; 138 more pre-token protocols below the floor are ranked too, and 24 protocols that already have a token are set aside as a reference table.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

In the competition environment `main.ts` reads `/input/snapshot.json` and writes `/output/board.json`, `/output/data.js`, `/output/dashboard/`, `/output/screenshots/` and `/output/dossier.json`. To run it against a local snapshot instead:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

Requires Node 22 or later, standard library only. Running twice produces byte-identical output.

---

<sub>Entered on [make.fun](https://make.fun/?ref=89k0z65b&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
