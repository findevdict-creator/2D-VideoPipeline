/**
 * A script the person wrote themselves, or had written elsewhere, and pasted in whole.
 *
 * The video is then built backwards from it. The outline run reads the script, writes the
 * outline that describes it and says where each chapter begins; the studio cuts the person's
 * text at those places, so no word is retyped by Claude. The bible and the shared components
 * follow from what the script and its visual notes keep coming back to, there is no script
 * stage, and each scene list is its chapter's paragraphs cut into scenes.
 *
 * The format is plain text: paragraphs of narration with an empty line between them, an
 * optional "[Visual: ...]" line under a paragraph for what the viewer should see while it is
 * said, and optional "## " headings where the person wants a chapter to begin. It is described
 * for the person in packages/lib/guides/own-script.md.
 *
 * What the checks find in the script is advice. Nothing here stops a stage: every finding is
 * a flag the person fixes in their script or accepts as it is.
 */
import fs from "node:fs";
import path from "node:path";
import { nowIso } from "./ids.js";
import { MAX_DURATION_SEC, MIN_DURATION_SEC } from "./model/project.js";
import { measuredFindings, measureScript } from "./retention.js";
import { scriptProblems, scriptSections, spokenSec } from "./script.js";
import { proposeChapters, type Chapter } from "./store/chapters.js";
import { latestDocument, readDocument, saveDocument } from "./store/documents.js";
import { getProject, projectPaths, updateProject, type Project } from "./store/projects.js";
import type { Studio } from "./studio.js";

export interface OwnParagraph {
  /** Its number in the script, from 1. Chapters are cut by these. */
  n: number;
  /** What the narrator says, exactly as the person wrote it. */
  text: string;
  /** The person's note on what the viewer sees while it is said. */
  visual?: string;
  /** A heading the person put above it: where they want a chapter to begin. */
  heading?: string;
}

export interface ParsedOwnScript {
  paragraphs: OwnParagraph[];
  words: number;
  spokenSec: number;
  /** How many paragraphs carry a visual note. */
  notes: number;
  /** Lines in square brackets that are not visual notes, such as "[music]" or a time code. They are not narration and are left out. */
  leftOut: string[];
}

export const FLAG_KINDS = ["length", "hook", "ending", "stall", "visual", "pacing", "other"] as const;
export type FlagKind = (typeof FLAG_KINDS)[number];

/** Something a check noticed in the person's script. Advice only: the person changes the script or accepts it. */
export interface OwnScriptFlag {
  id: string;
  kind: FlagKind;
  /** Where in the script, as the person sees it: "Paragraph 4", "Opening", "The whole script". */
  where: string;
  problem: string;
  suggestion: string;
  /** "counted" needs no judgment, such as the length; "read" is what Claude noticed while planning. */
  by: "counted" | "read";
  /** The person has said the script stays as it is here. */
  accepted: boolean;
}

interface Meta {
  at: string;
  /** The length the person asked for, when they chose one instead of leaving it to the script. */
  wantedSec: number | null;
  flags: OwnScriptFlag[];
}

const MAX_CHARS = 200_000;
const MIN_WORDS = 20;

const wordsOf = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
const norm = (text: string) => wordsOf(text).join(" ");
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

const VISUAL_WORDS = "visuals?|visual note|on[- ]screen|b-?roll|animation|graphics?";
/** "[Visual: a satellite circles the Earth]", anywhere in a line. Round brackets are taken too. */
const VISUAL_BRACKET = new RegExp(`[\\[(]\\s*\\**\\s*(?:${VISUAL_WORDS})\\s*\\**\\s*[:\\-–—]\\s*\\**\\s*([^\\])]+?)\\s*[\\])]`, "gi");
/** "Visual: a satellite circles the Earth" or "**Visual:** ..." as a line of its own. */
const VISUAL_LINE = new RegExp(`^\\s*(?:[-*>]\\s*)?\\**\\s*(?:${VISUAL_WORDS})\\s*\\**\\s*:\\s*\\**\\s*(.+?)\\s*$`, "i");
/** A whole line in square brackets that is not a visual note: a direction, a time code, a music cue. */
const DIRECTION = /^\s*\**\s*\[[^\]]*\]\s*\**\s*$/;
/** "Narrator:" and its like in front of a paragraph. The label is not said. */
const SPEAKER = /^\s*\**\s*(?:narrator|narration|voice[- ]?over|v\.?o\.?)\s*\**\s*:\s*\**\s*/i;
const HEADING = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/;
const RULE = /^\s*(?:[-*_]\s*){3,}$/;

