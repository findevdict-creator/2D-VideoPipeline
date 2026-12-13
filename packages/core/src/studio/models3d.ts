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
import { assetUsage, findAsset, getAsset, listAssets, type Asset } from "./store/assets.js";
import { latestDocument, readDocument } from "./store/documents.js";
import { ownScript, scriptText } from "./ownScript.js";
import { modelBrief, scriptModels, type ScriptModel } from "./scriptModels.js";
import { channelLibrary } from "./store/channels.js";
import { copyAsset, groupLibrary, shareWithGroup } from "./store/groups.js";
import { getProject, projectPaths } from "./store/projects.js";
import { listCharacters } from "./store/characters.js";
import { setSceneStatus } from "./store/scenes.js";
import { channelOfVideo } from "./store/settingsLayers.js";
import { findShared, getShared, listShared, planShared, saveShared, SHARED_NAME, type SharedAsset, type SharedAssetVersion } from "./store/shared.js";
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

// ---------- The models a script names ----------

/** The script the video's 3D models are read from: the person's own as they pasted it, else the newest one Claude wrote. */
export function scriptForModels(studio: Studio, projectId: string): string | undefined {
  const own = ownScript(studio, projectId);
  if (own) return scriptText(own.raw);
  const doc = latestDocument(studio, projectId, "script");
  return doc && doc.status !== "superseded" ? readDocument(studio, doc) : undefined;
}

/** The video's model that answers to a name the script uses: one built here, or a file with that name or built under it. */
export function findModelAsset(studio: Studio, projectId: string, name: string): Asset | undefined {
  const part = findShared(studio, projectId, name);
  if (part?.kind === "model" && part.assetId) return findAsset(studio, projectId, part.assetId);
  const key = name.toLowerCase();
  return listAssets(studio, projectId, "model").find((a) => builtFrom(a)?.name.toLowerCase() === key || modelNameOf(a.label).toLowerCase() === key);
}

const modelNameOf = (label: string) => label.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9]+/g, " ").trim().split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("");

export interface ModelPlan {
  /** Every model the script names. */
  models: ScriptModel[];
  /** Those the video already has, by asset: they are used as they are and not built. */
  reused: { name: string; assetId: string; label: string }[];
  /** Those to be built in Blender: on the build list as shared parts of kind "model". */
  build: string[];
  /** What the script leaves unclear about them. Advice: nothing waits on it. */
  problems: string[];
  /** Those the script names that the person chose not to have built. They are in none of the lists above. */
  leftOut: ScriptModel[];
}

/** What the script asks for, set against what the video has. Changes nothing. */
export function modelPlan(studio: Studio, projectId: string): ModelPlan {
  const text = scriptForModels(studio, projectId);
  if (!text && !listCharacters(studio, projectId).length) return { models: [], reused: [], build: [], problems: [], leftOut: [] };
  // With a Characters list, the list decides which models there are and what each is; the script only says where they are seen.
  const list = listCharacters(studio, projectId);
  const named = list.length
    ? {
        models: list.filter((c) => c.madeAs === "3d").map((c) => ({ name: c.name, describe: [c.describe, c.look].filter(Boolean).map((t) => t.replace(/([^.!?])$/, "$1.")).join(" "), parts: c.parts, animations: c.animations })),
        problems: list.filter((c) => c.madeAs === "3d" && !c.parts.length).map((c) => `The 3D model ${c.name} lists no parts, so scenes cannot move any piece of it. Add parts on the Characters page, or leave it if it only ever stands still.`),
      }
    : scriptModels(text ?? "");
  const out = new Set(listLeftOut(studio, projectId).map((n) => n.toLowerCase()));
  const models = named.models.filter((m) => !out.has(m.name.toLowerCase()));
  const leftOut = named.models.filter((m) => out.has(m.name.toLowerCase()));
  const problems = named.problems;
  const reused: ModelPlan["reused"] = [];
  const build: string[] = [];
  for (const m of models) {
    const own = findShared(studio, projectId, m.name);
    const asset = own?.kind === "model" ? undefined : findModelAsset(studio, projectId, m.name);
    if (asset) reused.push({ name: m.name, assetId: asset.id, label: asset.label });
    else build.push(m.name);
  }
  return { models, reused, build, problems, leftOut };
}

const listLeftOut = (studio: Studio, projectId: string) => studio.db.all<{ name: string }>("SELECT name FROM model_left_out WHERE project_id = ?", [projectId]).map((r) => r.name);

/** Until the shared parts are built, the person can still choose which of the script's 3D models are made. */
const CHOOSING: string[] = ["outline", "script", "bible", "models"];

/**
 * Leave a model the script names off the build list, without changing the script. Scenes that
 * show it are then drawn without it. One already built stays: scenes may load it.
 */
