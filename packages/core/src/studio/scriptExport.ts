/**
 * The script as one Markdown file, for reading and marking up outside the studio. It holds
 * the words as they stand now: a chapter that has scenes is given scene by scene, as the
 * narrator will say it, and a chapter that has none yet is given from the written script.
 */
import { scriptSections, spokenSec } from "./script.js";
import { listChapters } from "./store/chapters.js";
import { latestDocument, readDocument } from "./store/documents.js";
import { getProject } from "./store/projects.js";
import { listScenes, sceneNarration } from "./store/scenes.js";
import type { Studio } from "./studio.js";

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

export function scriptMarkdown(studio: Studio, projectId: string): { fileName: string; markdown: string } {
  const project = getProject(studio, projectId);
  const chapters = listChapters(studio, project.id);
  const doc = latestDocument(studio, project.id, "script");
  const written = doc ? readDocument(studio, doc) : undefined;
  const sections = written ? scriptSections(written) : [];
  const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const parts: string[] = [];
  const said: string[] = [];
  for (const chapter of chapters) {
    const scenes = listScenes(studio, project.id, chapter.id);
    const section = sections.find((s) => sameTitle(s.title, chapter.title)) ?? (sections.length === chapters.length ? sections[chapter.position - 1] : undefined);
    let body: string;
    if (scenes.length) {
      body = scenes.map((s) => `### ${chapter.position}.${s.position} ${s.title}\n\n${sceneNarration(studio, s).trim()}`).join("\n\n");
      said.push(...scenes.map((s) => sceneNarration(studio, s)));
    } else if (section?.text) {
      body = section.text;
      said.push(section.text);
    } else continue;
    const length = spokenSec(scenes.length ? scenes.map((s) => sceneNarration(studio, s)).join(" ") : section!.text);
    parts.push(`## ${chapter.position}. ${chapter.title}\n\n_About ${clock(length)} spoken, planned at ${clock(chapter.targetDurationSec)}._\n\n${body}`);
  }
  // A script written before the chapters line up with it is still worth reading as it is.
  if (!parts.length && written) {
    parts.push(written.replace(/^#\s.*\n+/, "").trim());
    said.push(written);
  }
  if (!parts.length) throw new Error("This video has no script yet. It can be exported once the script or a chapter's scene list is written.");
  const words = said.join(" ").split(/\s+/).filter(Boolean).length;
  const status = doc ? `Script version ${doc.version}, ${doc.status === "approved" ? "approved" : "not approved yet"}.` : "Written with the scene lists; this video has no separate script.";
  const head = [
    `# ${project.title}: script`,
    `Exported ${new Date().toISOString().slice(0, 10)} for review. ${status}`,
    `${words} words, about ${clock(spokenSec(said.join(" ")))} spoken. The video is planned at ${clock(project.targetDurationSec)}.`,
    "Chapters with scenes are given scene by scene, in the words the narrator says now.",
  ];
  return { fileName: `${project.slug}-script.md`, markdown: `${head[0]}\n\n${head.slice(1).join("  \n")}\n\n${parts.join("\n\n")}\n` };
}
