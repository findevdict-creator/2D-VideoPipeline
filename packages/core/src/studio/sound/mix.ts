import fs from "node:fs";
import path from "node:path";
import { loadPronunciations } from "../../voice/text.js";
import { ffmpeg, ffmpegStream } from "../media/ffmpeg.js";
import { layVoiceTrack, readWav, resample, wavHeader, wavLayout } from "../media/wav.js";
import type { Studio } from "../studio.js";
import { findAsset, type Asset } from "../store/assets.js";
import { projectPaths, type Project } from "../store/projects.js";
import { getClip } from "../store/clips.js";
import { getVersion, type SceneVersion } from "../store/scenes.js";
import { cueFrames, getVoiceTrack, type VoiceTrack } from "../voice.js";
import { MAX_SYNC_SEC } from "../model/scene.js";
import { builtInSound } from "./builtin.js";
import { ensureSounds, keptSound, soundKey, type SoundWant } from "./described.js";
import { Limiter, LoudnessMeter, TARGET_LUFS, VOICE_TRACK_LUFS, fromDb, levelGain, toDb } from "./loudness.js";

/** Everything is mixed at this rate. */
export const MIX_RATE = 48000;

/**
 * Any audio file of the project as a 16-bit WAV at the mixing rate, converted once and
 * kept in the work folder. "mono" folds it to one channel; "own" keeps one or two
 * channels as they are, and folds anything wider down to two.
 */
async function asWav(studio: Studio, project: Project, asset: Asset, channels: "mono" | "own"): Promise<string> {
  const p = projectPaths(studio, project);
  const file = path.join(p.work, "sound", `${asset.sha256.slice(0, 16)}-${channels}.wav`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const part = `${file}.part.wav`;
    const convert = (ac: string[]) => ffmpeg(["-i", p.abs(asset.path), "-vn", ...ac, "-ar", String(MIX_RATE), "-c:a", "pcm_s16le", part]);
    await convert(channels === "mono" ? ["-ac", "1"] : []);
    if (channels === "own" && wavLayout(part).channels > 2) await convert(["-ac", "2"]);
    fs.renameSync(part, file);
  }
  return file;
}

// ---------- Sound effects ----------

export interface SfxEvent {
  /** When the sound's moment is: the time the picture changes. In seconds from the start of whatever is being mixed. */
  atSec: number;
  /** Where the sound itself starts, which is earlier for a sound that swells up to its moment. */
  startSec: number;
  samples: Float32Array;
  gain: number;
  /** What it is, for logs and the scene page. */
  label: string;
  /** A longer sound, which is turned down while the narrator speaks. The short built-in sounds are not: they land on a word. */
  duck?: boolean;
}

/** A sound longer than this is background to the voice, not a mark on a word. */
const DUCK_FROM_SEC = 1;

/**
 * The described sounds of a scene version as they are asked for: the words, the length,
 * and for a sound that follows the picture, the clip to watch. Its place in the list is its
 * place in the spec's "sfx".
 */
export function describedSounds(studio: Studio, project: Project, version: SceneVersion, track: Pick<VoiceTrack, "durationSec">): (SoundWant | undefined)[] {
  return version.spec.sfx.map((sfx) => {
    if (!sfx.describe) return undefined;
    if (!sfx.sync) return { describe: sfx.describe, ...(sfx.durationSec ? { durationSec: sfx.durationSec } : {}) };
    const clip = getClip(studio, version.id, "final") ?? getClip(studio, version.id, "preview");
    const file = clip ? projectPaths(studio, project).abs(clip.path) : undefined;
    return {
      describe: sfx.describe,
      durationSec: Math.min(MAX_SYNC_SEC, Math.max(1, track.durationSec)),
      // The picture is this version's, whichever size it was rendered at.
      ...(file && fs.existsSync(file) ? { picture: { file, key: `${version.id}:${version.sourceHash ?? ""}` } } : {}),
    };
  });
}

/**
 * The sound effects of one scene version, timed from the scene's start. A sound tied to a
 * cue is placed on the frame the cue's phrase starts on, which is the frame the picture
 * reacts on.
 */