export function leaveOutScriptModel(studio: Studio, projectId: string, name: string): void {
  if (listCharacters(studio, projectId).length) throw new Error(`This video has a Characters list: change how ${name} is made, or take it off, on the Characters page.`);
  const project = getProject(studio, projectId);
  if (!CHOOSING.includes(project.stage)) throw new Error("The 3D models are settled once the shared parts are built. To drop one now, change the script.");
  const part = findShared(studio, projectId, name);
  if (part?.kind === "model" && part.currentVersion > 0) throw new Error(`${name} is already built. It stays, so the scenes that load it keep working.`);
  if (!scriptModels(scriptForModels(studio, projectId) ?? "").models.some((m) => m.name.toLowerCase() === name.toLowerCase())) throw new Error(`The script names no 3D model called ${name}.`);
  studio.db.run("INSERT OR IGNORE INTO model_left_out (project_id, name, left_at) VALUES (?, ?, ?)", [projectId, name, nowIso()]);
  if (part?.kind === "model") leaveOutModel(studio, projectId, part.name);
  studio.emit("shared.changed", { projectId, data: { name } });
}

/** Put a model that was left out back on the list. At the 3D models stage it is listed at once. */
export function putBackScriptModel(studio: Studio, projectId: string, name: string): void {
  const project = getProject(studio, projectId);
  if (!CHOOSING.includes(project.stage)) throw new Error("The 3D models are settled once the shared parts are built. To add one now, build it under 3D models.");
  studio.db.run("DELETE FROM model_left_out WHERE project_id = ? AND lower(name) = lower(?)", [projectId, name]);
  if (project.stage === "models") planScriptModels(studio, projectId);
  studio.emit("shared.changed", { projectId, data: { name } });
}

/** True when the video's script names 3D models and they can be built here: the video then stops at its "models" stage. */
export function needsModelStage(studio: Studio, projectId: string): boolean {
  if (getProject(studio, projectId).mode === "story") return false;
  return modelBuilding(studio).ready && modelPlan(studio, projectId).models.length > 0;
}

/** True when the script names 3D models that are not built and approved yet: the video still has its "models" stage ahead of it. */
export function modelsOpen(studio: Studio, projectId: string): boolean {
  if (!needsModelStage(studio, projectId)) return false;
  return modelPlan(studio, projectId).build.some((name) => findShared(studio, projectId, name)?.status !== "approved");
}

/** True while shared components or characters wait to be built or approved: the 3D models then come before them. */
export function partsToBuild(studio: Studio, projectId: string): boolean {
  return listShared(studio, projectId).some((s) => s.kind !== "model" && s.status !== "approved");
}

/**
 * Put the models the script names on the build list, each with a brief written from the
 * script. Those the video already has are left off; one dropped from the script, and never
 * built, is taken off again.
 */
export function planScriptModels(studio: Studio, projectId: string): ModelPlan {
  const plan = modelPlan(studio, projectId);
  const wanted = plan.models.filter((m) => plan.build.includes(m.name));
  for (const m of wanted) {
    const own = findShared(studio, projectId, m.name);
    if (own && own.kind !== "model") continue;
    if (own?.currentVersion) continue;
    planShared(studio, projectId, [{ name: m.name, brief: modelBrief(m), kind: "model" }]);
  }
  for (const s of listShared(studio, projectId)) {
    if (s.kind === "model" && !s.currentVersion && !plan.models.some((m) => m.name === s.name) && !listOpenModelRequests(studio, projectId).includes(s.name)) leaveOutModel(studio, projectId, s.name);
  }
  return plan;
}

const listOpenModelRequests = (studio: Studio, projectId: string) =>
  studio.db.all<{ name: string }>("SELECT name FROM shared_asset_requests WHERE project_id = ? AND kind = 'model' AND status = 'open'", [projectId]).map((r) => r.name);

/** Take a model off the build list before it is built. One already built stays: scenes may load it. */
export function leaveOutModel(studio: Studio, projectId: string, name: string): void {
  const part = getShared(studio, projectId, name);
  if (part.kind !== "model") throw new Error(`${name} is not a 3D model.`);
  if (part.currentVersion > 0) throw new Error(`${name} is already built. It stays, so the scenes that load it keep working.`);
  studio.db.run("DELETE FROM shared_assets WHERE id = ?", [part.id]);
  studio.emit("shared.changed", { projectId, data: { name } });
}

/** For a scene: each model its plan names, with the asset to load. Null asset when it is not there yet. */
export function sceneModels(studio: Studio, projectId: string, names: string[] | undefined): { name: string; assetId: string | null; ready: boolean }[] {
  return (names ?? []).map((name) => {
    const asset = findModelAsset(studio, projectId, name);
    return { name, assetId: asset?.id ?? null, ready: Boolean(asset && usableInScenes(studio, projectId, asset)) };
  });
}
