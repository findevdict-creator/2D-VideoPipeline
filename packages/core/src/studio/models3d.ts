/**
 * 3D assets Claude builds in Blender.
 *
 * A built model is a shared part of kind "model". Each version is a Python file, asset.py,
 * whose build(a) makes the object in an empty Blender file (python/blender/pipeline_asset.py).
 * The studio runs it, saves what it made as a .blend file with a .glb copy, and keeps that as
 * one of the video's assets: the same asset id through every version, so the scenes that load
 * it get each new version without being changed. Scenes use it exactly like a model the person
 * made, and only once the person has approved it.
 *
 * Once approved it can be shared with every video of the project, or of the channel; the copy
 * carries its Python with it, so it can be built again from there.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { inspectModel, type ModelInfo } from "./assets/gltf.js";
import { newId, nowIso } from "./ids.js";
import { blenderStatus, buildAssetInBlender, type BuiltAsset } from "./renderers/blender.js";
import { assetUsage, findAsset, getAsset, type Asset } from "./store/assets.js";
import { channelLibrary } from "./store/channels.js";
import { copyAsset, groupLibrary, shareWithGroup } from "./store/groups.js";
import { getProject, projectPaths } from "./store/projects.js";
import { setSceneStatus } from "./store/scenes.js";
import { channelOfVideo } from "./store/settingsLayers.js";
import { findShared, getShared, listShared, saveShared, SHARED_NAME, type SharedAsset, type SharedAssetVersion } from "./store/shared.js";
import type { Studio } from "./studio.js";

/** What a built model's asset remembers about where it came from. Copies in other videos carry it too. */
export interface BuiltFrom {
  /** The shared part's name, such as ToolBox. */
  name: string;
  version: number;
  /** The Python it was built from, so it can be built again wherever it is copied. */
  code: string;
  /** What it is, as planned. */
  brief: string;
}

export function builtFrom(asset: Pick<Asset, "meta">): BuiltFrom | undefined {
  const built = asset.meta.built as BuiltFrom | undefined;
  return built && typeof built.name === "string" && typeof built.code === "string" ? built : undefined;
}

/** Whether 3D assets can be built on this computer, and if not, why, in words for the person. */
export function modelBuilding(studio: Studio): { ready: boolean; why: string | null } {
  const status = blenderStatus(studio.config);
  return status.available ? { ready: true, why: null } : { ready: false, why: `3D assets are built with Blender, which is not set up on this computer. ${status.why ?? ""}`.trim() };
}

/** The shared model that made this asset in this video, if one did. */
export function modelOfAsset(studio: Studio, projectId: string, assetId: string): SharedAsset | undefined {
  return listShared(studio, projectId).find((s) => s.kind === "model" && s.assetId === assetId);
}

/**
 * Whether scenes of this video may use the asset yet. A model built here waits for the
 * person's approval; every other asset, a built model copied from elsewhere included, may be used.
 */
export function usableInScenes(studio: Studio, projectId: string, asset: Asset): boolean {
  const own = modelOfAsset(studio, projectId, asset.id);
  return !own || own.approvedVersion !== null;
}

const sha256 = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

export type SaveModelResult =
  | { saved: false; problems: string[] }
  | { saved: true; part: SharedAsset; version: SharedAssetVersion; asset: Asset; built: BuiltAsset; model: ModelInfo; staleScenes: string[] };

/**
 * Build a new version of a 3D model from its Python and keep it. The code is checked and run
 * in Blender first: when it is refused or fails, or the result would not load in a scene,
 * nothing is saved and the problems come back to be fixed.
 */
