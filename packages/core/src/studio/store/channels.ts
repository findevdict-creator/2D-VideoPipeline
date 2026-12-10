/**
 * Channels: the level above projects. A channel holds projects, and a project holds videos.
 *
 * A channel has assets of its own, such as its logo, kept like a project's shared assets in
 * a library: a hidden row of kind "library" in the projects table, with no project and the
 * channel's id. Pictures, fonts and the rest are copied into every video of the channel, so
 * a scene can draw the logo. Video clips stay in the channel: they are what the intro and
 * outro are made from, and a copy in every video would only take up room.
 *
 * The channel may name an intro and an outro from its assets: a picture or a clip that
 * opens and closes each of its videos when the video is put together. See channelBumpers.ts.
 *
 * Every project is in a channel. Projects made before there were channels are in the first
 * one, which the database makes for them, and a video in no project belongs to it too.
 */
import fs from "node:fs";
import { slugify } from "../../production.js";
import { newId, nowIso } from "../ids.js";
import type { Studio } from "../studio.js";
import { getAsset, listAssets, type Asset } from "./assets.js";
import { fromRow, fromRows } from "./mapping.js";
import { createProject, getProject, type Project } from "./projects.js";
import { firstChannelId } from "./settingsLayers.js";

export interface Channel {
  id: string;
  slug: string;
  name: string;
  description: string;
  /** The channel asset that opens every video, or null. */
  introAssetId: string | null;
  /** The channel asset that closes every video, or null. */
  outroAssetId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const BUMPER_SLOTS = ["intro", "outro"] as const;
export type BumperSlot = (typeof BUMPER_SLOTS)[number];

/** The channels, oldest first: the first is where a project goes when none is named. */
export function listChannels(studio: Studio): Channel[] {
  return fromRows<Channel>(studio.db.all("SELECT * FROM channels ORDER BY created_at, rowid"));
}

export function getChannel(studio: Studio, idOrSlug: string): Channel {
  const channel = fromRow<Channel>(studio.db.get("SELECT * FROM channels WHERE id = ? OR slug = ?", [idOrSlug, idOrSlug]));
  if (!channel) throw new Error(`No channel called "${idOrSlug}"`);
  return channel;
}

/** The first channel. Made when there is none, so a project always has somewhere to be. */
export function defaultChannel(studio: Studio): Channel {
  const id = firstChannelId(studio);
  return id ? getChannel(studio, id) : createChannel(studio, { name: "My channel" });
}

const checkName = (name: string) => {
  if (name.length < 2) throw new Error("Give the channel a name of at least two letters.");
  if (name.length > 120) throw new Error("A channel's name is at most 120 characters.");
};

export function createChannel(studio: Studio, input: { name: string; description?: string }): Channel {
  const name = (input.name ?? "").trim();
  checkName(name);
  const base = slugify(name, 6) || "channel";
  let slug = base;
  for (let n = 2; studio.db.get("SELECT 1 FROM channels WHERE slug = ?", [slug]); n++) slug = `${base}-${n}`;
  const id = newId("chn");
  const stamp = nowIso();
  studio.db.run("INSERT INTO channels (id, slug, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [id, slug, name, (input.description ?? "").trim(), stamp, stamp]);
  studio.emit("channel.changed", { targetId: id });
  return getChannel(studio, id);
}

export function updateChannel(studio: Studio, idOrSlug: string, patch: { name?: string; description?: string }): Channel {
  const channel = getChannel(studio, idOrSlug);
  const name = patch.name === undefined ? channel.name : patch.name.trim();
  checkName(name);
  studio.db.run("UPDATE channels SET name = ?, description = ?, updated_at = ? WHERE id = ?", [name, patch.description === undefined ? channel.description : patch.description.trim(), nowIso(), channel.id]);
  studio.emit("channel.changed", { targetId: channel.id });
  return getChannel(studio, channel.id);
}

/**
 * Remove a channel. Only an empty one: its projects are moved to another channel first,
 * which keeps them from losing the settings and assets they inherit without anyone noticing.
 * The first channel stays, as it holds the videos that are in no project.
 */
export function deleteChannel(studio: Studio, idOrSlug: string): void {
  const channel = getChannel(studio, idOrSlug);
  if (channel.id === firstChannelId(studio)) throw new Error("The first channel cannot be removed: videos in no project belong to it. Rename it instead.");
  const projects = channelGroupIds(studio, channel.id).length;
  if (projects) throw new Error(`"${channel.name}" still has ${projects === 1 ? "a project" : `${projects} projects`}. Move ${projects === 1 ? "it" : "them"} to another channel first.`);
  const library = findChannelLibrary(studio, channel.id);
  studio.db.tx(() => {
    if (library) studio.db.run("DELETE FROM projects WHERE id = ?", [library.id]);
    studio.db.run("DELETE FROM channels WHERE id = ?", [channel.id]);
  });
  if (library) fs.rmSync(studio.projectDir(library.slug), { recursive: true, force: true });
  studio.emit("channel.changed", { targetId: channel.id });
}

/** The ids of the projects in a channel, newest first. */
export function channelGroupIds(studio: Studio, channelId: string): string[] {
  return studio.db.all<{ id: string }>("SELECT id FROM project_groups WHERE channel_id = ? ORDER BY created_at DESC, rowid DESC", [channelId]).map((r) => r.id);
}

/** Every video of a channel, Shorts included: the videos of its projects, and for the first channel the videos in no project. */
export function channelVideoIds(studio: Studio, channelId: string): string[] {
  const loose = channelId === firstChannelId(studio) ? " OR group_id IS NULL" : "";
  return studio.db
    .all<{ id: string }>(`SELECT id FROM projects WHERE kind = 'video' AND archived_at IS NULL AND (group_id IN (SELECT id FROM project_groups WHERE channel_id = ?)${loose}) ORDER BY created_at DESC, rowid DESC`, [channelId])
    .map((r) => r.id);
}

export function findChannelLibrary(studio: Studio, channelId: string): Project | undefined {
  const row = studio.db.get<{ id: string }>("SELECT id FROM projects WHERE channel_id = ? AND kind = 'library'", [channelId]);
  return row ? getProject(studio, row.id) : undefined;
}

/** The row that holds a channel's assets. Made the first time it is asked for. */
export function channelLibrary(studio: Studio, channelId: string): Project {
  const channel = getChannel(studio, channelId);
  const found = findChannelLibrary(studio, channel.id);
  if (found) return found;
  const made = createProject(studio, { title: `${channel.name}: channel assets`.slice(0, 120), description: `The assets of the channel "${channel.name}": its logo, intro and outro.` }, { kind: "library" });
  studio.db.run("UPDATE projects SET channel_id = ? WHERE id = ?", [channel.id, made.id]);
  return getProject(studio, made.id);
}

/** The channel a library row belongs to, if it is a channel's. */
export function channelOfLibrary(studio: Studio, projectId: string): string | null {
  return studio.db.get<{ channel_id: string | null }>("SELECT channel_id FROM projects WHERE id = ? AND kind = 'library'", [projectId])?.channel_id ?? null;
}

/** What of a channel's assets is copied into its videos: everything but video clips, which the intro and outro use from the channel itself. */
export const copiedToVideos = (asset: Pick<Asset, "kind">) => asset.kind !== "video";

/** The assets a channel's intro and outro can be made from: pictures and clips. */
export const usableAsBumper = (asset: Pick<Asset, "kind">) => asset.kind === "image" || asset.kind === "video";

/** Choose the picture or clip that opens (intro) or closes (outro) the channel's videos, or none with null. */
export function setBumper(studio: Studio, idOrSlug: string, slot: BumperSlot, assetId: string | null): Channel {
  const channel = getChannel(studio, idOrSlug);
  if (!(BUMPER_SLOTS as readonly string[]).includes(slot)) throw new Error(`Choose the intro or the outro, not "${slot}".`);
  if (assetId) {
    const asset = getAsset(studio, assetId);
    if (channelOfLibrary(studio, asset.projectId) !== channel.id) throw new Error(`"${asset.label || asset.originalName}" is not one of this channel's assets. Add it under the channel's assets first.`);
    if (!usableAsBumper(asset)) throw new Error(`The ${slot} is a picture or a video clip. "${asset.label || asset.originalName}" is neither.`);
  }
  studio.db.run(`UPDATE channels SET ${slot}_asset_id = ?, updated_at = ? WHERE id = ?`, [assetId, nowIso(), channel.id]);
  studio.emit("channel.changed", { targetId: channel.id });
  return getChannel(studio, channel.id);
}

/** The channel's intro or outro asset, if one is chosen and still there. */
export function bumperAsset(studio: Studio, channel: Channel, slot: BumperSlot): Asset | undefined {
  const id = slot === "intro" ? channel.introAssetId : channel.outroAssetId;
  if (!id) return undefined;
  const library = findChannelLibrary(studio, channel.id);
  return library ? listAssets(studio, library.id).find((a) => a.id === id) : undefined;
}
