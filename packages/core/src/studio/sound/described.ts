/**
 * Sound effects a scene describes in words instead of naming: "jet airliner passing overhead".
 *
 * Each is made once and kept in the workspace's sounds folder, outside any one project,
 * so the same words give the same sound in every scene, every video and every Short at no
 * further cost. Where a sound comes from, in order:
 *
 * 1. The sounds folder, when the sound was made before.
 * 2. A model on this machine's graphics card: Stable Audio Open or MMAudio, whichever
 *    pipeline.config.json names and `npm run setup:sfx` installed. The model runs as its
 *    own process with the card to itself (see renderers/gpuGate.ts) and is gone again when
 *    the sounds are written, so Blender and the voices get their memory back.
 * 3. Freesound's library, searched for public-domain (CC0) sounds, when there is a key.
 *
 * None of it is needed. With no model and no key a described sound is left out of the
 * mix, with a line in the log saying so, and the video is made all the same.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PYTHON_DIR, REPO_ROOT } from "../../paths.js";
import { savedKey, storeKey, tidyKey } from "../images.js";
import { ffmpeg } from "../media/ffmpeg.js";
import { readWav, writeWav } from "../media/wav.js";
import { DESCRIBED_SEC, MAX_DESCRIBED_SEC } from "../model/scene.js";
import { GpuBusy, withGpu } from "../renderers/gpuGate.js";
import { importAsset, listAssets, updateAsset, type Asset } from "../store/assets.js";
import type { Project } from "../store/projects.js";
import type { Studio } from "../studio.js";

type SoundsConfig = Studio["config"]["studio"]["sounds"];
export type SoundEngine = SoundsConfig["engine"];
export type SoundSource = "stable-audio" | "mmaudio" | "freesound" | "mock";

/** Every kept sound is a mono 16-bit WAV at this rate, which is the rate the video is mixed at. */
const RATE = 48000;
const SCRIPT = path.join(PYTHON_DIR, "sfx", "sfx_generate.py");
const SETUP = "npm run setup:sfx";

export const ENGINE_NAMES: Record<SoundEngine, string> = { "stable-audio": "Stable Audio Open", mmaudio: "MMAudio", off: "No model", mock: "The stand-in sound engine" };
/** What each source lets the person do with its sounds, in a sentence. */
export const SOURCE_LICENCES: Record<SoundSource, string> = {
  "stable-audio": "Stability AI Community License: free to use, also in videos that earn money, while your yearly revenue is under one million US dollars.",
  mmaudio: "MMAudio's model weights are CC-BY-NC 4.0: its sounds are for videos that do not earn money.",
  freesound: "Creative Commons 0: public domain, free for any use, no credit needed.",
  mock: "A plain tone from the stand-in engine. Not a real sound.",
};

/** A sound as a scene asks for it. */
export interface SoundWant {
  describe: string;
  /** Seconds. Left out, DESCRIBED_SEC. */
  durationSec?: number;
  /** Make it while watching this picture, when the model can. */
  picture?: { file: string; key: string };
}

/** What is kept with a sound in the sounds folder, and under `meta.sound` of its asset in a project. */
export interface SoundInfo {
  key: string;
  describe: string;
  durationSec: number;
  source: SoundSource;
  /** The model's name, or the Freesound sound's. */
  madeBy: string;
  licence: string;
  /** For a sound from Freesound: its page, and who recorded it. */
  url?: string;
  author?: string;
  /** It was made while watching a scene's picture. */
  synced?: boolean;
  /** How many times the person asked for another one. */
  round: number;
  at: string;
}

export const soundInfo = (asset: Pick<Asset, "meta">): SoundInfo | undefined => asset.meta.sound as SoundInfo | undefined;

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const wantSec = (want: Pick<SoundWant, "durationSec">) => Math.min(MAX_DESCRIBED_SEC, Math.max(1, Math.round((want.durationSec ?? DESCRIBED_SEC) * 2) / 2));

