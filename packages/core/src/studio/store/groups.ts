/**
 * Projects, as the person sees them: a project groups videos, and holds assets that every
 * video in it can use.
 *
 * A word on names. The table and type called "project" hold one video; that name is older
 * than this file. What the person calls a project is a "group" in the code. Each group has
 * a library: a hidden row of kind "library" in the projects table, so that a shared file
 * is added, described, marked as a reference and prepared exactly like a video's own file.
 * A shared asset is copied into each video of the group, which keeps a video's folder
 * complete in itself: nothing a scene draws lives outside it.
 */
import fs from "node:fs";
import { slugify } from "../../production.js";
import { newId, nowIso } from "../ids.js";
import type { Studio } from "../studio.js";
import { channelOfLibrary, channelVideoIds, copiedToVideos, defaultChannel, findChannelLibrary, getChannel, listChannels } from "./channels.js";
import { findAsset, getAsset, importAsset, listAssets, listProjectReferences, setProjectReference, updateAsset, type Asset } from "./assets.js";
import { fromRow, fromRows } from "./mapping.js";
import { createProject, getProject, projectPaths, type Project } from "./projects.js";
import { channelOfVideo } from "./settingsLayers.js";

export interface Group {
  id: string;
  slug: string;
  name: string;
  description: string;
  /** The channel the project is in. */
  channelId: string;
  createdAt: string;
  updatedAt: string;
}

export function listGroups(studio: Studio): Group[] {
  return fromRows<Group>(studio.db.all("SELECT * FROM project_groups ORDER BY created_at DESC, rowid DESC"));
}

export function getGroup(studio: Studio, idOrSlug: string): Group {
  const group = fromRow<Group>(studio.db.get("SELECT * FROM project_groups WHERE id = ? OR slug = ?", [idOrSlug, idOrSlug]));
  if (!group) throw new Error(`No project called "${idOrSlug}"`);
  return group;
}

