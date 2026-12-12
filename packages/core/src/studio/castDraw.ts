/**
 * Cast members Claude draws with Grease Pencil.
 *
 * A story's cast, or the host of an explainer's cartoon shots, is usually drawn by the person
 * in Blender. Claude can draw one too: from a description, or from one of the video's shared
 * 2D parts so that the cartoon shots show the same thing the 2D scenes do. The drawing is a
 * Python file, character.py, whose build(d) draws flat shapes layer by layer against the
 * helper in python/blender/gp_draw.py. The studio runs it in Blender and keeps the result as
 * a Grease Pencil file, an asset of kind "drawing", exactly like one the person added: it has
 * a card and a sheet, and no shot may use it until the person approves the card.
 *
 * The asset keeps the Python it was drawn from under meta.drawn, so it can be drawn again
 * with a change. A new version keeps the asset's id and the card's name and voice, and takes
 * the approval back: the person looks again.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CastCardSchema, cardOf, cardProblems, findCast, type CastCard, type CastRole, type DrawingInfo } from "./cartoon.js";
import { newId, nowIso } from "./ids.js";
import { blenderStatus, runBlender } from "./renderers/blender.js";
import { findAsset, getAsset, type Asset } from "./store/assets.js";
import type { CastDrawRequest } from "./store/runs.js";
import { getProject, projectPaths } from "./store/projects.js";
import { currentVersion, listScenes, setSceneStatus } from "./store/scenes.js";
import type { Studio } from "./studio.js";

/** What a drawn cast member's asset remembers about how it was made. */
export interface DrawnFrom {
  name: string;
  role: CastRole;
  version: number;
  /** The Python it was drawn from. */
  code: string;
  /** What it was asked to be. */
  brief: string;
  /** The shared 2D part it was drawn after, when it was. */
  from?: string;
}

export function drawnFrom(asset: Pick<Asset, "meta">): DrawnFrom | undefined {
  const drawn = asset.meta.drawn as DrawnFrom | undefined;
  return drawn && typeof drawn.name === "string" && typeof drawn.code === "string" ? drawn : undefined;
}

/** Whether Claude can draw cast members on this computer, and if not, why, in words for the person. */
export function castDrawing(studio: Studio): { ready: boolean; why: string | null } {
  const status = blenderStatus(studio.config);
  return status.available ? { ready: true, why: null } : { ready: false, why: `Grease Pencil drawings are made in Blender, which is not set up on this computer. ${status.why ?? ""}`.trim() };
}

const NAME = /^[A-Za-z][A-Za-z0-9 _-]{0,29}$/;
const sha256 = (file: string) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

interface DrawnHints {
  object: string;
  role: CastRole;
  facing: "left" | "right" | "front";
  mouth: CastCard["mouth"];
  blink: CastCard["blink"];
  looks: Record<string, Record<string, number>>;
  size: [number, number];
  layers: string[];
}

export type DrawCastResult =
  | { saved: false; problems: string[]; warnings?: string[] }
  | { saved: true; asset: Asset; card: CastCard; version: number; warnings: string[]; staleScenes: string[] };

/**
 * Draw a new version of a cast member from its Python and keep it. The code is checked and
 * run in Blender first: when it is refused or fails, nothing is saved and the problems come
 * back to be fixed.
 */
