/**
 * Synthesized match sounds (Web Audio, no assets). Client-only.
 *
 * Browsers only let audio start after a user gesture, so call `unlockSound()` from a click or key
 * handler; sounds played later (e.g. after the server answers) then work.
 */

export type MatchSound = "goal" | "conceded";

const STORAGE_KEY = "dg-sound";
const MASTER_GAIN = 0.35;

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  return context;
}

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Private mode without storage: the toggle just won't persist.
  }
}

export function unlockSound(): void {
  const ctx = audio();
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

export function playSound(sound: MatchSound): void {
  if (!isSoundEnabled()) return;
  const ctx = audio();
  if (!ctx || ctx.state !== "running") return;

  const out = ctx.createGain();
  out.gain.value = MASTER_GAIN;
  out.connect(ctx.destination);

  if (sound === "goal") {
    crowd(ctx, out, { peak: 0.9, attack: 0.25, hold: 1.4, release: 1.6, from: 900, to: 1400 });
    horn(ctx, out, ctx.currentTime + 0.05);
  } else {
    crowd(ctx, out, { peak: 0.55, attack: 0.15, hold: 0.4, release: 1.3, from: 1100, to: 260 });
    groan(ctx, out, ctx.currentTime + 0.05);
  }
}

function noiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Brownish noise sounds more like a distant crowd than harsh white noise.
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.5;
  }
  return buffer;
}

interface CrowdShape {
  readonly peak: number;
  readonly attack: number;
  readonly hold: number;
  readonly release: number;
  /** Band-pass centre at the start and end, Hz: rising reads as a roar, falling as a groan. */
  readonly from: number;
  readonly to: number;
}

function crowd(ctx: AudioContext, out: AudioNode, shape: CrowdShape): void {
  const now = ctx.currentTime;
  const total = shape.attack + shape.hold + shape.release;

  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, total + 0.1);

  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.7;
  band.frequency.setValueAtTime(shape.from, now);
  band.frequency.exponentialRampToValueAtTime(shape.to, now + total);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.exponentialRampToValueAtTime(shape.peak, now + shape.attack);
  env.gain.setValueAtTime(shape.peak, now + shape.attack + shape.hold);
  env.gain.exponentialRampToValueAtTime(0.0001, now + total);

  source.connect(band).connect(env).connect(out);
  source.start(now);
  source.stop(now + total + 0.1);
}

/** Two short stadium-horn blasts and a long one. */
function horn(ctx: AudioContext, out: AudioNode, start: number): void {
  const blasts: readonly (readonly [number, number])[] = [
    [0, 0.18],
    [0.25, 0.18],
    [0.5, 0.7],
  ];
  for (const [offset, length] of blasts) {
    for (const freq of [349.2, 440, 523.3]) {
      tone(ctx, out, { type: "sawtooth", freq, endFreq: freq, start: start + offset, length, gain: 0.07 });
    }
  }
}

/** A sagging "ohhh": two falling low tones. */
function groan(ctx: AudioContext, out: AudioNode, start: number): void {
  tone(ctx, out, { type: "triangle", freq: 330, endFreq: 196, start, length: 0.55, gain: 0.22 });
  tone(ctx, out, { type: "triangle", freq: 262, endFreq: 131, start: start + 0.5, length: 0.9, gain: 0.22 });
}

interface ToneSpec {
  readonly type: OscillatorType;
  readonly freq: number;
  readonly endFreq: number;
  readonly start: number;
  readonly length: number;
  readonly gain: number;
}

function tone(ctx: AudioContext, out: AudioNode, spec: ToneSpec): void {
  const osc = ctx.createOscillator();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq, spec.start);
  osc.frequency.exponentialRampToValueAtTime(spec.endFreq, spec.start + spec.length);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, spec.start);
  env.gain.exponentialRampToValueAtTime(spec.gain, spec.start + 0.03);
  env.gain.setValueAtTime(spec.gain, spec.start + spec.length - 0.08);
  env.gain.exponentialRampToValueAtTime(0.0001, spec.start + spec.length);

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = 2200;

  osc.connect(lowpass).connect(env).connect(out);
  osc.start(spec.start);
  osc.stop(spec.start + spec.length + 0.05);
}
