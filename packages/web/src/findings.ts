/** Where in the script a finding of a check points: a scene, a chapter, or nowhere that can be named. */
export interface FindingPlace {
  sceneId?: string;
  chapterId?: string;
  /** What the button says it sends the note to. */
  name: string;
}

interface SceneRef {
  id: string;
  chapterId: string;
  label: string;
  title: string;
}
interface ChapterRef {
  id: string;
  position: number;
  title: string;
}

/**
 * Read the place a check gave, such as "2.3 The counter-wave", "Chapter 2", "Opening" or
 * "Ending", against the scenes and chapters of the video.
 */
export function findingPlace(where: string, scenes: SceneRef[], chapters: ChapterRef[]): FindingPlace | undefined {
  const text = where.trim();
  if (!text) return undefined;
  const asScene = (s: SceneRef | undefined) => (s ? { sceneId: s.id, chapterId: s.chapterId, name: `scene ${s.label}` } : undefined);
  const label = /(?:^|[^\d.])(\d+\.\d+)(?!\d)/.exec(text)?.[1];
  if (label) {
    const scene = asScene(scenes.find((s) => s.label === label));
    if (scene) return scene;
  }
  const position = /\bchapter\s+(\d+)/i.exec(text)?.[1];
  if (position) {
    const chapter = chapters.find((c) => c.position === Number(position));
    if (chapter) return { chapterId: chapter.id, name: `chapter ${chapter.position}` };
  }
  const lower = text.toLowerCase();
  const titled = scenes.find((s) => s.title.trim().length > 3 && lower.includes(s.title.trim().toLowerCase()));
  if (titled) return asScene(titled);
  if (/^(the )?(opening|hook|start|first scene)\b/.test(lower)) return asScene(scenes[0]);
  if (/^(the )?(ending|end|last scene|close)\b/.test(lower)) return asScene(scenes[scenes.length - 1]);
  const chapter = chapters.find((c) => c.title.trim().length > 3 && lower.includes(c.title.trim().toLowerCase()));
  return chapter ? { chapterId: chapter.id, name: `chapter ${chapter.position}` } : undefined;
}

/** The finding as a review note: where, what is wrong, and what to change. */
export function findingNote(where: string, problem: string, fix?: string): string {
  const end = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
  return `${where.trim()}: ${end(problem)}${fix?.trim() ? ` Change: ${end(fix)}` : ""}`;
}