/** What names a sound in the folder: its words, its length, and the picture it was made to. Capitals and punctuation do not count. */
export function soundKey(want: SoundWant): string {
  return createHash("sha1").update(JSON.stringify([words(want.describe), wantSec(want), want.picture?.key ?? ""])).digest("hex").slice(0, 20);
}

const soundsDir = (studio: Studio) => path.join(studio.workspaceDir, "sounds");
const filesOf = (studio: Studio, key: string) => ({ wav: path.join(soundsDir(studio), `${key}.wav`), info: path.join(soundsDir(studio), `${key}.json`) });

function readInfo(studio: Studio, key: string): Partial<SoundInfo> | undefined {
  try {
    return JSON.parse(fs.readFileSync(filesOf(studio, key).info, "utf8")) as Partial<SoundInfo>;
  } catch {
    return undefined;
  }
}

/**
 * The kept sound for a key, when there is one that may be used now. A sound a model made is
 * used only while that model is the one chosen: switching models, for its licence or its
 * quality, makes the sounds again. A sound from Freesound is public domain and always stays.
 */
export function keptSound(studio: Studio, key: string): (SoundInfo & { file: string }) | undefined {
  const info = readInfo(studio, key);
  const { wav } = filesOf(studio, key);
  if (!info?.source || !fs.existsSync(wav)) return undefined;
  if (info.source !== "freesound" && info.source !== studio.config.studio.sounds.engine) return undefined;
  return { ...(info as SoundInfo), file: wav };
}

/** Throw a kept sound away, so the next mix makes or finds another one for the same words. */
export function forgetSound(studio: Studio, key: string): void {
  if (!/^[0-9a-f]{20}$/.test(key)) throw new Error("That is not the key of a kept sound.");
  const info = readInfo(studio, key);
  if (!info) throw new Error("That sound is not kept here, so there is nothing to make again.");
  const f = filesOf(studio, key);
  fs.rmSync(f.wav, { force: true });
  // What stays is how often it was asked for again, which is what makes the next one different.
  fs.writeFileSync(f.info, JSON.stringify({ key, describe: info.describe, round: (info.round ?? 0) + 1 }, null, 2));
  failed.delete(key);
  // The copies in projects go too, where no scene names them by id: they are found again by their words.
  for (const row of studio.db.all<{ id: string }>("SELECT id FROM assets WHERE kind = 'audio_sfx' AND meta_json LIKE ?", [`%"key":"${key}"%`])) {
    try {
      deleteCopy(studio, row.id);
    } catch {
      // A scene uses the copy as a file of its own. It keeps it.
    }
  }
  studio.emit("asset.changed", {});
}

function deleteCopy(studio: Studio, assetId: string) {
  const row = studio.db.get<{ project_id: string; path: string }>("SELECT project_id, path FROM assets WHERE id = ?", [assetId]);
  if (!row) return;
  if (studio.db.get("SELECT 1 FROM scenes s JOIN scene_versions v ON v.id = s.current_version_id WHERE v.spec_json LIKE ? LIMIT 1", [`%"${assetId}"%`])) throw new Error("in use");
  const slug = studio.db.get<{ slug: string }>("SELECT slug FROM projects WHERE id = ?", [row.project_id])?.slug;
  studio.db.run("DELETE FROM assets WHERE id = ?", [assetId]);
  if (slug) fs.rmSync(path.join(studio.projectDir(slug), ...row.path.split("/")), { force: true });
}

// ---------- What is installed ----------

/** The Python that setup:sfx installed, or the one the config names. Undefined when neither exists. */
export function resolveSoundPython(config: Studio["config"]): string | undefined {
  if (config.studio.sounds.python) return config.studio.sounds.python;
  const windows = process.platform === "win32";
  for (const root of [config.rootDir, REPO_ROOT]) {
    const venv = windows ? path.join(root, ".venv-sfx", "Scripts", "python.exe") : path.join(root, ".venv-sfx", "bin", "python");
    if (fs.existsSync(venv)) return venv;
  }
  return undefined;
}

