import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { PipelineConfig } from "../config.js";
import type { TimedWord } from "../voice/text.js";
import { ffmpeg } from "./media/ffmpeg.js";
import { isNarrator, type Line } from "./model/scene.js";
import { blenderStatus, eeveeWorks, runBlender } from "./renderers/blender.js";
import type { Studio } from "./studio.js";
import { getAsset, listAssets, updateAsset, type Asset } from "./store/assets.js";
import { getProject, projectPaths } from "./store/projects.js";

/**
 * Story mode's cast: the person's Grease Pencil files, read and given names.
 *
 * A .blend file with Grease Pencil drawings is kept as an asset of kind "drawing". What
 * Blender found in it is under `meta.drawing` (see python/blender/cartoon.py), and what the
 * studio calls it is under `meta.card`: the cast card. A card says whether the file is a
 * character, a set or a prop, the name scripts use, which drawing is which mouth shape,
 * and which looks and animations a shot may ask for. A shot can only place and direct a
 * cast member; it cannot draw anything, so a character is the same in every shot.
 */

// ---------- What Blender finds in a file ----------

export interface DrawingLayer {
  name: string;
  group: string | null;
  hidden: boolean;
  /** The frame numbers that hold a drawing. More than one means the layer swaps between drawings. */
  frames: number[];
  bone: string | null;
  masked: boolean;
}

export interface DrawingObject {
  name: string;
  parent: string | null;
  layers: DrawingLayer[];
  materials: string[];
  modifiers: string[];
  armature: string | null;
  /** Width and height in metres, as drawn. */
  size: [number, number];
  min: [number, number];
  max: [number, number];
  strokes: number;
  mouth: { layer: string; shapes: Record<string, number> } | null;
  blink: { layer: string; open: number; shut: number } | null;
  swaps: { layer: string; frames: number[] }[];
}

export interface DrawingInfo {
  blender: string;
  /** The Blender version the file was saved with. */
  savedWith: string;
  /** True when the file is from before Blender 4.3 and its drawings were converted on opening. */
  converted: boolean;
  fps: number;
  objects: DrawingObject[];
  armatures: { name: string; bones: string[] }[];
  actions: { name: string; start: number; end: number; frames: number; moves: string[]; paths: string[] }[];
  spots: { name: string; x: number; z: number }[];
  cameras: string[];
  meshes: number;
  warnings: string[];
  /** 3D cast members the file holds: figures built by the studio's kit (python/blender/pipeline_puppet.py). */
  puppets?: PuppetInfo[];
}

/** One 3D cast member in a file, as Blender reads it back. */
export interface PuppetInfo {
  /** The empty the whole figure hangs under: the card's object. */
  name: string;
  armature: string | null;
  bones: string[];
  parts: number;
  /** Width, depth and height in metres. */
  size: [number, number, number];
  min: [number, number, number];
  max: [number, number, number];
}

/** Read a .blend file with Blender. Throws with the reason when Blender is not set up or cannot open it. */
export async function inspectBlend(config: PipelineConfig, file: string): Promise<DrawingInfo> {
  const status = blenderStatus(config);
  if (!status.available) throw new Error(`A .blend file is read with Blender. ${status.why}`);
  const answer = await runBlender(config, { mode: "gp-inspect", file }, path.dirname(file), 300);
  if (!answer.ok) throw new Error(`Blender could not read the file: ${(answer.problems ?? ["no answer"]).join("; ")}`);
  const { ok: _ok, ...info } = answer;
  return info as unknown as DrawingInfo;
}

// ---------- The cast card ----------

/** The nine mouth shapes lip-sync uses, as Rhubarb Lip Sync names them. */
export const MOUTH_SHAPES = ["X", "A", "B", "C", "D", "E", "F", "G", "H"] as const;
export type MouthShape = (typeof MOUTH_SHAPES)[number];
export const MOUTH_GUIDE: Record<MouthShape, string> = {
  X: "At rest, not speaking",
  A: "Closed, for P, B and M",
  B: "Slightly open, teeth together, for K, S, T and EE",
  C: "Open, for EH and AE",
  D: "Wide open, for AA",
  E: "Rounded, for AO and ER",
  F: "Puckered, for OO and W",
  G: "Top teeth on the lower lip, for F and V",
  H: "Tongue up, for L",
};

