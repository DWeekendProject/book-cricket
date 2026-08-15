/**
 * The classroom, synthesised.
 *
 * Everything here is made at runtime out of noise and oscillators — no audio
 * files to download, nothing to wait for, works with the wifi off. The old
 * version failed not because it was synthesised but because it was mixed like
 * an afterthought: single-layer sounds at a thirtieth of full scale, no bus, no
 * compression, and a robot reading Hindi out loud. Three things fix that.
 *
 * 1. Gain staging. Every voice goes through a shared master that ends in a
 *    compressor, so the loud things glue together instead of clipping and the
 *    quiet things are still audible on a phone speaker at arm's length.
 * 2. Layers. A real page flip is three sounds — the air moving, the paper
 *    grain, and the slap when it lands. One band-passed hiss is a "shh".
 * 3. Payoff. A four and a six and a clean-bowled have to sound different from
 *    each other, or the game has no stakes.
 */

import type { BallResult } from "../game/scoring";
import type { ClassroomLine } from "./sensory";

type NoiseKind = "pink" | "white";

type Engine = {
  ctx: AudioContext;
  master: GainNode;
  /** Hits, cracks, bells. Never ducked. */
  fx: GainNode;
  /** The room behind everything. Ducked under anything loud. */
  amb: GainNode;
  /** Phone speakers are tiny and usually held at arm's length. */
  boost: number;
  pink: AudioBuffer;
  white: AudioBuffer;
};

/** Real recordings, once they exist. Everything here is optional: each slot
 *  that stays empty keeps using the synthesised version below, so the game
 *  sounds complete with zero files and gets better one file at a time. */
type Samples = {
  hubbub?: AudioBuffer;
  cheer?: AudioBuffer;
  groan?: AudioBuffer;
  bell?: AudioBuffer;
  /** id → every take of that line that loaded. */
  voice: Map<string, AudioBuffer[]>;
};

type RoomHandle = {
  stop: () => void;
  /** Called if the hubbub recording finishes downloading after the room has
   *  already started, which is the normal case on a cold load. */
  adoptHubbub: (buffer: AudioBuffer) => void;
};

let engine: Engine | null = null;
let room: RoomHandle | null = null;
let armed = false;
const samples: Samples = { voice: new Map() };
let loading: Promise<void> | null = null;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/* --------------------------------------------------------------------------
   Noise
   -------------------------------------------------------------------------- */

/** Paul Kellet's pink filter. Pink is what rooms and crowds and paper sound
 *  like; white is only right for the very top of a transient. */
function makeNoise(ctx: AudioContext, seconds: number, kind: NoiseKind) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  if (kind === "white") {
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

/** Bends a sine into sparse positive spikes. An LFO through this gates a voice
 *  into syllables instead of a steady drone — the difference between a crowd
 *  and a hairdryer. */
function spikeCurve(power: number) {
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) curve[i] = Math.pow(i / 255, power);
  return curve;
}

/* --------------------------------------------------------------------------
   Setup
   -------------------------------------------------------------------------- */

function build(): Engine | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof Ctor !== "function") return null;

  const ctx = new Ctor();
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;

  const master = ctx.createGain();
  master.gain.value = coarse ? 0.95 : 0.62;

  // The single most important node in the file. Without it a six clips and a
  // page turn is inaudible; with it both sit in the same mix.
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -20;
  glue.knee.value = 18;
  glue.ratio.value = 5;
  glue.attack.value = 0.003;
  glue.release.value = 0.25;
  master.connect(glue).connect(ctx.destination);

  const fx = ctx.createGain();
  fx.gain.value = 1;
  fx.connect(master);

  const amb = ctx.createGain();
  amb.gain.value = 1;
  amb.connect(master);

  return { ctx, master, fx, amb, boost: coarse ? 1.55 : 1, pink: makeNoise(ctx, 3, "pink"), white: makeNoise(ctx, 1, "white") };
}

/** Browsers suspend the context when the tab hides and never resume it on
 *  their own. Without this the sound quietly dies the first time you switch
 *  apps and never comes back. */