/** Where setup:sfx cloned MMAudio, which is also where MMAudio keeps its model files. */
function mmaudioDir(config: Studio["config"]): string {
  const given = config.studio.sounds.mmaudio.dir;
  if (given) return path.resolve(config.rootDir, given);
  return [config.rootDir, REPO_ROOT].map((root) => path.join(root, ".mmaudio")).find((dir) => fs.existsSync(dir)) ?? path.join(REPO_ROOT, ".mmaudio");
}

/** The models setup:sfx installed and saw work, as it wrote them down next to its Python. */
function installedEngines(config: Studio["config"]): string[] {
  const python = resolveSoundPython(config);
  if (!python) return [];
  // A Python the person named themselves is taken at its word for the model they chose.
  if (config.studio.sounds.python) return [config.studio.sounds.engine];
  try {
    const marker = JSON.parse(fs.readFileSync(path.join(path.dirname(path.dirname(python)), "studio-sfx.json"), "utf8")) as { engines?: string[] };
    return Array.isArray(marker.engines) ? marker.engines : [];
  } catch {
    return [];
  }
}

/** The Freesound API key, and where it came from: the environment, then the key pasted in the studio, then pipeline.config.json. */
export function freesoundKey(studio: Studio): { key: string; from: "environment" | "studio" | "config" | null } {
  const env = tidyKey(process.env.FREESOUND_API_KEY ?? "");
  if (env) return { key: env, from: "environment" };
  const saved = savedKey(studio, "freesound");
  if (saved) return { key: saved, from: "studio" };
  const config = tidyKey(studio.config.studio.sounds.freesound.apiKey);
  return config ? { key: config, from: "config" } : { key: "", from: null };
}

/** Keep the Freesound key in the workspace, or forget it with an empty one. */
export function saveFreesoundKey(studio: Studio, key: string): void {
  storeKey(studio, "freesound", key, "your API credentials page on Freesound");
}

export interface SoundStatus {
  /** The model the config names. */
  engine: SoundEngine;
  engineName: string;
  /** That model is installed here, so described sounds are made on this machine. */
  modelReady: boolean;
  /** It can also make a sound while watching a scene's picture. */
  canWatch: boolean;
  /** What may be done with the model's sounds. Empty without a model. */
  licence: string;
  /** Freesound can be searched: it is switched on and there is a key. */
  freesoundReady: boolean;
  freesoundKeyFrom: "environment" | "studio" | "config" | null;
  /** A described sound can be had from somewhere. */
  ready: boolean;
  /** What to run to install the chosen model. */
  setup: string;
}

export function soundStatus(studio: Studio): SoundStatus {
  const cfg = studio.config.studio.sounds;
  const modelReady = cfg.engine === "mock" || (cfg.engine !== "off" && installedEngines(studio.config).includes(cfg.engine));
  const { from } = freesoundKey(studio);
  const freesoundReady = cfg.engine !== "mock" && cfg.freesound.enabled && from !== null;
  return {
    engine: cfg.engine,
    engineName: ENGINE_NAMES[cfg.engine],
    modelReady,
    canWatch: modelReady && cfg.engine === "mmaudio",
    licence: cfg.engine === "off" ? "" : SOURCE_LICENCES[cfg.engine],
    freesoundReady,
    freesoundKeyFrom: from,
    ready: modelReady || freesoundReady,
    setup: cfg.engine === "mmaudio" ? `${SETUP} -- --engine mmaudio` : SETUP,
  };
}

// ---------- Tidying a sound ----------

/**
 * Any audio file as the sound that is kept: mono at the mixing rate, the silence around it
 * cut off, no longer than asked, brought to one level, and faded at both ends so it never
 * starts or stops on a step. A sound made to a picture keeps its start, because its timing
 * is the point of it.
 */