export const CAST_ROLES = ["character", "set", "prop"] as const;
export type CastRole = (typeof CAST_ROLES)[number];

const lookName = z.string().regex(/^[a-z][a-z0-9-]{0,29}$/, "a look or animation is named in lower case, such as happy or wave");

/** How a cast member is made: a flat Grease Pencil drawing, or a 3D figure built from shapes with a skeleton. */
export const CAST_FORMS = ["drawn", "3d"] as const;
export type CastForm = (typeof CAST_FORMS)[number];

/** A 3D cast member's skeleton, as shots use it: what opens the mouth, what blinks, and its poses. */
export const RigSchema = z.object({
  /** The bone that opens the mouth: "rotate" swings a jaw down by `amount` degrees; "scale" makes the mouth `amount` times taller. */
  mouth: z.object({ bone: z.string().min(1), kind: z.enum(["rotate", "scale"]), amount: z.number() }).nullable().default(null),
  /** The bones of the eyes, squashed shut for a blink. */
  blink: z.object({ bones: z.array(z.string().min(1)).min(1) }).nullable().default(null),
  /** Each look by name: for each bone it turns, a quaternion (w, x, y, z) and a location (x, y, z) in the bone's own space. */
  poses: z.record(lookName, z.record(z.string().min(1), z.array(z.number()).min(4).max(7))).default({}),
});
export type Rig = z.infer<typeof RigSchema>;

export const CastCardSchema = z.object({
  role: z.enum(CAST_ROLES).default("character"),
  /** Drawn in Grease Pencil, or built in 3D. */
  form: z.enum(CAST_FORMS).default("drawn"),
  /** The name screenplays and shots use. Unique in a video. */
  name: z.string().trim().regex(/^[A-Za-z][A-Za-z0-9 _-]{0,29}$/, "a name of up to 30 letters, such as Pip or Old Tree"),
  /** The Grease Pencil object in the file that is the figure itself. */
  object: z.string().min(1),
  /** Who this is and how they talk, for whoever writes the story. */
  description: z.string().max(600).default(""),
  /** For a character: who speaks its lines. A Kokoro voice, or clone.<name>. Empty means the video's narrator. */
  voice: z.string().max(60).default(""),
  /** How tall it stands on the stage, in metres. Left out, it is as tall as it was drawn. */
  height: z.number().min(0.05).max(50).optional(),
  /** Which way the drawing faces as drawn. A shot flips it to face the other way. */
  facing: z.enum(["left", "right", "front"]).default("right"),
  /** The frame rate its animations were made at. */
  fps: z.number().min(1).max(120).default(24),
  /** Which drawing of which layer is each mouth shape. Null for a character that cannot lip-sync. */
  mouth: z.object({ layer: z.string().min(1), shapes: z.partialRecord(z.enum(MOUTH_SHAPES), z.number().int()) }).nullable().default(null),
  /** The eyes' open and shut drawings, for blinking. */
  blink: z.object({ layer: z.string().min(1), open: z.number().int(), shut: z.number().int() }).nullable().default(null),
  /** Poses and expressions a shot may ask for by name: each sets one drawing on one or more layers. */
  looks: z.record(lookName, z.record(z.string().min(1), z.number().int())).default({}),
  /** Saved animations a shot may play by name: each is an action in the file. */
  moves: z.record(lookName, z.object({ action: z.string().min(1), loop: z.boolean().default(false), about: z.string().max(120).default("") })).default({}),
  /** For a 3D cast member: its skeleton's mouth, blink and poses. Its looks are the poses. */
  rig: RigSchema.nullable().default(null),
  /** For a set: the places to stand, by name. On a 3D set, y is how far back and z how high (a seat, a stage). */
  spots: z.array(z.object({ name: z.string().min(1), x: z.number(), y: z.number().default(0), z: z.number() })).default([]),
  /** True once the person has looked at the sheet and agreed. Only approved members go on a stage. */
  approved: z.boolean().default(false),
});
export type CastCard = z.infer<typeof CastCardSchema>;
export type CastCardInput = z.input<typeof CastCardSchema>;

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").replace(/^([^a-z])/, "x$1").slice(0, 30) || "look";

