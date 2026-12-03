/**
 * Loudness as people hear it, and keeping peaks in bounds. The meter follows ITU-R BS.1770
 * (the LUFS that YouTube and broadcasters measure by); the limiter turns a loud moment
 * down a few milliseconds before it arrives and lets go after it, so nothing ever clips.
 * Both are written here because the ffmpeg the studio ships with has neither.
 */
import type { Pcm } from "../media/wav.js";

/** What a finished video measures: the level YouTube plays everything at. */
export const TARGET_LUFS = -14;
/**
 * What every narration clip is brought to on the voice track. Well under the target, so a
 * clip with sharp peaks fits in 16 bits; the mix brings the voice up from here.
 */
export const VOICE_TRACK_LUFS = -23;
/** No sample of a finished mix goes over this: 1.5 dB under full scale, which leaves room for what encoding adds. */
export const CEILING = 10 ** (-1.5 / 20);
/** A clip is never turned up by more than this, so a clip of near silence is not turned into noise. */
const MOST_GAIN_DB = 30;

export const toDb = (ratio: number) => 20 * Math.log10(ratio);
export const fromDb = (db: number) => 10 ** (db / 20);

/** One second-order filter, kept per channel. */
class Biquad {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  constructor(private readonly b: [number, number, number], private readonly a: [number, number]) {}
  step(x: number): number {
    const y = this.b[0] * x + this.b[1] * this.x1 + this.b[2] * this.x2 - this.a[0] * this.y1 - this.a[1] * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/** The two filters of BS.1770's "K" weighting, for any sample rate: a shelf that lifts the highs as the head does, then a high-pass. */
function kWeighting(sampleRate: number): [Biquad, Biquad] {
  const shelfK = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  const shelfQ = 0.7071752369554196;
  const a0 = 1 + shelfK / shelfQ + shelfK * shelfK;
  const shelf = new Biquad(
    [(vh + (vb * shelfK) / shelfQ + shelfK * shelfK) / a0, (2 * (shelfK * shelfK - vh)) / a0, (vh - (vb * shelfK) / shelfQ + shelfK * shelfK) / a0],
    [(2 * (shelfK * shelfK - 1)) / a0, (1 - shelfK / shelfQ + shelfK * shelfK) / a0],
  );
  const passK = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
  const passQ = 0.5003270373238773;
  const p0 = 1 + passK / passQ + passK * passK;
  const pass = new Biquad([1, -2, 1], [(2 * (passK * passK - 1)) / p0, (1 - passK / passQ + passK * passK) / p0]);
  return [shelf, pass];
}

/**
 * Measures the loudness of audio handed to it a piece at a time, in LUFS. Samples are
 * floats with full scale at 1, the channels interleaved.
 */
export class LoudnessMeter {
  private readonly filters: [Biquad, Biquad][];
  private readonly hop: number;
  /** The energy of each tenth of a second so far, all channels added up. */
  private readonly hops: number[] = [];
  private sum = 0;
  private filled = 0;

  constructor(sampleRate: number, private readonly channels = 1) {
    this.filters = Array.from({ length: channels }, () => kWeighting(sampleRate));
    this.hop = Math.round(sampleRate / 10);
  }

  push(samples: Float32Array) {
    const { channels, filters } = this;
    for (let i = 0; i + channels <= samples.length; i += channels) {
      for (let c = 0; c < channels; c++) {
        const [shelf, pass] = filters[c]!;
        const y = pass.step(shelf.step(samples[i + c]!));
        this.sum += y * y;
      }
      if (++this.filled === this.hop) {
        this.hops.push(this.sum / this.hop);
        this.sum = 0;
        this.filled = 0;
      }
    }
  }

  /**
   * The loudness of everything pushed so far. Silence and near silence are left out, as the
   * standard says, so pauses do not make speech read quieter than it is. -Infinity when
   * nothing in it can be heard.
   */
  integrated(): number {
    // Blocks of 400 ms, a new one every 100 ms.
    const blocks: number[] = [];
    for (let i = 0; i + 4 <= this.hops.length; i++) blocks.push((this.hops[i]! + this.hops[i + 1]! + this.hops[i + 2]! + this.hops[i + 3]!) / 4);
    // Audio shorter than one block is measured as one piece.
    if (!blocks.length && (this.hops.length || this.filled)) blocks.push((this.hops.reduce((a, b) => a + b, 0) * this.hop + this.sum) / (this.hops.length * this.hop + this.filled));
    const lufs = (energy: number) => -0.691 + 10 * Math.log10(energy);
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    const heard = blocks.filter((e) => lufs(e) > -70);
    if (!heard.length) return -Infinity;
    const floor = lufs(mean(heard)) - 10;
    return lufs(mean(heard.filter((e) => lufs(e) > floor)));
  }
}

/** How loud a one-channel clip is once it plays from both speakers, in LUFS. */
export function clipLoudness(pcm: Pcm): number {
  const meter = new LoudnessMeter(pcm.sampleRate, 1);
  const floats = new Float32Array(pcm.samples.length);
  for (let i = 0; i < floats.length; i++) floats[i] = pcm.samples[i]! / 32768;
  meter.push(floats);
  // The same sound from two speakers is twice the energy of one.
  return meter.integrated() + 10 * Math.log10(2);
}

/**
 * What to multiply a narration clip by so it sits at the voice track's level, whichever
 * voice engine made it and however loud that engine speaks. 1 for a clip with nothing to
 * hear in it. A clip whose peaks would not fit is turned up only as far as they allow.
 */
export function levelGain(pcm: Pcm, targetLufs = VOICE_TRACK_LUFS): number {
  const loudness = clipLoudness(pcm);
  if (!Number.isFinite(loudness)) return 1;
  let peak = 0;
  for (const s of pcm.samples) peak = Math.max(peak, Math.abs(s));
  return Math.min(fromDb(Math.min(MOST_GAIN_DB, targetLufs - loudness)), peak ? (32767 * 0.98) / peak : 1);
}

/**
 * Keeps every sample at or under a ceiling without clipping. It looks a few milliseconds
 * ahead: when a peak is coming, the level eases down before it and back up after, the same
 * for every channel so the sound does not shift sideways. Audio under the ceiling passes
 * through untouched, only later by the look-ahead, which flush() makes up for at the end.
 */
export class Limiter {
  private readonly look: number;
  private readonly release: number;
  /** Frames waiting for the gain that will be applied to them. */
  private readonly delay: Float32Array;
  /** The gains the frames in view ask for that could still be the lowest, lowest first, and the frame each came from. */
  private readonly lowGain: Float64Array;
  private readonly lowFrame: Float64Array;
  private lowHead = 0;
  private lowCount = 0;
  /** The held gain of the last `look` frames, for their average. */
  private readonly held: Float64Array;
  private heldSum: number;
  private at = 0;
  private seen = 0;
  private hold = 1;
  /** How far the level was pulled down at the most, as a ratio. 1 when it never was. */
  deepest = 1;

  constructor(sampleRate: number, private readonly channels: number, private readonly ceiling = CEILING, lookSec = 0.005, releaseSec = 0.08) {
    this.look = Math.max(1, Math.round(lookSec * sampleRate));
    this.release = 1 - Math.exp(-1 / (releaseSec * sampleRate));
    this.delay = new Float32Array(this.look * channels);
    this.lowGain = new Float64Array(this.look);
    this.lowFrame = new Float64Array(this.look);
    this.held = new Float64Array(this.look).fill(1);
    this.heldSum = this.look;
  }

  /** Limit the next piece. What comes back is the audio from just under `look` frames earlier, so the first call returns less than it was given. */
  process(samples: Float32Array): Float32Array {
    const { channels, look, ceiling, lowGain, lowFrame } = this;
    const frames = Math.floor(samples.length / channels);
    const out = new Float32Array(Math.max(0, Math.min(frames, this.seen + frames - (look - 1))) * channels);
    let o = 0;
    for (let f = 0; f < frames; f++) {
      let peak = 0;
      for (let c = 0; c < channels; c++) peak = Math.max(peak, Math.abs(samples[f * channels + c]!));
      const asked = peak > ceiling ? ceiling / peak : 1;
      const slot = this.at;
      // The frame that leaves the delay now is the oldest of the `look` frames in view.
      const oldest = (slot + 1) % look;
      for (let c = 0; c < channels; c++) this.delay[slot * channels + c] = samples[f * channels + c]!;
      // The lowest gain any frame in view asks for. A frame that asks for more than a later one can never be the lowest again, so it is dropped.
      while (this.lowCount && lowGain[(this.lowHead + this.lowCount - 1) % look]! >= asked) this.lowCount--;
      const end = (this.lowHead + this.lowCount) % look;
      lowGain[end] = asked;
      lowFrame[end] = this.seen;
      this.lowCount++;
      if (lowFrame[this.lowHead]! <= this.seen - look) {
        this.lowHead = (this.lowHead + 1) % look;
        this.lowCount--;
      }
      // Down at once, back up slowly. Never above what the frames in view ask for.
      this.hold = Math.min(lowGain[this.lowHead]!, this.hold + (1 - this.hold) * this.release);
      this.heldSum += this.hold - this.held[slot]!;
      this.held[slot] = this.hold;
      this.at = oldest;
      this.seen++;
      if (this.seen >= look) {
        // The average of gains that are each low enough for this frame is low enough too, and has no steps in it.
        const gain = Math.min(1, this.heldSum / look);
        if (gain < this.deepest) this.deepest = gain;
        for (let c = 0; c < channels; c++) out[o++] = this.delay[oldest * channels + c]! * gain;
      }
    }
    return out;
  }

  /** The frames still held back, once there is no more audio. */
  flush(): Float32Array {
    return this.process(new Float32Array((this.look - 1) * this.channels));
  }
}