async function tidy(source: string, target: string, maxSec: number, keepStart: boolean): Promise<number> {
  const tmp = `${target}.part.wav`;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  await ffmpeg(["-i", source, "-vn", "-ac", "1", "-ar", String(RATE), "-c:a", "pcm_s16le", tmp]);
  try {
    const all = readWav(tmp).samples;
    const quiet = 32768 * 0.003; // about -50 dB
    let first = 0;
    let last = all.length - 1;
    if (!keepStart) while (first < last && Math.abs(all[first]!) < quiet) first++;
    while (last > first && Math.abs(all[last]!) < quiet) last--;
    // A little room before the first sound, so its attack is not cut into.
    first = Math.max(0, first - Math.round(0.005 * RATE));
    const length = Math.min(last - first + 1 + Math.round(0.05 * RATE), all.length - first, Math.round(maxSec * RATE));
    if (length < RATE * 0.05) throw new Error("it is silent");
    const samples = all.slice(first, first + length);
    let peak = 0;
    let squares = 0;
    for (const s of samples) {
      peak = Math.max(peak, Math.abs(s));
      squares += s * s;
    }
    const rms = Math.sqrt(squares / samples.length);
    // A steady sound is set by how loud it is on average, a short sharp one by its peak.
    const gain = Math.min((0.1 * 32768) / Math.max(rms, 1), (0.8 * 32768) / Math.max(peak, 1));
    const fadeIn = Math.min(samples.length, Math.round(0.008 * RATE));
    const fadeOut = Math.min(samples.length, Math.round(Math.min(0.25, (samples.length / RATE) * 0.15) * RATE));
    for (let i = 0; i < samples.length; i++) {
      const fade = Math.min(1, (i + 1) / fadeIn, (samples.length - i) / fadeOut);
      samples[i] = Math.max(-32768, Math.min(32767, Math.round(samples[i]! * gain * fade)));
    }
    writeWav(target, { sampleRate: RATE, samples });
    return samples.length / RATE;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// ---------- The models ----------

interface ModelItem {
  id: string;
  prompt: string;
  durationSec: number;
  video?: string;
  seed: number;
  outFile: string;
}

/** Run python/sfx/sfx_generate.py on a batch. Returns what each item came to: nothing when it worked, the reason when it did not. */
function runModel(studio: Studio, python: string, items: ModelItem[], log: (m: string) => void): Promise<Map<string, string | undefined>> {
  const cfg = studio.config.studio.sounds;
  const job = { engine: cfg.engine, fullPrecision: cfg.fullPrecision, negativePrompt: cfg.negativePrompt, stableAudio: cfg.stableAudio, mmaudio: { ...cfg.mmaudio, dir: mmaudioDir(studio.config) }, items };
  return new Promise((resolve, reject) => {
    const child = spawn(python, [SCRIPT], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUNBUFFERED: "1" } });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, cfg.timeoutMin * 60_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d: Buffer) => {
      stderr = (stderr + d).slice(-8000);
      for (const line of d.toString().split(/\r?\n/)) if (/^(Loading|Making|Downloading) /.test(line)) log(`  ${line}`);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Could not start Python ("${python}"): ${err.message}. Run: ${SETUP}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const lines = stderr.trim().split(/\r?\n/);
      if (timedOut) return reject(new Error(`${ENGINE_NAMES[cfg.engine]} took longer than ${cfg.timeoutMin} minutes and was stopped.`));
      // Codes 2 and 3 are the script saying what is not installed, or not allowed yet, in its last line.
      if (code === 2 || code === 3) return reject(new Error(lines.at(-1) || `${ENGINE_NAMES[cfg.engine]} is not installed. Run: ${SETUP}`));
      if (code !== 0) return reject(new Error(`${ENGINE_NAMES[cfg.engine]} failed (exit code ${code}):\n${lines.slice(-6).join("\n")}`));
      try {
        const out = JSON.parse(stdout.trim().split(/\r?\n/).at(-1) ?? "") as { items: { id: string; error?: string }[] };
        resolve(new Map(out.items.map((i) => [i.id, i.error])));
      } catch {
        reject(new Error(`${ENGINE_NAMES[cfg.engine]} returned output that is not JSON:\n${stdout.slice(0, 300)}`));
      }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(job));
  });
}

