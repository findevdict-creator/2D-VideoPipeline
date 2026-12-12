import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sceneModels } from "../models3d.js";
import { framesToCheck } from "../../render/remotion.js";
import { loadPronunciations } from "../../voice/text.js";
import { buildSceneData } from "../renderers/sceneData.js";
import { rendererFor } from "../renderers/registry.js";
import { sharedImports } from "../renderers/remotion.js";
import type { QualitySettings, RenderContext } from "../renderers/types.js";
import type { Studio } from "../studio.js";
import { getClip, saveClip, type Clip, type ClipQuality } from "../store/clips.js";
import { fromRow, fromRows } from "../store/mapping.js";
import { getProject, projectPaths, type Project } from "../store/projects.js";
import { sceneSettings, settingsFor } from "../store/settingsLayers.js";
import { currentVersion, getScene, getVersion, hashText, setSceneStatus, setSpecUses, updateVersion, versionPaths, type SceneVersion, type Still } from "../store/scenes.js";
import { listShared, type SharedAsset } from "../store/shared.js";
import { ensureVoice } from "../voice.js";
import { checkSpecAssets } from "./validate.js";

type Log = (message: string) => void;
const quiet: Log = () => {};

/** How a clip is rendered at a quality. With a video, its own settings; without, the studio's. */
export function qualitySettings(studio: Studio, quality: ClipQuality, project?: Pick<Project, "settings">): QualitySettings {
  const q = (project?.settings ?? settingsFor(studio)).quality;
  return quality === "final" ? { quality, scale: 1, crf: q.crf } : { quality, scale: q.previewScale, crf: q.previewCrf };
}

/**
 * Gather everything needed to check or render a scene's version: its recorded narration,
 * the data the library draws from, and where its files are. `versionId` picks an older
 * version; without it, the scene's current one.
 */
export async function sceneContext(studio: Studio, sceneId: string, log: Log = quiet, versionId?: string, opts: { record?: boolean } = {}): Promise<RenderContext> {
  let scene = getScene(studio, sceneId);
  const project = getProject(studio, scene.projectId);
  if (!scene.currentVersionId) throw new Error(`Scene "${scene.title}" has no spec yet. Save a spec before checking or rendering it.`);
  const tracks = await ensureVoice(studio, [sceneId], log, opts);
  scene = getScene(studio, sceneId);
  let version: SceneVersion = versionId ? getVersion(studio, versionId) : currentVersion(studio, scene)!;
  let track = tracks.get(sceneId)!;
  if (versionId && version.voiceTrackId && version.voiceTrackId !== track?.id) {
    // An older version keeps the narration it was made with.
    const old = fromRow<typeof track>(studio.db.get("SELECT * FROM voice_tracks WHERE id = ?", [version.voiceTrackId]));
    if (old) track = old;
  }
  if (!track) throw new NarrationMissing(scene.title);
  const paths = versionPaths(studio, project, version);
  if (paths.source && fs.existsSync(paths.source)) {
    const hash = hashText(fs.readFileSync(paths.source, "utf8"));
    if (hash !== version.sourceHash) version = updateVersion(studio, version.id, { sourceHash: hash });
  }
  const data = buildSceneData(studio, project, scene, version, track, await loadPronunciations(studio.config));
  return {
    studio,
    project,
    scene,
    version,
    track,
    data,
    settings: sceneSettings(studio, sceneId),
    sourceFile: paths.source,
    workDir: path.join(projectPaths(studio, project).work, sceneId),
    log,
  };
}

/** Asked not to record, a scene's narration was not there yet. */
export class NarrationMissing extends Error {
  constructor(title: string) {
    super(`The narration of "${title}" has not been recorded yet.`);
  }
}

/** Scene types whose code can import the project's shared components. */
const IMPORTS_SHARED = new Set(["remotion-2d", "r3f"]);

/** True when a text names a shared asset: "TopicBadge" is also found as "topic badge" or "topic-badge". */
export function mentionsShared(text: string, name: string): boolean {
  const words = name.split(/(?<=[a-z0-9])(?=[A-Z])/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`\\b${words.join("[\\s-]?")}s?\\b`, "i").test(text);
}

/**
 * Make the scene's "uses" list say what its code really imports, so a scene is marked
 * stale exactly when a shared asset it draws changes. Returns a note for each shared
 * asset the scene's plan or spec names but its code does not import.
 */