export async function drawCastMember(
  studio: Studio,
  projectId: string,
  input: { name: string; role: CastRole; code: string; description?: string; brief?: string; from?: string; createdBy: string },
): Promise<DrawCastResult> {
  const name = input.name.trim();
  if (!NAME.test(name)) return { saved: false, problems: [`"${input.name}" is not a usable name. Use up to 30 letters, digits and spaces, starting with a letter, such as Pip or Old Tree.`] };
  const can = castDrawing(studio);
  if (!can.ready) return { saved: false, problems: [can.why!] };
  const existing = findCast(studio, projectId, name);
  const before = existing ? getAsset(studio, existing.assetId) : undefined;
  const earlier = before ? drawnFrom(before) : undefined;
  if (before && !earlier) return { saved: false, problems: [`${existing!.card.name} is one of the person's own drawings ("${before.label}"), and only they change it. Give the new drawing another name.`] };

  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const work = path.join(p.work, "cast-draw", newId("cd"));
  fs.mkdirSync(work, { recursive: true });
  try {
    const source = path.join(work, "character.py");
    fs.writeFileSync(source, input.code);
    const blend = path.join(work, `${name.replace(/[^A-Za-z0-9_-]+/g, "_")}.blend`);
    const theme = project.settings.theme;
    const answer = await runBlender(studio.config, { mode: "gp-draw", source, name, role: input.role, palette: theme.palette, look: theme.visualStyle, blend }, work, 600);
    if (!answer.ok) return { saved: false, problems: answer.problems?.length ? answer.problems : ["Blender could not draw it."], warnings: answer.warnings ?? [] };
    const hints = answer.drawn as unknown as DrawnHints;
    const info = answer.info as unknown as DrawingInfo;
    const warnings = [...((answer.warnings as string[] | undefined) ?? []), ...info.warnings];

    const old = before ? cardOf(before) : undefined;
    const card = CastCardSchema.parse({
      role: input.role,
      name,
      object: hints.object,
      description: (input.description ?? old?.description ?? "").slice(0, 600),
      // The person chooses voices: a new version keeps theirs.
      voice: old?.voice ?? "",
      ...(old?.height ? { height: old.height } : {}),
      facing: hints.facing,
      fps: info.fps || 24,
      mouth: input.role === "character" ? hints.mouth : null,
      blink: input.role === "character" ? hints.blink : null,
      looks: input.role === "set" ? {} : hints.looks,
      moves: {},
      spots: input.role === "set" ? info.spots : [],
      approved: false,
    });
    const problems = cardProblems(card, info);
    if (problems.length) return { saved: false, problems, warnings };

    const version = (earlier?.version ?? 0) + 1;
    const drawn: DrawnFrom = { name, role: input.role, version, code: input.code, brief: input.brief ?? earlier?.brief ?? input.description ?? "", ...(input.from ?? earlier?.from ? { from: input.from ?? earlier?.from } : {}) };
    const asset = keepDrawing(studio, projectId, before, blend, { drawing: info, card, drawn });
    studio.emit("cast.changed", { projectId, targetId: asset.id });
    // The shots that put it on a stage were rendered with the drawing before.
    const staleScenes = version > 1 ? markShotsStale(studio, projectId, name, version) : [];
    return { saved: true, asset, card, version, warnings, staleScenes };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Put a drawn file under the video's assets: a new asset the first time, the same one with a new file after that. */
function keepDrawing(studio: Studio, projectId: string, before: Asset | undefined, blend: string, meta: { drawing: DrawingInfo; card: CastCard; drawn: DrawnFrom }): Asset {
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const hash = sha256(blend);
  fs.mkdirSync(p.assets, { recursive: true });
  const target = path.join(p.assets, `${hash.slice(0, 24)}.blend`);
  fs.copyFileSync(blend, target);
  const note = `Drawn by Claude in Grease Pencil: ${meta.drawn.name}, version ${meta.drawn.version}${meta.drawn.from ? `, after the shared part ${meta.drawn.from}` : ""}.`;
  const kept = before ? findAsset(studio, projectId, before.id) : undefined;
  if (kept) {
    const oldFile = p.abs(kept.path);
    studio.db.run("UPDATE assets SET path = ?, sha256 = ?, meta_json = ?, source_note = ?, label = ? WHERE id = ?", [p.rel(target), hash, JSON.stringify({ ...kept.meta, ...meta }), note, meta.drawn.name, kept.id]);
    if (oldFile !== target) fs.rmSync(oldFile, { force: true });
    studio.emit("asset.changed", { projectId, targetId: kept.id });
    return getAsset(studio, kept.id);
  }
  const id = newId("as");
  studio.db.run(
    `INSERT INTO assets (id, project_id, kind, path, sha256, original_name, mime, width, height, duration_sec, meta_json, label, source_note, created_at)
     VALUES (?, ?, 'drawing', ?, ?, ?, 'application/x-blender', NULL, NULL, NULL, ?, ?, ?, ?)`,
    [id, projectId, p.rel(target), hash, `${meta.drawn.name}.blend`, JSON.stringify(meta), meta.drawn.name, note, nowIso()],
  );
  studio.emit("asset.changed", { projectId, targetId: id });
  return getAsset(studio, id);
}

/** Cartoon shots that name this cast member, rendered before its new version: they are rendered again and come back for review. */
function markShotsStale(studio: Studio, projectId: string, name: string, version: number): string[] {
  const stale: string[] = [];
  for (const scene of listScenes(studio, projectId)) {
    if (scene.type !== "cartoon" || !["rendered", "needs_review", "approved"].includes(scene.status)) continue;
    const spec = currentVersion(studio, scene)?.spec;
    const cast = spec?.type === "cartoon" ? spec.cast : [];
    if (!cast.some((c) => c.toLowerCase() === name.toLowerCase())) continue;
    setSceneStatus(studio, scene.id, "stale", `${name} was drawn again, as version ${version}`);
    stale.push(scene.id);
  }
  return stale;
}

/** The target id of a run that draws one cast member. */
export const castTarget = (name: string) => `cast:${name.trim()}`;
export const castOfTarget = (targetId: string | null | undefined) => (targetId?.startsWith("cast:") ? targetId.slice(5) : undefined);

/** What a run that draws a cast member again is drawing: its name, role and brief as they were. */
export function redrawRequest(studio: Studio, projectId: string, name: string): CastDrawRequest | undefined {
  const member = findCast(studio, projectId, name);
  const drawn = member ? drawnFrom(getAsset(studio, member.assetId)) : undefined;
  return drawn ? { name: member!.card.name, role: drawn.role, brief: drawn.brief, ...(drawn.from ? { from: drawn.from } : {}) } : undefined;
}