export async function sceneSfx(studio: Studio, project: Project, version: SceneVersion, track: VoiceTrack): Promise<SfxEvent[]> {
  const spec = version.spec;
  if (!spec.sfx.length) return [];
  const cues = cueFrames(spec.cues, track, project.fps, await loadPronunciations(studio.config));
  const master = project.settings.sfx.volume;
  const events: SfxEvent[] = [];
  const described = describedSounds(studio, project, version, track);
  for (const [i, sfx] of spec.sfx.entries()) {
    const frame = sfx.at.cue !== undefined ? (cues.find((c) => c.id === sfx.at.cue)?.startFrame ?? 0) : Math.round((sfx.at.sec ?? 0) * project.fps);
    let atSec = frame / project.fps;
    if (atSec >= track.durationSec) continue;
    let samples: Float32Array;
    let leadSec = 0;
    let label: string;
    if (sfx.sound) {
      const sound = builtInSound(sfx.sound, MIX_RATE);
      samples = sound.samples;
      leadSec = sound.leadSec;
      label = sfx.sound;
    } else if (sfx.describe) {
      // Made or found before the mix (see buildSoundtrack). One that could not be had is left out.
      const kept = keptSound(studio, soundKey(described[i]!));
      if (!kept) continue;
      const pcm = readWav(kept.file);
      samples = Float32Array.from(pcm.sampleRate === MIX_RATE ? pcm.samples : resample(pcm, MIX_RATE).samples, (v) => v / 32768);
      // A sound made to the picture runs with the scene from its first frame.
      if (kept.synced) atSec = 0;
      label = sfx.describe;
    } else {
      const asset = sfx.assetId ? findAsset(studio, project.id, sfx.assetId) : undefined;
      if (!asset) continue; // The scene's check reports a missing file; the mix goes on without it.
      const pcm = readWav(await asWav(studio, project, asset, "mono"));
      samples = Float32Array.from(pcm.samples, (v) => v / 32768);
      label = asset.label;
    }
    events.push({ atSec, startSec: Math.max(0, atSec - leadSec), samples, gain: sfx.volume * master, label, ...(samples.length > DUCK_FROM_SEC * MIX_RATE ? { duck: true } : {}) });
  }
  return events;
}

/**
 * Write sound effects into one mono track of `totalSec`, a second at a time, so the track
 * of a long video never has to fit in memory. Sounds that overlap add up; a sound that
 * rings on past the end is cut there. With `under`, the longer sounds (see SfxEvent.duck)
 * follow that envelope: down while somebody speaks, back up in the pauses.
 */
export function laySfx(events: SfxEvent[], totalSec: number, outFile: string, under?: Breakpoint[]): void {
  const total = Math.round(totalSec * MIX_RATE);
  const placed = events.map((e) => ({ ...e, start: Math.round(e.startSec * MIX_RATE) })).sort((a, b) => a.start - b.start);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const out = fs.openSync(outFile, "w");
  try {
    fs.writeSync(out, wavHeader(MIX_RATE, total));
    const block = new Float32Array(MIX_RATE);
    const level = new Float32Array(MIX_RATE);
    const bytes = Buffer.alloc(block.length * 2);
    let point = 1; // the envelope corner the current sample lies before
    for (let from = 0; from < total; from += block.length) {
      const length = Math.min(block.length, total - from);
      block.fill(0);
      const inBlock = placed.filter((e) => e.start < from + length && e.start + e.samples.length > from);
      if (under && under.length > 1 && inBlock.some((e) => e.duck)) {
        for (let i = 0; i < length; i++) {
          const sec = (from + i) / MIX_RATE;
          while (point < under.length - 1 && under[point]!.sec < sec) point++;
          const a = under[point - 1]!;
          const b = under[point]!;
          level[i] = b.sec <= a.sec || sec >= b.sec ? b.gain : sec <= a.sec ? a.gain : a.gain + ((b.gain - a.gain) * (sec - a.sec)) / (b.sec - a.sec);
        }
      } else {
        level.fill(1);
      }
      for (const e of inBlock) {
        const first = Math.max(from, e.start);
        const last = Math.min(from + length, e.start + e.samples.length);
        if (e.duck) for (let i = first; i < last; i++) block[i - from]! += e.samples[i - e.start]! * e.gain * level[i - from]!;
        else for (let i = first; i < last; i++) block[i - from]! += e.samples[i - e.start]! * e.gain;
      }
      for (let i = 0; i < length; i++) bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, block[i]!)) * 32767), i * 2);
      fs.writeSync(out, bytes, 0, length * 2);
    }
  } finally {
    fs.closeSync(out);
  }
}

// ---------- Music ----------

export interface DuckOptions {
  /** How loud the music is under the voice, and where nobody speaks. */
  under: number;
  full: number;
  /** Seconds the music takes to go down, ending as the voice starts. */
  attackSec?: number;
  /** Seconds the music stays down after the voice stops, so it does not jump up at every breath. */
  holdSec?: number;
  /** Seconds it takes to come back up. */
  releaseSec?: number;
}

