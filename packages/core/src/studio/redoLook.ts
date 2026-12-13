/**
 * Making the look again: after the person changes a video's style, its style guide and shared
 * parts are written and built again in the new one, and the script stays as it is.
 *
 * Only while no scene of the video is built, as with reopening the outline. The video goes
 * back to its style guide stage, and from there on everything follows as usual: the style
 * guide is written again in the video's style, then the shared parts are built again, and
 * the video carries on to its scene lists.
 *
 * Nothing is lost. Earlier versions of the style guide and of each shared part are kept, and
 * new versions are saved after them. The script, the outline, research, assets, settings,
 * the 3D models and the cast are not touched. Scene lists hold no built scene: when the video
 * has an approved script they are cut again from it, so they are removed. Without one, a scene
 * list holds the chapter's only narration, and it is kept.
 */
import fs from "node:fs";
import { nowIso } from "./ids.js";
import { listChapters } from "./store/chapters.js";
import { latestDocument } from "./store/documents.js";
import { getProject, projectPaths, type Project } from "./store/projects.js";
import { listScenes } from "./store/scenes.js";
import { listShared } from "./store/shared.js";
import type { Studio } from "./studio.js";

export interface RedoLookInfo {
  /** The style guide and shared parts can be made again now. */
  allowed: boolean;
  /** Why not, when it cannot. Empty when there is simply nothing to make again yet. */
  reason: string;
  /** What is written or built again, each as a phrase. */
  redo: string[];
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Whether any scene has been built, or is being built: from then on the look stays. */
function sceneBuilt(studio: Studio, projectId: string): boolean {
  return Boolean(studio.db.get("SELECT 1 FROM scenes s WHERE s.project_id = ? AND (s.status = 'in_production' OR s.current_version_id IS NOT NULL OR EXISTS (SELECT 1 FROM scene_versions v WHERE v.scene_id = s.id)) LIMIT 1", [projectId]));
}

/** The words are settled in an approved script, so scene lists can be cut from it again. */
function wordsKept(studio: Studio, projectId: string): boolean {
  return latestDocument(studio, projectId, "script", { approvedOnly: true }) !== undefined;
}

function whatIsRedone(studio: Studio, project: Project): string[] {
  const parts = listShared(studio, project.id).filter((s) => s.kind !== "model" && s.currentVersion > 0).length;
  const scenes = wordsKept(studio, project.id) ? listScenes(studio, project.id) : [];
  const chapters = new Set(scenes.map((s) => s.chapterId)).size;
  return [
    "the style guide",
    parts ? count(parts, "shared part", "shared parts") : "",
    scenes.length ? `the scene ${chapters === 1 ? "list of 1 chapter" : `lists of ${chapters} chapters`} (${count(scenes.length, "scene", "scenes")})` : "",
  ].filter(Boolean);
}

/** Whether a video's style guide and shared parts can be made again, and what that redoes. */
export function redoLookInfo(studio: Studio, projectId: string): RedoLookInfo {
  const project = getProject(studio, projectId);
  const no = (reason: string): RedoLookInfo => ({ allowed: false, reason, redo: [] });
  if (project.kind !== "video") return no("Only a video has a style guide.");
  if (project.mode === "story") return no("A story's look is its cast. Change a cast member on the Cast page instead.");
  if (project.sharesLook) return no("This Short uses its long video's look. Make the look again on that video, and this Short gets it too.");
  if (project.reopened) return no("The outline of this video is reopened. Approve it, and the style guide and shared parts are written again anyway.");
  const bible = latestDocument(studio, project.id, "bible");
  if (!bible || bible.status !== "approved" || project.stage === "bible") return no("");
  if (sceneBuilt(studio, project.id) || project.stage === "assembly" || project.stage === "done") {
    return no("Scenes of this video are already built in this look. Change the style of a chapter or a scene instead.");
  }
  return { allowed: true, reason: "", redo: whatIsRedone(studio, project) };
}

/**
 * Send a video back to its style guide stage, with the script kept. Nothing is written here:
 * the caller starts the stage, which writes the style guide again in the video's style.
 */
export function redoLook(studio: Studio, projectId: string): string[] {
  const project = getProject(studio, projectId);
  const info = redoLookInfo(studio, project.id);
  if (!info.allowed) throw new Error(info.reason || "The style guide is not approved yet: ask for changes to it on the Style guide page.");
  // Research is done beside the video and a thumbnail is designed beside it; neither depends on the look.
  const busy =
    studio.db.get("SELECT 1 FROM agent_runs WHERE project_id = ? AND status IN ('queued', 'running') AND target_kind NOT IN ('research', 'thumbnail') LIMIT 1", [project.id]) ??
    studio.db.get("SELECT 1 FROM jobs WHERE project_id = ? AND status IN ('queued', 'running') LIMIT 1", [project.id]);
  if (busy) throw new Error("Claude is still working on this video. Wait for it to finish, or stop it under Activity, before making the look again.");
  const recut = wordsKept(studio, project.id);
  const scenes = recut ? listScenes(studio, project.id) : [];
  const p = projectPaths(studio, project);
  studio.db.tx(() => {
    studio.db.run("UPDATE documents SET status = 'superseded' WHERE project_id = ? AND kind = 'bible' AND status <> 'superseded'", [project.id]);
    // Back on the build list, with every version kept. The 3D models are built in Blender and stay as they are.
    studio.db.run("UPDATE shared_assets SET status = 'planned', approved_version = NULL WHERE project_id = ? AND kind <> 'model'", [project.id]);
    if (recut) {
      studio.db.run("DELETE FROM scenes WHERE project_id = ?", [project.id]);
      studio.db.run("UPDATE chapters SET status = 'planned' WHERE project_id = ?", [project.id]);
    }
    studio.db.run("UPDATE projects SET stage = 'bible', updated_at = ? WHERE id = ?", [nowIso(), project.id]);
  });
  for (const scene of scenes) {
    fs.rmSync(p.sceneDir(scene.id), { recursive: true, force: true });
    fs.rmSync(p.voice(scene.id), { recursive: true, force: true });
  }
  if (scenes.length) studio.emit("scene.changed", { projectId: project.id });
  if (recut && listChapters(studio, project.id).length) studio.emit("chapter.changed", { projectId: project.id });
  studio.emit("document.changed", { projectId: project.id, data: { kind: "bible" } });
  studio.emit("shared.changed", { projectId: project.id });
  studio.emit("project.updated", { projectId: project.id });
  return info.redo;
}
