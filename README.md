# BotArena — replayable sealed-bid duels

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/udinudin893/botarena-replayable-duels/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/udinudin893/botarena-replayable-duels/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Autonomous bot strategies compete in replayable duels over sealed-bid delivery
orders. Watch a duel live, replay a loss move by move from its seed, run a
round-robin leaderboard, and compare two versions of your own bot on identical
tasks.

## Open the app

Static files, no build step, no network requests. Serve `game/` with any
static HTTP server and open it in desktop Chrome:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

(ES modules do not load from `file://`, so use a local server, not a
double-click.)

## The discipline: sealed-bid delivery orders

- A duel has exactly 30 delivery orders. Each order needs 1 to 5 capacity
  units and pays at most 8 to 28 points (its price ceiling).
- Each bot starts each leg with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity. Each submits one hidden integer bid, or passes.
- A bid is valid only if it is above the bot's cost (3 points per capacity
  unit), not above the ceiling, and the bot has enough capacity left.
- The lowest valid bid wins. Equal bids go to seat 1 (fixed seat priority,
  shown in the UI). No valid bid: the order goes to nobody.
- The winner spends the capacity and earns its own bid minus its cost.
- The same order sequence is played twice with the seats swapped. The higher
  total score wins the duel; equal totals are a draw.

## Screens

1. **Arena / live duel** — pick bot A, bot B and a seed; play order by order
   with both bids, the winner, capacity left and running score visible;
   play, pause, step forward and back.
2. **Replay** — open any finished duel from its seed and step through every
   order; each move says why it was won or lost. Seed and duel-log hash are
   shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders via the duel's two legs), wins/draws/losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — Taktik v1 vs v2 against the same three opponents
   on the same seeds, with the score difference and every order whose result
   changed.
5. **Developer** — the bot interface, plus JSON export/import of a full duel
   log (import verifies the log hash).

## Determinism

The same seed and the same two bots always produce exactly the same duel log
(mulberry32 seeded PRNG in `game/duel-engine.js`). The replay screen shows the
seed and a short FNV-1a hash of the log.

## Bot interface

A bot is a JavaScript object whose `decide(state)` returns an integer bid or
`null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: 'v1',
  decide(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          capacityLeft, score, opponentScore, seat, seed }
    const bid = state.cost + 5;
    return bid <= state.ceiling && state.size <= state.capacityLeft ? bid : null;
  },
};
```

## Add a bot

Append your bot object to `BUILTIN_BOTS` in `game/duel-engine.js`. It appears
in every picker, the leaderboard and version comparison automatically. Keep
`decide` deterministic: derive any randomness from `state.seed` (see
Zufall-fix), never from `Math.random()` or the clock.

Built-in bots: Sprint (volume), Marge (margin), Taktik v2 (adaptive),
Taktik v1 (fixed margin, for comparison), Zufall-fix (seeded random),
Sparfuchs (hoards capacity for small rich orders).

## Layout

- `game/index.html`, `game/style.css` — shell and styling
- `game/duel-engine.js` — orders, bots, `runDuel`, `runLeaderboard`,
  `compareVersions`, duel-log export/import and hashing
- `game/app.js` — the five screens
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes
  `dossier.json` (make.fun kit)
- `screenshots/` — real captures of the running app

MIT license. No libraries, no network requests, no tracking.