/** The main Grease Pencil object of a file: the one with the most layers. */
export function mainObject(info: DrawingInfo, name?: string): DrawingObject | undefined {
  return info.objects.find((o) => o.name === name) ?? [...info.objects].sort((a, b) => b.layers.length - a.layers.length)[0];
}

/**
 * A first card for a file, from what Blender found: a set when the drawing is wide or the
 * file names places to stand, otherwise a character with its mouth and eyes guessed from
 * the layer names, and a look for every other drawing a layer can swap to. The person, or
 * Claude looking at the sheet, gives the looks their real names.
 */
export function suggestCard(info: DrawingInfo, label: string): CastCard | undefined {
  const obj = mainObject(info);
  if (!obj) return undefined;
  // A file called "pip.blend" is most likely Pip.
  const name = (label.replace(/[^A-Za-z0-9 _-]+/g, " ").trim().replace(/^[^A-Za-z]+/, "") || obj.name).slice(0, 30).replace(/^[a-z]/, (c) => c.toUpperCase());
  const role: CastRole = info.spots.length || obj.size[0] > 8 ? "set" : obj.swaps.length || info.actions.length || obj.size[1] > 0.6 ? "character" : "prop";
  const looks: Record<string, Record<string, number>> = {};
  if (role !== "set") {
    for (const swap of obj.swaps) {
      if (swap.layer === obj.mouth?.layer) continue;
      for (const frame of swap.frames.slice(1)) looks[slug(`${swap.layer}-${frame}`)] = { [swap.layer]: frame };
    }
  }
  const moves: CastCard["moves"] = {};
  for (const action of info.actions) moves[slug(action.name)] = { action: action.name, loop: false, about: "" };
  return CastCardSchema.parse({
    role,
    name: /^[A-Za-z]/.test(name) ? name : obj.name,
    object: obj.name,
    fps: info.fps,
    mouth: role === "character" ? obj.mouth : null,
    blink: role === "character" ? obj.blink : null,
    looks,
    moves: role === "set" ? {} : moves,
    spots: role === "set" ? info.spots : [],
  });
}

/** What is wrong with a card for the file it describes. Empty when it fits. */
export function cardProblems(card: CastCard, info: DrawingInfo): string[] {
  if (card.form === "3d") return puppetProblems(card, info);
  const problems: string[] = [];
  const obj = info.objects.find((o) => o.name === card.object);
  if (!obj) return [`object: the file has no Grease Pencil object called "${card.object}". It has: ${info.objects.map((o) => o.name).join(", ") || "none"}.`];
  const layers = new Map(obj.layers.map((l) => [l.name, l]));
  const drawing = (where: string, layer: string, frame: number) => {
    const found = layers.get(layer);
    if (!found) problems.push(`${where}: there is no layer called "${layer}". The layers: ${obj.layers.map((l) => l.name).join(", ")}.`);
    else if (!found.frames.includes(frame)) problems.push(`${where}: the layer "${layer}" has no drawing on frame ${frame}. Its drawings are on frames ${found.frames.join(", ")}.`);
    else if (found.frames.length < 2) problems.push(`${where}: the layer "${layer}" has one drawing, so there is nothing to switch.`);
  };
  if (card.mouth) for (const [shape, frame] of Object.entries(card.mouth.shapes)) drawing(`mouth.${shape}`, card.mouth.layer, frame as number);
  if (card.mouth && !Object.keys(card.mouth.shapes).length) problems.push("mouth: give at least one mouth shape, or leave the mouth out.");
  if (card.blink) {
    drawing("blink.open", card.blink.layer, card.blink.open);
    drawing("blink.shut", card.blink.layer, card.blink.shut);
  }
  for (const [name, picks] of Object.entries(card.looks)) {
    if (!Object.keys(picks).length) problems.push(`looks.${name}: a look sets at least one layer's drawing.`);
    for (const [layer, frame] of Object.entries(picks)) drawing(`looks.${name}`, layer, frame);
  }
  const actions = new Set(info.actions.map((a) => a.name));
  for (const [name, move] of Object.entries(card.moves)) {
    if (!actions.has(move.action)) problems.push(`moves.${name}: the file has no saved animation called "${move.action}". It has: ${[...actions].join(", ") || "none"}.`);
  }
  return problems;
}