function arm(e: Engine) {
  if (armed) return;
  armed = true;
  const wake = () => { if (e.ctx.state === "suspended") void e.ctx.resume(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); });
  window.addEventListener("pageshow", wake);
  window.addEventListener("focus", wake);
}

/** Call from inside a user gesture — browsers refuse to start audio otherwise. */
export function startAudio(): boolean {
  engine ??= build();
  if (!engine) return false;
  arm(engine);
  if (engine.ctx.state !== "running") void engine.ctx.resume();
  loading ??= loadSamples(engine);
  return true;
}

/* --------------------------------------------------------------------------
   Recordings

   Nothing is fetched until somebody turns the sound on, and nothing here can
   fail loudly: a missing manifest, a missing file or a file the browser cannot
   decode all leave that one slot empty and fall through to synthesis.
   -------------------------------------------------------------------------- */

type Manifest = {
  hubbub?: string;
  cheer?: string;
  groan?: string;
  bell?: string;
  voice?: Record<string, string[]>;
};

const AUDIO_ROOT = "/audio/";

async function decode(e: Engine, path: string): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(AUDIO_ROOT + path);
    if (!response.ok) return null;
    return await e.ctx.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}

async function loadSamples(e: Engine) {
  let manifest: Manifest | null = null;
  try {
    const response = await fetch(`${AUDIO_ROOT}manifest.json`);
    manifest = response.ok ? ((await response.json()) as Manifest) : null;
  } catch {
    manifest = null;
  }
  if (!manifest) return;

  const jobs: Promise<unknown>[] = [];
  const single = (key: "hubbub" | "cheer" | "groan" | "bell") => {
    const path = manifest[key];
    if (!path) return;
    jobs.push(decode(e, path).then((buffer) => {
      if (!buffer) return;
      samples[key] = buffer;
      // The room is usually already playing by the time this lands.
      if (key === "hubbub") room?.adoptHubbub(buffer);
    }));
  };
  single("hubbub"); single("cheer"); single("groan"); single("bell");

  for (const [id, paths] of Object.entries(manifest.voice ?? {})) {
    for (const path of paths) {
      jobs.push(decode(e, path).then((buffer) => {
        if (!buffer) return;
        const takes = samples.voice.get(id) ?? [];
        takes.push(buffer);
        samples.voice.set(id, takes);
      }));
    }
  }

  await Promise.all(jobs);
  if (process.env.NODE_ENV === "development") {
    console.debug("[book-cricket] audio recordings loaded", {
      hubbub: Boolean(samples.hubbub), cheer: Boolean(samples.cheer),
      groan: Boolean(samples.groan), bell: Boolean(samples.bell),
      voices: [...samples.voice].map(([id, takes]) => `${id}×${takes.length}`).join(", ") || "none",
    });
  }
}

/** Plays a recording once, at a slightly different speed each time so a line
 *  you have heard before does not arrive identical. */
