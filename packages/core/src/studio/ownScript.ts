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
 * said, and optional "## " headings where the person wants a chapter to begin. Under a
 * paragraph there may also be "[Ends on: ...]" for the last frame of its picture,
 * "[Transition: continue]" for how its picture picks up from the one before, and
 * "[Sound: jet airliner passing overhead | start | low]" for a sound effect heard in it, and
 * "[3D: HardDisk | what it is | parts: ... | animations: ...]" for a 3D model it shows (see scriptModels.ts),
 * and "[Cast: Pip | character | how it looks]" for a Grease Pencil cast member its cartoon scenes show (see scriptCast.ts).
 *
 * A script may also be pasted as JSON: chapters of scenes, each with its narration, its
 * visual note, what it ends on, its transition and its sound effects ("sfx"). Only those named fields are read, so
 * nothing else in the paste (a page number, a header, the chat around it) can become
 * narration. It is turned into the plain text above, which is what the studio keeps.
 * Both forms are described for the person in packages/lib/guides/own-script.md.
 *
 * What the checks find in the script is advice. Nothing here stops a stage: every finding is
 * a flag the person fixes in their script or accepts as it is.
 */
import fs from "node:fs";
import path from "node:path";
import { nowIso } from "./ids.js";
import { MAX_DURATION_SEC, MIN_DURATION_SEC } from "./model/project.js";
import type { Transition } from "./model/scene.js";
import { measuredFindings, measureScript } from "./retention.js";
import { modelLine, modelName, readModelLine, scriptModels, type ScriptModel } from "./scriptModels.js";
import { readCastLine } from "./castLines.js";
import { namesMadeAs } from "./characters.js";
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
  /** The person's note on the last frame of its picture. */
  endsOn?: string;
  /** How its picture picks up from the paragraph before, when the person said. */
  transition?: Transition;
  /** Sound effects the person wants heard in it. */
  sounds?: SoundCue[];
  /** The 3D models it shows, by name: its "[3D: ...]" lines. */
  models?: string[];
  /** The Grease Pencil cast members it shows, by name: its "[Cast: ...]" lines. */
  cast?: string[];
}

/** A sound effect as the person asks for it in their script: what is heard, and optionally when and how loud. */
export interface SoundCue {
  /** What is heard, in the person's words: "airplane flyover". */
  cue: string;
  /** When: "start", "end", a time in seconds from the start of the paragraph, or words of the narration it lands on. */
  at?: string;
  /** From 0 to 1. "low" is 0.3, "medium" 0.6, "high" 0.9. */
  volume?: number;
}

/** The most sound effects one paragraph may ask for. */
export const MAX_SOUNDS = 4;