/** The 3D figure a card describes, in the file Blender read. */
export const puppetOf = (info: DrawingInfo, card: Pick<CastCard, "object">): PuppetInfo | undefined => (info.puppets ?? []).find((p) => p.name === card.object) ?? (info.puppets ?? [])[0];

/** What is wrong with a 3D cast member's card for its file. */
function puppetProblems(card: CastCard, info: DrawingInfo): string[] {
  const problems: string[] = [];
  const puppet = (info.puppets ?? []).find((p) => p.name === card.object);
  if (!puppet) return [`object: the file has no 3D figure called "${card.object}". It has: ${(info.puppets ?? []).map((p) => p.name).join(", ") || "none"}.`];
  const bones = new Set(puppet.bones);
  const rig = card.rig;
  if (Object.keys(card.looks).length) problems.push("looks: a 3D cast member's looks are its poses, under rig.poses.");
  if (rig?.mouth && !bones.has(rig.mouth.bone)) problems.push(`rig.mouth: there is no bone called "${rig.mouth.bone}".`);
  for (const bone of rig?.blink?.bones ?? []) if (!bones.has(bone)) problems.push(`rig.blink: there is no bone called "${bone}".`);
  for (const [name, pose] of Object.entries(rig?.poses ?? {})) for (const bone of Object.keys(pose)) if (!bones.has(bone)) problems.push(`rig.poses.${name}: there is no bone called "${bone}".`);
  const actions = new Set(info.actions.map((a) => a.name));
  for (const [name, move] of Object.entries(card.moves)) if (!actions.has(move.action)) problems.push(`moves.${name}: the file has no move called "${move.action}". It has: ${[...actions].join(", ") || "none"}.`);
  return problems;
}

/** A cast member's looks by name, drawn or 3D. */
export const looksOf = (card: CastCard): string[] => (card.form === "3d" ? Object.keys(card.rig?.poses ?? {}) : Object.keys(card.looks));

// ---------- The cast of a video ----------

export interface CastMember {
  assetId: string;
  /** The file, as a full path. */
  file: string;
  sha: string;
  label: string;
  card: CastCard;
  info: DrawingInfo;
}

export const drawingInfo = (asset: Pick<Asset, "meta">): DrawingInfo | undefined => asset.meta.drawing as DrawingInfo | undefined;

export function cardOf(asset: Pick<Asset, "meta">): CastCard | undefined {
  const parsed = CastCardSchema.safeParse(asset.meta.card);
  return parsed.success ? parsed.data : undefined;
}

/** Every Grease Pencil file of a video that has a card, approved or not. */
export function listCast(studio: Studio, projectId: string): CastMember[] {
  const p = projectPaths(studio, getProject(studio, projectId));
  return listAssets(studio, projectId, "drawing").flatMap((asset) => {
    const info = drawingInfo(asset);
    const card = cardOf(asset);
    return info && card ? [{ assetId: asset.id, file: p.abs(asset.path), sha: asset.sha256, label: asset.label, card, info }] : [];
  });
}

/** A cast member by the name shots use. Names are matched without regard to case. */
export function findCast(studio: Studio, projectId: string, name: string): CastMember | undefined {
  return listCast(studio, projectId).find((m) => m.card.name.toLowerCase() === name.trim().toLowerCase());
}

