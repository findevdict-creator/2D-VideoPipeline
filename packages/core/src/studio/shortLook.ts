/**
 * A Short that uses the look of its long video. Planned by itself, a Short gets a bible, a
 * theme and shared components of its own, so its characters and diagrams are drawn anew
 * and never quite match the long video's. A Short that shares the look takes them from the
 * long video instead: that video's approved bible, its colours and font, and every shared
 * component and character approved there. Its own bible and shared-parts stages are then
 * skipped, and its scenes are written around what the long video already has.
 *
 * Each is copied, like assets are, so a Short's folder stays complete in itself. A copy
 * follows the long video: when a component changes there, the Short gets the new version
 * and its scenes that draw it are marked out of date. A component the person changed in the
 * Short itself is the Short's own from then on and is left alone.
 */
import fs from "node:fs";
import path from "node:path";
import { latestDocument, readDocument, saveDocument } from "./store/documents.js";
import { getProject, longVideoOf, projectPaths, shortsOf, type Project } from "./store/projects.js";
import { setTheme } from "./store/scenes.js";
import { shortTheme } from "./store/styles.js";
import { keptSources } from "./fromScenes.js";
import { findShared, listShared, readSharedVersion, saveShared, setSharedPreview, sharedVersions, type SharedAsset } from "./store/shared.js";
import type { Studio } from "./studio.js";

/** Who made a bible or a component version that was copied from the long video. */
export const FROM_LONG_VIDEO = "long-video";

export interface LookTaken {
  /** The long video's bible and colours were taken now. */
  bible: boolean;
  /** The shared components and characters copied or brought up to date now, by name. */
  shared: string[];
  /** Scenes of the Short that are out of date because of it. */
  staleScenes: string[];
}

/** The parts of a video another can take: approved at least once, and built. One being rebuilt from a new outline is not. */
const settled = (s: SharedAsset) => s.approvedVersion !== null && s.currentVersion > 0;

/**
 * True once a long video has a whole look to give: its bible is approved and so are its
 * shared components and characters, which is when it has left the stages that make them.
 * Before that a Short would be written around parts that are not there yet.
 */
export function lookReady(studio: Studio, projectId: string): boolean {
  const { stage } = getProject(studio, projectId);
  return stage !== "outline" && stage !== "bible" && stage !== "foundation" && latestDocument(studio, projectId, "bible", { approvedOnly: true }) !== undefined;
}

/** What a long video has for its Shorts to use: whether its look is ready to take, and how many shared parts are approved. */
export function lookOf(studio: Studio, projectId: string): { ready: boolean; parts: number } {
  return { ready: lookReady(studio, projectId), parts: listShared(studio, projectId).filter(settled).length };
}

/**
 * True for a Short whose outline is approved and that is set to use its long video's look,
 * while that video has none to give yet. It writes no bible of its own: it waits, and goes
 * on by itself when the long video's bible and shared parts are approved.
 */
export function waitsForLook(studio: Studio, shortId: string): boolean {
  const short = getProject(studio, shortId);
  if (!short.shortOf || !short.sharesLook || short.stage !== "bible" || holdsLook(studio, short.id)) return false;
  const bible = latestDocument(studio, short.id, "bible");
  return !bible || bible.status === "superseded";
}

/** True when the Short's bible is its long video's, so it has no bible or shared parts of its own to make. */
export function holdsLook(studio: Studio, shortId: string): boolean {
  const bible = latestDocument(studio, shortId, "bible");
  return bible !== undefined && bible.status === "approved" && bible.createdBy === FROM_LONG_VIDEO;
}

/**
 * Give a Short that shares its long video's look what that video has now. Safe to call at
 * any time and as often as wanted: it copies only what is missing or has changed, and does
 * nothing for a Short that does not share the look or whose long video has no look to give yet.
 */