export interface Breakpoint {
  sec: number;
  gain: number;
}

/**
 * How loud the music is over time: down under each stretch of speech, back up in the
 * pauses that are long enough to be worth it. Returned as corner points; between two
 * points the level moves in a straight line. A pause too short for the music to come up
 * and go down again is left alone, which is what stops the music from pumping between
 * sentences.
 */
export function duckingEnvelope(speech: [number, number][], totalSec: number, opts: DuckOptions): Breakpoint[] {
  const attack = opts.attackSec ?? 0.3;
  const hold = opts.holdSec ?? 0.4;
  const release = opts.releaseSec ?? 0.8;
  const spans = speech
    .filter(([a, b]) => b > a)
    .map(([a, b]) => [Math.max(0, a - attack), b + hold] as [number, number])
    .sort((x, y) => x[0] - y[0]);
  // Stretches the music stays down for. Two join when the music could not get back up between them.
  const down: [number, number][] = [];
  for (const span of spans) {
    const last = down.at(-1);
    if (last && span[0] <= last[1] + release) last[1] = Math.max(last[1], span[1]);
    else down.push([...span]);
  }
  const points: Breakpoint[] = [{ sec: 0, gain: down[0]?.[0] === 0 ? opts.under : opts.full }];
  for (const [start, end] of down) {
    // `start` already includes the attack: the level begins to fall there and is down by the first word.
    if (start > 0) points.push({ sec: start, gain: opts.full }, { sec: start + attack, gain: opts.under });
    if (end < totalSec) points.push({ sec: end, gain: opts.under }, { sec: Math.min(totalSec, end + release), gain: end + release <= totalSec ? opts.full : opts.under + ((opts.full - opts.under) * (totalSec - end)) / release });
  }
  points.push({ sec: Math.max(totalSec, points.at(-1)!.sec), gain: points.at(-1)!.gain });
  return points;
}

/** The level at a moment, from an envelope's corner points. */
export function levelAt(points: Breakpoint[], sec: number): number {
  if (sec <= points[0]!.sec) return points[0]!.gain;
  for (let i = 1; i < points.length; i++) {
    const b = points[i]!;
    if (sec > b.sec) continue;
    const a = points[i - 1]!;
    return b.sec === a.sec ? b.gain : a.gain + ((b.gain - a.gain) * (sec - a.sec)) / (b.sec - a.sec);
  }
  return points.at(-1)!.gain;
}

/** Seconds the music fades in over at the start of the video, and out over at its end. */
const FADE_IN_SEC = 0.6;
const FADE_OUT_SEC = 1.8;
/** Seconds of fade on each side of the point where the music starts over. */
const LOOP_FADE_SEC = 0.04;

/**
 * Write the music track: `source` (a 16-bit WAV at the mixing rate) repeated to fill
 * `totalSec`, shaped by the envelope, faded in at the start and out at the end. Worked
 * through a second at a time.
 */
export function layMusic(source: string, totalSec: number, envelope: Breakpoint[], outFile: string): void {
  const { channels, dataOffset, frames, sampleRate } = wavLayout(source);
  if (sampleRate !== MIX_RATE) throw new Error(`The music was expected at ${MIX_RATE} Hz, found ${sampleRate}`);
  const total = Math.round(totalSec * MIX_RATE);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const out = fs.openSync(outFile, "w");
  const src = fs.openSync(source, "r");
  try {
    fs.writeSync(out, wavHeader(MIX_RATE, total, channels));
    if (frames <= 0) return void fs.ftruncateSync(out, 44 + total * 2 * channels);
    const size = 2 * channels;
    const block = Buffer.alloc(MIX_RATE * size);
    const loopFade = Math.min(Math.floor(frames / 4), Math.round(LOOP_FADE_SEC * MIX_RATE));
    let at = 0; // position in the source
    let point = 1; // the envelope corner the current sample lies before
    for (let from = 0; from < total; ) {
      // Read up to a second, without crossing the end of the source.
      const length = Math.min(MIX_RATE, total - from, frames - at);
      fs.readSync(src, block, 0, length * size, dataOffset + at * size);
      for (let i = 0; i < length; i++) {
        const n = from + i;
        const sec = n / MIX_RATE;
        while (point < envelope.length - 1 && envelope[point]!.sec < sec) point++;
        const a = envelope[point - 1]!;
        const b = envelope[point]!;
        let gain = b.sec <= a.sec || sec >= b.sec ? b.gain : sec <= a.sec ? a.gain : a.gain + ((b.gain - a.gain) * (sec - a.sec)) / (b.sec - a.sec);
        gain *= Math.min(1, sec / FADE_IN_SEC, (totalSec - sec) / FADE_OUT_SEC);
        const inSource = at + i;
        if (loopFade > 0 && total > frames) gain *= Math.min(1, (inSource + 1) / loopFade, (frames - inSource) / loopFade);
        for (let c = 0; c < channels; c++) {
          const o = (i * channels + c) * 2;
          block.writeInt16LE(Math.round(Math.max(-32768, Math.min(32767, block.readInt16LE(o) * Math.max(0, gain)))), o);
        }
      }
      fs.writeSync(out, block, 0, length * size);
      from += length;
      at = (at + length) % frames;
    }
  } finally {
    fs.closeSync(src);
    fs.closeSync(out);
  }
}