/** Make a project in a channel. Without a channel, it goes into the first one. */
export function createGroup(studio: Studio, input: { name: string; description?: string; channelId?: string | null }): Group {
  const name = (input.name ?? "").trim();
  if (name.length < 2) throw new Error("Give the project a name of at least two letters.");
  if (name.length > 120) throw new Error("A project's name is at most 120 characters.");
  const base = slugify(name, 6) || "project";
  let slug = base;
  for (let n = 2; studio.db.get("SELECT 1 FROM project_groups WHERE slug = ?", [slug]); n++) slug = `${base}-${n}`;
  const channel = input.channelId ? getChannel(studio, input.channelId) : defaultChannel(studio);
  const id = newId("grp");
  const stamp = nowIso();
  studio.db.run("INSERT INTO project_groups (id, slug, name, description, channel_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [id, slug, name, (input.description ?? "").trim(), channel.id, stamp, stamp]);
  studio.emit("group.changed", { targetId: id });
  return getGroup(studio, id);
}

export function updateGroup(studio: Studio, idOrSlug: string, patch: { name?: string; description?: string }): Group {
  const group = getGroup(studio, idOrSlug);
  const name = patch.name === undefined ? group.name : patch.name.trim();
  if (name.length < 2) throw new Error("Give the project a name of at least two letters.");
  studio.db.run("UPDATE project_groups SET name = ?, description = ?, updated_at = ? WHERE id = ?", [name, patch.description === undefined ? group.description : patch.description.trim(), nowIso(), group.id]);
  studio.emit("group.changed", { targetId: group.id });
  return getGroup(studio, group.id);
}

/**
 * Move a project to another channel. From then on it follows that channel's settings, intro
 * and outro, and its videos are given the new channel's assets. What they were given by the
 * old channel stays in them.
 */
export async function moveGroup(studio: Studio, idOrSlug: string, channelId: string): Promise<Asset[]> {
  const group = getGroup(studio, idOrSlug);
  const channel = getChannel(studio, channelId);
  studio.db.run("UPDATE project_groups SET channel_id = ?, updated_at = ? WHERE id = ?", [channel.id, nowIso(), group.id]);
  studio.emit("group.changed", { targetId: group.id });
  const made: Asset[] = [];
  for (const video of groupVideos(studio, group.id, { shorts: true })) {
    made.push(...(await syncSharedAssets(studio, video.id)));
    studio.emit("project.updated", { projectId: video.id });
  }
  return made;
}

/** Remove a project. Its videos are kept, in no project, with the shared assets they were given. */
export function deleteGroup(studio: Studio, idOrSlug: string): void {
  const group = getGroup(studio, idOrSlug);
  const library = findLibrary(studio, group.id);
  studio.db.tx(() => {
    if (library) studio.db.run("DELETE FROM projects WHERE id = ?", [library.id]);
    studio.db.run("DELETE FROM project_groups WHERE id = ?", [group.id]);
  });
  if (library) fs.rmSync(studio.projectDir(library.slug), { recursive: true, force: true });
  studio.emit("group.changed", { targetId: group.id });
}

/** The videos of a project, newest first. Shorts are not listed: each is shown inside its long video. With `shorts`, they are included. */
export function groupVideos(studio: Studio, groupId: string, opts: { shorts?: boolean } = {}): Project[] {
  return studio.db
    .all<{ id: string }>(`SELECT id FROM projects WHERE group_id = ? AND kind = 'video' AND archived_at IS NULL ${opts.shorts ? "" : "AND short_of IS NULL"} ORDER BY created_at DESC, rowid DESC`, [groupId])
    .map((r) => getProject(studio, r.id));
}

function findLibrary(studio: Studio, groupId: string): Project | undefined {
  const row = studio.db.get<{ id: string }>("SELECT id FROM projects WHERE group_id = ? AND kind = 'library'", [groupId]);
  return row ? getProject(studio, row.id) : undefined;
}

/** The row that holds a project's shared assets. Made the first time it is asked for. */
export function groupLibrary(studio: Studio, groupId: string): Project {
  const group = getGroup(studio, groupId);
  return (
    findLibrary(studio, group.id) ??
    createProject(studio, { title: `${group.name}: shared assets`.slice(0, 120), description: `The assets shared by every video of the project "${group.name}".`, groupId: group.id }, { kind: "library" })
  );
}

/** Put a video in a project, or take it out with null. The project's shared assets are copied into it. Its Shorts move with it. */
export async function moveVideo(studio: Studio, projectId: string, groupId: string | null): Promise<Asset[]> {
  const project = getProject(studio, projectId);
  if (project.kind !== "video") throw new Error("Only a video can be moved between projects.");
  if (project.shortOf) throw new Error("A Short is in the project of its long video. Move that video and the Short moves with it.");
  const group = groupId ? getGroup(studio, groupId) : undefined;
  const moved = [project.id, ...studio.db.all<{ id: string }>("SELECT id FROM projects WHERE short_of = ?", [project.id]).map((r) => r.id)];
  const made: Asset[] = [];
  for (const id of moved) {
    studio.db.run("UPDATE projects SET group_id = ?, updated_at = ? WHERE id = ?", [group?.id ?? null, nowIso(), id]);
    studio.emit("project.updated", { projectId: id });
    if (group) made.push(...(await syncSharedAssets(studio, id)));
  }
  return made;
}

// ---------- Copying assets between videos ----------

/**
 * Copy an asset into another video, with its name, its note, what it is used as and whether
 * it is a reference. The same file is never stored twice in one video. Returns the copy.
 */
export async function copyAsset(studio: Studio, sourceAssetId: string, targetProjectId: string): Promise<Asset> {
  const source = getAsset(studio, sourceAssetId);
  const target = getProject(studio, targetProjectId);
  if (source.projectId === target.id) return source;
  const from = getProject(studio, source.projectId);
  const file = projectPaths(studio, from).abs(source.path);
  if (!fs.existsSync(file)) throw new Error(`The file of "${source.label}" is no longer on this computer.`);
  const before = new Set(listAssets(studio, target.id).map((a) => a.id));
  let copy = await importAsset(studio, target.id, file, { originalName: source.originalName || undefined, label: source.label, kind: source.kind, sourceNote: source.sourceNote });
  // A file the video already had keeps what the person said about it there.
  if (!before.has(copy.id)) {
    copy = updateAsset(studio, copy.id, { meta: { ...source.meta, ...copy.meta, ...keep(source.meta, ["use", "link", "generated", "card"]) } });
    const reference = listProjectReferences(studio, from.id).find((r) => r.assetId === source.id);
    if (reference) setProjectReference(studio, target.id, { ...reference, assetId: copy.id });
  }
  studio.db.run("INSERT INTO asset_copies (source_asset_id, project_id, asset_id) VALUES (?, ?, ?) ON CONFLICT (source_asset_id, project_id) DO UPDATE SET asset_id = excluded.asset_id", [source.id, target.id, copy.id]);
  return copy;
}

const keep = (meta: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => meta[k] !== undefined).map((k) => [k, meta[k]]));

