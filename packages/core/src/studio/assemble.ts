import fs from "node:fs";
import path from "node:path";
import { serializeSrt, type Caption } from "@remotion/captions";
import { slugify } from "../production.js";
import { loadPronunciations } from "../voice/text.js";
import { newId, nowIso } from "./ids.js";
import { bumpersFor, fitFilter, type Bumpers } from "./channelBumpers.js";
import { ffmpeg, probe } from "./media/ffmpeg.js";
import { captionPages } from "./renderers/sceneData.js";
import { planSceneClip, renderSceneClip } from "./scenes/render.js";
import { buildSoundtrack, mixArgs } from "./sound/mix.js";
import type { Studio } from "./studio.js";
import { getChapter } from "./store/chapters.js";
import type { ClipQuality } from "./store/clips.js";
import { fromRow, fromRows } from "./store/mapping.js";
import { getProject, projectPaths } from "./store/projects.js";
import { getVersion, listScenes, sceneLabel, type Scene } from "./store/scenes.js";
import { ensureVoice, getVoiceTrack } from "./voice.js";

export interface Render {
  id: string;
  projectId: string;
  kind: ClipQuality;
  /** "project", or a chapter id. */
  scope: string;
  /** Relative to the project folder. */
  path: string;
  srtPath: string | null;
  /** Which version of each scene went in, in order. */
  sceneVersions: { sceneId: string; versionId: string; version: number; startFrame: number; frames: number }[];
  durationSec: number;
  createdAt: string;
}

export interface AssembleOptions {
  quality?: ClipQuality;
  /** Assemble one chapter instead of the whole video. */
  chapterId?: string;
  /**
   * Use only versions you approved. On by default for final renders, where every scene
   * must be approved. Off by default for previews, which show each scene as it stands.
   */
  approvedOnly?: boolean;
  /** How many missing clips are rendered at once. */
  concurrency?: number;
  onProgress?: (done: number, total: number, label: string) => void;
  /** Each scene's state, sent again whenever one changes. */
  onScenes?: (scenes: SceneProgress[]) => void;
  log?: (message: string) => void;
}

/**
 * Where one scene is while a video is put together: waiting its turn, being checked for a clip
 * it already has, reused, being rendered, done, or failed.
 */
export type SceneState = "waiting" | "checking" | "reused" | "rendering" | "done" | "failed";

export interface SceneProgress {
  sceneId: string;
  /** "1.2" */
  label: string;
  title: string;
  state: SceneState;
  /** How far the scene's own render is, from 0 to 1, while it renders. */
  progress?: number;
  /** Why it is rendered instead of reusing a clip it has, or why it failed. */
  reason?: string;
}

/** "12 reused, 3 rendered, 1 rendering, 4 waiting" */
export function summarizeScenes(scenes: SceneProgress[]): string {
  const count = (states: SceneState[]) => scenes.filter((s) => states.includes(s.state)).length;
  return (
    [
      [count(["reused"]), "reused"],
      [count(["done"]), "rendered"],
      [count(["rendering"]), "rendering"],
      [count(["checking"]), "checking"],
      [count(["waiting"]), "waiting"],
      [count(["failed"]), "failed"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, what]) => `${n} ${what}`)
    .join(", ");
}

export interface AssembleResult {
  render: Render;
  file: string;
  /** Scenes left out, and why. Only previews leave scenes out. */
  skipped: { sceneId: string; label: string; title: string; reason: string }[];
  /** How many clips were rendered now, as opposed to reused. */
  rendered: number;
  reused: number;
}

export function listRenders(studio: Studio, projectId: string): Render[] {
  return fromRows<Render>(studio.db.all("SELECT * FROM renders WHERE project_id = ? ORDER BY created_at DESC", [projectId]));
}

/**
 * How many scenes a video no longer matches: scenes that got a new version, were rolled
 * back, were added or were removed after it was made. Zero means the video is up to date.
 */