/** The stand-in engine's sound: a tone that depends on the words, so two sounds can be told apart. */
function mockTone(file: string, key: string, seconds: number) {
  const hz = 220 + (parseInt(key.slice(0, 4), 16) % 660);
  const samples = new Int16Array(Math.round(seconds * RATE));
  for (let i = 0; i < samples.length; i++) samples[i] = Math.round(Math.sin((2 * Math.PI * hz * i) / RATE) * 12000);
  writeWav(file, { sampleRate: RATE, samples });
}

// ---------- Freesound ----------

interface FreesoundHit {
  id?: number;
  name?: string;
  username?: string;
  license?: string;
  duration?: number;
  url?: string;
  previews?: Record<string, string>;
}

async function askFreesound(cfg: SoundsConfig["freesound"], key: string, url: string): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { authorization: `Token ${key}` }, signal: AbortSignal.timeout(cfg.timeoutSec * 1000) });
  } catch (err) {
    const e = err as Error;
    throw new Error(e.name === "TimeoutError" ? `Freesound did not answer within ${cfg.timeoutSec} seconds.` : `Freesound could not be reached: ${e.message}`);
  }
  const text = await res.text();
  if (res.status === 404) return { status: 404, body: null };
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 ? " Check the API key: it is the 'Client secret/Api key' of your Freesound API credentials." : res.status === 429 ? " Freesound allows 60 requests a minute and 2,000 a day; try again later." : "";
    throw new Error(`Freesound refused (${res.status}): ${text.slice(0, 160).trim()}${hint}`);
  }
  try {
    return { status: res.status, body: JSON.parse(text) };
  } catch {
    throw new Error("Freesound answered with something that is not a list of sounds.");
  }
}

/** Sounds are fetched from Freesound's own servers only, or from the endpoint the config names. */
function soundAddress(cfg: SoundsConfig["freesound"], raw: string): URL {
  const url = new URL(raw);
  const own = new URL(cfg.endpoint);
  const atFreesound = url.protocol === "https:" && (url.hostname === "freesound.org" || url.hostname.endsWith(".freesound.org"));
  if (!atFreesound && url.origin !== own.origin) throw new Error(`the sound's file is at ${url.hostname}, which is not Freesound, so it was not fetched`);
  return url;
}

/**
 * Find a public-domain sound on Freesound for some words and fetch its preview, which is
 * what an API key alone may download. `round` picks the next best one each time the person
 * asks for another. Undefined when Freesound has nothing that fits.
 */
async function fromFreesound(studio: Studio, want: SoundWant, round: number, dir: string): Promise<{ file: string; hit: FreesoundHit } | undefined> {
  const cfg = studio.config.studio.sounds.freesound;
  const { key } = freesoundKey(studio);
  const base = cfg.endpoint.replace(/\/+$/, "");
  const params = new URLSearchParams({
    query: words(want.describe).slice(0, 120),
    filter: `license:"Creative Commons 0" duration:[0.2 TO 30]`,
    fields: "id,name,username,license,duration,url,previews",
    sort: "score",
    page_size: "15",
  });
  let found = await askFreesound(cfg, key, `${base}/search/?${params}`);
  // Freesound's search lived at /search/text/ before; an older server still answers there.
  if (found.status === 404) found = await askFreesound(cfg, key, `${base}/search/text/?${params}`);
  const hits = ((found.body as { results?: FreesoundHit[] } | null)?.results ?? []).filter((h) => /publicdomain\/zero|creative commons 0/i.test(h.license ?? "") && (h.previews?.["preview-hq-mp3"] || h.previews?.["preview-lq-mp3"]));
  if (!hits.length) return undefined;
  const hit = hits[round % hits.length]!;
  const address = soundAddress(cfg, hit.previews!["preview-hq-mp3"] ?? hit.previews!["preview-lq-mp3"]!);
  const res = await fetch(address, { signal: AbortSignal.timeout(cfg.timeoutSec * 2000) });
  if (!res.ok) throw new Error(`the sound's file could not be fetched from Freesound (${res.status})`);
  const data = Buffer.from(await res.arrayBuffer());
  if (data.length > 20 * 1024 * 1024) throw new Error("the sound's file is larger than 20 MB");
  const file = path.join(dir, `freesound-${hit.id}.mp3`);
  fs.writeFileSync(file, data);
  return { file, hit };
}

