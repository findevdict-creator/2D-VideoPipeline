import { spawn, spawnSync } from "node:child_process";
import { withGpu } from "./gpuGate.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PipelineConfig } from "../../config.js";
import { BLENDER_DIR, REPO_ROOT } from "../../paths.js";
import { ffmpeg } from "../media/ffmpeg.js";
import { effectiveEngine, type BlenderSettings, type ThreeEngine } from "../model/project.js";
import type { SceneType } from "../model/scene.js";
import { projectPaths } from "../store/projects.js";
import type { Studio } from "../studio.js";
import { libHash, renderClip, renderStills, templateBundle } from "./remotion.js";
import type { ClipResult, QualitySettings, RenderContext, Renderer } from "./types.js";

const sha = (text: string) => createHash("sha1").update(text).digest("hex").slice(0, 16);
const SCRIPT = path.join(BLENDER_DIR, "studio_blender.py");
const SETUP_HINT = "Run: npm run setup:blender";

/** The Python that setup:blender installed, or a configured one, or the system Python. */
export function resolveBlenderPython(config: PipelineConfig): string {
  if (config.render.blender.python) return config.render.blender.python;
  const windows = process.platform === "win32";
  for (const root of [config.rootDir, REPO_ROOT]) {
    const venv = windows ? path.join(root, ".venv-blender", "Scripts", "python.exe") : path.join(root, ".venv-blender", "bin", "python");
    if (fs.existsSync(venv)) return venv;
  }
  return windows ? "python" : "python3";
}

let helperHashCache: string | undefined;

/** A hash of the Python the studio runs Blender scenes with. Clips are drawn again when it changes. */
export function blenderHelperHash(): string {
  if (helperHashCache) return helperHashCache;
  const hash = createHash("sha1");
  for (const name of ["pipeline_blender.py", "pipeline_flat.py", "studio_blender.py", "scene_check.py", "pipeline_asset.py", "toon.py"]) hash.update(name).update(fs.readFileSync(path.join(BLENDER_DIR, name)));
  return (helperHashCache = hash.digest("hex").slice(0, 16));
}

export interface GraphicsCard {
  /** How Cycles talks to it: OPTIX, CUDA, HIP, METAL or ONEAPI. */
  kind: string;
  name: string;
}

export interface BlenderStatus {
  available: boolean;
  /** Blender's version, when the bpy module is installed. */
  version: string | null;
  python: string;
  /** The graphics cards Cycles can render on. Empty means Cycles renders on the processor. */
  cards: GraphicsCard[];
  /** Why Blender scenes cannot be built, in words for the person. */
  why: string | null;
}

export interface BlenderAnswer {
  [key: string]: unknown;
  ok: boolean;
  problems?: string[];
  warnings?: string[];
  anchors?: Record<string, { cue: string; x: number; y: number; inFrame: boolean }[]>;
  triangles?: number;
  objects?: number;
  frames?: number;
  with?: string;
  seconds?: number;
  blender?: string;
  cards?: GraphicsCard[];
  missing?: string;
  why?: string;
  output?: string;
  trace?: string;
}

export function parseAnswer(stdout: string): BlenderAnswer | undefined {
  const line = stdout.split(/\r?\n/).reverse().find((l) => l.startsWith("STUDIO_RESULT "));
  if (!line) return undefined;
  try {
    return JSON.parse(line.slice("STUDIO_RESULT ".length)) as BlenderAnswer;
  } catch {
    return undefined;
  }
}

function pythonEnv(): NodeJS.ProcessEnv {
  return { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONDONTWRITEBYTECODE: "1", PYTHONUNBUFFERED: "1" };
}

const statusCache = new Map<string, BlenderStatus>();
const eeveeCache = new Map<string, boolean>();

/**
 * Whether this machine can build Blender scenes. Asked once per Python and remembered:
 * starting Python and loading Blender takes a second or two.
 */