export function scenesChangedSince(studio: Studio, render: Render): number {
  const now = listScenes(studio, render.projectId).filter((s) => s.currentVersionId && (render.scope === "project" || s.chapterId === render.scope));
  const inVideo = new Set(render.sceneVersions.map((v) => v.versionId));
  const changed = now.filter((s) => !inVideo.has(s.currentVersionId!)).length;
  const gone = render.sceneVersions.filter((v) => !now.some((s) => s.id === v.sceneId)).length;
  if (changed + gone) return changed + gone;
  // The same scenes in another order are another video: count the ones that no longer sit where they were.
  return now.filter((s, i) => render.sceneVersions[i]?.sceneId !== s.id).length;
}

/** One scene's place in a video being joined. */
export interface ClipPart {
  scene: Scene;
  versionId: string;
  /** Full path of the clip. */
  file: string;
  frames: number;
}

export interface GatherOptions extends AssembleOptions {
  /** Where a scene's clip comes from. Without it, the scene's own clip in the asked quality. */
  clipFor?: (scene: Scene, versionId: string, hooks: ClipHooks) => Promise<{ file: string; frames: number; cached: boolean }>;
}

/** What a clip maker may tell the list of scenes while it works. Both are optional to call. */
export interface ClipHooks {
  /** A render starts now, for this reason, instead of a clip being reused. */
  rendering: (reason: string) => void;
  /** How far that render is, from 0 to 1. */
  progress: (fraction: number) => void;
}

export interface Gathered {
  parts: ClipPart[];
  skipped: AssembleResult["skipped"];
  rendered: number;
  reused: number;
}

/**
 * Decide which version of each scene goes into a video and make sure each has its clip.
 * Clips that exist are reused as they are; the missing ones are rendered a few at a time,
 * which is what makes a long video's final render bearable.
 */
