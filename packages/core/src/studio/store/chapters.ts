import { newId } from "../ids.js";
import type { Studio } from "../studio.js";
import { fromRow, fromRows } from "./mapping.js";

export type ChapterStatus = "planned" | "scripting" | "script_review" | "in_production" | "done";

export interface Chapter {
  id: string;
  projectId: string;
  position: number;
  title: string;
  goal: string;
  targetDurationSec: number;
  status: ChapterStatus;
  /** The film style this chapter is made in, by id. Null follows the video's. See store/styles.ts. */
  filmStyle?: string | null;
  /** What kind of part it is, in a word or two ("Maths", "History"), as Claude tagged it. Null when untagged. */
  styleTag?: string | null;
}

/** A chapter as a plan gives it. A style and a tag are set only where the plan names them. */
export interface ChapterInput {
  title: string;
  goal?: string;
  targetDurationSec?: number;
  /** The chapter's own style; "" to follow the video's. Left out, a kept chapter keeps the one it has. */
  filmStyle?: string;
  /** "" for none. Left out, a kept chapter keeps the one it has. */
  styleTag?: string;
}

export function listChapters(studio: Studio, projectId: string): Chapter[] {
  return fromRows<Chapter>(studio.db.all("SELECT * FROM chapters WHERE project_id = ? ORDER BY position", [projectId]));
}

export function getChapter(studio: Studio, id: string): Chapter {
  const row = fromRow<Chapter>(studio.db.get("SELECT * FROM chapters WHERE id = ?", [id]));
  if (!row) throw new Error(`No chapter with the id "${id}"`);
  return row;
}

export function addChapter(
  studio: Studio,
  projectId: string,
  input: { title: string; goal?: string; targetDurationSec?: number },
): Chapter {
  const id = newId("ch");
  studio.db.tx(() => {
    const next = studio.db.get<{ n: number }>("SELECT COALESCE(MAX(position), 0) + 1 AS n FROM chapters WHERE project_id = ?", [projectId])!.n;
    studio.db.run("INSERT INTO chapters (id, project_id, position, title, goal, target_duration_sec) VALUES (?, ?, ?, ?, ?, ?)", [
      id,
      projectId,
      next,
      input.title,
      input.goal ?? "",
      Math.round(input.targetDurationSec ?? 0),
    ]);
  });
  studio.emit("chapter.changed", { projectId, targetId: id });
  return getChapter(studio, id);
}

/**
 * Replace the chapter plan. Chapters that already have scenes are kept and matched by title,
 * so re-planning the outline never throws away finished work.
 *
 * With `dropUnmatched`, for an outline that was reopened before any scene was built: a chapter
 * the new plan leaves out goes, with its scene list, which is only a plan and is written again anyway.
 */
export function proposeChapters(
  studio: Studio,
  projectId: string,
  chapters: ChapterInput[],
  opts: { dropUnmatched?: boolean } = {},
): Chapter[] {
  studio.db.tx(() => {
    const existing = listChapters(studio, projectId);
    const keep = new Set<string>();
    chapters.forEach((c, i) => {
      const match = existing.find((e) => !keep.has(e.id) && e.title.trim().toLowerCase() === c.title.trim().toLowerCase());
      if (match) {
        keep.add(match.id);
        studio.db.run("UPDATE chapters SET position = ?, goal = ?, target_duration_sec = ? WHERE id = ?", [
          i + 1,
          c.goal ?? match.goal,
          Math.round(c.targetDurationSec ?? match.targetDurationSec),
          match.id,
        ]);
        if (c.filmStyle !== undefined || c.styleTag !== undefined) setChapterStyleRow(studio, match.id, c.filmStyle !== undefined ? c.filmStyle || null : (match.filmStyle ?? null), c.styleTag !== undefined ? c.styleTag || null : (match.styleTag ?? null));
      } else {
        const id = newId("ch");
        keep.add(id);
        studio.db.run("INSERT INTO chapters (id, project_id, position, title, goal, target_duration_sec) VALUES (?, ?, ?, ?, ?, ?)", [
          id,
          projectId,
          i + 1,
          c.title,
          c.goal ?? "",
          Math.round(c.targetDurationSec ?? 0),
        ]);
        if (c.filmStyle !== undefined || c.styleTag !== undefined) setChapterStyleRow(studio, id, c.filmStyle || null, c.styleTag || null);
      }
    });
    let tail = chapters.length;
    for (const old of existing) {
      if (keep.has(old.id)) continue;
      const hasScenes = studio.db.get("SELECT 1 FROM scenes WHERE chapter_id = ? LIMIT 1", [old.id]);
      if (hasScenes && !opts.dropUnmatched) studio.db.run("UPDATE chapters SET position = ? WHERE id = ?", [++tail, old.id]);
      else studio.db.run("DELETE FROM chapters WHERE id = ?", [old.id]);
    }
  });
  studio.emit("chapter.changed", { projectId });
  return listChapters(studio, projectId);
}

export function updateChapter(studio: Studio, id: string, patch: Partial<Pick<Chapter, "title" | "goal" | "targetDurationSec" | "status">>): Chapter {
  const c = getChapter(studio, id);
  studio.db.run("UPDATE chapters SET title = ?, goal = ?, target_duration_sec = ?, status = ? WHERE id = ?", [
    patch.title ?? c.title,
    patch.goal ?? c.goal,
    Math.round(patch.targetDurationSec ?? c.targetDurationSec),
    patch.status ?? c.status,
    id,
  ]);
  studio.emit("chapter.changed", { projectId: c.projectId, targetId: id });
  return getChapter(studio, id);
}

/**
 * Keep a chapter whose scene list is approved in step with its scenes: "done" once every
 * scene is approved, "in_production" while any of them still needs work.
 */
export function syncChapterStatus(studio: Studio, chapterId: string): Chapter {
  const chapter = getChapter(studio, chapterId);
  if (chapter.status !== "in_production" && chapter.status !== "done") return chapter;
  const count = studio.db.get<{ n: number; approved: number | null }>("SELECT COUNT(*) AS n, SUM(status = 'approved') AS approved FROM scenes WHERE chapter_id = ?", [chapterId])!;
  const next: ChapterStatus = count.n > 0 && count.approved === count.n ? "done" : "in_production";
  return next === chapter.status ? chapter : updateChapter(studio, chapterId, { status: next });
}

/** Write a chapter's style and tag as they are. The checks and the scenes it makes out of date are in studio/styles.ts. */
export function setChapterStyleRow(studio: Studio, id: string, filmStyle: string | null, styleTag: string | null) {
  studio.db.run("UPDATE chapters SET film_style = ?, style_tag = ? WHERE id = ?", [filmStyle, styleTag, id]);
}
