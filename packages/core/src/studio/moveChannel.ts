/**
 * Moving a project to another channel, said in advance. The move itself is moveGroup in
 * store/groups.ts; this is what the person is shown before they confirm it, and the one
 * choice it offers: to take out of the videos the old channel's files that no scene uses.
 */
import { listExports } from "./export.js";
import { SETTINGS } from "./settings.js";
import { assetUsage, deleteAsset, findAsset, listAssets } from "./store/assets.js";
import { bumperAsset, copiedToVideos, findChannelLibrary, getChannel, type Channel } from "./store/channels.js";
import { getGroup, groupVideos, moveGroup } from "./store/groups.js";
import { getPath, leafKeys, readLayer } from "./store/settingsLayers.js";
import type { Studio } from "./studio.js";
import type { Asset } from "./store/assets.js";

export interface MovePreview {
  project: { slug: string; name: string };
  from: { slug: string; name: string };
  to: { slug: string; name: string };
  videos: number;
  /** Settings the two channels set differently, in the words the settings page uses. */
  settings: { label: string; from: string; to: string }[];
  intro: { from: string | null; to: string | null };
  outro: { from: string | null; to: string | null };
  /** The new channel's files the videos are given. */
  adds: string[];
  /** The old channel's files in the videos that no scene uses: they can be taken out. */
  unused: string[];
  /** The old channel's files that scenes use: they stay. */
  used: string[];
  /** Videos exported before the move, which keep the old intro and outro until they are exported again. */
  exported: number;
}

const shown = (value: unknown): string => (value === undefined ? "the default" : typeof value === "boolean" ? (value ? "on" : "off") : Array.isArray(value) ? value.join(", ") || "none" : String(value));

/** The old channel's files as they sit in the project's videos: each copy with the name it has there. */
function oldCopies(studio: Studio, groupId: string, from: Channel): { copy: Asset; used: boolean }[] {
  const shelf = findChannelLibrary(studio, from.id);
  if (!shelf) return [];
  const sources = new Set(listAssets(studio, shelf.id).filter(copiedToVideos).map((a) => a.id));
  const out: { copy: Asset; used: boolean }[] = [];
  for (const video of groupVideos(studio, groupId, { shorts: true })) {
    for (const row of studio.db.all<{ source_asset_id: string; asset_id: string | null }>("SELECT source_asset_id, asset_id FROM asset_copies WHERE project_id = ?", [video.id])) {
      if (!sources.has(row.source_asset_id) || !row.asset_id) continue;
      const copy = findAsset(studio, video.id, row.asset_id);
      if (copy) out.push({ copy, used: assetUsage(studio, copy.id).length > 0 });
    }
  }
  return out;
}

const names = (assets: Asset[]) => [...new Set(assets.map((a) => a.label || a.originalName))];

/** What moving the project to the channel would change. Changes nothing. */
export function previewMove(studio: Studio, groupIdOrSlug: string, channelIdOrSlug: string): MovePreview {
  const group = getGroup(studio, groupIdOrSlug);
  const from = getChannel(studio, group.channelId);
  const to = getChannel(studio, channelIdOrSlug);
  const videos = groupVideos(studio, group.id, { shorts: true });
  const before = readLayer(studio, "channel", from.id);
  const after = readLayer(studio, "channel", to.id);
  const settings = [...new Set([...leafKeys(before), ...leafKeys(after)])]
    .filter((key) => JSON.stringify(getPath(before, key)) !== JSON.stringify(getPath(after, key)))
    .map((key) => ({ label: SETTINGS.find((d) => d.key === key)?.label ?? key, from: shown(getPath(before, key)), to: shown(getPath(after, key)) }));
  const label = (channel: Channel, slot: "intro" | "outro") => bumperAsset(studio, channel, slot)?.label ?? null;
  const newShelf = findChannelLibrary(studio, to.id);
  const copies = from.id === to.id ? [] : oldCopies(studio, group.id, from);
  return {
    project: { slug: group.slug, name: group.name },
    from: { slug: from.slug, name: from.name },
    to: { slug: to.slug, name: to.name },
    videos: videos.length,
    settings,
    intro: { from: label(from, "intro"), to: label(to, "intro") },
    outro: { from: label(from, "outro"), to: label(to, "outro") },
    adds: newShelf ? names(listAssets(studio, newShelf.id).filter(copiedToVideos)) : [],
    unused: names(copies.filter((c) => !c.used).map((c) => c.copy)),
    used: names(copies.filter((c) => c.used).map((c) => c.copy)),
    exported: videos.filter((v) => listExports(studio, v.id).length > 0).length,
  };
}

/**
 * Move the project to the channel. With `dropUnused`, the old channel's files that no scene
 * of its videos uses are taken out of them; those a scene uses stay, so nothing breaks.
 * Returns the files the videos were given, and how many were taken out.
 */
export async function moveToChannel(studio: Studio, groupIdOrSlug: string, channelIdOrSlug: string, opts: { dropUnused?: boolean } = {}): Promise<{ added: Asset[]; removed: number }> {
  const group = getGroup(studio, groupIdOrSlug);
  const from = getChannel(studio, group.channelId);
  const to = getChannel(studio, channelIdOrSlug);
  if (from.id === to.id) return { added: [], removed: 0 };
  const stale = opts.dropUnused ? oldCopies(studio, group.id, from).filter((c) => !c.used) : [];
  const added = await moveGroup(studio, group.id, to.id);
  let removed = 0;
  for (const { copy } of stale) {
    try {
      deleteAsset(studio, copy.id);
      removed++;
    } catch {
      // A scene took it up in the meantime: it stays.
    }
  }
  return { added, removed };
}