export interface ParsedOwnScript {
  paragraphs: OwnParagraph[];
  words: number;
  spokenSec: number;
  /** How many paragraphs carry a visual note. */
  notes: number;
  /** Lines that are not narration and are left out: directions in square brackets such as "[music]" or a time code, page numbers, and a header or footer repeated down the pages. */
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
/** "[Visual: a satellite circles the Earth]", anywhere in a line. Round brackets are taken too. A note in square brackets may have round ones inside it. */
const VISUAL_BRACKET = new RegExp(`\\[\\s*\\**\\s*(?:${VISUAL_WORDS})\\s*\\**\\s*[:\\-–—]\\s*\\**\\s*([^\\]]+?)\\s*\\]|\\(\\s*\\**\\s*(?:${VISUAL_WORDS})\\s*\\**\\s*[:\\-–—]\\s*\\**\\s*([^)]+?)\\s*\\)`, "gi");
/** "Visual: a satellite circles the Earth" or "**Visual:** ..." as a line of its own. */
const VISUAL_LINE = new RegExp(`^\\s*(?:[-*>]\\s*)?\\**\\s*(?:${VISUAL_WORDS})\\s*\\**\\s*:\\s*\\**\\s*(.+?)\\s*$`, "i");
/** A whole line in square brackets that is not a visual note: a direction, a time code, a music cue. */
const DIRECTION = /^\s*\**\s*\[[^\]]*\]\s*\**\s*$/;
/** "Narrator:" and its like in front of a paragraph. The label is not said. */
const SPEAKER = /^\s*\**\s*(?:narrator|narration|voice[- ]?over|v\.?o\.?)\s*\**\s*:\s*\**\s*/i;
const HEADING = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/;
/** "[Ends on: three rings crossing at one dot]": the last frame of the paragraph's picture. */
const ENDS_ON = /^\s*[\[(]\s*\**\s*(?:ends? on|end state|last frame)\s*\**\s*[:\-–—]\s*\**\s*(.+?)\s*[\])]\s*$/i;
/** "[Transition: continue]": how the paragraph's picture picks up from the one before. */
const TRANSITION = /^\s*[\[(]\s*\**\s*transition(?: in)?\s*\**\s*[:\-–—]\s*\**\s*([^\])]+?)\s*[\])]\s*$/i;
/** "[Sound: jet airliner passing overhead | start | low]": a sound effect heard during the paragraph. */
const SOUND = /^\s*[\[(]\s*\**\s*(?:sounds?|sfx|sound effects?|sound cue)\s*\**\s*[:\-–—]\s*\**\s*(.+?)\s*[\])]\s*$/i;
/** A page number standing by itself: "3", "Page 3", "Page 3 of 12", "3 / 12", "- 3 -". */
const PAGE_NUMBER = /^\s*(?:[-–—|]\s*)?(?:page\s+)?\d{1,4}(?:\s*(?:\/|of)\s*\d{1,4})?(?:\s*[-–—|])?\s*$/i;

/** The words people and chat models use for each transition. Undefined for a word that is none of them. */
export function readTransition(word: string): Transition | undefined {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (/^(cut|cutto|hardcut|new|newpicture|none)$/.test(w)) return "cut";
  if (/^(continue|continues|continued|continuous|same|samepicture|carryon|hold)$/.test(w)) return "continue";
  if (/^(match|matchcut|transform|transforms|morph|morphs|reshape|reshapes)$/.test(w)) return "match";
  return undefined;
}

/** How loud, from the words people use for it or a number: "low", "60%", 0.4. Undefined for anything else. */
export function readVolume(given: unknown): number | undefined {
  if (typeof given === "number") return Number.isFinite(given) && given >= 0 ? Math.min(1, given > 1 ? given / 100 : given) : undefined;
  const w = String(given ?? "").toLowerCase().replace(/^(?:volume|vol|level)\s*[:=]?\s*/, "").trim();
  if (/^(low|quiet|soft|subtle|faint|background)$/.test(w)) return 0.3;
  if (/^(medium|mid|normal|moderate)$/.test(w)) return 0.6;
  if (/^(high|loud|strong|full)$/.test(w)) return 0.9;
  const m = /^(\d+(?:\.\d+)?)\s*(%)?$/.exec(w);
  if (!m) return undefined;
  const n = Number(m[1]);
  return Math.min(1, m[2] || n > 1 ? n / 100 : n);
}