export async function gatherClips(studio: Studio, projectId: string, opts: GatherOptions = {}): Promise<Gathered> {
  const project = getProject(studio, projectId);
  const quality = opts.quality ?? "preview";
  const approvedOnly = opts.approvedOnly ?? quality === "final";
  const log = opts.log ?? (() => {});
  const p = projectPaths(studio, project);
  const scenes = listScenes(studio, project.id, opts.chapterId);
  if (!scenes.length) throw new Error("There are no scenes to assemble yet.");

  const skipped: AssembleResult["skipped"] = [];
  const skip = (scene: Scene, reason: string) => skipped.push({ sceneId: scene.id, label: sceneLabel(studio, scene), title: scene.title, reason });
  const chosen: { scene: Scene; versionId: string }[] = [];
  for (const scene of scenes) {
    // A scene an agent is working on right now is half-written: show the version you last approved instead, if there is one.
    const building = !approvedOnly && scene.status === "in_production";
    const versionId = approvedOnly || building ? scene.approvedVersionId : scene.currentVersionId;
    if (versionId) chosen.push({ scene, versionId });
    else skip(scene, approvedOnly ? "not approved yet" : building ? "still being built" : "not built yet");
  }
  if (quality === "final" && skipped.length) {
    throw new Error(
      `The final video needs every scene approved. Still open:\n${skipped.map((s) => `  ${s.label} ${s.title}: ${s.reason}`).join("\n")}`,
    );
  }

  // One recording pass for every scene that still needs narration, instead of one per scene.
  await ensureVoice(studio, chosen.filter((c) => c.versionId === c.scene.currentVersionId).map((c) => c.scene.id), log);

  const clipFor =
    opts.clipFor ??
    (async (scene: Scene, versionId: string, hooks: ClipHooks) => {
      const result = await renderSceneClip(studio, scene.id, quality, hooks.progress, log, versionId, hooks.rendering);
      return { file: p.abs(result.clip.path), frames: result.clip.durationFrames, cached: result.cached };
    });
  let rendered = 0;
  let reused = 0;
  const slots: (ClipPart | undefined)[] = new Array(chosen.length);
  let next = 0;
  let finished = 0;
  let failure: Error | undefined;
  const states: SceneProgress[] = chosen.map(({ scene }) => ({ sceneId: scene.id, label: sceneLabel(studio, scene), title: scene.title, state: "waiting" }));
  const tell = () => opts.onScenes?.(states.map((s) => ({ ...s })));
  const set = (i: number, change: Partial<SceneProgress>) => {
    Object.assign(states[i]!, change);
    tell();
  };
  const worker = async () => {
    while (next < chosen.length && !failure) {
      const i = next++;
      const item = chosen[i]!;
      const label = `${sceneLabel(studio, item.scene)} ${item.scene.title}`;
      set(i, { state: "checking" });
      // A render reports every frame; the list needs to hear about whole percents only.
      let shown = -1;
      const hooks: ClipHooks = {
        rendering: (reason) => {
          set(i, { state: "rendering", progress: 0, reason });
          log(`Rendering ${label}: ${reason}`);
        },
        progress: (fraction) => {
          const percent = Math.floor(fraction * 100);
          if (percent === shown || states[i]!.state !== "rendering") return;
          shown = percent;
          set(i, { progress: fraction });
        },
      };
      try {
        const result = await clipFor(item.scene, item.versionId, hooks);
        if (result.cached) {
          reused++;
          set(i, { state: "reused", progress: undefined, reason: undefined });
        } else {
          rendered++;
          log(`Rendered ${label}`);
          set(i, { state: "done", progress: undefined });
        }
        slots[i] = { ...item, file: result.file, frames: result.frames };
      } catch (err) {
        const message = (err as Error).message;
        set(i, { state: "failed", progress: undefined, reason: message.split("\n")[0] });
        if (quality === "final") failure ??= new Error(`Scene ${label} could not be rendered: ${message}`);
        else skip(item.scene, `could not be rendered: ${message.split("\n")[0]}`);
      }
      opts.onProgress?.(++finished, chosen.length, label);
    }
  };
  tell();
  opts.onProgress?.(0, chosen.length, "");
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 1, chosen.length)) }, worker));
  if (failure) throw failure;
  const parts = slots.filter((s) => s !== undefined);
  if (!parts.length) throw new Error(`No scene could be included:\n${skipped.map((s) => `  ${s.label} ${s.title}: ${s.reason}`).join("\n")}`);
  opts.onProgress?.(chosen.length, chosen.length, "Joining clips");
  return { parts, skipped, rendered, reused };
}

export interface JoinOptions {
  /** The channel's intro and outro, joined before the first scene and after the last. */
  bumpers?: Bumpers;
  /** The picture quality when the intro or outro make the picture be encoded again. Without it, the final video's. */
  crf?: number;
}

export interface RenderPlan {
  quality: ClipQuality;
  scenes: { sceneId: string; label: string; title: string; reuse: boolean; reason?: string }[];
  /** Scenes that stop the render: for the final video, the ones not approved yet. */
  blocked: { sceneId: string; label: string; title: string; reason: string }[];
  reused: number;
  rendered: number;
  /** "41 will be reused, 12 will render again" */
  summary: string;
}

/**
 * What putting the video together would do now, without doing it: which scenes would reuse a clip
 * they have and which would be rendered again, and why. Shown before a final render, so a slow
 * render is no surprise and its cause, such as previews made at another size, can be fixed first.
 */