function playBuffer(e: Engine, buffer: AudioBuffer, o: { gain: number; rate?: number; lowpass?: number; highpass?: number; when?: number; offset?: number; duration?: number; bus?: AudioNode }) {
  const { ctx } = e;
  const t = ctx.currentTime + (o.when ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = o.rate ?? 1;

  let node: AudioNode = src;
  if (o.highpass) {
    const cut = ctx.createBiquadFilter();
    cut.type = "highpass";
    cut.frequency.value = o.highpass;
    node = node.connect(cut);
  }
  if (o.lowpass) {
    const near = ctx.createBiquadFilter();
    near.type = "lowpass";
    near.frequency.value = o.lowpass;
    node = node.connect(near);
  }

  const gain = ctx.createGain();
  const level = o.gain * e.boost;
  const length = (o.duration ?? buffer.duration) / (o.rate ?? 1);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(level, t + 0.03);
  gain.gain.setValueAtTime(level, t + Math.max(0.06, length - 0.35));
  gain.gain.linearRampToValueAtTime(0.0001, t + length);

  node.connect(gain).connect(o.bus ?? e.fx);
  src.start(t, o.offset ?? 0, o.duration);
  src.stop(t + length + 0.05);
}

function live(): Engine | null {
  if (!engine || engine.ctx.state === "closed") return null;
  return engine;
}

/* --------------------------------------------------------------------------
   Primitives
   -------------------------------------------------------------------------- */

type BurstOptions = {
  dur: number;
  gain: number;
  freq: number;
  /** Sweeping the filter is what turns a static hiss into a movement. */
  freqTo?: number;
  type?: BiquadFilterType;
  q?: number;
  attack?: number;
  kind?: NoiseKind;
  when?: number;
  rate?: number;
};

function burst(e: Engine, o: BurstOptions) {
  const { ctx } = e;
  const t = ctx.currentTime + (o.when ?? 0);
  const attack = o.attack ?? 0.004;
  const peak = o.gain * e.boost;

  const src = ctx.createBufferSource();
  src.buffer = o.kind === "white" ? e.white : e.pink;
  src.playbackRate.value = o.rate ?? 1;
  // Start from a random point so repeated bursts never sound like a sample.
  const offset = Math.random() * Math.max(0.001, src.buffer.duration - o.dur - 0.01);

  const filter = ctx.createBiquadFilter();
  filter.type = o.type ?? "bandpass";
  filter.frequency.setValueAtTime(o.freq, t);
  if (o.freqTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, o.freqTo), t + o.dur);
  filter.Q.value = o.q ?? 0.8;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);

  src.connect(filter).connect(gain).connect(e.fx);
  src.start(t, offset, o.dur + 0.05);
  src.stop(t + o.dur + 0.06);
}

type BodyOptions = {
  freq: number;
  freqTo?: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
  when?: number;
};

/** The pitched part of a knock — what tells your ear whether it was wood, a
 *  desk lid, or a stump. */
function body(e: Engine, o: BodyOptions) {
  const { ctx } = e;
  const t = ctx.currentTime + (o.when ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.freqTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqTo), t + o.dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(o.gain * e.boost, t + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(gain).connect(e.fx);
  osc.start(t);
  osc.stop(t + o.dur + 0.03);
}

/** Dips the room so a six is not fighting forty children for the same air.
 *  `depth` is how far down it goes: near zero for a shout, most of the way up
 *  for a voice that is only two desks away and should not part the room. */
function duck(e: Engine, ms: number, depth = 0.18) {
  const t = e.ctx.currentTime;
  e.amb.gain.cancelScheduledValues(t);
  e.amb.gain.setTargetAtTime(depth, t, 0.12);
  e.amb.gain.setTargetAtTime(1, t + ms / 1000, 0.6);
}

/* --------------------------------------------------------------------------
   The crowd
   -------------------------------------------------------------------------- */

/** Forty kids two desks away, not a stadium. Two bands of pink noise for the
 *  mass of it, a slow wobble so it breathes, and a handful of pitched grains
 *  scattered through — those grains are what your ear hears as individual
 *  people, and without them any amount of filtered noise is just weather. */
function crowd(e: Engine, o: { peak: number; dur: number; mood: "up" | "down"; when?: number }) {
  const { ctx } = e;
  const t = ctx.currentTime + (o.when ?? 0);
  const up = o.mood === "up";
  const peak = o.peak * e.boost;

  const src = ctx.createBufferSource();
  src.buffer = e.pink;
  src.loop = true;
  src.playbackRate.value = rand(0.85, 1.15);

  const swell = ctx.createGain();
  swell.gain.setValueAtTime(0.0001, t);
  swell.gain.exponentialRampToValueAtTime(peak, t + (up ? 0.11 : 0.3));
  swell.gain.setValueAtTime(peak, t + (up ? 0.11 : 0.3));
  swell.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);

  const vowel = ctx.createBiquadFilter();
  vowel.type = "bandpass";
  vowel.Q.value = 0.55;
  vowel.frequency.setValueAtTime(up ? 700 : 520, t);
  // Cheers open up, groans sag. Same noise, opposite emotion.
  vowel.frequency.exponentialRampToValueAtTime(up ? 1150 : 260, t + o.dur * 0.8);

  const airFilter = ctx.createBiquadFilter();
  airFilter.type = "highpass";
  airFilter.frequency.value = 1700;
  const airGain = ctx.createGain();
  airGain.gain.value = up ? 0.5 : 0.2;

  const distance = ctx.createBiquadFilter();
  distance.type = "lowpass";
  distance.frequency.value = 3200;

  src.connect(vowel).connect(swell);
  src.connect(airFilter).connect(airGain).connect(swell);
  swell.connect(distance).connect(e.fx);

  // Breath. A crowd is never at one level for more than a moment.
  const wobble = ctx.createOscillator();
  wobble.frequency.value = rand(2.2, 3.4);
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = peak * 0.28;
  wobble.connect(wobbleDepth).connect(swell.gain);
  wobble.start(t);
  wobble.stop(t + o.dur + 0.1);

  src.start(t, Math.random() * 2);
  src.stop(t + o.dur + 0.1);

  const shouts = up ? Math.round(rand(5, 9)) : Math.round(rand(2, 4));
  for (let i = 0; i < shouts; i += 1) {
    const at = (o.when ?? 0) + rand(0.02, o.dur * 0.62);
    const pitch = rand(190, 430);
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    const st = ctx.currentTime + at;
    osc.frequency.setValueAtTime(pitch, st);
    osc.frequency.exponentialRampToValueAtTime(pitch * (up ? rand(1.1, 1.35) : rand(0.6, 0.78)), st + 0.24);
    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.value = rand(600, 1500);
    formant.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(peak * rand(0.16, 0.34), st + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, st + rand(0.22, 0.4));
    osc.connect(formant).connect(g).connect(distance);
    osc.start(st);
    osc.stop(st + 0.45);
  }
}