function syncSharedUse(ctx: RenderContext): string[] {
  const { studio, project, scene, version } = ctx;
  if (!IMPORTS_SHARED.has(version.spec.type) || !ctx.sourceFile || !fs.existsSync(ctx.sourceFile)) return [];
  const built = listShared(studio, project.id).filter((s) => s.currentVersion > 0);
  if (!built.length) return [];
  const sharedDir = projectPaths(studio, project).sharedComponents;
  const imported = new Set(sharedImports(fs.readFileSync(ctx.sourceFile, "utf8"), sharedDir).map((file) => path.basename(file).replace(/\.tsx?$/, "")));
  const used = built.filter((s) => imported.has(s.name));
  const listed = new Map(version.spec.uses.map((u) => [u.name, u.version]));
  const uses = used.map((s) => ({ name: s.name, version: listed.get(s.name) ?? s.currentVersion }));
  if (JSON.stringify(uses) !== JSON.stringify(version.spec.uses)) ctx.version = setSpecUses(studio, version.id, uses);

  const spec = version.spec;
  const text = [scene.plan.visualIdea, scene.plan.purpose, spec.purpose, spec.visual.description, spec.visual.layout, ...spec.visual.elements.map((e) => `${e.id} ${e.description}`)].join("\n");
  const what = (s: SharedAsset) => (s.kind === "character" ? "character" : "component");
  return built
    .filter((s) => !imported.has(s.name) && mentionsShared(text, s.name))
    .map((s) => `The plan names the shared ${what(s)} "${s.name}", but the scene's code does not import it from "@shared/${s.name}", so it may be drawn differently here than in other scenes.`);
}

/** A note for each 3D model the script names for this scene that its spec does not load. */
function missingModels(ctx: RenderContext): string[] {
  const { studio, project, scene, version } = ctx;
  return sceneModels(studio, project.id, scene.plan.models)
    .filter((m) => !m.assetId || !version.spec.assets.includes(m.assetId))
    .map((m) => (m.assetId ? `The script names the 3D model ${m.name} for this scene, but the spec does not load it: add "${m.assetId}" to "assets" and show it.` : `The script names the 3D model ${m.name} for this scene, and it has not been built yet.`));
}

/** Problems that would stop this scene from rendering. Saved on the version, so the GUI can show them. */
export async function checkScene(studio: Studio, sceneId: string, log: Log = quiet): Promise<string[]> {
  const ctx = await sceneContext(studio, sceneId, log);
  const problems = checkSpecAssets(studio, ctx.project.id, ctx.version.spec);
  const notes: string[] = [];
  if (!problems.length) problems.push(...(await rendererFor(ctx.version.spec.type).check(ctx, notes)));
  notes.push(...syncSharedUse(ctx), ...missingModels(ctx));
  updateVersion(studio, ctx.version.id, { checkProblems: problems, checkNotes: notes });
  return problems;
}

/** Still frames of the scene for review. Without `frames`, picks moments just after each cue and near the end. */
export async function renderSceneStills(studio: Studio, sceneId: string, opts: { frames?: number[]; cues?: string[] } = {}, log: Log = quiet): Promise<Still[]> {
  const ctx = await sceneContext(studio, sceneId, log);
  const sceneData = ctx.data.scenes[0]!;
  const last = sceneData.durationInFrames - 1;
  let frames = opts.frames?.map((f) => Math.min(last, Math.max(0, Math.round(f)))) ?? [];
  for (const id of opts.cues ?? []) {
    const cue = sceneData.cues.find((c) => c.elementId === id.replace(/__\d+$/, ""));
    if (!cue) throw new Error(`There is no cue with the id "${id}" in this scene.`);
    frames.push(Math.min(last, cue.startFrame + Math.round(ctx.project.fps * 0.7)));
  }
  if (!frames.length) frames = framesToCheck(sceneData, ctx.project.fps, ctx.project.settings.quality.stillsPerScene);
  frames = [...new Set(frames)].sort((a, b) => a - b);

  const paths = versionPaths(studio, ctx.project, ctx.version);
  const data = { ...ctx.data, assetBase: await studio.assetBase(ctx.project.slug) };
  const files = await rendererFor(ctx.version.spec.type).stills({ ...ctx, data }, frames, paths.stills, ctx.project.settings.quality.stillScale);
  const p = projectPaths(studio, ctx.project);
  const stills = files.map((file, i) => ({ file: p.rel(file), frame: frames[i]! }));
  updateVersion(studio, ctx.version.id, { stills });
  studio.emit("scene.changed", { projectId: ctx.project.id, targetId: sceneId });
  return stills;
}