// ---------- Getting the sounds a mix needs ----------

/** Sounds that could not be had, and when that was found out, so every preview does not start a model that just failed. */
const failed = new Map<string, number>();
const RETRY_MS = 10 * 60 * 1000;
/** For tests: try again at once. */
export const forgetSoundFailures = () => failed.clear();

let queue: Promise<unknown> = Promise.resolve();

/**
 * Have every described sound a mix needs: from the sounds folder, or made, or found. Returns
 * the ones there are, by key; one that could not be had is missing from it and is left out
 * of the mix. Each also becomes a sound file of the project, so the person can see and hear
 * it under Assets. Never throws: a sound is not worth a video.
 */
export function ensureSounds(studio: Studio, project: Pick<Project, "id" | "slug">, wants: SoundWant[], log: (m: string) => void = () => {}): Promise<Map<string, SoundInfo & { file: string }>> {
  // One at a time in this process: two mixes that want the same sound make it once.
  const run = queue.then(() => ensureNow(studio, project, wants, log));
  queue = run.catch(() => undefined);
  return run;
}

async function ensureNow(studio: Studio, project: Pick<Project, "id" | "slug">, wants: SoundWant[], log: (m: string) => void): Promise<Map<string, SoundInfo & { file: string }>> {
  const have = new Map<string, SoundInfo & { file: string }>();
  const missing = new Map<string, SoundWant>();
  for (const want of wants) {
    const key = soundKey(want);
    const kept = keptSound(studio, key);
    if (kept) have.set(key, kept);
    else if (Date.now() - (failed.get(key) ?? -Infinity) > RETRY_MS) missing.set(key, want);
  }
  if (missing.size) {
    const cfg = studio.config.studio.sounds;
    const status = soundStatus(studio);
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "studio-sound-"));
    const why = new Map<string, string>();
    const keep = async (key: string, want: SoundWant, raw: string, info: Pick<SoundInfo, "source" | "madeBy" | "url" | "author">) => {
      const f = filesOf(studio, key);
      const round = readInfo(studio, key)?.round ?? 0;
      const synced = Boolean(want.picture) && info.source === "mmaudio";
      const durationSec = await tidy(raw, f.wav, wantSec(want), synced);
      const kept: SoundInfo = { key, describe: want.describe, durationSec: Math.round(durationSec * 100) / 100, ...info, licence: SOURCE_LICENCES[info.source], ...(synced ? { synced } : {}), round, at: new Date().toISOString() };
      fs.writeFileSync(f.info, JSON.stringify(kept, null, 2));
      have.set(key, { ...kept, file: f.wav });
      missing.delete(key);
    };
    try {
      if (cfg.engine === "mock") {
        for (const [key, want] of [...missing]) {
          const raw = path.join(work, `${key}.wav`);
          mockTone(raw, key, wantSec(want));
          await keep(key, want, raw, { source: "mock", madeBy: ENGINE_NAMES.mock });
        }
      } else if (status.modelReady) {
        const python = resolveSoundPython(studio.config)!;
        const items: ModelItem[] = [...missing].map(([key, want]) => ({
          id: key,
          prompt: want.describe,
          durationSec: wantSec(want),
          ...(want.picture && cfg.engine === "mmaudio" ? { video: want.picture.file } : {}),
          // The same words give the same sound, until the person asks for another.
          seed: (parseInt(key.slice(0, 7), 16) + (readInfo(studio, key)?.round ?? 0) * 7919) % 2147483647,
          outFile: path.join(work, `${key}.wav`),
        }));
        log(`Making ${items.length} sound effect(s) with ${status.engineName}: ${items.map((i) => `"${i.prompt}"`).join(", ")}`);
        try {
          const results = await withGpu("alone", { who: `the sound model (${status.engineName})`, waitSec: cfg.waitForGpuMin * 60, whenBusy: "skip", log }, () => runModel(studio, python, items, log));
          for (const item of items) {
            const error = results.get(item.id);
            if (error === undefined && fs.existsSync(item.outFile)) {
              await keep(item.id, missing.get(item.id)!, item.outFile, { source: cfg.engine as SoundSource, madeBy: cfg.engine === "mmaudio" ? `MMAudio ${cfg.mmaudio.variant}` : cfg.stableAudio.model }).catch((err: Error) => why.set(item.id, `what ${status.engineName} made could not be used: ${err.message}`));
            } else {
              why.set(item.id, error ?? `${status.engineName} wrote no file`);
            }
          }
        } catch (err) {
          const message = (err as Error).message.split("\n")[0]!;
          log(err instanceof GpuBusy ? `${message} The sounds are made the next time.` : `The sound model could not be used: ${message}`);
          for (const key of missing.keys()) why.set(key, message);
        }
      }
      if (missing.size && status.freesoundReady) {
        for (const [key, want] of [...missing]) {
          try {
            const found = await fromFreesound(studio, want, readInfo(studio, key)?.round ?? 0, work);
            if (!found) {
              why.set(key, `${why.get(key) ? `${why.get(key)}, and ` : ""}Freesound has no public-domain sound for these words`);
              continue;
            }
            await keep(key, want, found.file, { source: "freesound", madeBy: String(found.hit.name ?? `Sound ${found.hit.id}`).slice(0, 120), url: found.hit.url ?? `https://freesound.org/s/${found.hit.id}/`, author: String(found.hit.username ?? "") });
            log(`Took "${found.hit.name}" from Freesound (public domain) for "${want.describe}"`);
          } catch (err) {
            why.set(key, (err as Error).message.split("\n")[0]!);
          }
        }
      }
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
    for (const [key, want] of missing) {
      failed.set(key, Date.now());
      const reason = why.get(key) ?? (cfg.engine === "off" || !status.modelReady ? `${cfg.engine === "off" ? "no sound model is chosen" : `${status.engineName} is not installed (${status.setup})`}${status.freesoundReady ? "" : " and there is no Freesound key"}` : "it could not be made");
      log(`The sound "${want.describe}" is left out: ${reason}.`);
    }
  }
  // Each sound is also a file of the project, under Assets, where it can be heard.
  if (have.size) {
    const there = new Set(listAssets(studio, project.id, "audio_sfx").map((a) => soundInfo(a)?.key));
    for (const sound of have.values()) {
      if (there.has(sound.key)) continue;
      try {
        const { file, ...info } = sound;
        const from = info.source === "freesound" ? `"${info.madeBy}"${info.author ? ` by ${info.author}` : ""} on Freesound, public domain (CC0)` : `Made by ${info.madeBy} from the words "${info.describe}"`;
        const asset = await importAsset(studio, project.id, file, { originalName: `${info.key}.wav`, label: info.describe.slice(0, 60), kind: "audio_sfx", sourceNote: from.slice(0, 500) });
        if (soundInfo(asset)?.key !== info.key) updateAsset(studio, asset.id, { meta: { sound: info } });
      } catch {
        // The sound is in the mix either way; only its entry under Assets is missing.
      }
    }
  }
  return have;
}