export function takeLook(studio: Studio, shortId: string): LookTaken {
  const taken: LookTaken = { bible: false, shared: [], staleScenes: [] };
  const short = getProject(studio, shortId);
  const parent = longVideoOf(studio, short);
  if (!parent || !short.sharesLook || short.kind !== "video") return taken;
  const stale = new Set<string>();

  const theirs = latestDocument(studio, parent.id, "bible", { approvedOnly: true });
  if (!theirs) return taken;
  const text = readDocument(studio, theirs);
  const mine = latestDocument(studio, short.id, "bible");
  const copied = mine?.createdBy === FROM_LONG_VIDEO;
  // Taken for the first time only when the long video's shared parts are approved too. A Short that has the look follows it from then on.
  if (!(copied && mine.status === "approved") && !lookReady(studio, parent.id)) return taken;
  // A bible of its own is only replaced before it counts: while the Short is at its outline and has none, or none any more.
  const free = (short.stage === "outline" || short.stage === "bible") && (!mine || mine.status === "superseded" || copied);
  if ((free || (copied && mine.status === "approved")) && !(copied && mine.status === "approved" && readDocument(studio, mine) === text)) {
    studio.db.run("UPDATE documents SET status = 'superseded' WHERE project_id = ? AND kind = 'bible' AND status <> 'superseded'", [short.id]);
    saveDocument(studio, short.id, "bible", text, { createdBy: FROM_LONG_VIDEO, status: "approved" });
    taken.bible = true;
  }
  if (!holdsLook(studio, short.id)) return taken;
  // The colours are part of the look, and shared components take theirs from the theme. Locked, so nothing picks others.
  // A Short is made in one style: in a long video that mixes them, the one most of the Short's source scenes are in.
  for (const id of setTheme(studio, short.id, { ...shortTheme(studio, parent, keptSources(studio, short.id).map((s) => s.id)), locked: true })) stale.add(id);

  const from = projectPaths(studio, parent);
  const to = projectPaths(studio, short);
  // A 3D model is one of the long video's files, which the Short is given with the others; it has no code to copy here.
  for (const part of listShared(studio, parent.id).filter((s) => settled(s) && s.kind !== "model")) {
    const version = sharedVersions(studio, part.id).at(-1);
    const code = version ? readSharedVersion(studio, parent.id, version) : undefined;
    if (!version || code === undefined) continue;
    const own = findShared(studio, short.id, part.name);
    if (own && own.fromAssetId !== part.id && own.status !== "planned") continue; // Built in the Short itself: it stays.
    if (own && own.fromAssetId === part.id) {
      // Changed in the Short since it was copied: the Short's own from then on.
      if (own.currentVersion > 0 && sharedVersions(studio, own.id).at(-1)?.createdBy !== FROM_LONG_VIDEO) continue;
      if (own.fromVersion === version.version) {
        // Put back on the build list by a reopened outline, and unchanged in the long video.
        if (own.status !== "approved") studio.db.run("UPDATE shared_assets SET status = 'approved', approved_version = current_version WHERE id = ?", [own.id]);
        continue;
      }
    }
    const saved = saveShared(studio, short.id, { name: part.name, code, brief: part.brief, kind: part.kind, notes: `From "${parent.title}", version ${version.version}`, createdBy: FROM_LONG_VIDEO });
    studio.db.run("UPDATE shared_assets SET status = 'approved', approved_version = current_version, kind = ?, from_asset_id = ?, from_version = ? WHERE id = ?", [part.kind, part.id, version.version, saved.asset.id]);
    if (version.previewPath && fs.existsSync(from.abs(version.previewPath))) {
      const preview = path.join(to.shared, "previews", `${part.name}-v${saved.version.version}${path.extname(version.previewPath)}`);
      fs.mkdirSync(path.dirname(preview), { recursive: true });
      fs.copyFileSync(from.abs(version.previewPath), preview);
      setSharedPreview(studio, saved.version.id, to.rel(preview));
    }
    for (const id of saved.staleScenes) stale.add(id);
    taken.shared.push(part.name);
  }
  if (taken.shared.length) studio.emit("shared.changed", { projectId: short.id });
  taken.staleScenes = [...stale];
  return taken;
}

/** The Shorts of a video that share its look. */
export function shortsSharingLook(studio: Studio, projectId: string): Project[] {
  return shortsOf(studio, projectId).filter((s) => s.sharesLook);
}