/** What decides how a clip looks, as one hash. An unchanged key means the old clip is still right. */
export async function clipCacheKey(ctx: RenderContext, q: QualitySettings): Promise<string> {
  const renderer = rendererFor(ctx.version.spec.type);
  return createHash("sha1")
    .update(JSON.stringify({ data: ctx.data, inputs: await renderer.cacheInputs(ctx), renderer: `${renderer.type}@${renderer.revision}`, scale: q.scale, crf: q.crf }))
    .digest("hex")
    .slice(0, 20);
}

export interface RenderedClip {
  clip: Clip;
  /** True when nothing had changed and the existing clip was kept. */
  cached: boolean;
}

/**
 * Render a scene version to its clip, or keep the clip it already has when nothing that
 * affects the picture has changed.
 */
export async function renderSceneClip(
  studio: Studio,
  sceneId: string,
  quality: ClipQuality = "preview",
  onProgress: (progress: number) => void = () => {},
  log: Log = quiet,
  versionId?: string,
  /** Told, just before a render starts, why no existing clip could be used. */
  onRender: (reason: string) => void = () => {},
): Promise<RenderedClip> {
  const ctx = await sceneContext(studio, sceneId, log, versionId);
  const q = qualitySettings(studio, quality, ctx.project);
  const key = await clipCacheKey(ctx, q);
  const p = projectPaths(studio, ctx.project);
  const output = versionPaths(studio, ctx.project, ctx.version).clip(quality);

  const existing = getClip(studio, ctx.version.id, quality);
  if (existing && existing.cacheKey === key && fs.existsSync(p.abs(existing.path))) {
    afterRender(studio, sceneId, versionId);
    return { clip: existing, cached: true };
  }
  // The same picture may already exist: on another version, for example after a rollback, or at the
  // other quality, when a preview is made with the final render's size and CRF.
  const twin = sameClips(ctx, key, quality).find((c) => fs.existsSync(p.abs(c.path)));
  if (twin) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(p.abs(twin.path), output);
    const clip = saveClip(studio, { sceneVersionId: ctx.version.id, quality, cacheKey: key, path: p.rel(output), durationFrames: twin.durationFrames, width: twin.width, height: twin.height });
    afterRender(studio, sceneId, versionId);
    return { clip, cached: true };
  }

  const problems = checkSpecAssets(studio, ctx.project.id, ctx.version.spec);
  if (problems.length) throw new Error(`The scene cannot be rendered:\n  - ${problems.join("\n  - ")}`);
  onRender(await notReusedReason(ctx, quality, existing));
  const data = { ...ctx.data, assetBase: await studio.assetBase(ctx.project.slug) };
  const result = await rendererFor(ctx.version.spec.type).render({ ...ctx, data }, q, output, onProgress);
  const expected = ctx.data.scenes[0]!.durationInFrames;
  if (result.durationFrames !== expected) {
    throw new Error(`The clip is ${result.durationFrames} frames long but the narration needs ${expected}.`);
  }
  const clip = saveClip(studio, {
    sceneVersionId: ctx.version.id,
    quality,
    cacheKey: key,
    path: p.rel(result.file),
    durationFrames: result.durationFrames,
    width: result.width,
    height: result.height,
  });
  afterRender(studio, sceneId, versionId);
  return { clip, cached: false };
}

export interface ClipPlan {
  /** True when a clip the scene already has would be used, so nothing is rendered. */
  reuse: boolean;
  /** Why it would be rendered. */
  reason?: string;
}

/**
 * What `renderSceneClip` would do for this scene, without doing it: reuse a clip it has, or
 * render, and why. Nothing is recorded or rendered, so it is quick enough to show before a render.
 */
