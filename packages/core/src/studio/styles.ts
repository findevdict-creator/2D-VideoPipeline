/**
 * Choosing the style of a chapter or of one scene, in a video that mixes film styles. How a
 * scene's style and colours are worked out is in store/styles.ts.
 */
import { FILM_STYLE_IDS, filmStyle } from "./model/filmStyle.js";
import type { Studio } from "./studio.js";
import { getChapter, setChapterStyleRow, type Chapter } from "./store/chapters.js";
import { getProject } from "./store/projects.js";
import { getScene, listScenes, setSceneStatus, type Scene } from "./store/scenes.js";
import { isShortVideo, MAX_STYLES, sceneStyleId, sceneTheme, usedStyles } from "./store/styles.js";

export interface StyleChange {
  /** Scenes already drawn in the old style, now marked out of date. */
  stale: string[];
}

function check(studio: Studio, projectId: string, id: string | null) {
  if (id !== null && !FILM_STYLE_IDS.includes(id)) throw new Error(`There is no style called "${id}".`);
  const project = getProject(studio, projectId);
  if (id !== null && isShortVideo(project)) throw new Error("A Short is made in one style. Change the Short's own style under its settings instead.");
}

/** Statuses of a scene whose picture is already drawn, and goes out of date when its look changes. */
const DRAWN = ["rendered", "needs_review", "approved"];

/**
 * Make a change that may alter how scenes look, refuse it when the video would then be made
 * in more styles than it may, and mark out of date the drawn scenes whose look it changed.
 */
function restyle(studio: Studio, projectId: string, scenes: Scene[], write: () => void, undo: () => void, why: (scene: Scene) => string): StyleChange {
  const before = new Map(scenes.map((s) => [s.id, JSON.stringify(sceneTheme(studio, s))]));
  write();
  const used = usedStyles(studio, projectId);
  if (used.length > MAX_STYLES) {
    undo();
    throw new Error(`A video is made in at most ${MAX_STYLES} styles, so it reads as one video. This one would use ${used.length}: ${used.map((u) => filmStyle(u.id).name).join(", ")}. Set a chapter back to a style the video already uses first.`);
  }
  const stale: string[] = [];
  for (const old of scenes) {
    const scene = getScene(studio, old.id);
    if (JSON.stringify(sceneTheme(studio, scene)) === before.get(scene.id)) continue;
    if (!DRAWN.includes(scene.status)) continue;
    setSceneStatus(studio, scene.id, "stale", why(scene));
    stale.push(scene.id);
  }
  return { stale };
}

/**
 * Set the style a chapter is made in, or `null` to follow the video's. `tag` says what kind
 * of part the chapter is; left out, the tag it has is kept.
 */
export function setChapterStyle(studio: Studio, chapterId: string, id: string | null, tag?: string | null): StyleChange & { chapter: Chapter } {
  const chapter = getChapter(studio, chapterId);
  check(studio, chapter.projectId, id);
  const project = getProject(studio, chapter.projectId);
  // Choosing the video's own style is the same as following it.
  const value = id === project.settings.theme.filmStyle ? null : id;
  const keptTag = tag === undefined ? (chapter.styleTag ?? null) : tag?.trim() || null;
  const change = restyle(
    studio,
    chapter.projectId,
    listScenes(studio, chapter.projectId, chapter.id),
    () => setChapterStyleRow(studio, chapter.id, value, keptTag),
    () => setChapterStyleRow(studio, chapter.id, chapter.filmStyle ?? null, chapter.styleTag ?? null),
    () => `Chapter ${chapter.position} is now made in ${filmStyle(value ?? project.settings.theme.filmStyle).name}. Build this scene again to draw it in that style.`,
  );
  studio.emit("chapter.changed", { projectId: chapter.projectId, targetId: chapter.id });
  return { ...change, chapter: getChapter(studio, chapter.id) };
}

/** Set the style one scene is made in, or `null` to follow its chapter's. */
export function setSceneStyle(studio: Studio, sceneId: string, id: string | null): StyleChange & { scene: Scene } {
  const scene = getScene(studio, sceneId);
  check(studio, scene.projectId, id);
  const write = (value: string | null) => studio.db.run("UPDATE scenes SET film_style = ? WHERE id = ?", [value, scene.id]);
  // Choosing the chapter's own style is the same as following it.
  const project = getProject(studio, scene.projectId);
  const chapter = getChapter(studio, scene.chapterId);
  const value = id !== null && id === (chapter.filmStyle ?? project.settings.theme.filmStyle) ? null : id;
  // The scene after this one may continue its picture, which a change of style breaks, so it is looked at too.
  const all = listScenes(studio, scene.projectId);
  const next = all[all.findIndex((s) => s.id === scene.id) + 1];
  const styleBefore = sceneStyleId(studio, scene);
  const change = restyle(
    studio,
    scene.projectId,
    [scene],
    () => write(value),
    () => write(scene.filmStyle ?? null),
    () => `This scene is now made in ${filmStyle(value ?? chapter.filmStyle ?? project.settings.theme.filmStyle).name}. Build it again to draw it in that style.`,
  );
  if (next && sceneStyleId(studio, getScene(studio, scene.id)) !== styleBefore && (next.plan.transition ?? "cut") !== "cut" && DRAWN.includes(next.status)) {
    setSceneStatus(studio, next.id, "stale", "The scene before this one changed style, so this one cannot pick up its picture. Build it again.");
    change.stale.push(next.id);
  }
  studio.emit("scene.changed", { projectId: scene.projectId, targetId: scene.id });
  return { ...change, scene: getScene(studio, scene.id) };
}