export function blenderStatus(config: PipelineConfig): BlenderStatus {
  const python = resolveBlenderPython(config);
  const cached = statusCache.get(python);
  if (cached) return cached;
  let status: BlenderStatus;
  const run = spawnSync(python, [SCRIPT], { input: JSON.stringify({ mode: "probe" }), encoding: "utf8", timeout: 120_000, windowsHide: true, env: pythonEnv() });
  const answer = parseAnswer(run.stdout ?? "");
  if (run.error) {
    status = { available: false, version: null, python, cards: [], why: `Python was not found ("${python}"). Blender scenes need Python 3.13 and Blender's bpy module. ${SETUP_HINT}` };
  } else if (answer?.ok) {
    status = { available: true, version: String(answer.blender), python, cards: answer.cards ?? [], why: null };
  } else {
    status = { available: false, version: null, python, cards: [], why: `Blender (the bpy module) is not installed for "${python}". ${SETUP_HINT}` };
  }
  statusCache.set(python, status);
  return status;
}

/**
 * Whether Eevee can draw here. It needs a graphics card with working drivers, and where
 * there is none Blender stops outright, so this is asked in a process of its own, once.
 */
export function eeveeWorks(config: PipelineConfig): boolean {
  const status = blenderStatus(config);
  if (!status.available) return false;
  const cached = eeveeCache.get(status.python);
  if (cached !== undefined) return cached;
  const run = spawnSync(status.python, [SCRIPT], { input: JSON.stringify({ mode: "probe-eevee" }), encoding: "utf8", timeout: 180_000, windowsHide: true, env: pythonEnv() });
  const works = Boolean(parseAnswer(run.stdout ?? "")?.ok);
  eeveeCache.set(status.python, works);
  return works;
}

/** Forget what was learned about Blender, for example after setup:blender has run. */
export function forgetBlenderStatus() {
  statusCache.clear();
  eeveeCache.clear();
}

/** Run one job in Python. Stops it when it takes longer than the limit. */
export function runBlender(config: PipelineConfig, job: Record<string, unknown>, cwd: string, timeoutSec: number, onProgress?: (done: number, total: number) => void): Promise<BlenderAnswer> {
  // Blender shares the graphics card with other renders, and waits while a sound model has it to itself.
  return withGpu("shared", { who: "Blender" }, () => startBlender(config, job, cwd, timeoutSec, onProgress));
}

function startBlender(config: PipelineConfig, job: Record<string, unknown>, cwd: string, timeoutSec: number, onProgress?: (done: number, total: number) => void): Promise<BlenderAnswer> {
  const python = resolveBlenderPython(config);
  fs.mkdirSync(cwd, { recursive: true });
  return new Promise((resolve, reject) => {
    const child = spawn(python, [SCRIPT], { cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, env: pythonEnv() });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutSec * 1000);
    child.stdout.on("data", (d) => {
      const text = String(d);
      // Blender writes a line or more per sample; only the studio's own lines are kept.
      stdout = (stdout + text).slice(-20_000);
      if (onProgress) for (const match of text.matchAll(/STUDIO_PROGRESS (\d+) (\d+)/g)) onProgress(Number(match[1]), Number(match[2]));
    });
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-8000)));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Could not start Python ("${python}"): ${err.message}. ${SETUP_HINT}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) {
        const minutes = Math.round(timeoutSec / 60);
        reject(new Error(`Blender took longer than ${minutes >= 1 ? `${minutes} minute(s)` : `${timeoutSec} seconds`} over this scene and was stopped. The frames it finished are kept, so rendering again carries on from there. To give it longer, raise the time limit in the Blender settings; to make it faster, lower the samples or choose Eevee.`));
        return;
      }
      const answer = parseAnswer(stdout);
      if (answer) resolve(answer);
      else reject(new Error(`Blender stopped without an answer (exit code ${code}):\n${stderr.trim().split(/\r?\n/).slice(-8).join("\n")}`));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(job));
  });
}

/** Save a .blend file's objects as a .glb, which three.js scenes and the asset previews read. */
export async function blendToGlb(config: PipelineConfig, file: string, output: string): Promise<void> {
  const status = blenderStatus(config);
  if (!status.available) throw new Error(`A .blend file is read with Blender. ${status.why} Or export the model from Blender as a .glb file and add that.`);
  const answer = await runBlender(config, { mode: "export-glb", file, output }, path.dirname(output), 600);
  if (!answer.ok || !fs.existsSync(output)) throw new Error(`Blender could not read the .blend file: ${(answer.problems ?? ["no model was written"]).join("; ")}`);
}