export async function planSceneClip(studio: Studio, sceneId: string, quality: ClipQuality, versionId?: string): Promise<ClipPlan> {
  let ctx: RenderContext;
  try {
    ctx = await sceneContext(studio, sceneId, quiet, versionId, { record: false });
  } catch (err) {
    if (err instanceof NarrationMissing) return { reuse: false, reason: "Its narration has to be recorded first, and the scene is drawn again to fit it." };
    throw err;
  }
  const q = qualitySettings(studio, quality, ctx.project);
  const key = await clipCacheKey(ctx, q);
  const p = projectPaths(studio, ctx.project);
  const existing = getClip(studio, ctx.version.id, quality);
  if (existing && existing.cacheKey === key && fs.existsSync(p.abs(existing.path))) return { reuse: true };
  if (sameClips(ctx, key, quality).some((c) => fs.existsSync(p.abs(c.path)))) return { reuse: true };
  return { reuse: false, reason: await notReusedReason(ctx, quality, existing) };
}

const size = (w: number, h: number) => `${w}×${h}`;
const share = (scale: number) => (scale >= 1 ? "full size" : `${Math.round(scale * 100)}% size`);

/**
 * Why a scene has to be rendered instead of reusing a clip it already has, in words for the
 * person waiting on it. Most often a final render that cannot reuse the preview, because the
 * preview was made at another size or quality.
 */
export async function notReusedReason(ctx: RenderContext, quality: ClipQuality, existing?: Clip): Promise<string> {
  const { studio, project, version } = ctx;
  if (existing) return quality === "final" ? "The scene changed since its last final clip." : "The scene changed since its last preview.";
  if (quality === "preview") return "It has no preview yet.";

  const preview = getClip(studio, version.id, "preview");
  if (!preview) return "It has no preview to reuse.";
  const renderer = rendererFor(version.spec.type);
  if (!(renderer.sameAtEveryQuality?.(ctx) ?? true)) {
    return renderer.qualityDifference?.(ctx) ?? "This kind of scene draws its final clip differently from its preview, so the preview cannot stand in for it.";
  }
  const now = qualitySettings(studio, "preview", project);
  const final = qualitySettings(studio, "final", project);
  if (preview.width !== project.width || preview.height !== project.height) {
    const later = now.scale >= 1 && now.crf === final.crf ? " Previews are full size now, so a new preview would be reused." : "";
    return `Its preview is ${size(preview.width, preview.height)} and the final video is ${size(project.width, project.height)}.${later}`;
  }
  const previewKey = await clipCacheKey(ctx, now);
  if (preview.cacheKey === previewKey) {
    // The preview is up to date, so what differs is how previews are set to be made.
    const differs = [now.scale !== final.scale && `${share(now.scale)} instead of ${share(final.scale)}`, now.crf !== final.crf && `quality (CRF) ${now.crf} instead of ${final.crf}`].filter(Boolean);
    if (differs.length) return `Previews are made at ${differs.join(" and ")}.`;
  }
  return now.crf !== final.crf || now.scale !== final.scale
    ? `Its preview was made with other settings: previews are at ${share(now.scale)}, quality (CRF) ${now.crf}; the final video at ${share(final.scale)}, quality (CRF) ${final.crf}.`
    : "Its preview was made before the scene or the quality settings last changed.";
}

/**
 * This scene's other clips that show the same picture as the one asked for: the same cache key,
 * on any version. A clip of the other quality counts only when the renderer draws both alike.
 */
function sameClips(ctx: RenderContext, key: string, quality: ClipQuality): Clip[] {
  const clips = fromRows<Clip>(
    ctx.studio.db.all(
      `SELECT c.* FROM clips c JOIN scene_versions v ON v.id = c.scene_version_id
       WHERE v.scene_id = ? AND c.cache_key = ? AND NOT (c.scene_version_id = ? AND c.quality = ?)
       ORDER BY c.quality = ? DESC, c.created_at DESC`,
      [ctx.scene.id, key, ctx.version.id, quality, quality],
    ),
  );
  const renderer = rendererFor(ctx.version.spec.type);
  const anyQuality = renderer.sameAtEveryQuality?.(ctx) ?? true;
  return clips.filter((c) => c.quality === quality || anyQuality);
}

function afterRender(studio: Studio, sceneId: string, versionId?: string) {
  const scene = getScene(studio, sceneId);
  if (versionId && versionId !== scene.currentVersionId) return;
  if (["planned", "spec_ready", "failed"].includes(scene.status)) setSceneStatus(studio, sceneId, "rendered");
  else studio.emit("scene.changed", { projectId: scene.projectId, targetId: sceneId });
}