export async function saveModel(studio: Studio, projectId: string, input: { name: string; code: string; brief?: string; notes?: string; createdBy: string }): Promise<SaveModelResult> {
  if (!SHARED_NAME.test(input.name)) return { saved: false, problems: [`"${input.name}" is not a usable name. Use PascalCase letters and digits, such as ToolBox.`] };
  const existing = findShared(studio, projectId, input.name);
  if (existing && existing.kind !== "model") return { saved: false, problems: [`${input.name} is a ${existing.kind}, not a 3D model. Save it with shared_save.`] };
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const work = path.join(p.work, "model-build", newId("mb"));
  fs.mkdirSync(work, { recursive: true });
  try {
    const source = path.join(work, "asset.py");
    fs.writeFileSync(source, input.code);
    const blend = path.join(work, `${input.name}.blend`);
    const glb = path.join(work, `${input.name}.glb`);
    const theme = project.settings.theme;
    const result = await buildAssetInBlender(studio.config, { source, name: input.name, palette: theme.palette, look: theme.visualStyle, blend, glb });
    if (!result.ok) return { saved: false, problems: result.problems };
    const model = inspectModel(glb, { triangleBudget: studio.config.studio.modelTriangleBudget });
    if (model.errors.length) return { saved: false, problems: model.errors };
    if (!model.parts.length) return { saved: false, problems: ["The asset has no parts a scene could show."] };

    const brief = input.brief ?? existing?.brief ?? "";
    const saved = saveShared(studio, projectId, { name: input.name, code: input.code, brief: input.brief, notes: input.notes, createdBy: input.createdBy, kind: "model" });
    const asset = keepFiles(studio, projectId, saved.asset, blend, glb, { model, built: { name: input.name, version: saved.version.version, code: input.code, brief } satisfies BuiltFrom });
    // The scenes that load it were rendered with the version before.
    const staleScenes: string[] = [];
    if (saved.version.version > 1) {
      for (const sceneId of assetUsage(studio, asset.id)) {
        const status = studio.db.get<{ status: string }>("SELECT status FROM scenes WHERE id = ?", [sceneId])?.status;
        if (status && ["rendered", "needs_review", "approved"].includes(status)) {
          setSceneStatus(studio, sceneId, "stale", `${input.name} changed to version ${saved.version.version}`);
          staleScenes.push(sceneId);
        }
      }
    }
    studio.emit("shared.changed", { projectId, data: { name: input.name } });
    return { saved: true, part: getShared(studio, projectId, input.name), version: saved.version, asset, built: { ...result.built, warnings: [...result.built.warnings, ...model.warnings] }, model, staleScenes };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Put a built model's files under the video's assets: a new asset the first time, the same one with new files after that. */
function keepFiles(studio: Studio, projectId: string, part: SharedAsset, blend: string, glb: string, meta: { model: ModelInfo; built: BuiltFrom }): Asset {
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const hash = sha256(blend);
  fs.mkdirSync(p.assets, { recursive: true });
  const blendTarget = path.join(p.assets, `${hash.slice(0, 24)}.blend`);
  const glbTarget = path.join(p.assets, `${hash.slice(0, 24)}.blend.glb`);
  fs.copyFileSync(blend, blendTarget);
  fs.copyFileSync(glb, glbTarget);
  const before = part.assetId ? findAsset(studio, projectId, part.assetId) : undefined;
  const note = `Built by Claude in Blender: ${part.name}, version ${meta.built.version}.`;
  if (before) {
    const old = [p.abs(before.path), typeof before.meta.glb === "string" ? p.abs(before.meta.glb) : null].filter((f): f is string => Boolean(f));
    studio.db.run("UPDATE assets SET path = ?, sha256 = ?, meta_json = ?, source_note = ? WHERE id = ?", [p.rel(blendTarget), hash, JSON.stringify({ ...before.meta, ...meta, glb: p.rel(glbTarget) }), note, before.id]);
    for (const file of old) if (file !== blendTarget && file !== glbTarget) fs.rmSync(file, { force: true });
    studio.emit("asset.changed", { projectId, targetId: before.id });
    return getAsset(studio, before.id);
  }
  const id = newId("as");
  studio.db.run(
    `INSERT INTO assets (id, project_id, kind, path, sha256, original_name, mime, width, height, duration_sec, meta_json, label, source_note, created_at)
     VALUES (?, ?, 'model', ?, ?, ?, 'application/x-blender', NULL, NULL, NULL, ?, ?, ?, ?)`,
    [id, projectId, p.rel(blendTarget), hash, `${part.name}.blend`, JSON.stringify({ ...meta, glb: p.rel(glbTarget) }), part.name, note, nowIso()],
  );
  studio.db.run("UPDATE shared_assets SET asset_id = ? WHERE id = ?", [id, part.id]);
  studio.emit("asset.changed", { projectId, targetId: id });
  return getAsset(studio, id);
}

/**
 * Share an approved model beyond this video: with every video of its project, or of its
 * channel. The copy keeps its Python, so it can be built again from there. Returns how many
 * videos were given a copy now.
 */
export async function shareModel(studio: Studio, projectId: string, name: string, to: "project" | "channel"): Promise<{ library: string; videos: number }> {
  const part = getShared(studio, projectId, name);
  if (part.kind !== "model") throw new Error(`${name} is not a 3D model.`);
  if (part.approvedVersion === null || part.status !== "approved") throw new Error(`Approve ${name} first: only an approved model is shared.`);
  const asset = part.assetId ? findAsset(studio, projectId, part.assetId) : undefined;
  if (!asset) throw new Error(`${name} has no built file to share. Ask for a change to build it again.`);
  const project = getProject(studio, projectId);
  let library;
  if (to === "project") {
    if (!project.groupId) throw new Error("This video is not in a project. Put it in one first, or add the model to the channel instead.");
    library = groupLibrary(studio, project.groupId);
  } else {
    const channelId = channelOfVideo(studio, project.id);
    if (!channelId) throw new Error("This video is not on a channel.");
    library = channelLibrary(studio, channelId);
  }
  await copyAsset(studio, asset.id, library.id);
  const made = await shareWithGroup(studio, library.id);
  return { library: library.title, videos: new Set(made.map((a) => a.projectId)).size };
}
