# Book Cricket

A lightweight recreation of the Indian school game: choose a textbook, flip to a random spread, and score from the final digit of its even-numbered left page.

Valid left-page endings are selected uniformly from `0`, `2`, `4`, `6`, and `8`. They score OUT, 2, 4, 6, and 2 respectively; the facing odd page never affects the ball.

## Run locally

Requires Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

## Verify

```bash
npm test
npm run lint
```

The tests cover scoring, fair page generation, every match format, Test innings, replay reset, and challenge URL handling.

## Structure

- `app/book-cricket.tsx` — setup, book interaction, scoreboard, game over, and sharing
- `game/` — configurable formats, scoring, and innings engine
- `data/books.ts` — fictional book catalogue
- `utils/challenge.ts` — challenge URL creation and validation
- `utils/analytics.ts` — development-only event logger ready for later instrumentation
- `tests/` — unit and rendered-output checks

The game has no accounts, database, external assets, analytics service, or runtime data calls.

## Five-minute cadence playtest

Give a phone to a player without explaining the controls. Ask them to play one Quick match, replay once, and create a challenge. Observe rather than coach.

Record four things: time from opening the site to the first ball, any missed or accidental flips, whether the page result is readable before the next flick, and whether they voluntarily replay. Afterward ask only: “What felt slow?” and “Did the page feel like a book?”

Run this with at least five people on a mix of iPhone and Android devices. Tune the current 24px swipe threshold and result sizing only after a repeated issue appears in at least two sessions.