/* --------------------------------------------------------------------------
   The room
   -------------------------------------------------------------------------- */

/** Free period with no teacher in it. A low bed for the room itself, four
 *  formant bands gated into syllables so it reads as talking, and the odd
 *  chair scrape from somewhere behind you. */
export function startRoom() {
  const e = live();
  if (!e || room) return;
  const { ctx } = e;
  const t = ctx.currentTime;

  const bus = ctx.createGain();
  bus.gain.setValueAtTime(0.0001, t);
  bus.gain.exponentialRampToValueAtTime(0.85 * e.boost, t + 1.4);
  bus.connect(e.amb);

  const sources: AudioScheduledSourceNode[] = [];
  const start = (node: AudioScheduledSourceNode) => { node.start(t + Math.random() * 0.4); sources.push(node); };
  let stopped = false;

  // The room tone — walls, ceiling fan, the corridor.
  const bed = ctx.createBufferSource();
  bed.buffer = e.pink;
  bed.loop = true;
  const bedFilter = ctx.createBiquadFilter();
  bedFilter.type = "lowpass";
  bedFilter.frequency.value = 780;
  const bedGain = ctx.createGain();
  bedGain.gain.value = 0.075;
  bed.connect(bedFilter).connect(bedGain).connect(bus);
  start(bed);

  // Ceiling fan.
  const fan = ctx.createOscillator();
  fan.type = "triangle";
  fan.frequency.value = 96;
  const fanGain = ctx.createGain();
  fanGain.gain.value = 0.014;
  fan.connect(fanGain).connect(bus);
  start(fan);

  // Four people talking at once, each gated into their own rhythm of syllables.
  // This is the stand-in. It is the one part of the mix that reads as texture
  // rather than as people, so a real hubbub recording retires it on arrival.
  const fake = ctx.createGain();
  fake.gain.value = 1;
  fake.connect(bus);
  for (const [index, formant] of [430, 720, 1180, 1950].entries()) {
    const voice = ctx.createBufferSource();
    voice.buffer = e.pink;
    voice.loop = true;
    voice.playbackRate.value = rand(0.8, 1.2);

    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = formant;
    band.Q.value = 3.4 + index * 0.6;

    const gate = ctx.createGain();
    gate.gain.value = 0;

    const syllables = ctx.createOscillator();
    syllables.frequency.value = 3.1 + index * 1.15 + rand(-0.4, 0.4);
    const shaper = ctx.createWaveShaper();
    shaper.curve = spikeCurve(5 + index);
    const depth = ctx.createGain();
    depth.gain.value = 0.085 - index * 0.012;

    syllables.connect(shaper).connect(depth).connect(gate.gain);
    voice.connect(band).connect(gate).connect(fake);
    start(syllables);
    start(voice);
  }

  let hubbubStarted = false;
  const adoptHubbub = (buffer: AudioBuffer) => {
    if (hubbubStarted || stopped) return;
    hubbubStarted = true;
    const now = ctx.currentTime;

    const loop = ctx.createBufferSource();
    loop.buffer = buffer;
    loop.loop = true;
    const near = ctx.createBiquadFilter();
    near.type = "lowpass";
    near.frequency.value = 2200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.42, now + 1.2);
    loop.connect(near).connect(gain).connect(bus);
    // A random entry point, so nobody ever hears where the loop joins.
    loop.start(now, Math.random() * buffer.duration);
    sources.push(loop);

    // Hand over rather than cut, in case this lands mid-sentence.
    fake.gain.setTargetAtTime(0.0001, now, 0.5);
  };

  // Somebody, somewhere, moving a chair. Every thirty seconds or so.
  const scrapes = window.setInterval(() => {
    const current = live();
    if (!current || document.visibilityState !== "visible") return;
    if (Math.random() > 0.45) return;
    burst(current, { dur: rand(0.18, 0.4), gain: 0.05, freq: 340, freqTo: rand(900, 1500), q: 2.2, attack: 0.05 });
  }, 9000);

  room = {
    adoptHubbub,
    stop() {
      if (stopped) return;
      stopped = true;
      window.clearInterval(scrapes);
      const now = ctx.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(0.0001, now, 0.15);
      window.setTimeout(() => {
        for (const node of sources) { try { node.stop(); } catch { /* already gone */ } }
        bus.disconnect();
      }, 700);
    },
  };

  // If the download beat the toggle, skip the stand-in entirely.
  if (samples.hubbub) adoptHubbub(samples.hubbub);
}