/**
 * Give a video the shared assets of its project that it has not been given before. One the
 * person removed from the video stays removed. Returns the copies made now.
 */
export async function syncSharedAssets(studio: Studio, projectId: string): Promise<Asset[]> {
  const project = getProject(studio, projectId);
  if (project.kind !== "video") return [];
  // The channel's assets come first, then the project's: a project's own file wins a name both use.
  const channelId = channelOfVideo(studio, project.id);
  const channelShelf = channelId ? findChannelLibrary(studio, channelId) : undefined;
  const groupShelf = project.groupId ? findLibrary(studio, project.groupId) : undefined;
  const offered = [...(channelShelf ? listAssets(studio, channelShelf.id).filter(copiedToVideos) : []), ...(groupShelf ? listAssets(studio, groupShelf.id) : [])];
  if (!offered.length) return [];
  const given = new Set(studio.db.all<{ source_asset_id: string }>("SELECT source_asset_id FROM asset_copies WHERE project_id = ?", [project.id]).map((r) => r.source_asset_id));
  const made: Asset[] = [];
  for (const asset of offered) {
    if (given.has(asset.id)) continue;
    const before = listAssets(studio, project.id).length;
    const copy = await copyAsset(studio, asset.id, project.id);
    if (listAssets(studio, project.id).length > before) made.push(copy);
  }
  return made;
}

/** After a shared asset was added: copy it into every video of the project, or of the channel for a channel's asset. Returns the copies made. */
export async function shareWithGroup(studio: Studio, libraryId: string): Promise<Asset[]> {
  const library = getProject(studio, libraryId);
  if (library.kind !== "library") return [];
  const channelId = channelOfLibrary(studio, library.id);
  if (channelId) {
    const made: Asset[] = [];
    for (const id of channelVideoIds(studio, channelId)) made.push(...(await syncSharedAssets(studio, id)));
    return made;
  }
  if (!library.groupId) return [];
  const made: Asset[] = [];
  for (const video of groupVideos(studio, library.groupId, { shorts: true })) made.push(...(await syncSharedAssets(studio, video.id)));
  return made;
}

// ---------- A Short takes what its long video has ----------

/**
 * Give a Short the assets of its long video that it has not been given before: what the
 * person added there, what research brought in, and the kept research brief. One the person
 * removed from the Short stays removed. Images Claude generated for the long video's own
 * scenes are left where they are. Returns the copies made now.
 */
export async function syncFromLongVideo(studio: Studio, shortId: string): Promise<Asset[]> {
  const short = getProject(studio, shortId);
  if (!short.shortOf || short.kind !== "video") return [];
  const parent = studio.db.get<{ id: string }>("SELECT id FROM projects WHERE id = ?", [short.shortOf]);
  if (!parent) return [];
  const given = new Set(studio.db.all<{ source_asset_id: string }>("SELECT source_asset_id FROM asset_copies WHERE project_id = ?", [short.id]).map((r) => r.source_asset_id));
  // What the long video holds as a copy of something else: the Short may have been given, or have dropped, the original.
  const copyOf = new Map(studio.db.all<{ source_asset_id: string; asset_id: string | null }>("SELECT source_asset_id, asset_id FROM asset_copies WHERE project_id = ?", [parent.id]).map((r) => [r.asset_id, r.source_asset_id]));
  const made: Asset[] = [];
  for (const asset of listAssets(studio, parent.id)) {
    if (given.has(asset.id)) continue;
    if ((asset.meta.generated as { by?: string } | undefined)?.by === "claude") continue;
    // A 3D model being built for the long video reaches its Shorts once the person has approved it.
    const built = studio.db.get<{ approved_version: number | null }>("SELECT approved_version FROM shared_assets WHERE project_id = ? AND asset_id = ? AND kind = 'model'", [parent.id, asset.id]);
    if (built && built.approved_version === null) continue;
    const original = copyOf.get(asset.id);
    if (original && given.has(original)) {
      studio.db.run("INSERT OR IGNORE INTO asset_copies (source_asset_id, project_id, asset_id) VALUES (?, ?, NULL)", [asset.id, short.id]);
      continue;
    }
    const before = listAssets(studio, short.id).length;
    let copy: Asset;
    try {
      copy = await copyAsset(studio, asset.id, short.id);
    } catch {
      // A file that is gone from the long video's folder cannot be handed on, and must not stop the rest.
      continue;
    }
    if (listAssets(studio, short.id).length > before) made.push(copy);
  }
  return made;
}

