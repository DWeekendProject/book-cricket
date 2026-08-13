import type { BallResult } from "../game/scoring";

export function playPageRustle(context: AudioContext) {
  const duration = 0.14;
  const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    const envelope = Math.sin((Math.PI * index) / samples.length);
    samples[index] = (Math.random() * 2 - 1) * envelope;
  }

  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  filter.type = "bandpass";
  filter.frequency.value = 1750;
  filter.Q.value = 0.65;
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.035, context.currentTime + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(context.destination);
  source.start();
}

export function giveBallHaptic(result: BallResult) {
  if (!("vibrate" in navigator) || document.visibilityState !== "visible") return;
  if (result === "wicket") navigator.vibrate([12, 18, 18]);
  else if (result === 6 || result === 4) navigator.vibrate([8, 9, 8]);
  else navigator.vibrate(6);
}