export function stopRoom() {
  room?.stop();
  room = null;
}

/* --------------------------------------------------------------------------
   The game
   -------------------------------------------------------------------------- */

/** Air, grain, and the slap at the end. Velocity comes from how hard the page
 *  was actually flicked, so a lazy tap and a proper swipe do not sound alike. */
export function playFlick(velocity = 0.55) {
  const e = live();
  if (!e) return;
  const v = clamp(velocity, 0.2, 2.4);
  const force = (v - 0.2) / 2.2;

  // The air the page pushes.
  burst(e, { dur: 0.17 + force * 0.05, gain: 0.11 + force * 0.09, type: "lowpass", freq: 420, freqTo: 1500 + force * 900, attack: 0.03, q: 0.7 });
  // The grain of the paper, as a scatter of tiny ticks rather than one hiss.
  const grains = 3 + Math.round(force * 4);
  for (let i = 0; i < grains; i += 1) {
    burst(e, {
      kind: "white",
      when: rand(0, 0.075),
      dur: rand(0.012, 0.03),
      gain: rand(0.05, 0.12) * (0.7 + force),
      freq: rand(2600, 5200),
      q: rand(5, 11),
    });
  }
  // The page landing on the one under it.
  body(e, { freq: 104, freqTo: 62, dur: 0.075, gain: 0.09 + force * 0.07, when: 0.115 });
}

/** Willow on a cork ball, at whatever weight the shot deserves. */
function bat(e: Engine, weight: number, when = 0) {
  body(e, { freq: 205 - weight * 40, freqTo: 88, dur: 0.055 + weight * 0.03, gain: 0.2 + weight * 0.16, when });
  burst(e, { kind: "white", when, dur: 0.02 + weight * 0.012, gain: 0.13 + weight * 0.14, freq: 2400 + weight * 1400, q: 4 });
  burst(e, { when, dur: 0.09, gain: 0.05 + weight * 0.05, type: "lowpass", freq: 700, attack: 0.002 });
}