/** Change a file's card. Whatever changes what it is or does takes the person's approval back. */
export function saveCard(studio: Studio, assetId: string, input: CastCardInput, opts: { approve?: boolean } = {}): { ok: true; card: CastCard } | { ok: false; problems: string[] } {
  const asset = getAsset(studio, assetId);
  const info = drawingInfo(asset);
  if (!info) return { ok: false, problems: [`"${asset.label}" is not a cast member's file.`] };
  const parsed = CastCardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".") || "(card)"}: ${i.message}`) };
  const card = parsed.data;
  const problems = cardProblems(card, info);
  const twin = listCast(studio, asset.projectId).find((m) => m.assetId !== assetId && m.card.name.toLowerCase() === card.name.toLowerCase());
  if (twin) problems.push(`name: "${twin.label}" is already called ${twin.card.name}. Two cast members cannot share a name.`);
  if (problems.length) return { ok: false, problems };
  const before = cardOf(asset);
  const { approved: _a, ...now } = card;
  const { approved: _b, ...was } = before ?? ({} as CastCard);
  const same = JSON.stringify(now) === JSON.stringify(was);
  card.approved = opts.approve ?? (same ? Boolean(before?.approved) : false);
  updateAsset(studio, assetId, { meta: { card } });
  studio.emit("cast.changed", { projectId: asset.projectId, targetId: assetId });
  return { ok: true, card };
}

export function approveCard(studio: Studio, assetId: string, approved = true): CastCard {
  const asset = getAsset(studio, assetId);
  const card = cardOf(asset);
  if (!card) throw new Error(`"${asset.label}" has no cast card yet.`);
  updateAsset(studio, assetId, { meta: { card: { ...card, approved } } });
  studio.emit("cast.changed", { projectId: asset.projectId, targetId: assetId });
  return { ...card, approved };
}

/** What a writer or a shot builder is told about one cast member. */
export function castSummary(member: CastMember) {
  if (member.card.form === "3d") return puppetSummary(member);
  const { card, info } = member;
  const obj = mainObject(info, card.object);
  const base = { name: card.name, role: card.role, assetId: member.assetId, approved: card.approved, ...(card.description ? { about: card.description } : {}) };
  if (card.role === "set") return { ...base, spots: card.spots, widthM: obj?.size[0], howToUse: `s.set("${card.name}") puts it up behind everyone. Its spots are places to stand: s.actor("<name>", at="<spot>").` };
  return {
    ...base,
    ...(card.role === "character" ? { voice: card.voice || "the narrator's", canLipSync: Boolean(card.mouth), mouthShapes: card.mouth ? Object.keys(card.mouth.shapes).length : 0, blinks: Boolean(card.blink) } : {}),
    drawnFacing: card.facing,
    heightM: card.height ?? obj?.size[1],
    looks: Object.keys(card.looks),
    animations: Object.fromEntries(Object.entries(card.moves).map(([name, m]) => [name, m.about || `plays "${m.action}"${m.loop ? ", loops" : ""}`])),
    howToUse:
      card.role === "character"
        ? `${card.name.toLowerCase().replace(/[^a-z]/g, "_")} = s.actor("${card.name}", at="<spot>"). Then .look("<look>", at=...), .play("<animation>", at=...), .move_to("<spot>", start, end), .face("left" | "right", at). Its mouth follows its lines and it blinks without being asked. It can only do what is listed here: never draw, recolour or stretch it.`
        : `s.prop("${card.name}", at="<spot or x>") places it. It can .move_to(), .hide(), .show() and take its looks.`,
  };
}

/** What a writer or a shot builder is told about one 3D cast member. */
function puppetSummary(member: CastMember) {
  const { card, info } = member;
  const puppet = puppetOf(info, card);
  const base = { name: card.name, role: card.role, form: "3d" as const, assetId: member.assetId, approved: card.approved, ...(card.description ? { about: card.description } : {}) };
  if (card.role === "set") {
    return { ...base, spots: card.spots.map((s) => ({ name: s.name, x: s.x, y: s.y, z: s.z })), widthM: puppet?.size[0], depthM: puppet?.size[1], howToUse: `s.set("${card.name}") puts it up. Its spots are places to stand (a spot with z above 0 is a seat or a raised floor: s.actor("<name>", at="<spot>", sitting=True) to sit there).` };
  }
  const v = card.name.toLowerCase().replace(/[^a-z]/g, "_");
  return {
    ...base,
    ...(card.role === "character" ? { voice: card.voice || "the narrator's", canLipSync: Boolean(card.rig?.mouth), blinks: Boolean(card.rig?.blink), canSit: Boolean(card.rig?.poses?.sit) } : {}),
    heightM: card.height ?? puppet?.size[2],
    looks: looksOf(card),
    animations: Object.fromEntries(Object.entries(card.moves).map(([name, m]) => [name, m.about || `plays "${m.action}"${m.loop ? ", loops" : ""}`])),
    howToUse:
      card.role === "character"
        ? `${v} = s.actor("${card.name}", at="<spot>", facing="<someone, a spot, front, left or right>"). Then .look("<look>", at=...), .play("<animation>", at=..., until=..., repeat=True), .move_to("<spot>", start, end), .face(<someone or a direction>, at), .turn_head(<someone>, at), .sit(at), .stand(at), .hold(<prop>, at, until). Its mouth follows its lines and it blinks without being asked. It can only do what is listed here: never rebuild, recolour or stretch it.`
        : `s.prop("${card.name}", at=(x, y, z)) places it. It can .move_to(), .face(), .hide() and .show(), and a character can .hold() it.`,
  };
}

// ---------- The sheet ----------

export interface SheetPicture {
  file: string;
  caption: string;
  /** For a drawing of a swap layer: the layer and the frame it is on. */
  layer?: string;
  frame?: number;
}

const SHEET_TILE = 360;
const safe = (text: string) => text.replace(/[^A-Za-z0-9_-]+/g, "_");

/**
 * The pictures a cast member is approved from: the whole figure, and each drawing of every
 * layer that swaps. Rendered once per file and kept in the project's work folder.
 */
export async function castSheet(studio: Studio, assetId: string): Promise<SheetPicture[]> {
  const asset = getAsset(studio, assetId);
  const info = drawingInfo(asset);
  if (!info) throw new Error(`"${asset.label}" is not a cast member's file.`);
  const card = cardOf(asset);
  if (card?.form === "3d") return (await puppetSheet(studio, asset, card)).pictures;
  const obj = mainObject(info, cardOf(asset)?.object);
  if (!obj) throw new Error(`"${asset.label}" has no Grease Pencil object.`);
  const p = projectPaths(studio, getProject(studio, asset.projectId));
  const dir = path.join(p.work, "cast", `${asset.sha256.slice(0, 16)}-${safe(obj.name)}`);
  const wanted: SheetPicture[] = [
    { file: path.join(dir, "whole.png"), caption: `${asset.label}, as drawn` },
    ...obj.swaps.flatMap((s) => s.frames.map((frame) => ({ file: path.join(dir, `${safe(s.layer)}-${frame}.png`), caption: `Layer "${s.layer}", the drawing on frame ${frame}`, layer: s.layer, frame }))),
  ];
  if (wanted.every((w) => fs.existsSync(w.file))) return wanted;
  if (!eeveeWorks(studio.config)) throw new Error("Grease Pencil is drawn by Blender's Eevee, which needs a graphics card with working drivers, and Blender found none it can draw with on this computer.");
  const answer = await runBlender(studio.config, { mode: "gp-sheet", file: p.abs(asset.path), object: obj.name, outDir: dir, size: SHEET_TILE }, dir, 900);
  if (!answer.ok) throw new Error(`Blender could not draw the sheet: ${(answer.problems ?? ["no pictures were written"]).join("; ")}`);
  return wanted.filter((w) => fs.existsSync(w.file));
}