/** Read a pasted script: what is narration, what is a visual note, and where the person put headings. */
export function parseOwnScript(raw: string): ParsedOwnScript {
  // A note may run over several lines inside its brackets; it is read as one.
  const text = raw.replace(/\r/g, "").replace(new RegExp(`[\\[(]\\s*\\**\\s*(?:${VISUAL_WORDS})\\b[^\\])]*[\\])]`, "gi"), (note) => note.replace(/\s*\n\s*/g, " "));
  // With "## " headings in it, a single "# " line is the script's title and not a chapter.
  const titled = /^\s*#{2,6}\s+\S/m.test(text);
  const paragraphs: OwnParagraph[] = [];
  const leftOut: string[] = [];
  let lines: string[] = [];
  let notes: string[] = [];
  let heading: string | undefined;
  /** Notes met before any narration: they belong to the paragraph that follows. */
  let early: string[] = [];
  const close = () => {
    const said = lines.join(" ").replace(/\s+/g, " ").trim();
    if (said) {
      const visual = [...early, ...notes].join(" ").trim();
      paragraphs.push({ n: paragraphs.length + 1, text: said, ...(visual ? { visual } : {}), ...(heading ? { heading } : {}) });
      heading = undefined;
      early = [];
    } else if (notes.length) {
      // A note standing by itself is about the paragraph above it.
      const last = paragraphs[paragraphs.length - 1];
      if (last && !heading) last.visual = [last.visual, ...notes].filter(Boolean).join(" ");
      else early.push(...notes);
    }
    lines = [];
    notes = [];
  };
  for (const line of text.split("\n")) {
    if (!line.trim() || RULE.test(line)) {
      close();
      continue;
    }
    const title = HEADING.exec(line);
    if (title) {
      close();
      if (!(titled && /^\s*#\s/.test(line))) heading = title[1]!.replace(/\*+/g, "").trim();
      continue;
    }
    const whole = VISUAL_LINE.exec(line);
    if (whole && !/^[\[(]/.test(line.trim())) {
      notes.push(whole[1]!.replace(/\*+/g, "").trim());
      continue;
    }
    let rest = line.replace(VISUAL_BRACKET, (_all, note: string) => {
      notes.push(note.replace(/\*+/g, "").trim());
      return " ";
    });
    if (DIRECTION.test(rest)) {
      leftOut.push(rest.trim());
      continue;
    }
    rest = rest.replace(SPEAKER, "").replace(/\*\*|__/g, "").replace(/^\s*>\s?/, "").trim();
    if (rest) lines.push(rest);
  }
  close();
  const all = paragraphs.map((p) => p.text).join(" ");
  return { paragraphs, words: wordsOf(all).length, spokenSec: spokenSec(all), notes: paragraphs.filter((p) => p.visual).length, leftOut };
}

/** Why a pasted script cannot be used at all. Empty when it can. */
export function ownScriptProblems(raw: string): string[] {
  if (raw.length > MAX_CHARS) return [`The script is too long to paste: ${raw.length.toLocaleString("en")} characters, and the most is ${MAX_CHARS.toLocaleString("en")}.`];
  const parsed = parseOwnScript(raw);
  if (parsed.words < MIN_WORDS) return [`A script needs at least ${MIN_WORDS} words of narration. This one has ${parsed.words}${parsed.leftOut.length ? ", because lines in square brackets are read as directions and not as narration" : ""}.`];
  if (parsed.spokenSec > MAX_DURATION_SEC) return [`This script takes about ${clock(parsed.spokenSec)} to say, and a video is at most ${MAX_DURATION_SEC / 60} minutes long. Cut it to about ${Math.floor((MAX_DURATION_SEC / 60) * 150).toLocaleString("en")} words, or make it as two videos.`];
  return [];
}

/** A description for a video whose person pasted a script and described nothing: how the script begins. */
export function describeOwnScript(raw: string): string {
  const said = parseOwnScript(raw).paragraphs.map((p) => p.text).join(" ");
  return `Made from my own script, which begins: ${said.length > 280 ? `${said.slice(0, 280).replace(/\s+\S*$/, "")}…` : said}`;
}

/** A title for a video made from a script when the person gave none: the script's own "# " title, or how it begins. */
export function titleOwnScript(raw: string): string {
  const own = /^\s*#\s+(.+?)\s*#*\s*$/m.exec(raw.replace(/\r/g, ""))?.[1]?.replace(/\*+/g, "").trim();
  if (own && own.length >= 2) return own.slice(0, 120);
  const first = parseOwnScript(raw).paragraphs[0]?.text ?? "";
  const sentence = (/^.*?[.!?](?=\s|$)/.exec(first)?.[0] ?? first).replace(/[.!?]+$/, "");
  return sentence.length > 60 ? `${sentence.slice(0, 60).replace(/\s+\S*$/, "")}…` : sentence || "My own script";
}

/** While the outline is being written from the script, the script stays as it is. */
function notWhilePlanning(studio: Studio, projectId: string) {
  if (studio.db.get("SELECT 1 FROM agent_runs WHERE project_id = ? AND target_kind = 'outline' AND status IN ('queued', 'running') LIMIT 1", [projectId])) {
    throw new Error("Claude is writing the outline from the script right now. Wait for it to finish, or stop it under Activity, before changing the script.");
  }
}

const files = (studio: Studio, project: Project) => {
  const dir = path.join(projectPaths(studio, project).docs, "own-script");
  return { dir, script: path.join(dir, "script.txt"), meta: path.join(dir, "meta.json") };
};

export function hasOwnScript(studio: Studio, projectId: string): boolean {
  return fs.existsSync(files(studio, getProject(studio, projectId)).script);
}

function readMeta(studio: Studio, project: Project): Meta {
  try {
    const meta = JSON.parse(fs.readFileSync(files(studio, project).meta, "utf8")) as Partial<Meta>;
    return { at: meta.at ?? "", wantedSec: typeof meta.wantedSec === "number" ? meta.wantedSec : null, flags: Array.isArray(meta.flags) ? meta.flags : [] };
  } catch {
    return { at: "", wantedSec: null, flags: [] };
  }
}

function writeMeta(studio: Studio, project: Project, meta: Meta) {
  const f = files(studio, project);
  fs.mkdirSync(f.dir, { recursive: true });
  fs.writeFileSync(f.meta, JSON.stringify(meta, null, 2));
}

/** The person's script as they pasted it, read. Undefined for a video Claude writes. */
export function ownScript(studio: Studio, projectId: string): (ParsedOwnScript & { raw: string; wantedSec: number | null; flags: OwnScriptFlag[] }) | undefined {
  const project = getProject(studio, projectId);
  const f = files(studio, project);
  if (!fs.existsSync(f.script)) return undefined;
  const raw = fs.readFileSync(f.script, "utf8");
  const meta = readMeta(studio, project);
  return { ...parseOwnScript(raw), raw, wantedSec: meta.wantedSec, flags: meta.flags };
}

/** What can be said about the script by counting: its length against what was asked for, and the phrases that stall. */
export function countedFlags(parsed: ParsedOwnScript, project: Pick<Project, "aspect" | "shortOf" | "settings">, wantedSec: number | null): OwnScriptFlag[] {
  const flags: Omit<OwnScriptFlag, "id" | "by" | "accepted">[] = [];
  const said = `Your script has ${parsed.words.toLocaleString("en")} words, which take about ${clock(parsed.spokenSec)} to say`;
  const wordsFor = (sec: number) => (Math.round(((sec / 60) * 150) / 10) * 10).toLocaleString("en");
  if (wantedSec && Math.abs(parsed.spokenSec - wantedSec) > wantedSec * 0.15) {
    const long = parsed.spokenSec > wantedSec;
    flags.push({
      kind: "length",
      where: "The whole script",
      problem: `${said}, and you asked for a video of ${clock(wantedSec)}. The narration is kept word for word, so the video will run about ${clock(parsed.spokenSec)}.`,
      suggestion: long ? `To reach ${clock(wantedSec)}, cut the script to about ${wordsFor(wantedSec)} words.` : `To reach ${clock(wantedSec)}, the script needs about ${wordsFor(wantedSec)} words. A shorter video that has made its point is fine as it is.`,
    });
  }
  const short = project.aspect === "9:16" || Boolean(project.shortOf);
  if (short && parsed.spokenSec > 180) {
    flags.push({ kind: "length", where: "The whole script", problem: `${said}. A YouTube Short is at most 3 minutes long, and most are under one.`, suggestion: `Cut it to about ${wordsFor(60)} words, or make it as a wide video.` });
  }
  if (parsed.spokenSec < MIN_DURATION_SEC) {
    flags.push({ kind: "length", where: "The whole script", problem: `${said}. A video is at least ${MIN_DURATION_SEC} seconds long.`, suggestion: "Add to the script, or the video will hold its last picture to fill the time." });
  }
  const lines = parsed.paragraphs.map((p) => ({ where: `Paragraph ${p.n}`, chapter: "", narration: p.text }));
  // A paragraph is not a scene, so the rule on words over one picture does not apply here.
  const measures = measureScript(lines, { stallPhrases: project.settings.checks.stallPhrases, longSceneWords: 0 });
  for (const f of measuredFindings(measures, lines)) {
    flags.push({ kind: f.where === "Opening" ? "hook" : f.where === "Ending" ? "ending" : "stall", where: f.where === "Opening" ? "Opening, paragraph 1" : f.where === "Ending" ? `Ending, paragraph ${parsed.paragraphs.length}` : f.where, problem: f.problem.replace(/scene/g, "paragraph").replace(/ \(Paragraph \d+\)/, ""), suggestion: f.fix });
  }
  return flags.map((f, i) => ({ ...f, id: `c${i + 1}`, by: "counted" as const, accepted: false }));
}

/** A flag the person already accepted stays accepted when the same thing is found again. */
const carryAccepted = (flags: OwnScriptFlag[], before: OwnScriptFlag[]) => flags.map((f) => ({ ...f, accepted: before.some((b) => b.accepted && b.kind === f.kind && b.problem === f.problem) }));

/**
 * Give a video the person's own script, or replace the one it has. Only before the outline
 * is approved: everything after it is built from the script. The video's length becomes the
 * script's, because the narration is kept word for word.
 */
export function setOwnScript(studio: Studio, projectId: string, raw: string, opts: { /** The length the person asked for, if they chose one. */ wantedSec?: number | null } = {}): Project {
  const project = getProject(studio, projectId);
  if (project.stage !== "outline") throw new Error("The script can be given or replaced until the outline is approved. After that, ask for changes to the script on Plan → Script.");
  notWhilePlanning(studio, project.id);
  const problems = ownScriptProblems(raw);
  if (problems.length) throw new Error(problems.join(" "));
  const parsed = parseOwnScript(raw);
  const f = files(studio, project);
  const before = readMeta(studio, project);
  const wantedSec = opts.wantedSec === undefined ? before.wantedSec : opts.wantedSec;
  fs.mkdirSync(f.dir, { recursive: true });
  fs.writeFileSync(f.script, raw.replace(/\r/g, "").trimEnd() + "\n");
  writeMeta(studio, project, { at: nowIso(), wantedSec, flags: carryAccepted(countedFlags(parsed, project, wantedSec), before.flags) });
  // A cut made from the earlier text is no longer this script.
  studio.db.run("UPDATE documents SET status = 'superseded' WHERE project_id = ? AND kind = 'script' AND status IN ('draft', 'needs_review')", [project.id]);
  studio.emit("document.changed", { projectId: project.id, data: { kind: "script" } });
  return updateProject(studio, project.id, { targetDurationSec: Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, parsed.spokenSec)) });
}

/** Take the person's script away again, so Claude writes the video. Only before the outline is approved. */
export function removeOwnScript(studio: Studio, projectId: string): Project {
  const project = getProject(studio, projectId);
  if (project.stage !== "outline") throw new Error("The script is what this video is built from now. It can only be taken away before the outline is approved.");
  notWhilePlanning(studio, project.id);
  fs.rmSync(files(studio, project).dir, { recursive: true, force: true });
  studio.db.run("UPDATE documents SET status = 'superseded' WHERE project_id = ? AND kind = 'script' AND status IN ('draft', 'needs_review')", [project.id]);
  studio.emit("document.changed", { projectId: project.id, data: { kind: "script" } });
  studio.emit("project.updated", { projectId: project.id });
  return getProject(studio, project.id);
}

/** Whether the script document on file is the person's script as it is now, cut into chapters. */
export function ownScriptCut(studio: Studio, projectId: string): boolean {
  const own = ownScript(studio, projectId);
  const doc = latestDocument(studio, projectId, "script");
  if (!own || !doc || doc.status === "superseded") return false;
  return norm(scriptSections(readDocument(studio, doc)).map((s) => s.text).join(" ")) === norm(own.paragraphs.map((p) => p.text).join(" "));
}

export interface ChapterCut {
  title: string;
  goal?: string;
  /** The number of the paragraph the chapter begins with. */
  fromParagraph: number;
}

/**
 * Cut the person's script into chapters at the paragraphs the outline run names, and save it
 * as the video's script. The words are copied from what the person pasted, never from the run.
 * Returns problems instead of saving when the cut does not hold.
 */
export function cutOwnScript(studio: Studio, projectId: string, cuts: ChapterCut[], readFlags: Omit<OwnScriptFlag, "id" | "by" | "accepted">[] = []): { saved: false; problems: string[] } | { saved: true; version: number; chapters: (Chapter & { paragraphs: number; estimatedSec: number })[]; estimatedSec: number } {
  const project = getProject(studio, projectId);
  const own = ownScript(studio, project.id);
  if (!own) throw new Error("This video has no script of the person's own.");
  const total = own.paragraphs.length;
  const problems: string[] = [];
  if (cuts[0]?.fromParagraph !== 1) problems.push("The first chapter begins with paragraph 1: nothing of the script is left out.");
  cuts.forEach((c, i) => {
    if (c.fromParagraph > total) problems.push(`chapters.${i}: paragraph ${c.fromParagraph} does not exist. The script has ${total} paragraphs.`);
    if (i > 0 && c.fromParagraph <= cuts[i - 1]!.fromParagraph) problems.push(`chapters.${i}: "${c.title}" begins with paragraph ${c.fromParagraph}, which is not after the chapter before it. Give the chapters in the script's order.`);
    if (cuts.findIndex((other) => norm(other.title) === norm(c.title)) !== i) problems.push(`chapters.${i}: the title "${c.title}" is used twice. Titles must differ.`);
  });
  if (problems.length) return { saved: false, problems };
  const parts = cuts.map((c, i) => {
    const mine = own.paragraphs.slice(c.fromParagraph - 1, (cuts[i + 1]?.fromParagraph ?? total + 1) - 1);
    return { ...c, paragraphs: mine, text: mine.map((p) => p.text).join("\n\n") };
  });
  const markdown = `# ${project.title}\n\n${parts.map((p) => `## ${p.title}\n\n${p.text}`).join("\n\n")}\n`;
  const planned = parts.map((p, i) => ({ id: "", projectId: project.id, position: i + 1, title: p.title, goal: p.goal ?? "", targetDurationSec: 0, status: "planned" as const }));
  const mismatch = scriptProblems(markdown, planned);
  if (mismatch.length) return { saved: false, problems: mismatch.map((m) => `${m} A chapter needs at least a sentence of narration, and a title that does not begin with a number.`) };
  const chapters = proposeChapters(
    studio,
    project.id,
    parts.map((p) => ({ title: p.title, goal: p.goal, targetDurationSec: Math.max(5, spokenSec(p.text)) })),
    { dropUnmatched: project.reopened !== null },
  );
  const doc = saveDocument(studio, project.id, "script", markdown, { createdBy: "person" });
  const meta = readMeta(studio, project);
  const counted = countedFlags(own, project, meta.wantedSec);
  const read = readFlags.map((f, i) => ({ ...f, id: `r${i + 1}`, by: "read" as const, accepted: false }));
  writeMeta(studio, project, { ...meta, flags: carryAccepted([...counted, ...read], meta.flags) });
  studio.emit("project.updated", { projectId: project.id });
  return {
    saved: true,
    version: doc.version,
    chapters: chapters.slice(0, parts.length).map((c, i) => ({ ...c, paragraphs: parts[i]!.paragraphs.length, estimatedSec: spokenSec(parts[i]!.text) })),
    estimatedSec: own.spokenSec,
  };
}

/**
 * One chapter's paragraphs as the person wrote them, each with its visual note: what the
 * chapter's scene list is cut from. Found by the words, so it still holds for the paragraphs
 * a later revision of the script left alone.
 */
export function chapterParagraphs(studio: Studio, chapter: Chapter, section: string): { narration: string; visualNote?: string }[] {
  const own = ownScript(studio, chapter.projectId);
  if (!own) return [];
  const said = ` ${norm(section)} `;
  return own.paragraphs.filter((p) => said.includes(` ${norm(p.text)} `)).map((p) => ({ narration: p.text, ...(p.visual ? { visualNote: p.visual } : {}) }));
}

/** The person says the script stays as it is where a flag points, or takes that back. */
export function acceptFlag(studio: Studio, projectId: string, flagId: string, accepted = true): OwnScriptFlag {
  const project = getProject(studio, projectId);
  const meta = readMeta(studio, project);
  const flag = meta.flags.find((f) => f.id === flagId);
  if (!flag) throw new Error("That flag is no longer there. The script was checked again since.");
  flag.accepted = accepted;
  writeMeta(studio, project, meta);
  studio.emit("project.updated", { projectId: project.id });
  return flag;
}

/** What the GUI shows of the person's script. Null for a video Claude writes. */
export function ownScriptView(studio: Studio, projectId: string) {
  const own = ownScript(studio, projectId);
  if (!own) return null;
  const project = getProject(studio, projectId);
  return {
    raw: own.raw,
    words: own.words,
    spokenSec: own.spokenSec,
    paragraphs: own.paragraphs.length,
    notes: own.notes,
    headings: own.paragraphs.filter((p) => p.heading).length,
    leftOut: own.leftOut,
    wantedSec: own.wantedSec,
    flags: own.flags,
    /** It can still be replaced or taken away: the outline is not approved yet. */
    canChange: project.stage === "outline",
    /** The outline run has cut it into chapters as it stands. */
    cut: project.stage !== "outline" || ownScriptCut(studio, project.id),
  };
}
