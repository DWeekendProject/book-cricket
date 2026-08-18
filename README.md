# Book Cricket

A lightweight recreation of the Indian school game, played live between two
people. Invite a friend with a link, you are each dealt a textbook, and you
flip to a random spread and score from the final digit of its even-numbered
left page. Nobody is told who won until both innings are closed.

Valid left-page endings are selected uniformly from `0`, `2`, `4`, `6`, and `8`. They score OUT, 2, 4, 6, and 2 respectively; the facing odd page never affects the ball.

There is one setting worth choosing: **length**. Quick (2 overs · 3 wickets),
Medium (5 overs · 6 wickets), or Long (10 overs · 10 wickets) — each button on
the landing page both picks a length and sends the invite in the same click.
The book itself is dealt, not chosen: page count has no effect on the odds, so
picking one would be a decision with no consequence.

## Status and product rationale

The two-player room, server-decided page flips, match formats, hidden-result
reveal, classroom soundscape, and temporary room expiry are implemented on
`main`. The project is intentionally small: a nostalgia-first side project
inspired by playful web experiments such as Saloon and Pen Fight, built to see
how much of a school ritual can survive translation to a browser.

There are no accounts or permanent player records. Local tests and lint verify
the implementation; this README does not claim that a public production
deployment is currently active.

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

The tests cover scoring, fair page generation, every match format, room-code
validity, who wins a room (nobody, until both innings are closed), and the
rendered landing/waiting/room-link HTML.

## Structure

- `app/book-cricket.tsx` — the landing page: rules, the three length/invite buttons, sound
- `app/live-match.tsx` — one player's view of a room: invite step, post-copy waiting arena, the book, the opponent strip, the result
- `app/sound-toggle.tsx` — the one shared sound control, used on every screen so it can't drift out of sync with itself
- `game/formats.ts`, `game/scoring.ts`, `game/gameEngine.ts` — match lengths, page-to-runs rules, and the innings engine
- `game/room.ts` — the message protocol and types shared by the browser and the Durable Object
- `worker/match-room.ts` — the Durable Object: one per room code, owns the dice, decides when an innings closes
- `worker/index.ts`, `worker/cloudflare.d.ts` — the Worker entry point and the slice of platform types it needs
- `utils/useRoom.ts` — the client side of the room: connects, reconnects, tracks your identity per room
- `data/books.ts` — the book catalogue a room deals from
- `utils/audio.ts` — the whole soundtrack, synthesised at runtime
- `utils/analytics.ts` — development-only event logger ready for later instrumentation
- `public/fonts/` — three self-hosted OFL faces (Anton, Patrick Hand, Tiro Devanagari Hindi), 90 KB total
- `tests/` — unit and rendered-output checks

## Live matches

A room is a single Cloudflare Durable Object, addressed by its six-character
code (`worker/index.ts` routes `/api/room?code=...` to
`env.MATCH_ROOMS.idFromName(code)`). It holds both players' innings and is the
only place a page flip is ever decided — a browser can ask to flip, but cannot
say what the page said. Sockets are accepted through the Workers hibernation
API, so a room where both players are just staring at the screen between balls
costs nothing to keep open. A room nobody returns to expires after
`ROOM_LIFETIME_MS` (one hour) via a Durable Object alarm.

The game has no accounts or database. The only server-side state is a room's
innings for the hour it might be played, held in the Durable Object and
discarded when it expires — nothing is retained after that.

## Sound

Sound never starts itself — a room full of murmurs arriving with no warning is
exactly the surprise a phone speaker makes worse. The only lever is
discoverability: `app/sound-toggle.tsx` is a full-width headphone invitation
("hear the classroom") with a slow breathing glow while it is off, and a
quiet, static "classroom on" the instant someone answers it. One component
backs the landing page, the waiting arena, and the in-match bar, so all three
stay in sync automatically. Once the invite is copied, the setup card gives
way to a separate arena whose only primary message is that the game is waiting
for the friend to arrive.

There are no audio files by default. Every sound is built from noise buffers
and oscillators when you turn the classroom on, which means nothing to
download and nothing to wait for.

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

Give two phones to two players without explaining the controls. Ask the first
to invite the second and play one Quick match to the end. Observe rather than
coach.

Record four things: time from opening the site to the first ball, any missed
or accidental flips, whether the page result is readable before the next
flick, and whether either player is confused about whose turn it is (it is
always both — there is no turn order, only whether your own innings is still
open). Afterward ask only: “What felt slow?” and “Did the page feel like a
book?”

Run this with at least five people on a mix of iPhone and Android devices. Tune the current 24px swipe threshold and result sizing only after a repeated issue appears in at least two sessions.