export function playRuns(runs: number) {
  const e = live();
  if (!e) return;
  if (runs >= 4) return;
  bat(e, runs >= 3 ? 0.4 : 0.18);
  if (runs === 3) crowd(e, { peak: 0.06, dur: 0.9, mood: "up", when: 0.08 });
}

/** A recorded crowd if there is one, forty synthesised strangers if not. */
function reaction(e: Engine, o: { peak: number; dur: number; mood: "up" | "down"; when?: number }) {
  const buffer = o.mood === "up" ? samples.cheer : samples.groan;
  if (!buffer) { crowd(e, o); return; }
  playBuffer(e, buffer, {
    gain: o.peak * 2.4,
    when: o.when,
    rate: rand(0.96, 1.05),
    lowpass: 2800,
    // Real crowd recordings are long; take a slice that matches the moment.
    offset: Math.random() * Math.max(0, buffer.duration - o.dur - 0.1),
    duration: Math.min(o.dur, buffer.duration),
  });
}

export function playFour() {
  const e = live();
  if (!e) return;
  duck(e, 1400);
  bat(e, 0.8);
  // The ball skidding away over the floor.
  burst(e, { when: 0.05, dur: 0.5, gain: 0.05, type: "bandpass", freq: 1400, freqTo: 500, q: 1.2, attack: 0.08 });
  reaction(e, { peak: 0.17, dur: 1.9, mood: "up", when: 0.07 });
}

export function playSix() {
  const e = live();
  if (!e) return;
  duck(e, 2800);
  bat(e, 1);
  // Up and over, and then out of the window.
  burst(e, { when: 0.04, dur: 0.62, gain: 0.07, type: "bandpass", freq: 900, freqTo: 2600, q: 1.4, attack: 0.16 });
  reaction(e, { peak: 0.24, dur: 3.4, mood: "up", when: 0.06 });
  reaction(e, { peak: 0.13, dur: 2.4, mood: "up", when: 1.5 });
}

/** Three bits of wood going in three directions, then the sound of everyone
 *  who was not batting enjoying themselves. */
export function playWicket() {
  const e = live();
  if (!e) return;
  duck(e, 2000);
  bat(e, 0.25);
  const knocks = [
    { at: 0.02, freq: 250, gain: 0.24 },
    { at: 0.062, freq: 178, gain: 0.19 },
    { at: 0.125, freq: 320, gain: 0.13 },
    { at: 0.19, freq: 210, gain: 0.08 },
  ];
  for (const knock of knocks) {
    body(e, { freq: knock.freq, freqTo: knock.freq * 0.55, dur: 0.09, gain: knock.gain, when: knock.at });
    burst(e, { kind: "white", when: knock.at, dur: 0.018, gain: knock.gain * 0.5, freq: rand(2200, 3800), q: 6 });
  }
  reaction(e, { peak: 0.16, dur: 2.3, mood: "down", when: 0.16 });
}

/** Somebody else's ball, heard from their desk rather than yours. Same events,
 *  played small and dull and without the crowd, so you can tell your opponent
 *  just got out without it competing with your own innings. */
export function playDistantBall(result: BallResult) {
  const e = live();
  if (!e) return;
  if (result === "wicket") {
    for (const [index, freq] of [230, 168, 300].entries()) {
      body(e, { freq, freqTo: freq * 0.6, dur: 0.07, gain: 0.055 - index * 0.012, when: index * 0.05 });
    }
    return;
  }
  const weight = result === 6 ? 0.6 : result === 4 ? 0.45 : 0.2;
  body(e, { freq: 200 - weight * 30, freqTo: 95, dur: 0.05, gain: 0.05 + weight * 0.05 });
  burst(e, { kind: "white", dur: 0.014, gain: 0.03 + weight * 0.03, freq: 1500, q: 4 });
}

/** The end of the period. Inharmonic partials because a struck metal plate is
 *  not a note — that clang is the whole reason anyone remembers school. */
