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

## Deploy

This builds to a Cloudflare Worker — `dist/server` is the worker, `dist/client`
is served as static assets. It is not a Vercel project and has no `next`
dependency, so `next build` will not run here.

```bash
npx wrangler login   # once
npm run deploy
```

The tests cover scoring, fair page generation, every match format, Test innings, replay reset, and challenge URL handling.

## Structure

- `app/book-cricket.tsx` — setup, book interaction, scoreboard, game over, and sharing
- `game/` — configurable formats, scoring, and innings engine
- `data/books.ts` — fictional book catalogue
- `utils/audio.ts` — the whole soundtrack, synthesised at runtime
- `utils/challenge.ts` — challenge URL creation and validation
- `utils/analytics.ts` — development-only event logger ready for later instrumentation
- `public/fonts/` — three self-hosted OFL faces (Anton, Patrick Hand, Tiro Devanagari Hindi), 90 KB total
- `tests/` — unit and rendered-output checks

The game has no accounts, database, analytics service, or runtime data calls.

## Sound

There are no audio files. Every sound is built from noise buffers and
oscillators when you turn the classroom on, which means nothing to download and
nothing to wait for.

The mix matters more than the synthesis. Everything runs through one master gain
into a `DynamicsCompressor`, so a six and a page turn can share a phone speaker
without one clipping and the other vanishing. Ambience sits on its own bus and
ducks under anything loud. Phones get a louder master and a `1.55×` boost,
because a phone speaker at arm's length is not a pair of headphones.

Each sound is layered rather than single-source — a page flip is the air, the
grain of the paper as a scatter of tiny ticks, and the slap when it lands, all
scaled by how hard you actually flicked. The school bell is six inharmonic
partials struck four times. The crowd is two bands of pink noise, a slow
wobble, and a handful of pitched grains that your ear reads as individual
people.

To check the levels after changing anything, swap `window.AudioContext` for an
`OfflineAudioContext`, drive the UI, and render: game sounds should peak near
−7 dBFS without clipping, and the room should sit about 18 dB below them.

### Adding recordings

Synthesis has a ceiling, and it is human beings. Four slots sound better as
recordings, and `public/audio/manifest.json` already lists every filename they
go under. **Drop a file at the path the manifest names and it is used on the
next reload — there is no code or config to change.** Anything still missing
keeps its synthesised version, so the game is never half-broken while the
recordings trickle in. Until a file exists its fetch 404s once per session,
which is expected and handled.

| Slot | File | What it is |
| --- | --- | --- |
| Room | `hubbub.mp3` | 30s of classroom murmur, looped from a random offset |
| Boundary | `cheer.mp3` | A few seconds of small-crowd delight |
| Wicket | `groan.mp3` | The same crowd, disappointed |
| Bell | `bell.mp3` | A struck steel plate, not an electric buzzer |
| Lines | `voice/<id>-01.mp3` | One recording per classroom line |

The twelve line ids are the `id` fields in `utils/sensory.ts`. Extra takes go in
the same manifest array as `-02`, `-03`; one is picked at random per playback
and resampled ±5%, so a line with three takes rarely repeats itself. Voices
should be recorded **dry** — the distance (190 Hz highpass, 2.6 kHz lowpass,
ducking the room underneath) is applied at playback.

Encode mono, 64 kbps:

```bash
ffmpeg -i take.wav -ac 1 -ar 44100 -b:a 64k \
  -af "highpass=f=90,loudnorm=I=-18:TP=-2" public/audio/voice/mera-pen-01.mp3
```

One long voice memo splits on silence rather than by hand:

```bash
ffmpeg -i memo.m4a -af silencedetect=noise=-30dB:d=0.8 -f null - 2>&1 | grep silence_
```

Budget the whole set under ~500 KB. None of it is fetched until someone turns
the sound on.

### Credits

`hubbub.mp3` is trimmed from [Noisy Classroom Sound
Effect](https://www.youtube.com/watch?v=OknWBh-e7rU) by **Jetebece Artworks**,
who recorded it in his own classroom and offers it for "your school project,
college film project, your youtube video, or whatever you want to put this on".
That is a permission rather than a licence — replace it with a CC0 recording
before using any of this commercially.

## Five-minute cadence playtest

Give a phone to a player without explaining the controls. Ask them to play one Quick match, replay once, and create a challenge. Observe rather than coach.

Record four things: time from opening the site to the first ball, any missed or accidental flips, whether the page result is readable before the next flick, and whether they voluntarily replay. Afterward ask only: “What felt slow?” and “Did the page feel like a book?”

Run this with at least five people on a mix of iPhone and Android devices. Tune the current 24px swipe threshold and result sizing only after a repeated issue appears in at least two sessions.