/** The sheet as few pictures, for Claude to look at: the whole figure, and one strip per swap layer. */
/**
 * The pictures a 3D cast member is approved from: four sides, each look, partway through each
 * move, the mouth open and the eyes shut; and the same laid out on a few sheets for Claude.
 * Drawn by Eevee where it works and by Cycles where it does not, since the cartoon look needs no lights.
 */
async function puppetSheet(studio: Studio, asset: Asset, card: CastCard): Promise<{ pictures: SheetPicture[]; sheets: { file: string; caption: string }[] }> {
  const p = projectPaths(studio, getProject(studio, asset.projectId));
  // The card is part of the key: its poses are drawn from it, so a changed pose draws the sheet again.
  const key = createHash("sha1").update(asset.sha256).update(JSON.stringify({ rig: card.rig, moves: card.moves, role: card.role })).digest("hex").slice(0, 16);
  const dir = path.join(p.work, "cast", `3d-${key}`);
  const index = path.join(dir, "sheet.json");
  if (!fs.existsSync(index)) {
    const engine = eeveeWorks(studio.config) ? "eevee" : "cycles";
    const answer = await runBlender(studio.config, { mode: "puppet-sheet", file: p.abs(asset.path), card, outDir: dir, size: SHEET_TILE, engine }, dir, 900);
    if (!answer.ok) throw new Error(`Blender could not draw the sheet: ${(answer.problems ?? ["no pictures were written"]).join("; ")}`);
    fs.writeFileSync(index, JSON.stringify({ pictures: answer.pictures, sheets: answer.sheets }));
  }
  const kept = JSON.parse(fs.readFileSync(index, "utf8")) as { pictures: { file: string; caption: string }[]; sheets: { file: string; caption: string }[] };
  const pictures = kept.pictures.map((pic) => ({ file: path.join(dir, pic.file), caption: `${card.name}, ${pic.caption}` })).filter((pic) => fs.existsSync(pic.file));
  const sheets = kept.sheets.map((sh) => ({ file: path.join(dir, sh.file), caption: `${card.name}: ${sh.caption}` })).filter((sh) => fs.existsSync(sh.file));
  return { pictures, sheets };
}

