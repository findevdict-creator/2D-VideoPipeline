/**
 * The script: the whole narration written as one piece, a section per chapter, and approved
 * before any scene is planned. Scene lists are then cut from it, so the chapters read as one
 * video. Every video has one, except a Short of a single chapter.
 */
import { isShortVideo } from "./store/styles.js";
import type { Studio } from "./studio.js";
import { listChapters, type Chapter } from "./store/chapters.js";
import { latestDocument, readDocument } from "./store/documents.js";
import { listScenes, sceneNarration } from "./store/scenes.js";
import type { Project } from "./store/projects.js";
import { paragraphModels, withoutModelLines } from "./scriptModels.js";
import { namesMadeAs } from "./characters.js";
import { readCastLine } from "./castLines.js";

export interface ScriptSection {
  title: string;
  /** What is said: the section without its "[3D: ...]" lines. */
  text: string;
  /** The section as written, with its "[3D: ...]" lines, when it has any. */
  withModels?: string;
}

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
const sameTitle = (a: string, b: string) => words(a).join(" ") === words(b).join(" ");

/**
 * Whether this video gets a script stage: every video does, however
 * many chapters it has, because the Characters list, the style guide and the 3D models are made
 * from the script. A Short of one chapter still writes its words with its scene list: it is drawn
 * with a look and characters that are settled before it.
 */
export function scriptFirst(studio: Studio, project: Project): boolean {
  // A story's script is its screenplay, which the shots are cut from however short the story is.
  if (project.mode === "story") return true;
  if (studio.config.skipScriptStage) return false;
  return !isShortVideo(project) || listChapters(studio, project.id).length > 1;
}

/**
 * The narration a video's scene lists say now, as a script: a section per chapter, a paragraph
 * per scene. For a video that went without a script stage, so that its words can be changed
 * the way a script is. Undefined when no scene has narration.
 */
export function scriptFromScenes(studio: Studio, project: Project): string | undefined {
  const scenes = listScenes(studio, project.id);
  const sections = listChapters(studio, project.id)
    .map((c) => ({ title: c.title, paragraphs: scenes.filter((s) => s.chapterId === c.id).map((s) => sceneNarration(studio, s).trim()).filter(Boolean) }))
    .filter((c) => c.paragraphs.length);
  if (!sections.length) return undefined;
  return `# ${project.title}\n\n${sections.map((c) => `## ${c.title}\n\n${c.paragraphs.join("\n\n")}`).join("\n\n")}\n`;
}

/** One line of a screenplay: something said, or something that happens. */
export interface ScreenplayLine {
  kind: "line" | "action";
  /** For a spoken line: who says it. */
  speaker?: string;
  text: string;
}

/**
 * A screenplay section read line by line. A spoken line is "NAME: the words"; a line in
 * parentheses is an action, which nobody says; any other line is the narrator's.
 */
export function screenplayLines(text: string, narrator = "Narrator"): ScreenplayLine[] {
  const out: ScreenplayLine[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim().replace(/^[-*]\s+/, "");
    // A heading or a rule is the page's own, not part of what happens.
    if (!line || /^#{1,6}\s/.test(line) || /^([-*_])\1{2,}$/.test(line)) continue;
    if (/^[(\[].*[)\]]$/.test(line) || /^_.*_$/.test(line)) {
      out.push({ kind: "action", text: line.replace(/^[(\[_]\s*|\s*[)\]_]$/g, "") });
      continue;
    }
    const said = /^\**([A-Za-z][A-Za-z0-9 _-]{0,29}?)\**\s*(?:\(([^)]*)\))?\s*:\**\s*(.+)$/.exec(line);
    if (said) out.push({ kind: "line", speaker: said[1]!.trim(), text: said[3]!.trim() });
    else out.push({ kind: "line", speaker: narrator, text: line });
  }
  return out;
}

/** Only what is said in a screenplay section: the words, without who says them and without the actions. */
export const screenplaySpoken = (text: string) =>
  screenplayLines(text)
    .filter((l) => l.kind === "line")
    .map((l) => l.text)
    .join(" ");

/** The script cut at its chapter headings ("## Title"). Anything before the first heading, such as a title, is left out. */
export function scriptSections(markdown: string): ScriptSection[] {
  const sections: ScriptSection[] = [];
  let current: { title: string; lines: string[] } | undefined;
  for (const line of markdown.replace(/\r/g, "").split("\n")) {
    const heading = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) {
      current = { title: heading[1]!.replace(/^(chapter\s+)?\d+[.:)]\s*/i, "").trim(), lines: [] };
      sections.push({ title: current.title, text: "" });
    } else if (current && !/^#\s/.test(line)) current.lines.push(line);
    if (current) {
      const section = sections[sections.length - 1]!;
      const raw = current.lines.join("\n").trim();
      // A "[3D: ...]" line names a model a scene shows: it is kept beside the words, never said.
      section.text = withoutModelLines(raw).replace(/\n{3,}/g, "\n\n").trim();
      if (raw !== section.text) section.withModels = raw;
      else delete section.withModels;
    }
  }
  return sections;
}

/** About how long a text takes to say, at the pace narration is planned at. */
export const spokenSec = (text: string) => Math.round((words(text).length / 150) * 60);

/**
 * What stops a script from being saved: it must have one section per chapter, in order and
 * under the chapter's own title, because each scene list is cut from its section.
 */
