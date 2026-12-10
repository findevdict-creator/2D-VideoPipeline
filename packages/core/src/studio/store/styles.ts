/**
 * Mixed styles: a video made in more than one film style.
 *
 * The video has its style, as it always had (theme.filmStyle). A chapter may be made in a
 * style of its own, and a scene may override its chapter's. A scene's style is its own, else
 * its chapter's, else the video's. A Short is always made in one style, so a Short ignores both.
 *
 * Forcing every style onto one palette turns them all into the same style, because a style is
 * mostly its ground and its values (paper against slate, monochrome against colour). So a scene
 * in another style keeps that style's own ground and colours, and shares the video's accent and
 * font, which is what makes the parts read as one video. The accent is shared only where it can
 * be seen on the style's ground; otherwise the style keeps its own.
 */
import { contrast, type Theme } from "../model/project.js";
import { filmStyle, STUDIO_DEFAULT } from "../model/filmStyle.js";
import type { Studio } from "../studio.js";
import { getChapter, listChapters, type Chapter } from "./chapters.js";
import { getProject, type Project } from "./projects.js";
import type { ProjectSettings } from "../model/project.js";

/** The most styles one video is made in, its own included, so it never feels like a sampler. */
export const MAX_STYLES = 3;

/** The least contrast the shared accent needs against a style's ground to be used there. */
const ACCENT_CONTRAST = 2;

/** A Short is made in one style: chapter and scene styles do not apply to it. */
export function isShortVideo(project: Pick<Project, "aspect" | "shortOf">): boolean {
  return project.aspect === "9:16" || Boolean(project.shortOf);
}

/** What a scene row carries about its style. */
interface StyledScene {
  projectId: string;
  chapterId: string;
  filmStyle?: string | null;
}

/** The style a chapter is made in: its own, else the video's. */
export function chapterStyleId(studio: Studio, chapter: Pick<Chapter, "projectId" | "filmStyle">, project: Project = getProject(studio, chapter.projectId)): string {
  if (!isShortVideo(project) && chapter.filmStyle) return chapter.filmStyle;
  return project.settings.theme.filmStyle;
}

/** The style a scene is made in: its own, else its chapter's, else the video's. */
export function sceneStyleId(studio: Studio, scene: StyledScene, project: Project = getProject(studio, scene.projectId)): string {
  if (!isShortVideo(project) && scene.filmStyle) return scene.filmStyle;
  return chapterStyleId(studio, getChapter(studio, scene.chapterId), project);
}

/**
 * The theme a part in another style is drawn with: that style's ground, colours and line
 * style, with the video's accent and font when they are shared. The video's own style gives
 * the video's theme unchanged.
 */
export function styledTheme(video: Theme, styleId: string, share: boolean): Theme {
  if (styleId === video.filmStyle) return video;
  const style = filmStyle(styleId);
  const palette = Object.fromEntries(Object.entries(style.palette).map(([k, v]) => [k, v.toUpperCase()])) as Theme["palette"];
  if (share && contrast(video.palette.accent, palette.background) >= ACCENT_CONTRAST) palette.accent = video.palette.accent;
  return {
    ...video,
    filmStyle: style.id,
    look: style.look,
    palette,
    fontFamily: share ? video.fontFamily : style.fontFamily,
    visualStyle: style.id === STUDIO_DEFAULT ? video.visualStyle : `${style.name}: ${style.guide.essence}`,
  };
}

/** The theme a scene is drawn with. `settings` are the scene's own settings, when the caller has them. */
export function sceneTheme(studio: Studio, scene: StyledScene, settings?: ProjectSettings): Theme {
  const project = getProject(studio, scene.projectId);
  const s = settings ?? project.settings;
  return styledTheme(s.theme, sceneStyleId(studio, scene, project), s.styles.shareAccentAndFont);
}

/** A style the video is made in, and which chapters use it. */
export interface UsedStyle {
  id: string;
  /** The chapters made in it, by position. */
  chapters: number[];
  /** Scenes set to it in a chapter of another style, by label ("2.3"). */
  scenes: string[];
}

/**
 * Every style the video is made in, the video's own first. A chapter counts for its style;
 * a scene counts only where it sets a style its chapter is not made in. The video's own style
 * counts only when some chapter, or no chapter at all, is made in it.
 */
export function usedStyles(studio: Studio, projectId: string): UsedStyle[] {
  const project = getProject(studio, projectId);
  const own = project.settings.theme.filmStyle;
  const used = new Map<string, UsedStyle>();
  const at = (id: string) => used.get(id) ?? (used.set(id, { id, chapters: [], scenes: [] }).get(id) as UsedStyle);
  const chapters = listChapters(studio, projectId);
  if (!chapters.length) at(own);
  for (const chapter of chapters) {
    const id = chapterStyleId(studio, chapter, project);
    at(id).chapters.push(chapter.position);
    if (isShortVideo(project)) continue;
    const scenes = studio.db.all<{ position: number; film_style: string | null }>("SELECT position, film_style FROM scenes WHERE chapter_id = ? AND film_style IS NOT NULL ORDER BY position", [chapter.id]);
    for (const s of scenes) if (s.film_style && s.film_style !== id) at(s.film_style).scenes.push(`${chapter.position}.${s.position}`);
  }
  return [...used.values()].sort((a, b) => (a.id === own ? -1 : b.id === own ? 1 : 0));
}

/** True when the video is made in more than one style. */
export function isMixed(studio: Studio, projectId: string): boolean {
  return usedStyles(studio, projectId).length > 1;
}

/**
 * The one style a Short of a mixed video is made in, as the theme it is drawn with: for a Short
 * built from scenes of the long video, the style most of those scenes are in (the video's own
 * on a tie); for any other Short, the video's own.
 */
export function shortTheme(studio: Studio, longVideo: Project, sourceSceneIds: string[] = []): Theme {
  const video = longVideo.settings.theme;
  const counts = new Map<string, number>();
  for (const id of sourceSceneIds) {
    const row = studio.db.get<{ project_id: string; chapter_id: string; film_style: string | null }>("SELECT project_id, chapter_id, film_style FROM scenes WHERE id = ?", [id]);
    if (!row) continue;
    const style = sceneStyleId(studio, { projectId: row.project_id, chapterId: row.chapter_id, filmStyle: row.film_style }, longVideo);
    counts.set(style, (counts.get(style) ?? 0) + 1);
  }
  let best = video.filmStyle;
  for (const [id, n] of counts) if (n > (counts.get(best) ?? 0)) best = id;
  return styledTheme(video, best, longVideo.settings.styles.shareAccentAndFont);
}