export function playBell(strikes = 4) {
  const e = live();
  if (!e) return;
  duck(e, strikes * 340 + 1400);
  if (samples.bell) {
    playBuffer(e, samples.bell, { gain: 0.5, lowpass: 9000, rate: rand(0.99, 1.02) });
    return;
  }
  const { ctx } = e;
  const partials = [1, 2.02, 2.98, 4.16, 5.41, 6.83];
  const amps = [1, 0.62, 0.44, 0.3, 0.19, 0.12];
  const decays = [1.9, 1.5, 1.15, 0.85, 0.62, 0.45];

  for (let strike = 0; strike < strikes; strike += 1) {
    const when = strike * 0.34;
    const t = ctx.currentTime + when;
    const level = 0.19 * (1 - strike * 0.09) * e.boost;
    burst(e, { kind: "white", when, dur: 0.03, gain: 0.09, type: "highpass", freq: 3200 });
    for (const [index, ratio] of partials.entries()) {
      const osc = ctx.createOscillator();
      osc.frequency.value = 655 * ratio * rand(0.998, 1.002);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(level * amps[index], t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + decays[index]);
      osc.connect(gain).connect(e.fx);
      osc.start(t);
      osc.stop(t + decays[index] + 0.05);
    }
  }
}

export function playVerdict(won: boolean) {
  const e = live();
  if (!e) return;
  playBell(won ? 5 : 3);
  reaction(e, { peak: won ? 0.26 : 0.12, dur: won ? 4.2 : 2.4, mood: won ? "up" : "down", when: 0.5 });
}

/** A line arriving with the chit.
 *
 *  If somebody recorded it, that take plays — picked at random from however
 *  many exist, resampled a few percent either way so the same words are never
 *  quite the same voice, and filtered down to what reaches you from two desks
 *  away through a raised textbook. If nobody recorded it, you get the shape of
 *  someone talking instead of the words. What you never get is a speech
 *  synthesiser reading Hindi phonetically, which is where this started. */
export function playLine(line: ClassroomLine) {
  const e = live();
  if (!e) return;
  const takes = samples.voice.get(line.id);
  if (takes?.length) {
    const buffer = takes[Math.floor(Math.random() * takes.length)];
    playBuffer(e, buffer, {
      gain: 0.34,
      rate: rand(0.95, 1.05),
      // Distance is mostly the top end going. Rolling off at 1.6k rather than
      // 2.6k moves the speaker from beside you to a couple of desks over.
      highpass: 210,
      lowpass: 1600,
    });
    // Barely duck: someone muttering across the aisle does not quieten a room.
    duck(e, buffer.duration * 1000 + 400, 0.62);
    return;
  }
  const syllables = clamp(Math.round(line.text.length / 3.2), 3, 12);
  for (let i = 0; i < syllables; i += 1) {
    burst(e, {
      when: i * rand(0.085, 0.13),
      dur: rand(0.05, 0.1),
      gain: rand(0.035, 0.07),
      freq: rand(900, 2600),
      q: rand(2.5, 5),
      attack: 0.02,
    });
  }
}

/** Fingernail on a desk lid. Every button gets one. */
export function playTick(pitch = 1) {
  const e = live();
  if (!e) return;
  burst(e, { kind: "white", dur: 0.022, gain: 0.07, freq: 1900 * pitch, q: 6 });
  body(e, { freq: 320 * pitch, freqTo: 190, dur: 0.04, gain: 0.05 });
}

/** Closing a hardback. The setup screen's "you picked one". */
export function playBookThud() {
  const e = live();
  if (!e) return;
  body(e, { freq: 130, freqTo: 58, dur: 0.16, gain: 0.24 });
  burst(e, { dur: 0.13, gain: 0.1, type: "lowpass", freq: 900, freqTo: 300, attack: 0.006 });
  burst(e, { kind: "white", when: 0.012, dur: 0.03, gain: 0.06, freq: 2600, q: 3 });
}

export function setMuted(muted: boolean) {
  const e = live();
  if (!e) return;
  e.master.gain.setTargetAtTime(muted ? 0.0001 : (e.boost > 1 ? 0.95 : 0.62), e.ctx.currentTime, 0.08);
}