/** The stretches of a narration in which words are spoken, with breaths between words closed up. */
export function speechSpans(track: Pick<VoiceTrack, "words" | "speechStartSec" | "speechEndSec">, joinWithinSec = 0.35): [number, number][] {
  const words = track.words.length ? track.words.map((w) => [w.startSec, w.endSec] as [number, number]) : [[track.speechStartSec, track.speechEndSec] as [number, number]];
  const spans: [number, number][] = [];
  for (const [start, end] of words) {
    const last = spans.at(-1);
    if (last && start - last[1] <= joinWithinSec) last[1] = Math.max(last[1], end);
    else spans.push([start, end]);
  }
  return spans;
}

// ---------- The whole soundtrack ----------

export interface Soundtrack {
  /** The narration, laid on the frame grid, every clip at the voice track's own level (see loudness.ts). */
  voice: string;
  /** The music, already shaped and as long as the video. Absent without music. */
  music?: string;
  /** The sound effects. Absent when there are none, or they are switched off. */
  sfx?: string;
  /** All of it together at its final level, in stereo: what goes into the video. */
  mix: string;
  /** How loud the mix is, in LUFS. Absent when there is no voice to be heard in it, and then nothing was adjusted. */
  loudness?: number;
  /** When each sound effect is heard, in seconds from the start. */
  effects: { atSec: number; label: string }[];
  /** When somebody speaks. */
  speech: [number, number][];
  durationSec: number;
}

/**
 * Make the audio tracks of a video from the scene versions in it: the narration, the
 * sound effects their specs name, and the project's music dipped under the voice, and
 * the mix of them at its final level. Everything is written into `workDir`; mixArgs()
 * gives the ffmpeg arguments that put the mix into a video.
 *
 * The voice is evened out on the way: every narration clip is brought to one loudness,
 * whichever engine spoke it, the video's voice volume is applied, and the whole mix is
 * set to the level YouTube plays at with its peaks held under full scale.
 */