export async function castSheetStrips(studio: Studio, assetId: string): Promise<{ file: string; caption: string }[]> {
  const asset = getAsset(studio, assetId);
  const card = cardOf(asset);
  if (card?.form === "3d") return (await puppetSheet(studio, asset, card)).sheets;
  const pictures = await castSheet(studio, assetId);
  const out: { file: string; caption: string }[] = [];
  const whole = pictures.find((p) => !p.layer);
  if (whole) out.push({ file: whole.file, caption: whole.caption });
  const layers = [...new Set(pictures.flatMap((p) => (p.layer ? [p.layer] : [])))];
  for (const layer of layers) {
    const tiles = pictures.filter((p) => p.layer === layer);
    const strip = path.join(path.dirname(tiles[0]!.file), `strip-${safe(layer)}.png`);
    if (!fs.existsSync(strip)) {
      if (tiles.length === 1) fs.copyFileSync(tiles[0]!.file, strip);
      else {
        // Every picture of a layer is a square of the same size, so they are laid out on a grid by position.
        const layout = tiles.map((_, n) => `${(n % 6) * SHEET_TILE}_${Math.floor(n / 6) * SHEET_TILE}`).join("|");
        await ffmpeg(["-y", ...tiles.flatMap((t) => ["-i", t.file]), "-filter_complex", `${tiles.map((_, n) => `[${n}:v]`).join("")}xstack=inputs=${tiles.length}:layout=${layout}:fill=white`, "-frames:v", "1", strip]);
      }
    }
    out.push({ file: strip, caption: `Layer "${layer}": its drawings from left to right${tiles.length > 6 ? ", row after row," : ""} are on frames ${tiles.map((t) => t.frame).join(", ")}` });
  }
  return out;
}

// ---------- Lip-sync ----------

export interface MouthCue {
  /** Seconds from the start of the scene. */
  atSec: number;
  shape: MouthShape;
}

const VOWEL_SHAPES: [RegExp, MouthShape][] = [
  [/^(oo|ou|ew|ue|u(?=[^aeiou]|$)|w)/, "F"],
  [/^(oa|ow|aw|au|o|er|ur|ir)/, "E"],
  [/^(ee|ea|ie|ei|e(?=$)|i|y|e)/, "B"],
  [/^(a|ah)/, "D"],
];