export function scriptProblems(markdown: string, chapters: Chapter[]): string[] {
  const sections = scriptSections(markdown);
  const expected = chapters.map((c) => `"## ${c.title}"`).join(", ");
  if (sections.length !== chapters.length) {
    return [`The script has ${sections.length} chapter heading(s) and the video has ${chapters.length} chapters. Write one section per chapter, in order, each under its heading: ${expected}.`];
  }
  const problems: string[] = [];
  chapters.forEach((c, i) => {
    const section = sections[i]!;
    if (!sameTitle(section.title, c.title)) problems.push(`Section ${i + 1} is headed "${section.title}" but chapter ${c.position} is called "${c.title}". Use the chapter's title as the heading, and keep the chapters in order.`);
    else if (words(section.text).length < 8) problems.push(`The section for chapter ${c.position}, "${c.title}", has no narration.`);
  });
  return problems;
}

/** The approved script, and one chapter's section of it. Undefined when the video has no approved script. */
export function approvedScript(studio: Studio, projectId: string): { markdown: string; version: number; sections: ScriptSection[] } | undefined {
  const doc = latestDocument(studio, projectId, "script", { approvedOnly: true });
  if (!doc) return undefined;
  const markdown = readDocument(studio, doc);
  return { markdown, version: doc.version, sections: scriptSections(markdown) };
}

export function chapterScript(studio: Studio, chapter: Chapter): string | undefined {
  const script = approvedScript(studio, chapter.projectId);
  if (!script) return undefined;
  const chapters = listChapters(studio, chapter.projectId);
  // By title first, so a chapter plan that changed after the script was approved still finds its text.
  const section = script.sections.find((s) => sameTitle(s.title, chapter.title)) ?? (script.sections.length === chapters.length ? script.sections[chapter.position - 1] : undefined);
  return section?.text || undefined;
}

/** The 3D models each paragraph of one chapter of the approved script names, for the paragraphs that name any. */
export function chapterModels(studio: Studio, chapter: Chapter): { narration: string; models: string[] }[] {
  const script = approvedScript(studio, chapter.projectId);
  if (!script) return [];
  const chapters = listChapters(studio, chapter.projectId);
  const section = script.sections.find((s) => sameTitle(s.title, chapter.title)) ?? (script.sections.length === chapters.length ? script.sections[chapter.position - 1] : undefined);
  if (!section?.withModels) return [];
  // With a Characters list, a name the paragraph tags is a model only when the list makes it one.
  return paragraphModels(section.withModels)
    .map((p) => ({ narration: p.text, models: namesMadeAs(studio, chapter.projectId, p, "3d") }))
    .filter((p) => p.models.length && p.narration);
}

/** The newest script when it is a revision still waiting for the person: written after another version was approved. */
export function pendingScript(studio: Studio, projectId: string): { id: string; version: number; markdown: string } | undefined {
  const doc = latestDocument(studio, projectId, "script");
  if (!doc || doc.status !== "needs_review" || !latestDocument(studio, projectId, "script", { approvedOnly: true })) return undefined;
  return { id: doc.id, version: doc.version, markdown: readDocument(studio, doc) };
}

/**
 * The chapters whose words differ between two versions of the script. Only these have their
 * scene lists cut again when the newer version is approved.
 */
export function changedChapters(chapters: Chapter[], before: string, after: string): Chapter[] {
  const section = (markdown: string, c: Chapter) => {
    const sections = scriptSections(markdown);
    const found = sections.find((s) => sameTitle(s.title, c.title)) ?? (sections.length === chapters.length ? sections[c.position - 1] : undefined);
    return words(found?.text ?? "").join(" ");
  };
  return chapters.filter((c) => section(before, c) !== section(after, c));
}

/**
 * How much of a chapter's script its scene list still says, from 0 to 1: the words the two
 * have in common, each counted as often as it occurs, over the longer of the two. Splitting
 * a sentence or changing a word barely moves it; rewriting, cutting or adding does.
 */
export function scriptKept(script: string, narration: string): number {
  const a = words(script);
  const b = words(narration);
  if (!a.length || !b.length) return 0;
  const left = new Map<string, number>();
  for (const w of a) left.set(w, (left.get(w) ?? 0) + 1);
  let both = 0;
  for (const w of b) {
    const n = left.get(w) ?? 0;
    if (n > 0) {
      both++;
      left.set(w, n - 1);
    }
  }
  return both / Math.max(a.length, b.length);
}

/** Below this, a scene list no longer says what the approved script says. */
export const SCRIPT_KEPT_MIN = 0.85;

/** The Grease Pencil cast each paragraph of one chapter of the approved script names, for the paragraphs that name any: those are cartoon scenes. */
export function chapterCast(studio: Studio, chapter: Chapter): { narration: string; cast: string[] }[] {
  const script = approvedScript(studio, chapter.projectId);
  if (!script) return [];
  const chapters = listChapters(studio, chapter.projectId);
  const section = script.sections.find((s) => sameTitle(s.title, chapter.title)) ?? (script.sections.length === chapters.length ? script.sections[chapter.position - 1] : undefined);
  if (!section?.withModels) return [];
  return paragraphModels(section.withModels)
    .map((p) => ({ narration: p.text, cast: namesMadeAs(studio, chapter.projectId, p, "cast") }))
    .filter((p) => p.narration && p.cast.length);
}