export interface BuiltAsset {
  parts: string[];
  animations: { name: string; durationSec: number }[];
  triangles: number;
  size: [number, number, number];
  warnings: string[];
}

/**
 * Run a 3D asset's build(a) in Blender and save the result as a .blend file and a .glb copy.
 * Returns the problems to fix when the code is refused or fails; nothing is written then.
 */
export async function buildAssetInBlender(
  config: PipelineConfig,
  job: { source: string; name: string; palette: Record<string, string>; look?: string; blend: string; glb: string },
): Promise<{ ok: true; built: BuiltAsset } | { ok: false; problems: string[] }> {
  const status = blenderStatus(config);
  if (!status.available) return { ok: false, problems: [`3D assets are built with Blender, which is not set up on this computer. ${status.why}`] };
  const answer = await runBlender(config, { mode: "build-asset", ...job }, path.dirname(job.blend), 600);
  if (!answer.ok) return { ok: false, problems: answer.problems?.length ? answer.problems : ["Blender could not build the asset."] };
  return { ok: true, built: { parts: (answer.parts as string[]) ?? [], animations: (answer.animations as BuiltAsset["animations"]) ?? [], triangles: answer.triangles ?? 0, size: (answer.size as BuiltAsset["size"]) ?? [0, 0, 0], warnings: answer.warnings ?? [] } };
}

export type BlenderEngine = "eevee" | "cycles";

/**
 * The engine a Blender scene is rendered with. Eevee where it is chosen and the machine can
 * run it; otherwise Cycles, which runs everywhere.
 */
export function engineFor(studio: Studio, wanted: ThreeEngine, log: (m: string) => void = () => {}): BlenderEngine {
  if (wanted === "blender-cycles") return "cycles";
  if (eeveeWorks(studio.config)) return "eevee";
  log(wanted === "blender-eevee" ? "Eevee needs a graphics card, and Blender found none it can draw with on this machine, so this scene is rendered with Cycles instead." : "This scene is written for Blender, so it is rendered with Cycles.");
  return "cycles";
}

/** What the Python side is told about how to render: the person's Blender settings, for one engine and one quality. */
export function renderSettings(b: BlenderSettings, engine: BlenderEngine, final: boolean) {
  return {
    engine,
    samples: engine === "cycles" ? (final ? b.cyclesSamples : b.cyclesPreviewSamples) : final ? b.eeveeSamples : b.eeveePreviewSamples,
    denoise: b.denoise,
    device: b.device,
    textureLimit: b.textureLimit,
    tileSize: b.tileSize,
    maxBounces: b.maxBounces,
    motionBlur: b.motionBlur,
    colour: b.colour,
  };
}

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * A 3D scene written in Python for Blender, in scene.py. Blender renders the picture to
 * frames, which become a silent video; that video is then played inside the same template
 * as a footage scene, so its entrance, labels, captions and encoding match every other clip.
 */
export class BlenderRenderer implements Renderer {
  readonly type: SceneType = "blender";
  readonly revision: string = "1";
  /** What the Python side builds the scene on: nothing for a 3D scene, "cartoon" for the flat stage. */
  protected readonly kind: string | undefined = undefined;

  /** A hash of the Python this kind of scene is built with. */
  protected helperHash(): string {
    return blenderHelperHash();
  }

  /** The engine this scene is rendered with. */
  protected engineOf(ctx: RenderContext): BlenderEngine {
    return engineFor(ctx.studio, effectiveEngine(ctx.settings), ctx.log);
  }

  unavailable(studio: Studio): string | null {
    return blenderStatus(studio.config).why;
  }

  /** How Blender renders this scene: the person's settings for the engine and the quality. */
  protected settingsFor(ctx: RenderContext, engine: BlenderEngine, final: boolean) {
    return renderSettings(ctx.settings.three.blender, engine, final);
  }

  protected source(ctx: RenderContext): string | undefined {
    return ctx.sourceFile && fs.existsSync(ctx.sourceFile) ? fs.readFileSync(ctx.sourceFile, "utf8") : undefined;
  }

  private dir(ctx: RenderContext) {
    return path.join(ctx.workDir, "blender");
  }