/** The mouth shapes of one written word, in the order they are said. A rough reading of English spelling, which is enough for a cartoon mouth. */
export function wordShapes(word: string): MouthShape[] {
  const text = word.toLowerCase().replace(/[^a-z']/g, "");
  const out: MouthShape[] = [];
  const add = (s: MouthShape) => {
    if (out.at(-1) !== s) out.push(s);
  };
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    if (/^[pbm]/.test(rest)) {
      add("A");
      i += 1;
    } else if (/^(ph|f|v)/.test(rest)) {
      add("G");
      i += rest.startsWith("ph") ? 2 : 1;
    } else if (/^l/.test(rest)) {
      add("H");
      i += 1;
    } else if (/^(th|sh|ch|[kgcsztdnjxqrh'])/.test(rest)) {
      // Consonants made behind the teeth barely move the lips: one shape for a run of them.
      add("B");
      i += /^(th|sh|ch)/.test(rest) ? 2 : 1;
    } else {
      const vowel = VOWEL_SHAPES.find(([re]) => re.test(rest));
      const length = vowel ? rest.match(vowel[0])![0].length : 1;
      // A silent e at the end of a word is not said.
      if (!(rest === "e" && out.length > 1)) add(vowel ? vowel[1] : "C");
      i += Math.max(1, length);
    }
  }
  if (out.length === 0) out.push("C");
  // An open vowel somewhere keeps the mouth from chattering through shut shapes only.
  if (!out.some((s) => s === "C" || s === "D" || s === "E" || s === "F")) out.splice(Math.min(1, out.length), 0, "C");
  return out;
}

/**
 * When a speaker's mouth takes which shape, from the time of each word. Between words that
 * are close the mouth stays in motion; after a pause it rests. A mouth changes shape at
 * most about twelve times a second, as a drawn one would.
 */
export function mouthCues(words: TimedWord[], opts: { minHoldSec?: number; restAfterSec?: number } = {}): MouthCue[] {
  const hold = opts.minHoldSec ?? 0.07;
  const restAfter = opts.restAfterSec ?? 0.14;
  const cues: MouthCue[] = [];
  const push = (atSec: number, shape: MouthShape) => {
    const last = cues.at(-1);
    if (last && last.shape === shape) return;
    if (last && atSec - last.atSec < hold) {
      // Too soon after the last change: a closed shape wins, because a missed P, B or M is what the eye catches.
      if (shape === "A" || shape === "G") cues[cues.length - 1] = { atSec: last.atSec, shape };
      return;
    }
    cues.push({ atSec: Math.round(atSec * 1000) / 1000, shape });
  };
  words.forEach((word, i) => {
    const length = Math.max(0.04, word.endSec - word.startSec);
    const shapes = wordShapes(word.text);
    shapes.forEach((shape, k) => push(word.startSec + (length * k) / shapes.length, shape));
    const next = words[i + 1];
    if (!next || next.startSec - word.endSec > restAfter) push(word.endSec, "X");
  });
  return cues;
}

/** A track's words with the line each belongs to, as voice.ts records them for a scene with dialogue. */
export type LineWord = TimedWord & { line?: number };

/** When each line of a scene is spoken, from the words of its recording. */
export function lineTimes(lines: Line[], words: LineWord[], track: { speechStartSec: number; speechEndSec: number }): { speaker: string; text: string; mood?: string; startSec: number; endSec: number }[] {
  return lines.map((line, i) => {
    const own = lines.length === 1 ? words : words.filter((w) => w.line === i);
    const startSec = own.length ? own[0]!.startSec : track.speechStartSec;
    const endSec = own.length ? own.at(-1)!.endSec : track.speechEndSec;
    return { speaker: line.speaker, text: line.text, ...(line.mood ? { mood: line.mood } : {}), startSec, endSec };
  });
}

/** Each speaking character's mouth through a scene, in frames, as the stage reads it. */
export function sceneMouths(lines: Line[], words: LineWord[], fps: number): Record<string, { frame: number; shape: MouthShape }[]> {
  const out: Record<string, { frame: number; shape: MouthShape }[]> = {};
  lines.forEach((line, i) => {
    if (isNarrator(line.speaker)) return;
    const own = lines.length === 1 ? words : words.filter((w) => w.line === i);
    const cues = mouthCues(own).map((c) => ({ frame: Math.round(c.atSec * fps), shape: c.shape }));
    out[line.speaker] = [...(out[line.speaker] ?? []), ...cues];
  });
  return out;
}

/** The voice a line is spoken in: its speaker's own when the cast gives one, otherwise the scene's narrator. */
export function speakerVoice(studio: Studio, projectId: string, speaker: string): string | undefined {
  if (isNarrator(speaker)) return undefined;
  return findCast(studio, projectId, speaker)?.card.voice || undefined;
}