export async function buildSoundtrack(
  studio: Studio,
  project: Project,
  parts: { versionId: string; startFrame: number; frames: number }[],
  workDir: string,
  log: (message: string) => void = () => {},
  /**
   * Narration to use in place of each version's own, by version id: the file, and when words
   * are spoken in it. A version without an entry is silent. Sound effects keep the times
   * the version's own narration gives them, because the picture was drawn to those.
   */
  narration?: Map<string, { file: string; spans: [number, number][] }>,
): Promise<Soundtrack> {
  const p = projectPaths(studio, project);
  const fps = project.fps;
  const totalFrames = parts.reduce((n, part) => Math.max(n, part.startFrame + part.frames), 0);
  const durationSec = totalFrames / fps;
  const voiceItems: { file: string; startFrame: number; frames: number }[] = [];
  const events: SfxEvent[] = [];
  const speech: [number, number][] = [];
  const effectsOn = project.settings.sfx.enabled;
  if (effectsOn) {
    // Sounds the scenes describe in words are made or found first, all in one go, so a model is loaded once.
    const wants: SoundWant[] = [];
    for (const part of parts) {
      const version = getVersion(studio, part.versionId);
      const track = version.voiceTrackId ? getVoiceTrack(studio, version.voiceTrackId) : undefined;
      if (track) wants.push(...describedSounds(studio, project, version, track).filter((w): w is SoundWant => Boolean(w)));
    }
    if (wants.length) await ensureSounds(studio, project, wants, log);
  }
  for (const part of parts) {
    const version = getVersion(studio, part.versionId);
    const track = version.voiceTrackId ? getVoiceTrack(studio, version.voiceTrackId) : undefined;
    if (!track) continue;
    const startSec = part.startFrame / fps;
    const endSec = (part.startFrame + part.frames) / fps;
    const spoken = narration ? narration.get(part.versionId) : { file: p.abs(track.audioPath), spans: speechSpans(track) };
    if (spoken) {
      voiceItems.push({ file: spoken.file, startFrame: part.startFrame, frames: part.frames });
      for (const [a, b] of spoken.spans) if (startSec + a < endSec) speech.push([startSec + a, Math.min(endSec, startSec + b)]);
    }
    if (effectsOn) for (const e of await sceneSfx(studio, project, version, track)) events.push({ ...e, atSec: startSec + e.atSec, startSec: startSec + e.startSec });
  }
  fs.mkdirSync(workDir, { recursive: true });
  const sound: Soundtrack = { voice: path.join(workDir, "voice.wav"), mix: path.join(workDir, "mix.wav"), effects: events.map((e) => ({ atSec: e.atSec, label: e.label })), speech, durationSec };
  const laid = layVoiceTrack(voiceItems, fps, sound.voice, (clip) => levelGain(clip));
  // A clip with nothing to hear in it is left as it is, and so is a video made only of those.
  const heard = laid.gains.some((g) => g !== 1);
  if (events.length) {
    sound.sfx = path.join(workDir, "sfx.wav");
    const fx = project.settings.sfx;
    const ducked = fx.duck && fx.underVoice < 1 && events.some((e) => e.duck);
    // Quicker than the music's dip: an effect is short, and should be back as soon as the sentence ends.
    laySfx(events, durationSec, sound.sfx, ducked ? duckingEnvelope(speech, durationSec, { under: fx.underVoice, full: 1, attackSec: 0.15, holdSec: 0.2, releaseSec: 0.45 }) : undefined);
    log(`Placed ${events.length} sound effect(s)${ducked ? ", the longer ones turned down under the narration" : ""}`);
  }
  const m = project.settings.music;
  const music = m.assetId ? findAsset(studio, project.id, m.assetId) : undefined;
  if (music) {
    const envelope = m.duck ? duckingEnvelope(speech, durationSec, { under: m.volume, full: Math.max(m.volume, m.gapVolume) }) : [{ sec: 0, gain: m.volume }, { sec: durationSec, gain: m.volume }];
    sound.music = path.join(workDir, "music.wav");
    layMusic(await asWav(studio, project, music, "own"), durationSec, envelope, sound.music);
    log(m.duck ? `Laid "${music.label}" under the narration, dipping for ${envelope.length > 2 ? "each stretch of speech" : "all of it"}` : `Laid "${music.label}" at a steady level`);
  }
  const volume = project.settings.voice.volume;
  const voiceDb = (heard ? TARGET_LUFS - VOICE_TRACK_LUFS : 0) + toDb(volume);
  if (heard) {
    // What the music and effects add is taken off again, so it is the whole video that lands on the target. Never by much: the voice is what sets the level.
    const want = TARGET_LUFS + toDb(volume);
    const within = (db: number) => Math.max(-MOST_TRIM_DB, Math.min(MOST_TRIM_DB, db));
    let trim = within(want - (await mixDown(sound, voiceDb, 0)).loudness);
    let done = await mixDown(sound, voiceDb, trim, sound.mix);
    // Holding the peaks down takes a little loudness away. When it is enough to hear, that much is put back, once.
    if (want - done.loudness > 0.5 && trim < MOST_TRIM_DB) {
      trim = within(trim + want - done.loudness);
      done = await mixDown(sound, voiceDb, trim, sound.mix);
    }
    sound.loudness = done.loudness;
    log(`Set the sound to ${done.loudness.toFixed(1)} LUFS${volume !== 1 ? `, with the voice at ${Math.round(volume * 100)}%` : ""}${done.limitedDb > 0.1 ? `. The loudest moments were turned down by up to ${done.limitedDb.toFixed(1)} dB so nothing clips` : ""}`);
  } else {
    await mixDown(sound, voiceDb, 0, sound.mix);
  }
  return sound;
}

/** The mix as a whole is moved by no more than this to land on the target. */
const MOST_TRIM_DB = 6;
/** How far down the mix is turned on its way out of ffmpeg: more than tracks added together can ever go over full scale by. */
const HEADROOM_DB = 24;

