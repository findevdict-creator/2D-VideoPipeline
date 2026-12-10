/**
 * Settings in layers. A setting's value comes from the nearest level that sets it:
 *
 *   scene  >  video  >  project  >  channel  >  studio  >  pipeline.config.json  >  built-in default
 *
 * Each level stores only what was changed there, as a tree shaped like the settings
 * themselves, so a value nobody touched follows the level above when that changes.
 *
 * A word on names, as in store/groups.ts: what the person calls a project is a "group" in
 * the code, and the table called "projects" holds videos. Levels here use the person's words.
 * A channel holds projects: see store/channels.ts. A video in no project belongs to the
 * first channel, so it has a channel too.
 */
import type { PipelineConfig } from "../../config.js";
import { nowIso } from "../ids.js";
import { CLAUDE_STAGES, ProjectSettingsSchema, type ProjectSettings } from "../model/project.js";
import type { Studio } from "../studio.js";

export const LEVELS = ["studio", "channel", "project", "video", "scene"] as const;
export type Level = (typeof LEVELS)[number];
/** Where a value comes from: a level, the config file, or the built-in default. */
export type Origin = Level | "file" | "default";

export type Tree = { [key: string]: unknown };

export const isTree = (v: unknown): v is Tree => typeof v === "object" && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `over` laid on `base`. Trees merge; every other value, lists included, replaces. */
export function deepMerge(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) continue;
    out[key] = isTree(value) && isTree(out[key]) ? deepMerge(out[key] as Tree, value) : isTree(value) ? deepMerge({}, value) : value;
  }
  return out;
}

export function getPath(tree: Tree, key: string): unknown {
  let at: unknown = tree;
  for (const part of key.split(".")) {
    if (!isTree(at) || !(part in at)) return undefined;
    at = at[part];
  }
  return at;
}

/** A copy of the tree with one value set. */
export function setPath(tree: Tree, key: string, value: unknown): Tree {
  const [head, ...rest] = key.split(".");
  if (!rest.length) return { ...tree, [head!]: value };
  return { ...tree, [head!]: setPath(isTree(tree[head!]) ? (tree[head!] as Tree) : {}, rest.join("."), value) };
}

/** A copy of the tree without one value. Branches left empty are removed too. */
export function unsetPath(tree: Tree, key: string): Tree {
  const [head, ...rest] = key.split(".");
  if (!(head! in tree)) return tree;
  const { [head!]: at, ...others } = tree;
  if (!rest.length || !isTree(at)) return others;
  const inner = unsetPath(at, rest.join("."));
  return Object.keys(inner).length ? { ...others, [head!]: inner } : others;
}

/** The keys of every value in a tree, as dotted paths: { voice: { pace: "slow" } } gives ["voice.pace"]. */
export function leafKeys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => (isTree(value) ? leafKeys(value, `${prefix}${key}.`) : [`${prefix}${key}`]));
}

/** The part of `patch` that says something different from `current`. */
export function diffLeaves(patch: Tree, current: Tree): Tree {
  let out: Tree = {};
  for (const key of leafKeys(patch)) {
    const value = getPath(patch, key);
    if (value !== undefined && !same(value, getPath(current, key))) out = setPath(out, key, value);
  }
  return out;
}

/** What pipeline.config.json says about settings that can also be set in the studio. */
export function configTree(config: PipelineConfig): Tree {
  const { voice, render, animator, studio } = config;
  const fromFile: Tree = {
    voice: { kokoroVoice: voice.voice, speed: voice.speed, padBeforeSec: voice.padBeforeSec, padAfterSec: voice.padAfterSec },
    captions: render.captions.enabled,
    captionStyle: { fontSize: render.captions.fontSize, position: render.captions.position, highlight: render.captions.highlight, combineWithinMs: render.captions.combineWithinMs },
    transitionSec: render.transitionSec,
    music: { volume: render.music.volume },
    images: { maxPerVideo: studio.images.maxPerProject },
    quality: { crf: render.crf, previewCrf: render.previewCrf, previewScale: render.previewScale, stillScale: render.stillScale, stillsPerScene: animator.stillsPerScene },
  };
  // One model named for the whole file is every stage's model, unless "settings" names one for a stage.
  if (config.fileModel) fromFile.claude = Object.fromEntries(CLAUDE_STAGES.map((s) => [s, { model: config.fileModel }]));
  return deepMerge(fromFile, config.settings ?? {});
}

const DEFAULTS = ProjectSettingsSchema.parse({}) as unknown as Tree;

// ---------- Stored layers ----------

const targetOf = (level: Level, id: string) => (level === "studio" ? "" : id);

