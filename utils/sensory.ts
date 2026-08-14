import type { BallResult } from "../game/scoring";

export const CLASSROOM_MURMURS = [
  "Arre, mera pen dena.",
  "Kal ka homework kiya kya?",
  "Last period games hai na?",
  "Shhh... koi corridor mein hai.",
] as const;

export type ClassroomDin = { stop: () => void };

function noiseBuffer(context: AudioContext, seconds: number) {
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let last = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const white = Math.random() * 2 - 1;
    last = last * .94 + white * .06;
    samples[index] = last;
  }
  return buffer;
}

export function startClassroomDin(context: AudioContext): ClassroomDin {
  const master = context.createGain();
  master.gain.setValueAtTime(.0001, context.currentTime);
  master.gain.exponentialRampToValueAtTime(.052, context.currentTime + .8);
  master.connect(context.destination);

  const sources: AudioBufferSourceNode[] = [];
  const oscillators: OscillatorNode[] = [];
  for (const [index, frequency] of [310, 580, 920].entries()) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const lfo = context.createOscillator();
    const lfoDepth = context.createGain();
    source.buffer = noiseBuffer(context, 2.4 + index * .35);
    source.loop = true;
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = .75 + index * .2;
    gain.gain.value = .22 - index * .035;
    lfo.frequency.value = .16 + index * .11;
    lfoDepth.gain.value = .08;
    lfo.connect(lfoDepth).connect(gain.gain);
    source.connect(filter).connect(gain).connect(master);
    source.start(context.currentTime, index * .31);
    lfo.start();
    sources.push(source);
    oscillators.push(lfo);
  }

  let stopped = false;
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(.0001, context.currentTime, .08);
      window.setTimeout(() => {
        sources.forEach((source) => { try { source.stop(); } catch { /* already stopped */ } });
        oscillators.forEach((oscillator) => { try { oscillator.stop(); } catch { /* already stopped */ } });
        master.disconnect();
      }, 450);
    },
  };
}

export function speakClassroomLine(text: string) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance !== "function") return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "hi-IN";
  utterance.rate = text.startsWith("Oye") ? 1.25 : 1.08;
  utterance.pitch = text.startsWith("Oye") ? 1.12 : .96;
  utterance.volume = text.startsWith("Oye") ? .42 : .22;
  window.speechSynthesis.speak(utterance);
}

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