  /** The scene's data as Python reads it: its look, its length, when each cue is spoken, and where its model files are. */
  protected sceneData(ctx: RenderContext): Record<string, unknown> {
    const { data } = ctx;
    const scene = data.scenes[0]!;
    const p = projectPaths(ctx.studio, ctx.project);
    const assets: Record<string, { file: string; label: string; sha: string }> = {};
    for (const id of ctx.version.spec.assets) {
      const row = ctx.studio.db.get<{ path: string; label: string; sha256: string }>("SELECT path, label, sha256 FROM assets WHERE id = ? AND project_id = ?", [id, ctx.project.id]);
      if (row) assets[id] = { file: p.abs(row.path), label: row.label, sha: row.sha256 };
    }
    return {
      title: scene.title,
      narration: scene.narration,
      fps: data.fps,
      width: data.width,
      height: data.height,
      durationSec: Math.round((scene.durationInFrames / data.fps) * 10000) / 10000,
      durationInFrames: scene.durationInFrames,
      captionSafeArea: data.captionSafeArea,
      style: { palette: data.style.palette, fontFamily: data.style.fontFamily },
      cues: scene.cues.map((c) => ({ id: c.elementId, phrase: c.cue, startFrame: c.startFrame, endFrame: c.endFrame })),
      assets,
    };
  }