/** Where the samples start in the beginning of a WAV stream, or undefined when not enough of it has arrived to tell. */
function wavDataStart(head: Buffer): number | undefined {
  for (let at = 12; at + 8 <= head.length; ) {
    if (head.toString("ascii", at, at + 4) === "data") return at + 8;
    const size = head.readUInt32LE(at + 4);
    at += 8 + size + (size % 2);
  }
  return undefined;
}

/**
 * Mix the tracks of a soundtrack in stereo, with the voice turned up by `voiceDb` and all
 * of it by `trimDb`, and measure the result. With `outFile` the mix is also written there
 * as a 16-bit WAV, its peaks held under full scale. Worked through a piece at a time, so
 * the length of the video does not matter.
 */
async function mixDown(sound: Soundtrack, voiceDb: number, trimDb: number, outFile?: string): Promise<{ loudness: number; limitedDb: number }> {
  const files = [sound.voice, sound.music, sound.sfx].filter((f): f is string => Boolean(f));
  // A one-channel track goes to both sides at its own level. (Left to itself, ffmpeg would turn it down by 3 dB on the way.)
  const stereo = files.map((file, i) => `[${i}:a]aresample=${MIX_RATE},${wavLayout(file).channels === 1 ? "pan=stereo|c0=c0|c1=c0" : "aformat=channel_layouts=stereo"}${i === 0 ? `,volume=${voiceDb.toFixed(3)}dB` : ""}[a${i}]`);
  const filter = files.length === 1 ? stereo[0]!.replace("[a0]", "[mix]") : `${stereo.join(";")};${files.map((_, i) => `[a${i}]`).join("")}amix=inputs=${files.length}:duration=first:normalize=0[mix]`;
  // The ffmpeg the studio ships with writes whole numbers only, which cannot go over full scale. So the mix
  // leaves it turned well down, in 24 bits, and is turned back up here, where a loud moment can be dealt with.
  const gain = fromDb(trimDb + HEADROOM_DB);
  const meter = new LoudnessMeter(MIX_RATE, 2);
  const limiter = new Limiter(MIX_RATE, 2);
  const out = outFile ? fs.openSync(outFile, "w") : undefined;
  let frames = 0;
  const write = (samples: Float32Array) => {
    meter.push(samples);
    if (out === undefined) return;
    const block = Buffer.alloc(samples.length * 2);
    for (let i = 0; i < samples.length; i++) block.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32767), i * 2);
    fs.writeSync(out, block, 0, block.length, 44 + frames * 4);
    frames += samples.length / 2;
  };
  // ffmpeg hands over bytes wherever it likes: first a WAV header, then frames of two 24-bit samples. Bytes short of a whole frame wait for the next piece.
  let rest: Buffer = Buffer.alloc(0);
  let inHeader = true;
  try {
    await ffmpegStream([...files.flatMap((f) => ["-i", f]), "-filter_complex", `${filter};[mix]volume=${-HEADROOM_DB}dB[quiet]`, "-map", "[quiet]", "-ar", String(MIX_RATE), "-ac", "2", "-c:a", "pcm_s24le", "-f", "wav", "pipe:1"], (chunk) => {
      let data = rest.length ? Buffer.concat([rest, chunk]) : chunk;
      if (inHeader) {
        const start = wavDataStart(data);
        if (start === undefined) return void (rest = data);
        data = data.subarray(start);
        inHeader = false;
      }
      const whole = data.length - (data.length % 6);
      rest = data.subarray(whole);
      const samples = new Float32Array(whole / 3);
      for (let i = 0; i < samples.length; i++) samples[i] = (data.readIntLE(i * 3, 3) / 8388608) * gain;
      write(limiter.process(samples));
    });
    write(limiter.flush());
    if (out !== undefined) fs.writeSync(out, wavHeader(MIX_RATE, frames, 2), 0, 44, 0);
  } finally {
    if (out !== undefined) fs.closeSync(out);
  }
  return { loudness: meter.integrated(), limitedDb: -toDb(limiter.deepest) };
}

/**
 * The ffmpeg arguments that put a soundtrack into a video: its finished mix as an input,
 * and where to map the sound from. `firstInput` is the number that input will have on the
 * command line. The mix is one stereo file, so there is never a filter to add.
 */
export function mixArgs(sound: Soundtrack, firstInput: number): { inputs: string[]; filter: string | null; map: string } {
  return { inputs: ["-i", sound.mix], filter: null, map: `${firstInput}:a` };
}