/** When a sound is heard, tidied: "start", "end", seconds as a number in text, or the words it lands on. */
function readWhen(given: unknown): string | undefined {
  if (typeof given === "number") return Number.isFinite(given) && given >= 0 ? String(given) : undefined;
  const w = String(given ?? "").replace(/^\s*(?:at|on|when)\s+/i, "").replace(/^["“'‘]+|["”'’]+$/g, "").replace(/\s+/g, " ").trim();
  if (!w) return undefined;
  if (/^(?:the\s+)?(start|beginning|opening|open)$/i.test(w)) return "start";
  if (/^(?:the\s+)?(end|ending|close)$/i.test(w)) return "end";
  const sec = /^(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?$/i.exec(w);
  return sec ? String(Number(sec[1])) : w.slice(0, 120);
}

/** One "[Sound: ...]" note read: what is heard, then after "|" when and how loud, in either order. */
export function readSoundNote(note: string): SoundCue | undefined {
  const [first, ...rest] = note.replace(/\*+/g, "").split("|").map((part) => part.trim());
  const cue = (first ?? "").replace(/\s+/g, " ").slice(0, 200);
  if (cue.length < 2) return undefined;
  const sound: SoundCue = { cue };
  for (const part of rest) {
    if (!part) continue;
    const volume = /^(?:at|on)\s/i.test(part) ? undefined : readVolume(part);
    if (volume !== undefined && !/^\d+(?:\.\d+)?\s*(?:s|sec|secs|seconds?)$/i.test(part) && sound.volume === undefined) sound.volume = volume;
    else if (sound.at === undefined) sound.at = readWhen(part);
  }
  return sound;
}

/** A sound cue as the line the studio keeps it in. */
const soundLine = (s: SoundCue) => `[Sound: ${[inBrackets(s.cue).replace(/\|/g, "/"), s.at ? (/^(start|end)$/.test(s.at) ? s.at : /^\d+(\.\d+)?$/.test(s.at) ? `at ${s.at}s` : `on "${inBrackets(s.at).replace(/[|"]/g, "")}"`) : "", s.volume !== undefined ? `${Math.round(s.volume * 100)}%` : ""].filter(Boolean).join(" | ")}]`;

/**
 * Lines a document carries from page to page and nobody says: a header or footer. A short
 * line without a full stop that stands on its own line three times or more, page numbers
 * in it aside, is one.
 */
function repeatedLines(text: string): Set<string> {
  const key = (line: string) => line.trim().toLowerCase().replace(/\d+/g, "#");
  const counts = new Map<string, number>();
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.length > 70 || /[.!?…:;,]["')\]]?$/.test(t) || /^[#\[(>*-]/.test(t)) continue;
    counts.set(key(t), (counts.get(key(t)) ?? 0) + 1);
  }
  return new Set([...counts].filter(([, n]) => n >= 3).map(([k]) => k));
}
const RULE = /^\s*(?:[-*_]\s*){3,}$/;

/** What a script pasted as JSON came to. */
export type JsonScript =
  | {
      ok: true;
      /** The script as the plain text the studio keeps. */
      text: string;
      title?: string;
      chapters: number;
      scenes: number;
      /** Fields that are not part of the format, each with how often it was met. They are not read. */
      ignored: string[];
      /** What was read differently from how it was written, for the person to know. */
      warnings: string[];
    }
  | { ok: false; problems: string[] };

const NARRATION_KEYS = ["narration", "audio", "voiceover", "voiceOver", "voice_over", "vo", "text", "script", "say"];
const VISUAL_KEYS = ["visual", "visuals", "video", "visualNote", "visual_note", "visualNotes", "onScreen", "on_screen", "picture"];
const ENDS_KEYS = ["endsOn", "ends_on", "endState", "end_state", "lastFrame", "last_frame", "ends"];
const TRANSITION_KEYS = ["transition", "transitionIn", "transition_in", "join"];
const SFX_KEYS = ["sfx", "sound", "sounds", "soundEffects", "sound_effects", "soundEffect", "sound_effect"];
const CUE_KEYS = ["cue", "describe", "description", "prompt", "sound", "name", "effect"];
const TITLE_KEYS = ["title", "name", "heading"];
const SCENES_KEYS = ["scenes", "paragraphs", "rows", "shots", "beats"];
/** Fields a script may carry that say nothing to read and are no surprise. */
const QUIET_KEYS = ["format", "version", "id", "n", "number", "index", "scene", "chapter"];
const MODELS_KEYS = ["models", "models3d", "3dModels", "assets3d", "3d"];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const firstOf = (o: Record<string, unknown>, keys: string[]) => keys.map((k) => o[k]).find((v) => v !== undefined && v !== null);
/** A field's words on one line. A list of strings is read as its sentences. */
const oneLine = (v: unknown): string => (Array.isArray(v) ? v.filter((x) => typeof x === "string").join(" ") : typeof v === "string" || typeof v === "number" ? String(v) : "").replace(/\s+/g, " ").trim();
/** A note kept inside one pair of square brackets. */
const inBrackets = (v: string) => v.replace(/\[/g, "(").replace(/\]/g, ")");