export async function planRender(studio: Studio, projectId: string, opts: Pick<AssembleOptions, "quality" | "chapterId" | "approvedOnly"> = {}): Promise<RenderPlan> {
  const quality = opts.quality ?? "final";
  const approvedOnly = opts.approvedOnly ?? quality === "final";
  const plan: RenderPlan = { quality, scenes: [], blocked: [], reused: 0, rendered: 0, summary: "" };
  for (const scene of listScenes(studio, projectId, opts.chapterId)) {
    const label = sceneLabel(studio, scene);
    const building = !approvedOnly && scene.status === "in_production";
    const versionId = approvedOnly || building ? scene.approvedVersionId : scene.currentVersionId;
    if (!versionId) {
      plan.blocked.push({ sceneId: scene.id, label, title: scene.title, reason: approvedOnly ? "not approved yet" : building ? "still being built" : "not built yet" });
      continue;
    }
    let row: RenderPlan["scenes"][number];
    try {
      const { reuse, reason } = await planSceneClip(studio, scene.id, quality, versionId);
      row = { sceneId: scene.id, label, title: scene.title, reuse, ...(reason ? { reason } : {}) };
    } catch (err) {
      row = { sceneId: scene.id, label, title: scene.title, reuse: false, reason: `It cannot be checked: ${(err as Error).message.split("\n")[0]}` };
    }
    plan.scenes.push(row);
    if (row.reuse) plan.reused++;
    else plan.rendered++;
  }
  plan.summary = [plan.reused && `${plan.reused} will be reused`, plan.rendered && `${plan.rendered} will render again`, plan.blocked.length && `${plan.blocked.length} not approved yet`].filter(Boolean).join(", ");
  return plan;
}

export interface Joined {
  /** Where each scene sits in the video, counted from its first frame: after the intro when there is one. */
  sceneVersions: Render["sceneVersions"];
  durationSec: number;
  /** The subtitle file written next to the video. */
  srt: string;
}

/**
 * Join clips into `output` without re-encoding the picture, with the narration, the music
 * dipped under it and the scenes' sound effects mixed in one pass, and write the
 * subtitles next to it.
 */