/** After a long video's assets changed: bring its Shorts up to date. Returns the copies made. */
export async function shareWithShorts(studio: Studio, projectId: string): Promise<Asset[]> {
  const made: Asset[] = [];
  for (const row of studio.db.all<{ id: string }>("SELECT id FROM projects WHERE short_of = ? AND kind = 'video' AND archived_at IS NULL", [projectId])) made.push(...(await syncFromLongVideo(studio, row.id)));
  return made;
}

/** Bring every Short up to date with its long video. Run when the studio starts, which is what catches up Shorts made before they took assets this way. */
export async function syncAllShorts(studio: Studio): Promise<Asset[]> {
  const made: Asset[] = [];
  for (const row of studio.db.all<{ id: string }>("SELECT id FROM projects WHERE short_of IS NOT NULL AND kind = 'video' AND archived_at IS NULL")) made.push(...(await syncFromLongVideo(studio, row.id)));
  return made;
}

/** The copies of a shared asset that are still in videos. */
export function copiesOf(studio: Studio, sourceAssetId: string): Asset[] {
  return studio.db
    .all<{ project_id: string; asset_id: string | null }>("SELECT project_id, asset_id FROM asset_copies WHERE source_asset_id = ?", [sourceAssetId])
    .map((r) => (r.asset_id ? findAsset(studio, r.project_id, r.asset_id) : undefined))
    .filter((a): a is Asset => Boolean(a));
}

/**
 * After a shared asset's name, note, use or reference was changed: say the same in every
 * video that holds a copy, so a note written once reaches every video.
 */
export function pushSharedDetails(studio: Studio, sourceAssetId: string): void {
  const source = getAsset(studio, sourceAssetId);
  if (getProject(studio, source.projectId).kind !== "library") return;
  const reference = listProjectReferences(studio, source.projectId).find((r) => r.assetId === source.id);
  for (const copy of copiesOf(studio, source.id)) {
    updateAsset(studio, copy.id, { label: source.label, sourceNote: source.sourceNote, meta: keep(source.meta, ["use", "card"]) });
    setProjectReference(studio, copy.projectId, reference ? { ...reference, assetId: copy.id } : { assetId: copy.id, role: null });
  }
}

/**
 * What a video can take assets from: the shared assets of every project and every other
 * video, each with the files this video does not hold yet.
 */
export function assetSources(studio: Studio, projectId: string) {
  const project = getProject(studio, projectId);
  const have = new Set(listAssets(studio, project.id).map((a) => a.sha256));
  const groups = new Map(listGroups(studio).map((g) => [g.id, g]));
  const channels = new Map(listChannels(studio).map((c) => [c.id, c]));
  const ownChannel = channelOfVideo(studio, project.id);
  const rows = studio.db.all<{ id: string }>("SELECT id FROM projects WHERE id != ? ORDER BY kind = 'library' DESC, created_at DESC", [project.id]).map((r) => getProject(studio, r.id));
  return rows
    .map((from) => {
      const group = from.groupId ? groups.get(from.groupId) : undefined;
      const channelId = from.kind === "library" && !from.groupId ? channelOfLibrary(studio, from.id) : null;
      const channel = channelId ? channels.get(channelId) : undefined;
      return {
        project: from,
        name: channel ? `Files of the channel ${channel.name}` : from.kind === "library" ? `Files of the project ${group?.name ?? "a project"}` : from.title,
        group: group?.name ?? null,
        /** True for what belongs to the same project, or the same channel, as the video that asks. */
        near: Boolean((project.groupId && from.groupId === project.groupId) || (channelId && channelId === ownChannel)),
        assets: listAssets(studio, from.id).filter((a) => !have.has(a.sha256)),
      };
    })
    .filter((s) => s.assets.length > 0)
    .sort((a, b) => Number(b.near) - Number(a.near));
}
