/**
 * Going back to the outline. Stages only move forward, with this one exception: while no
 * scene of a video is built, its outline can be reopened, changed and approved again.
 *
 * Reopening removes nothing. The video goes back to its outline stage with the approved
 * outline as a draft, and the bible, the shared components, the script and the scene lists
 * stay as they were. Then one of two things happens:
 * - The person keeps the outline as it was, and the video is back where it stood.
 * - The person approves an outline, and what was written after the old one is written again
 *   from the new one, stage by stage. Earlier versions of the bible, the script and the
 *   shared components are kept; scene lists have no versions and are removed.
 *
 * Research, assets, the description, settings and the thumbnail are never touched. Neither
 * are Shorts: each is a video of its own, with its own outline, which can be reopened the
 * same way.
 */
import fs from "node:fs";
import { nowIso } from "./ids.js";
import { listChapters } from "./store/chapters.js";
import { latestDocument } from "./store/documents.js";
import { getProject, projectPaths, shortsOf, type Project, type Reopened } from "./store/projects.js";
import { listScenes } from "./store/scenes.js";
import { listShared } from "./store/shared.js";
import type { Studio } from "./studio.js";

export interface ReopenInfo {
  /** The outline can be reopened now. */
  allowed: boolean;
  /** Why not, when it cannot. Empty while the outline is simply the stage the video is at. */
  reason: string;
  /** The outline is reopened and waits for the person. */
  reopened: boolean;
  /** While reopened: nothing of the outline has been touched yet, so it can be kept as it was. */
  canKeep: boolean;
  /** What is written again once a new outline is approved, each as a phrase. Empty when nothing was written after the outline. */
  redo: string[];
  /** Shorts inside this video. They stay as they are. */
  shorts: number;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Whether any scene has been built, or is being built: from then on the outline stays. */
function sceneBuilt(studio: Studio, projectId: string): boolean {
  return Boolean(studio.db.get("SELECT 1 FROM scenes s WHERE s.project_id = ? AND (s.status = 'in_production' OR s.current_version_id IS NOT NULL OR EXISTS (SELECT 1 FROM scene_versions v WHERE v.scene_id = s.id)) LIMIT 1", [projectId]));
}

/** What was written after the outline, as the confirmation names it. */
function writtenAfterOutline(studio: Studio, projectId: string): string[] {
  const live = (kind: "bible" | "script") => {
    const doc = latestDocument(studio, projectId, kind);
    return doc !== undefined && doc.status !== "superseded";
  };
  const built = listShared(studio, projectId).filter((s) => s.currentVersion > 0).length;
  const scenes = listScenes(studio, projectId);
  const chapters = new Set(scenes.map((s) => s.chapterId)).size;
  return [
    live("bible") ? "the bible" : "",
    built ? count(built, "shared component", "shared components") : "",
    live("script") ? "the script" : "",
    scenes.length ? `the scene ${chapters === 1 ? "list of 1 chapter" : `lists of ${chapters} chapters`} (${count(scenes.length, "scene", "scenes")})` : "",
  ].filter(Boolean);
}

/** Nothing of the outline was touched since it was reopened: no run was asked for, and no new version saved. */
function untouched(studio: Studio, project: Project & { reopened: Reopened }): boolean {
  const outline = latestDocument(studio, project.id, "outline");
  if (!outline || outline.id !== project.reopened.outlineId || outline.status !== "needs_review") return false;
  return !studio.db.get("SELECT 1 FROM agent_runs WHERE project_id = ? AND target_kind = 'outline' AND queued_at >= ? LIMIT 1", [project.id, project.reopened.at]);
}

/** Whether a video's outline can be reopened, and what approving a new one would have written again. */
export function reopenInfo(studio: Studio, projectId: string): ReopenInfo {
  const project = getProject(studio, projectId);
  const info = (allowed: boolean, reason: string): ReopenInfo => ({
    allowed,
    reason,
    reopened: project.reopened !== null,
    canKeep: project.reopened !== null && untouched(studio, project as Project & { reopened: Reopened }),
    redo: writtenAfterOutline(studio, project.id),
    shorts: project.shortOf ? 0 : shortsOf(studio, project.id).length,
  });
  if (project.kind !== "video") return info(false, "Only a video has an outline.");
  if (project.stage === "outline") return info(false, project.reopened ? "The outline is already reopened." : "");
  if (sceneBuilt(studio, project.id) || project.stage === "assembly" || project.stage === "done") {
    return info(false, "Scenes of this video are already built, and they were built from this outline. Change the script, a chapter's scene list or a scene instead.");
  }
  if (!latestDocument(studio, project.id, "outline", { approvedOnly: true })) return info(false, "This video has no approved outline to reopen.");
  return info(true, "");
}

/**
 * Send a video back to its outline. The approved outline becomes a draft to revise, write
 * again or approve as it is. Nothing else changes until an outline is approved.
 */
export function reopenOutline(studio: Studio, projectId: string): Project {
  const project = getProject(studio, projectId);
  const info = reopenInfo(studio, project.id);
  if (!info.allowed) throw new Error(info.reason || "The outline is the stage this video is at: ask for changes to it there.");
  // Research is done beside the video and a thumbnail is designed beside it; neither is planned from what is redone.
  const busy =
    studio.db.get("SELECT 1 FROM agent_runs WHERE project_id = ? AND status IN ('queued', 'running') AND target_kind NOT IN ('research', 'thumbnail') LIMIT 1", [project.id]) ??
    studio.db.get("SELECT 1 FROM jobs WHERE project_id = ? AND status IN ('queued', 'running') LIMIT 1", [project.id]);
  if (busy) throw new Error("Claude is still working on this video. Wait for it to finish, or stop it under Activity, before reopening the outline.");
  const outline = latestDocument(studio, project.id, "outline", { approvedOnly: true })!;
  const reopened: Reopened = { from: project.stage, at: nowIso(), held: project.shortFirst === "held", outlineId: outline.id };
  studio.db.tx(() => {
    // A newer outline cannot be waiting: once approved, nothing wrote another.
    studio.db.run("UPDATE documents SET status = 'needs_review' WHERE id = ?", [outline.id]);
    // A video held Short first is held again when the new outline is approved.
    studio.db.run("UPDATE projects SET stage = 'outline', reopened_json = ?, short_first = ?, updated_at = ? WHERE id = ?", [JSON.stringify(reopened), reopened.held ? "waiting" : project.shortFirst, reopened.at, project.id]);
  });
  studio.emit("document.changed", { projectId: project.id, targetId: outline.id, data: { kind: "outline", status: "needs_review" } });
  studio.emit("project.updated", { projectId: project.id });
  return getProject(studio, project.id);
}

/**
 * Take the reopening back: the outline is approved as it was and the video is at the stage
 * it stood at, with everything written after the outline as it was. Only while the outline
 * is untouched; once Claude was asked to change it, the chapters may no longer be the ones
 * the later work was written for.
 */
export function keepOutline(studio: Studio, projectId: string): Project {
  const project = getProject(studio, projectId);
  if (!project.reopened) throw new Error("The outline of this video is not reopened.");
  if (!untouched(studio, project as Project & { reopened: Reopened })) {
    throw new Error("The outline has been worked on since it was reopened, so the video cannot simply go back to where it was. Approve the outline, and what comes after it is written again from it.");
  }
  const { from, held, outlineId } = project.reopened;
  studio.db.tx(() => {
    studio.db.run("UPDATE documents SET status = 'approved' WHERE id = ?", [outlineId]);
    studio.db.run("UPDATE projects SET stage = ?, reopened_json = NULL, short_first = ?, updated_at = ? WHERE id = ?", [from, held && project.shortFirst === "waiting" ? "held" : project.shortFirst === "waiting" ? "" : project.shortFirst, nowIso(), project.id]);
  });
  studio.emit("document.changed", { projectId: project.id, targetId: outlineId, data: { kind: "outline", status: "approved" } });
  studio.emit("project.updated", { projectId: project.id });
  return getProject(studio, project.id);
}

/**
 * With a reopened outline approved: what was written after the old one no longer counts, and
 * each stage writes it again. Called by approving the outline stage, and by nothing else.
 *
 * The bible, the script and the shared components keep their earlier versions; the new ones
 * are saved after them. Scene lists have no versions: no scene of them was built, and they
 * are removed.
 */
export function redoAfterOutline(studio: Studio, projectId: string): string[] {
  const project = getProject(studio, projectId);
  if (!project.reopened) return [];
  if (sceneBuilt(studio, project.id)) throw new Error("A scene of this video has been built since the outline was reopened. Its outline can no longer be replaced.");
  const redo = writtenAfterOutline(studio, project.id);
  const p = projectPaths(studio, project);
  const scenes = listScenes(studio, project.id);
  studio.db.tx(() => {
    studio.db.run("DELETE FROM scenes WHERE project_id = ?", [project.id]);
    studio.db.run("UPDATE chapters SET status = 'planned' WHERE project_id = ?", [project.id]);
    studio.db.run("UPDATE documents SET status = 'superseded' WHERE project_id = ? AND kind IN ('bible', 'script', 'chapter_script') AND status <> 'superseded'", [project.id]);
    // Back on the build list, with every version kept. The stage waits until each is built again.
    studio.db.run("UPDATE shared_assets SET status = 'planned', approved_version = NULL WHERE project_id = ?", [project.id]);
    studio.db.run("UPDATE projects SET reopened_json = NULL, updated_at = ? WHERE id = ?", [nowIso(), project.id]);
  });
  for (const scene of scenes) {
    fs.rmSync(p.sceneDir(scene.id), { recursive: true, force: true });
    fs.rmSync(p.voice(scene.id), { recursive: true, force: true });
  }
  if (scenes.length) studio.emit("scene.changed", { projectId: project.id });
  if (listChapters(studio, project.id).length) studio.emit("chapter.changed", { projectId: project.id });
  studio.emit("document.changed", { projectId: project.id, data: { kind: "bible" } });
  studio.emit("shared.changed", { projectId: project.id });
  studio.emit("project.updated", { projectId: project.id });
  return redo;
}
