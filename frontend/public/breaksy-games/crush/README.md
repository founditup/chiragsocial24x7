# Craving Crush

Self-contained browser match-3 game. Serve at `/breaksy-games/crush/` (also supports extensionless clean URLs). No install, build step, backend, or third-party game logic required.

## Files

- `engine.mjs`: reusable synchronous 8x8 engine, detached animation frames, match scanning, intersecting-run grouping, specials, gravity, cascades, locks, shuffling, moves, goals, and score.
- `levels.mjs`: ten authored configurations, procedural later levels, seeded UTC daily challenge.
- `game.mjs`: touch and keyboard input, journey, intro, win/loss, replay, local saves, settings, original synthesized audio, bridge, analytics.
- `art.mjs`: original illustrated SVG tiles; deliberately muted craving objects and vivid healthy tiles.
- `style.css`: cyan portrait presentation and reduced-motion alternatives.
- Intro/map and circular companion portraits use `/breaksy-games/shared-art/fox-city.png` supplied by the main agent.

## Integration

URL: `/breaksy-games/crush/?userId=ACCOUNT_ID`. Saves and the bounded local analytics log are scoped by the query `userId` (or `guest`) under `breaksy:crush:v1:<encoded userId>`. Each mode has independent progression. Storage failure is nonfatal. Daily challenge completion is keyed by UTC date and mode. All selected boosters refresh once per run; at most three distinct boosters can be selected.

Outgoing messages use `parent.postMessage` (referrer origin when available) and `ReactNativeWebView.postMessage`:

```js
{
  type: 'breaksy:game-ready' | 'breaksy:game-start' | 'breaksy:game-complete',
  game: 'crush', score, runId, level, firstCompletion,
  // start/complete also include mode and daily (UTC date or null).
  // complete also includes stars and movesRemaining.
}
```

Ready has null run/level and score zero. A fresh run ID is emitted on every start. Complete is emitted once, only after a win. `firstCompletion` is based on that mode's level/daily save. The parent owns XP/coins/reward validation and deduplication; the game never grants them locally. Back on the mode screen emits `breaksy:game-exit`.

## Verification

Run `node --test frontend/public/breaksy-games/crush/engine.test.mjs` from the project root.

For browser QA, `window.__CRUSH_QA__.snapshot()` returns a detached read-only-by-copy snapshot with `view`, `busy`, `board`, `validMoves`, `config`, `moves`, `score`, `collected`, `progress`, and run metadata. It exposes no mutation functions. Drive actual controls to exercise gameplay.

Selectors: `[data-action="choose"]`, `[data-action="level:1"]`, `[data-action="start"]`, `[data-action="retry"]`, `[data-action="next-level"]`, `[data-action="daily"]`, `[data-action="booster:hammer"]`, `[data-cell="0"]` through `[data-cell="63"]`, `#score`, `#moves`. Cells expose `data-type`, `data-special`, `data-locked`, `data-tile-id`; the board exposes `aria-busy`.

Keyboard: Tab to a tile, arrow keys to navigate, Enter/Space to select two neighbors, Escape to cancel selection. All settings and actions are native buttons and checkboxes. No timers or waiting lives.

Local analytics are capped at 400 timestamped events; session duration, level outcomes, attempts, replay, boosters, goals, matches, combinations, daily completion, and return visits are recorded without network requests. Retention and failure rates can be derived from these local records; there is no remote analytics backend.

Balancing note: procedural later levels are playable by construction but not individually human playtested. A no-moves board is shuffled without spending moves, preserving obstacle damage. A highly unlikely cascade safety limit triggers a valid-board reshuffle.