export async function joinClips(studio: Studio, projectId: string, parts: ClipPart[], output: string, log: (message: string) => void = () => {}, opts: JoinOptions = {}): Promise<Joined> {
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const { intro, outro } = opts.bumpers ?? {};
  const lead = intro?.frames ?? 0;

  // Lay everything out on the frame grid. The captions start after the intro.
  const pronunciations = await loadPronunciations(studio.config);
  const captions: Caption[][] = [];
  const sceneVersions: Render["sceneVersions"] = [];
  let start = 0;
  for (const part of parts) {
    const version = getVersion(studio, part.versionId);
    const track = version.voiceTrackId ? getVoiceTrack(studio, version.voiceTrackId) : undefined;
    if (track) {
      const ms = (frame: number) => ((lead + start + frame) / project.fps) * 1000;
      for (const page of captionPages(studio, track, project.fps, pronunciations)) {
        captions.push(page.tokens.map((t) => ({ text: t.text, startMs: ms(t.startFrame), endMs: ms(t.endFrame), timestampMs: null, confidence: null })));
      }
    }
    sceneVersions.push({ sceneId: part.scene.id, versionId: version.id, version: version.version, startFrame: start, frames: part.frames });
    start += part.frames;
  }
  const durationSec = start / project.fps;
  const total = lead + start + (outro?.frames ?? 0);

  const work = path.join(p.work, "assembly", newId("a"));
  fs.mkdirSync(work, { recursive: true });
  try {
    const list = path.join(work, "clips.txt");
    fs.writeFileSync(list, parts.map((part) => `file '${part.file.split(path.sep).join("/").replace(/'/g, "'\\''")}'`).join("\n") + "\n");
    const sound = await buildSoundtrack(studio, project, sceneVersions, work, log);
    fs.mkdirSync(path.dirname(output), { recursive: true });

    // The scenes are joined without encoding the picture again. An intro or outro is a clip
    // of another making, so with one the whole picture is encoded once more, at the end.
    const body = intro || outro ? path.join(work, "body.mp4") : output;
    const mix = mixArgs(sound, 1);
    const args = ["-f", "concat", "-safe", "0", "-i", list, ...mix.inputs];
    if (mix.filter) args.push("-filter_complex", mix.filter);
    args.push("-map", "0:v", "-map", mix.map, "-ar", "48000");
    args.push("-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", durationSec.toFixed(3), "-movflags", "+faststart", body);
    await ffmpeg(args);
    if (body !== output) await withBumpers(body, output, { intro, outro }, project.fps, opts.crf ?? project.settings.quality.crf, log);

    const srt = output.replace(/\.mp4$/, "") + ".srt";
    fs.writeFileSync(srt, serializeSrt({ lines: captions }));
    const shifted = lead ? sceneVersions.map((v) => ({ ...v, startFrame: v.startFrame + lead })) : sceneVersions;
    return { sceneVersions: shifted, durationSec: total / project.fps, srt };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * The scenes joined with the channel's intro before them and its outro after, each with its
 * own sound. The intro and outro are fitted inside the frame of the scenes, which may be a
 * preview's smaller one or an export's other shape.
 */
async function withBumpers(body: string, output: string, bumpers: Bumpers, fps: number, crf: number, log: (message: string) => void): Promise<void> {
  const info = await probe(body);
  const width = info.width ?? 1920;
  const height = info.height ?? 1080;
  const pieces = [bumpers.intro?.file, body, bumpers.outro?.file].filter((f): f is string => Boolean(f));
  const fit = fitFilter(width, height);
  const filter = [
    ...pieces.map((_, i) => `[${i}:v]${fit}[v${i}];[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`),
    `${pieces.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${pieces.length}:v=1:a=1[v][a]`,
  ].join(";");
  const names = [bumpers.intro && `the intro "${bumpers.intro.label}"`, bumpers.outro && `the outro "${bumpers.outro.label}"`].filter(Boolean).join(" and ");
  log(`Adding the channel's ${names}`);
  await ffmpeg([
    ...pieces.flatMap((f) => ["-i", f]),
    "-filter_complex",
    filter,
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-r",
    String(fps),
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    String(crf),
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-movflags",
    "+faststart",
    "-y",
    output,
  ]);
}

/**
 * Join scene clips into one video with narration, music, sound effects and a subtitle file. Clips are
 * joined without re-encoding, so this takes seconds once the clips exist; only scenes
 * whose clip is missing or out of date are rendered.
 */
export async function assemble(studio: Studio, projectId: string, opts: AssembleOptions = {}): Promise<AssembleResult> {
  const project = getProject(studio, projectId);
  const quality = opts.quality ?? "preview";
  const log = opts.log ?? (() => {});
  const p = projectPaths(studio, project);
  const { parts, skipped, rendered, reused } = await gatherClips(studio, projectId, opts);

  const scope = opts.chapterId ? `chapter-${getChapter(studio, opts.chapterId).position}` : "video";
  const n = (studio.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM renders WHERE project_id = ?", [project.id])?.n ?? 0) + 1;
  const name = `${slugify(project.title, 8)}-${scope}-${quality}-${String(n).padStart(3, "0")}`;
  const output = path.join(p.renders, `${name}.mp4`);
  // The whole video opens and closes with the channel's intro and outro. A chapter is a piece of it, and goes without.
  const bumpers = opts.chapterId ? {} : await bumpersFor(studio, project, log);
  const crf = quality === "final" ? project.settings.quality.crf : project.settings.quality.previewCrf;
  const { sceneVersions, durationSec, srt } = await joinClips(studio, projectId, parts, output, log, { bumpers, crf });

  const id = newId("rn");
  studio.db.run(
    "INSERT INTO renders (id, project_id, kind, scope, path, srt_path, scene_versions_json, duration_sec, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, project.id, quality, opts.chapterId ?? "project", p.rel(output), p.rel(srt), JSON.stringify(sceneVersions), durationSec, nowIso()],
  );
  studio.emit("render.created", { projectId: project.id, targetId: id });
  const render = fromRow<Render>(studio.db.get("SELECT * FROM renders WHERE id = ?", [id]))!;
  log(`Assembled ${parts.length} scene(s), ${durationSec.toFixed(1)}s: ${output}`);
  return { render, file: output, skipped, rendered, reused };
}