  /** Write the scene's data where Python reads it, and return the file with a hash of what decides the picture. */
  private prepare(ctx: RenderContext, code: string) {
    const dir = this.dir(ctx);
    fs.mkdirSync(dir, { recursive: true });
    const text = JSON.stringify(this.sceneData(ctx), null, 2) + "\n";
    const dataFile = path.join(dir, "data.json");
    if (!fs.existsSync(dataFile) || fs.readFileSync(dataFile, "utf8") !== text) fs.writeFileSync(dataFile, text);
    const key = sha(JSON.stringify([code, text.replace(/"file": "[^"]*",?\n/g, ""), this.helperHash(), blenderStatus(ctx.studio.config).version, this.revision]));
    return { dir, dataFile, key };
  }

  async check(ctx: RenderContext, notes: string[] = []): Promise<string[]> {
    const code = this.source(ctx);
    if (code === undefined) return [`The scene's code file does not exist yet. Write it to ${ctx.sourceFile}`];
    const status = blenderStatus(ctx.studio.config);
    if (!status.available) return [`${status.why} Until then, give this scene another type.`];

    const { dir, dataFile, key } = this.prepare(ctx, code);
    const cacheFile = path.join(dir, "check.json");
    let answer: BlenderAnswer | undefined;
    if (fs.existsSync(cacheFile)) {
      const cached = JSON.parse(fs.readFileSync(cacheFile, "utf8")) as { key: string; answer: BlenderAnswer };
      if (cached.key === key) answer = cached.answer;
    }
    if (!answer) {
      // Builds the scene without rendering it: finds errors and works out where its named points are on screen.
      answer = await runBlender(ctx.studio.config, { mode: "check", kind: this.kind, source: ctx.sourceFile, data: dataFile }, dir, 300);
      fs.writeFileSync(cacheFile, JSON.stringify({ key, answer }));
    }
    notes.push(...(answer.warnings ?? []));
    const anchors = Object.entries(answer.anchors ?? {});
    if (anchors.length) {
      const lines = anchors.map(([name, points]) => `${name}: ${points.map((p) => `${p.cue} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})${p.inFrame ? "" : " outside the frame"}`).join(", ")}`);
      notes.push(`Where the scene's anchors are on screen just after each cue, as x and y for the spec's overlays: ${lines.join("; ")}.`);
    }
    return [...(answer.problems ?? [])];
  }

  /** Have Blender render frames of the scene, or reuse the ones it rendered for the same code, data and settings. */
  private async frames(ctx: RenderContext, scale: number, final: boolean, only: number[] | null, onProgress: (p: number) => void = () => {}) {
    const code = this.source(ctx);
    if (code === undefined) throw new Error(`The scene's code file does not exist: ${ctx.sourceFile}`);
    const status = blenderStatus(ctx.studio.config);
    if (!status.available) throw new Error(status.why!);
    const b = ctx.settings.three.blender;
    const engine = this.engineOf(ctx);
    const settings = this.settingsFor(ctx, engine, final);
    const { dir, dataFile, key } = this.prepare(ctx, code);
    const share = final ? b.resolutionPercent / 100 : 1;
    const width = even(ctx.project.width * scale * share);
    const height = even(ctx.project.height * scale * share);
    const outDir = path.join(dir, `${sha(JSON.stringify([key, settings]))}-${width}x${height}`);
    const total = ctx.data.scenes[0]!.durationInFrames;
    const wanted = only ?? Array.from({ length: total }, (_, i) => i);
    const file = (frame: number) => path.join(outDir, `f${String(frame).padStart(5, "0")}.png`);
    // Renders of this scene from before its code, narration or settings changed are no use any more.
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory() && /^[0-9a-f]{16}-\d+x\d+$/.test(entry.name) && !entry.name.startsWith(sha(JSON.stringify([key, settings]))) && !this.sameKey(path.join(dir, entry.name), key)) fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true });
      }
    }
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "key.txt"), key);
    const missing = wanted.filter((f) => !fs.existsSync(file(f)));
    if (missing.length) {
      ctx.log(`Blender is rendering ${missing.length === total ? "" : `${missing.length} frame(s) of `}"${ctx.scene.title}" at ${width}x${height} with ${engine === "cycles" ? "Cycles" : "Eevee"}, ${settings.samples} samples.`);
      if (engine === "cycles" && final && !status.cards.length && b.device !== "cpu") ctx.log("Blender found no graphics card it can use, so Cycles renders on the processor, which is slow. Eevee or three.js is much faster on this machine.");
      onProgress(0.01);
      const answer = await runBlender(
        ctx.studio.config,
        { mode: "render", kind: this.kind, source: ctx.sourceFile, data: dataFile, outDir, width, height, settings, frames: missing },
        dir,
        b.timeoutMin * 60,
        (done, n) => onProgress(Math.min(0.99, done / n)),
      );
      if (!answer.ok) throw new Error(`Blender could not render the scene:\n  - ${(answer.problems ?? ["no frames were written"]).join("\n  - ")}`);
      if (answer.with) ctx.log(`Rendered with ${answer.with} in ${answer.seconds}s.`);
    }
    return { outDir, file, width, height, total };
  }

  private sameKey(folder: string, key: string): boolean {
    const mark = path.join(folder, "key.txt");
    return fs.existsSync(mark) && fs.readFileSync(mark, "utf8") === key;
  }

  /** Join numbered frames into a video the template can play. Close to lossless: the clip is encoded again with captions on top. */
  private async encode(folder: string, list: string[], fps: number, output: string): Promise<void> {
    const listFile = path.join(folder, `${path.basename(output)}.txt`);
    fs.writeFileSync(listFile, list.map((f) => `file '${f.split(path.sep).join("/").replace(/'/g, "'\\''")}'\nduration ${1 / fps}`).join("\n") + "\n");
    const partial = `${output}.part.mp4`;
    await ffmpeg(["-f", "concat", "-safe", "0", "-r", String(fps), "-i", listFile, "-r", String(fps), "-pix_fmt", "yuv420p", "-c:v", "libx264", "-preset", "fast", "-crf", "12", "-an", partial]);
    fs.renameSync(partial, output);
    fs.rmSync(listFile, { force: true });
  }

  /** The scene's data with Blender's video in the place a footage scene has its clip. */
  private withVideo(ctx: RenderContext, video: string, footage: { trimBeforeFrames: number; coveredFrames: number }): RenderContext {
    const scene = ctx.data.scenes[0]!;
    const src = projectPaths(ctx.studio, ctx.project).rel(video).split(path.sep).join("/");
    return { ...ctx, data: { ...ctx.data, scenes: [{ ...scene, kind: "footage", footage: { src, playbackRate: 1, after: "hold" as const, objectFit: "contain" as const, ...footage } }] } };
  }

  async stills(ctx: RenderContext, frames: number[], outDir: string, scale: number) {
    // Only the frames asked for are rendered: a whole Cycles clip to look at three pictures would cost minutes.
    const rendered = await this.frames(ctx, ctx.project.settings.quality.previewScale, false, frames);
    const video = path.join(rendered.outDir, `stills-${sha(frames.join(","))}.mp4`);
    if (!fs.existsSync(video)) await this.encode(rendered.outDir, frames.map(rendered.file), ctx.data.fps, video);
    const bundle = await templateBundle(ctx.studio, ctx.project);
    fs.mkdirSync(outDir, { recursive: true });
    for (const old of fs.readdirSync(outDir)) if (old.endsWith(".png")) fs.rmSync(path.join(outDir, old), { force: true });
    const files: string[] = [];
    for (const [i, frame] of frames.entries()) {
      // The video holds one picture per still: show picture i and hold it, whatever frame of the scene is drawn on top.
      const one = this.withVideo(ctx, video, { trimBeforeFrames: i, coveredFrames: 1 });
      const scratch = path.join(rendered.outDir, `still-${i}`);
      const [made] = await renderStills(one, bundle, [frame], scratch, scale);
      const target = path.join(outDir, path.basename(made!));
      fs.renameSync(made!, target);
      fs.rmSync(scratch, { recursive: true, force: true });
      files.push(target);
    }
    return files;
  }

  async render(ctx: RenderContext, q: QualitySettings, output: string, onProgress: (p: number) => void): Promise<ClipResult> {
    const final = q.quality === "final";
    const rendered = await this.frames(ctx, q.scale, final, null, (p) => onProgress(0.85 * p));
    const video = path.join(rendered.outDir, "scene.mp4");
    if (!fs.existsSync(video)) {
      await this.encode(rendered.outDir, Array.from({ length: rendered.total }, (_, i) => rendered.file(i)), ctx.data.fps, video);
      // The frames are in the video now. Stills are few and are kept.
      for (const name of fs.readdirSync(rendered.outDir)) if (/^f\d+\.png$/.test(name)) fs.rmSync(path.join(rendered.outDir, name), { force: true });
    }
    onProgress(0.88);
    return renderClip(this.withVideo(ctx, video, { trimBeforeFrames: 0, coveredFrames: rendered.total }), await templateBundle(ctx.studio, ctx.project), q, output, (p) => onProgress(0.88 + 0.12 * p));
  }

  async cacheInputs(ctx: RenderContext): Promise<Record<string, unknown>> {
    const status = blenderStatus(ctx.studio.config);
    const three = ctx.settings.three;
    const assets = ctx.version.spec.assets.map((id) => ctx.studio.db.get<{ sha256: string }>("SELECT sha256 FROM assets WHERE id = ?", [id])?.sha256 ?? "");
    // Both qualities are named, so a clip is rendered again when either changes; which engine is asked for matters, not which card draws it.
    return { code: sha(this.source(ctx) ?? ""), helper: this.helperHash(), blender: status.version, engine: effectiveEngine(ctx.settings), settings: { ...three.blender, device: undefined, timeoutMin: undefined }, assets, lib: libHash() };
  }

  /** Blender draws a final clip with its own sample count and size share, so a preview only matches when those are the same. */
  sameAtEveryQuality(ctx: RenderContext): boolean {
    const b = ctx.settings.three.blender;
    const engine = this.engineOf({ ...ctx, log: () => {} });
    return b.resolutionPercent === 100 && renderSettings(b, engine, true).samples === renderSettings(b, engine, false).samples;
  }

  qualityDifference(ctx: RenderContext): string | undefined {
    const b = ctx.settings.three.blender;
    const engine = this.engineOf({ ...ctx, log: () => {} });
    const name = engine === "cycles" ? "Cycles" : "EEVEE";
    const preview = renderSettings(b, engine, false).samples;
    const final = renderSettings(b, engine, true).samples;
    const differs: string[] = [];
    if (preview !== final) differs.push(`${name} draws previews with ${preview} samples and the final video with ${final}`);
    if (b.resolutionPercent !== 100) differs.push(`final frames are drawn at ${b.resolutionPercent}% size and scaled up`);
    if (!differs.length) return undefined;
    const text = differs.join(", and ");
    return `${text[0]!.toUpperCase()}${text.slice(1)}, so the preview cannot stand in for the final clip.`;
  }
}