export function readLayer(studio: Studio, level: Level, id = ""): Tree {
  const row = studio.db.get<{ values_json: string }>("SELECT values_json FROM settings_layers WHERE scope = ? AND target_id = ?", [level, targetOf(level, id)]);
  if (!row) return {};
  try {
    const parsed: unknown = JSON.parse(row.values_json);
    return isTree(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLayer(studio: Studio, level: Level, id: string, values: Tree): void {
  const target = targetOf(level, id);
  if (!leafKeys(values).length) {
    studio.db.run("DELETE FROM settings_layers WHERE scope = ? AND target_id = ?", [level, target]);
    return;
  }
  studio.db.run(
    "INSERT INTO settings_layers (scope, target_id, values_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (scope, target_id) DO UPDATE SET values_json = excluded.values_json, updated_at = excluded.updated_at",
    [level, target, JSON.stringify(values), nowIso()],
  );
}

// ---------- Resolving ----------

export interface Layer {
  origin: Origin;
  values: Tree;
}

/** What a set of settings is for. Each field that is given adds its level. */
export interface SettingsTarget {
  /** The channel. Without it, the channel of the project, or the first channel for a video in none. */
  channelId?: string | null;
  /** The project (in code: group) a video is in. */
  groupId?: string | null;
  /** The video. */
  projectId?: string | null;
  sceneId?: string | null;
}

/** The layers that apply to a target, lowest priority first. */
export function layersFor(studio: Studio, target: SettingsTarget = {}): Layer[] {
  const layers: Layer[] = [
    { origin: "default", values: DEFAULTS },
    { origin: "file", values: configTree(studio.config) },
    { origin: "studio", values: readLayer(studio, "studio") },
  ];
  const channelId = target.channelId ?? (target.groupId ? channelOfGroup(studio, target.groupId) : target.projectId || target.sceneId ? firstChannelId(studio) : null);
  if (channelId) layers.push({ origin: "channel", values: readLayer(studio, "channel", channelId) });
  if (target.groupId) layers.push({ origin: "project", values: readLayer(studio, "project", target.groupId) });
  if (target.projectId) layers.push({ origin: "video", values: readLayer(studio, "video", target.projectId) });
  if (target.sceneId) layers.push({ origin: "scene", values: readLayer(studio, "scene", target.sceneId) });
  return layers;
}

/**
 * The settings a stack of layers adds up to. A layer that no longer fits (a value an older
 * version allowed, say) is left out instead of stopping everything that reads settings.
 */
export function resolveLayers(layers: Layer[]): ProjectSettings {
  let merged: Tree = {};
  let settings = ProjectSettingsSchema.parse({});
  for (const layer of layers) {
    const next = deepMerge(merged, layer.values);
    const parsed = ProjectSettingsSchema.safeParse(next);
    if (!parsed.success) continue;
    merged = next;
    settings = parsed.data;
  }
  return settings;
}

export const settingsFor = (studio: Studio, target: SettingsTarget = {}): ProjectSettings => resolveLayers(layersFor(studio, target));

/** Which level a value comes from. */
export function originOf(layers: Layer[], key: string): Origin {
  for (let i = layers.length - 1; i > 0; i--) {
    const value = getPath(layers[i]!.values, key);
    if (value === undefined) continue;
    // The config file names every value it knows, so one equal to the default is not a choice made there.
    if (layers[i]!.origin === "file" && same(value, getPath(DEFAULTS, key))) continue;
    return layers[i]!.origin;
  }
  return "default";
}

/** The group a video belongs to, read directly so this file needs nothing from the stores. */
export function groupOfVideo(studio: Studio, projectId: string): string | null {
  return studio.db.get<{ group_id: string | null }>("SELECT group_id FROM projects WHERE id = ?", [projectId])?.group_id ?? null;
}

/** The channel a project is in, read directly so this file needs nothing from the stores. */
export function channelOfGroup(studio: Studio, groupId: string): string | null {
  return studio.db.get<{ channel_id: string | null }>("SELECT channel_id FROM project_groups WHERE id = ?", [groupId])?.channel_id ?? firstChannelId(studio);
}

/** The first channel: where projects made before channels went, and where a video in no project belongs. */
export function firstChannelId(studio: Studio): string | null {
  return studio.db.get<{ id: string }>("SELECT id FROM channels ORDER BY created_at, rowid LIMIT 1")?.id ?? null;
}

/** The channel a video belongs to: its project's, or the first channel for a video in no project. */
export function channelOfVideo(studio: Studio, projectId: string): string | null {
  const groupId = groupOfVideo(studio, projectId);
  return groupId ? channelOfGroup(studio, groupId) : firstChannelId(studio);
}

/** The full target of a scene: its video and that video's project. */
export function targetOfScene(studio: Studio, sceneId: string): Required<SettingsTarget> {
  const row = studio.db.get<{ project_id: string }>("SELECT project_id FROM scenes WHERE id = ?", [sceneId]);
  if (!row) throw new Error(`No scene with the id "${sceneId}"`);
  const groupId = groupOfVideo(studio, row.project_id);
  return { channelId: groupId ? channelOfGroup(studio, groupId) : firstChannelId(studio), groupId, projectId: row.project_id, sceneId };
}

/** A scene's settings: its own on top of its video's. */
export const sceneSettings = (studio: Studio, sceneId: string): ProjectSettings => settingsFor(studio, targetOfScene(studio, sceneId));

/**
 * Before settings had layers, every video kept a full copy of its own. Turn each copy into
 * a layer that holds only what differs from the studio's settings, so the rest is inherited
 * from now on. Runs once per workspace.
 */
export function migrateVideoSettings(studio: Studio): void {
  const MARK = "settings-layers-from-videos";
  if (studio.db.get("SELECT 1 FROM schema_migrations WHERE name = ?", [MARK])) return;
  studio.db.tx(() => {
    if (studio.db.get("SELECT 1 FROM schema_migrations WHERE name = ?", [MARK])) return;
    const inherited = resolveLayers(layersFor(studio)) as unknown as Tree;
    for (const row of studio.db.all<{ id: string; settings_json: string }>("SELECT id, settings_json FROM projects")) {
      if (studio.db.get("SELECT 1 FROM settings_layers WHERE scope = 'video' AND target_id = ?", [row.id])) continue;
      let stored: unknown;
      try {
        stored = JSON.parse(row.settings_json);
      } catch {
        continue;
      }
      if (isTree(stored)) writeLayer(studio, "video", row.id, diffLeaves(stored, inherited));
    }
    studio.db.run("INSERT INTO schema_migrations (name, applied_at) VALUES (?, ?)", [MARK, nowIso()]);
  });
}