/** Whether a paste is meant as a JSON script, however broken: it names the fields of one. */
export function looksLikeJsonScript(raw: string): boolean {
  return /[{[]/.test(raw) && /["“”'](?:scenes|chapters|narration)["“”']\s*:/.test(raw);
}

/** The JSON in a paste, without what a chat puts around it. Undefined when none can be read; `error` says why. */
function findJson(raw: string): { value?: unknown; error?: string } {
  let text = raw.replace(/\r/g, "").replace(/^﻿/, "");
  // A chat answers with the JSON inside a code fence, and words before and after it.
  const fenced = [...text.matchAll(/```[a-zA-Z0-9]*\n([\s\S]*?)```/g)].map((m) => m[1]!).filter((b) => /[{[]/.test(b)).sort((a, b) => b.length - a.length)[0];
  if (fenced) text = fenced;
  const start = text.search(/[{[]/);
  const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
  if (start < 0) return { error: "there is no { in it" };
  if (end <= start) return { error: "it stops before its closing bracket, as if it was cut off" };
  text = text.slice(start, end + 1);
  const withoutTrailingCommas = (t: string) => t.replace(/,(\s*[}\]])/g, "$1");
  // Tried as it is first, so quotation marks inside the narration stay what they are.
  const attempts = [text, withoutTrailingCommas(text), withoutTrailingCommas(text.replace(/[“”„]/g, '"'))];
  let error = "";
  for (const attempt of attempts) {
    try {
      return { value: JSON.parse(attempt) };
    } catch (err) {
      error ||= (err as Error).message;
    }
  }
  return { error };
}

/**
 * Read a script pasted as JSON. Null when the paste is not JSON at all, and is read as plain
 * text. Only the named fields are read: a scene's narration, visual, endsOn and transition,
 * a chapter's title and scenes, and the script's title.
 */
export function readJsonScript(raw: string): JsonScript | null {
  if (!looksLikeJsonScript(raw)) return null;
  const found = findJson(raw);
  if (found.value === undefined) {
    return { ok: false, problems: [`This looks like a JSON script, but the JSON cannot be read: ${found.error}. Ask for it again as valid JSON, or check for a missing quotation mark, comma or bracket.`] };
  }
  let root = found.value;
  if (isObject(root) && isObject(root.script) && !root.chapters && !root.scenes) root = root.script;
  const ignored = new Map<string, number>();
  const note = (o: Record<string, unknown>, read: string[]) => {
    for (const key of Object.keys(o)) if (!read.includes(key) && !QUIET_KEYS.includes(key)) ignored.set(key, (ignored.get(key) ?? 0) + 1);
  };
  const warnings: string[] = [];
  type Row = { narration: string; visual: string; endsOn: string; transition?: Transition; sounds: SoundCue[]; models: string[] };
  // The models the script describes once, at the top: { "HardDisk": { "describe", "parts", "animations" } } or a list of them with "name".
  const described = new Map<string, ScriptModel>();
  const readModel = (name: string, value: unknown): ScriptModel | undefined => {
    const o = isObject(value) ? value : { describe: value };
    const clean = modelName(oneLine(name || firstOf(o, ["name", "id", "title"])));
    if (!clean) return undefined;
    const names = (v: unknown) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,;]/) : []).map((x) => modelName(oneLine(isObject(x) ? firstOf(x, ["name", "id"]) : x))).filter(Boolean);
    return { name: clean, describe: oneLine(firstOf(o, ["describe", "description", "what", "brief", "about", "look"])), parts: names(firstOf(o, ["parts", "pieces"])), animations: names(firstOf(o, ["animations", "moves", "actions"])) };
  };
  const readDescribed = (value: unknown) => {
    if (Array.isArray(value)) for (const item of value) { const m = readModel("", item); if (m) described.set(m.name, m); }
    else if (isObject(value)) for (const [key, item] of Object.entries(value)) { const m = readModel(key, item); if (m) described.set(m.name, m); }
  };
  // A scene's "models" is a list of names, or of models described right there.
  const readSceneModels = (value: unknown): string[] => {
    const out: string[] = [];
    for (const item of Array.isArray(value) ? value : value ? [value] : []) {
      const m = isObject(item) ? readModel("", item) : readModel(oneLine(item), {});
      if (!m) continue;
      if (isObject(item) && (m.describe || m.parts.length) && !described.has(m.name)) described.set(m.name, m);
      out.push(m.name);
    }
    return [...new Set(out)];
  };
  // A scene's "sfx" is one sound or a list; each is its words alone, or { "cue", "at", "volume" }.
  const readSounds = (value: unknown, at: string): SoundCue[] => {
    if (value === undefined || value === null || value === "" || value === false) return [];
    const sounds: SoundCue[] = [];
    for (const item of Array.isArray(value) ? value : [value]) {
      const o = isObject(item) ? item : { cue: item };
      const cue = oneLine(firstOf(o, CUE_KEYS)).slice(0, 200);
      if (cue.length < 2) {
        warnings.push(`${at}: a sound effect says nothing of what is heard and was left out. Write it as { "cue": "airplane flyover", "at": "start", "volume": "low" }.`);
        continue;
      }
      const loud = firstOf(o, ["volume", "level", "loudness"]);
      const volume = loud === undefined ? undefined : readVolume(loud);
      if (loud !== undefined && volume === undefined) warnings.push(`${at}: "${oneLine(loud)}" is not a volume. Use low, medium or high, or a number from 0 to 1. The sound "${cue}" was read at the usual volume.`);
      const when = readWhen(firstOf(o, ["at", "when", "timing", "on"]));
      sounds.push({ cue, ...(when ? { at: when } : {}), ...(volume !== undefined ? { volume } : {}) });
    }
    if (sounds.length > MAX_SOUNDS) warnings.push(`${at} asks for ${sounds.length} sound effects. The first ${MAX_SOUNDS} were kept: more than that in one scene is noise.`);
    return sounds.slice(0, MAX_SOUNDS);
  };
  const chapters: { title: string; scenes: Row[] }[] = [];
  const readScenes = (list: unknown, where: string): Row[] => {
    const rows: Row[] = [];
    (Array.isArray(list) ? list : []).forEach((item, i) => {
      const at = `${where}scene ${i + 1}`;
      // A scene given as a bare string is its narration.
      const o = isObject(item) ? item : { narration: item };
      note(o, [...NARRATION_KEYS, ...VISUAL_KEYS, ...ENDS_KEYS, ...TRANSITION_KEYS, ...SFX_KEYS, ...MODELS_KEYS]);
      const narration = oneLine(firstOf(o, NARRATION_KEYS)).replace(/^#+\s*/, "");
      if (!/[\p{L}\p{N}]/u.test(narration)) {
        warnings.push(`${at} has no narration and was left out. A scene is as long as its words.`);
        return;
      }
      const word = oneLine(firstOf(o, TRANSITION_KEYS));
      const transition = word ? readTransition(word) : undefined;
      if (word && !transition) warnings.push(`${at}: "${word}" is not a transition. Use cut, continue or match. It was read as cut.`);
      rows.push({ narration, visual: oneLine(firstOf(o, VISUAL_KEYS)), endsOn: oneLine(firstOf(o, ENDS_KEYS)), ...(transition ? { transition } : {}), sounds: readSounds(firstOf(o, SFX_KEYS), at), models: readSceneModels(firstOf(o, MODELS_KEYS)) });
    });
    return rows;
  };
  if (Array.isArray(root)) {
    chapters.push({ title: "", scenes: readScenes(root, "") });
  } else if (isObject(root)) {
    note(root, [...TITLE_KEYS, "chapters", ...SCENES_KEYS, ...MODELS_KEYS]);
    readDescribed(firstOf(root, MODELS_KEYS));
    if (Array.isArray(root.chapters)) {
      root.chapters.forEach((c, i) => {
        if (!isObject(c)) return;
        note(c, [...TITLE_KEYS, ...SCENES_KEYS]);
        const title = oneLine(firstOf(c, TITLE_KEYS)).replace(/^#+\s*/, "").replace(/^(?:chapter\s+)?\d+\s*[.:)\-–—]\s*/i, "");
        chapters.push({ title: title || `Part ${i + 1}`, scenes: readScenes(firstOf(c, SCENES_KEYS), `Chapter ${i + 1}, `) });
      });
    } else {
      chapters.push({ title: "", scenes: readScenes(firstOf(root, SCENES_KEYS), "") });
    }
  }
  const filled = chapters.filter((c) => c.scenes.length);
  const scenes = filled.flatMap((c) => c.scenes);
  if (!scenes.length) {
    return { ok: false, problems: ['This JSON has no scenes with narration. A script is { "chapters": [ { "title": "...", "scenes": [ { "narration": "...", "visual": "...", "endsOn": "...", "transition": "cut", "sfx": { "cue": "...", "at": "start", "volume": "low" } } ] } ] }.', ...warnings.slice(0, 5)] };
  }
  if (scenes[0]!.transition && scenes[0]!.transition !== "cut") {
    warnings.push(`The first scene cannot ${scenes[0]!.transition} from anything, because nothing comes before it. It was read as cut.`);
    delete scenes[0]!.transition;
  }
  const title = isObject(root) ? oneLine(firstOf(root, TITLE_KEYS)) : "";
  const headed = filled.some((c) => c.title);
  // A model is described on the first scene that shows it, and named alone after that.
  const told = new Set<string>();
  const modelLines = (r: Row) =>
    r.models.map((name) => {
      const first = !told.has(name);
      told.add(name);
      return modelLine(described.get(name) ?? { name, describe: "", parts: [], animations: [] }, first);
    });
  const block = (r: Row) => [r.narration, r.visual ? `[Visual: ${inBrackets(r.visual)}]` : "", r.endsOn ? `[Ends on: ${inBrackets(r.endsOn)}]` : "", r.transition ? `[Transition: ${r.transition}]` : "", ...r.sounds.map(soundLine), ...modelLines(r)].filter(Boolean).join("\n");
  const body = filled.map((c) => [...(headed ? [`## ${c.title}`] : []), ...c.scenes.map(block)].join("\n\n")).join("\n\n");
  return {
    ok: true,
    // A "# " line is the script's title only where "## " headings follow it.
    text: `${title && headed ? `# ${title}\n\n` : ""}${body}\n`,
    ...(title ? { title } : {}),
    chapters: headed ? filled.length : 0,
    scenes: scenes.length,
    ignored: [...ignored].map(([key, n]) => (n > 1 ? `${key} (${n} times)` : key)),
    warnings,
  };
}

/** A pasted script as the plain text the studio reads: JSON is turned into it, anything else is already it. */
export function scriptText(raw: string): string {
  const json = readJsonScript(raw);
  return json?.ok ? json.text : raw;
}

/** What a paste would become, shown to the person before they make a video from it. Nothing is saved. */
export function previewOwnScript(raw: string) {
  const json = readJsonScript(raw);
  const problems = ownScriptProblems(raw);
  const parsed = json && !json.ok ? undefined : parseOwnScript(raw);
  return {
    format: json ? ("json" as const) : ("text" as const),
    problems,
    words: parsed?.words ?? 0,
    spokenSec: parsed?.spokenSec ?? 0,
    chapters: parsed?.paragraphs.filter((p) => p.heading).length ?? 0,
    scenes: parsed?.paragraphs.length ?? 0,
    notes: parsed?.notes ?? 0,
    transitions: parsed?.paragraphs.filter((p) => p.transition && p.transition !== "cut").length ?? 0,
    sounds: parsed?.paragraphs.reduce((n, p) => n + (p.sounds?.length ?? 0), 0) ?? 0,
    /** The 3D models the script names, and what is missing from how it describes them. */
    models: parsed ? scriptModels(scriptText(raw)).models.map((m) => m.name) : [],
    modelProblems: parsed ? scriptModels(scriptText(raw)).problems : [],
    leftOut: parsed?.leftOut ?? [],
    ignored: json?.ok ? json.ignored : [],
    warnings: json?.ok ? json.warnings : [],
    /** How the script begins, so the person sees that the right words were taken. */
    opening: parsed?.paragraphs[0]?.text.slice(0, 200) ?? "",
  };
}

/** Read a pasted script: what is narration, what is a visual note, and where the person put headings. */
export function parseOwnScript(given: string): ParsedOwnScript {
  const raw = scriptText(given);
  // A note may run over several lines inside its brackets; it is read as one.
  const text = raw.replace(/\r/g, "").replace(new RegExp(`\\[\\s*\\**\\s*(?:${VISUAL_WORDS})\\b[^\\]]*\\]|\\(\\s*\\**\\s*(?:${VISUAL_WORDS})\\b[^)]*\\)`, "gi"), (note) => note.replace(/\s*\n\s*/g, " "));
  // With "## " headings in it, a single "# " line is the script's title and not a chapter.
  const titled = /^\s*#{2,6}\s+\S/m.test(text);
  const paragraphs: OwnParagraph[] = [];
  const leftOut: string[] = [];
  let lines: string[] = [];
  let notes: string[] = [];
  let heading: string | undefined;
  /** Notes met before any narration: they belong to the paragraph that follows. */
  let early: string[] = [];
  let endsOn: string | undefined;
  let transition: Transition | undefined;
  let sounds: SoundCue[] = [];
  let models: string[] = [];
  let cast: string[] = [];
  const repeated = repeatedLines(text);
  const close = () => {
    const said = lines.join(" ").replace(/\s+/g, " ").trim();
    // Said of the paragraph they stand under; standing by themselves, of the one above.
    const about = said ? undefined : heading ? undefined : paragraphs[paragraphs.length - 1];
    if (about && endsOn) about.endsOn = endsOn;
    if (about && transition) about.transition = transition;
    if (about && sounds.length) about.sounds = [...(about.sounds ?? []), ...sounds].slice(0, MAX_SOUNDS);
    if (about && models.length) about.models = [...new Set([...(about.models ?? []), ...models])];
    if (about && cast.length) about.cast = [...new Set([...(about.cast ?? []), ...cast])];
    if (said) {
      const visual = [...early, ...notes].join(" ").trim();
      paragraphs.push({ n: paragraphs.length + 1, text: said, ...(visual ? { visual } : {}), ...(heading ? { heading } : {}), ...(endsOn ? { endsOn } : {}), ...(transition ? { transition } : {}), ...(sounds.length ? { sounds: sounds.slice(0, MAX_SOUNDS) } : {}), ...(models.length ? { models: [...new Set(models)] } : {}), ...(cast.length ? { cast: [...new Set(cast)] } : {}) });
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
    endsOn = undefined;
    transition = undefined;
    sounds = [];
    models = [];
    cast = [];
  };
  for (const line of text.split("\n")) {
    if (!line.trim() || RULE.test(line)) {
      close();
      continue;
    }
    if (PAGE_NUMBER.test(line) || repeated.has(line.trim().toLowerCase().replace(/\d+/g, "#"))) {
      leftOut.push(line.trim());
      continue;
    }
    const ends = ENDS_ON.exec(line);
    if (ends) {
      endsOn = ends[1]!.replace(/\*+/g, "").trim();
      continue;
    }
    const join = TRANSITION.exec(line);
    if (join) {
      // A word that is no transition leaves the picture to whoever plans the scenes.
      transition = readTransition(join[1]!) ?? transition;
      continue;
    }
    // A "[Cast: ...]" line names a Grease Pencil cast member for the cartoon scenes (see scriptCast.ts): it is read from the raw script, never said.
    const acts = readCastLine(line);
    if (acts) {
      cast.push(...acts.map((m) => m.name));
      continue;
    }
    const shows = readModelLine(line);
    if (shows) {
      models.push(...shows.map((m) => m.name));
      continue;
    }
    const heard = SOUND.exec(line);
    if (heard) {
      const sound = readSoundNote(heard[1]!);
      if (sound) sounds.push(sound);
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
    let rest = line.replace(VISUAL_BRACKET, (_all, square: string | undefined, round: string | undefined) => {
      const note = square ?? round ?? "";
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
  // Nothing comes before the first picture, so it cannot carry on from anything.
  if (paragraphs[0]?.transition) delete paragraphs[0].transition;
  const all = paragraphs.map((p) => p.text).join(" ");
  return { paragraphs, words: wordsOf(all).length, spokenSec: spokenSec(all), notes: paragraphs.filter((p) => p.visual).length, leftOut };
}

/** Why a pasted script cannot be used at all. Empty when it can. */
export function ownScriptProblems(raw: string): string[] {
  const json = readJsonScript(raw);
  if (json && !json.ok) return json.problems;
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
export function titleOwnScript(given: string): string {
  const json = readJsonScript(given);
  if (json?.ok && json.title && json.title.length >= 2) return json.title.slice(0, 120);
  const raw = scriptText(given);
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
  if (project.stage !== "outline") throw new Error("The script can be given or replaced until the outline is approved. After that, ask for changes to the script on the Script page.");
  notWhilePlanning(studio, project.id);
  const problems = ownScriptProblems(raw);
  if (problems.length) throw new Error(problems.join(" "));
  const parsed = parseOwnScript(raw);
  const f = files(studio, project);
  const before = readMeta(studio, project);
  const wantedSec = opts.wantedSec === undefined ? before.wantedSec : opts.wantedSec;
  fs.mkdirSync(f.dir, { recursive: true });
  // A script pasted as JSON is kept as the plain text it was read into, which is what the person sees and edits from here on.
  fs.writeFileSync(f.script, scriptText(raw).replace(/\r/g, "").trimEnd() + "\n");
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
export function chapterParagraphs(studio: Studio, chapter: Chapter, section: string): { narration: string; visualNote?: string; endsOn?: string; transition?: Transition; sounds?: SoundCue[]; models?: string[]; cast?: string[] }[] {
  const own = ownScript(studio, chapter.projectId);
  if (!own) return [];
  const said = ` ${norm(section)} `;
  // With a Characters list, the list says which tagged names are 3D models and which are cast.
  const tagged = (p: OwnParagraph) => ({ models: p.models ?? [], cast: p.cast ?? [] });
  return own.paragraphs
    .filter((p) => said.includes(` ${norm(p.text)} `))
    .map((p) => {
      const models = namesMadeAs(studio, chapter.projectId, tagged(p), "3d");
      const cast = namesMadeAs(studio, chapter.projectId, tagged(p), "cast");
      return { narration: p.text, ...(p.visual ? { visualNote: p.visual } : {}), ...(p.endsOn ? { endsOn: p.endsOn } : {}), ...(p.transition ? { transition: p.transition } : {}), ...(p.sounds?.length ? { sounds: p.sounds } : {}), ...(models.length ? { models } : {}), ...(cast.length ? { cast } : {}) };
    });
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
    transitions: own.paragraphs.filter((p) => p.transition && p.transition !== "cut").length,
    sounds: own.paragraphs.reduce((n, p) => n + (p.sounds?.length ?? 0), 0),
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
