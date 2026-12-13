/**
 * The 3D models a script asks for.
 *
 * Whoever writes the script, Claude or the person, each scene names the 3D models it shows
 * with a line under its paragraph:
 *
 *     [3D: HardDisk | A 3.5-inch hard drive with its lid off | parts: Case, Platter, Arm, Head | animations: Spin, Seek]
 *
 * The first time a model is named it is described; after that its name alone is enough:
 *
 *     [3D: HardDisk]
 *
 * A JSON script says the same with a "models" list at the top and "models": ["HardDisk"] on a
 * scene; it is turned into these lines (see ownScript.ts). The lines are not narration: they are
 * taken out before the words are measured or spoken.
 *
 * When the script is approved, the studio collects every model it names into the build list
 * of the "models" stage. A model the video already has (its own file, or one shared from the
 * project or channel) is used as it is; the rest are built in Blender, one run each, and each
 * waits for the person's approval before any scene list is written.
 */
import { isCastLine, readCastLine } from "./castLines.js";

/** The same rule as a shared part's name (store/shared.ts), kept here so the script can be read without the database. */
const SHARED_NAME = /^[A-Z][A-Za-z0-9]{1,39}$/;

export interface ScriptModel {
  /** PascalCase, as scenes and the build list name it. */
  name: string;
  /** What it is and looks like, as the script describes it. Empty when the script only names it. */
  describe: string;
  parts: string[];
  animations: string[];
}

/** A whole line "[3D: ...]". Several models may share a line: "[3D: HardDisk, Laptop]". */
const TAG = /^\s*[-*]?\s*\[\s*3\s*-?\s*d(?:\s+models?)?\s*:\s*([^\]]*)\]\s*$/i;

export const isModelLine = (line: string) => TAG.test(line);

/** "hard disk" or "hard-disk" as HardDisk; a name already in PascalCase stays as it is. */
export function modelName(text: string): string {
  const clean = text.trim();
  if (SHARED_NAME.test(clean)) return clean;
  return clean
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("")
    .replace(/^[0-9]+/, "");
}

const list = (text: string) =>
  text
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(modelName)
    .filter((s) => s.length > 0);

/** The models one "[3D: ...]" line names. Null when the line is not one. */
export function readModelLine(line: string): ScriptModel[] | null {
  const m = TAG.exec(line);
  if (!m) return null;
  const fields = m[1]!.split("|").map((s) => s.trim());
  const head = fields.shift() ?? "";
  // "[3D: HardDisk, Laptop]": names only.
  if (!fields.length && head.includes(",")) return list(head).map((name) => ({ name, describe: "", parts: [], animations: [] }));
  const model: ScriptModel = { name: modelName(head), describe: "", parts: [], animations: [] };
  for (const field of fields) {
    const keyed = /^(parts?|animations?|moves?)\s*:\s*(.*)$/i.exec(field);
    if (keyed && /^part/i.test(keyed[1]!)) model.parts = list(keyed[2]!);
    else if (keyed) model.animations = list(keyed[2]!);
    else model.describe = [model.describe, field].filter(Boolean).join(" ");
  }
  return model.name ? [model] : [];
}

/** One "[3D: ...]" line for a model, described or not. */
export function modelLine(model: ScriptModel, describe: boolean): string {
  if (!describe || (!model.describe && !model.parts.length && !model.animations.length)) return `[3D: ${model.name}]`;
  const fields = [model.name, model.describe.replace(/[\]|]/g, " ").trim(), model.parts.length ? `parts: ${model.parts.join(", ")}` : "", model.animations.length ? `animations: ${model.animations.join(", ")}` : ""];
  return `[3D: ${fields.filter(Boolean).join(" | ")}]`;
}

/** A script's text without its "[3D: ...]" lines: what is said and measured. */
export function withoutModelLines(text: string): string {
  return text
    .split("\n")
    .filter((line) => !isModelLine(line) && !isCastLine(line))
    .join("\n");
}

/** The model names each paragraph of a text carries, in order. A paragraph is split from the next by an empty line. */
export function paragraphModels(text: string): { text: string; models: string[]; cast: string[] }[] {
  return text
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((block) => {
      const models = block.split("\n").flatMap((l) => readModelLine(l) ?? []).map((m) => m.name);
      const cast = block.split("\n").flatMap((l) => readCastLine(l) ?? []).map((m) => m.name);
      return { text: withoutModelLines(block).trim(), models: [...new Set(models)], cast: [...new Set(cast)] };
    })
    .filter((p) => p.text || p.models.length || p.cast.length);
}

/**
 * Every model a script names, described where it is described, with what is missing. A name
 * described twice keeps the fuller description; parts and animations from every line add up.
 */
export function scriptModels(text: string): { models: ScriptModel[]; problems: string[] } {
  const found = new Map<string, ScriptModel>();
  for (const line of text.replace(/\r/g, "").split("\n")) {
    for (const m of readModelLine(line) ?? []) {
      const had = found.get(m.name);
      if (!had) {
        found.set(m.name, { ...m });
        continue;
      }
      if (m.describe.length > had.describe.length) had.describe = m.describe;
      had.parts = [...new Set([...had.parts, ...m.parts])];
      had.animations = [...new Set([...had.animations, ...m.animations])];
    }
  }
  const problems: string[] = [];
  for (const m of found.values()) {
    if (!SHARED_NAME.test(m.name)) problems.push(`"${m.name}" is not a usable model name. Use one word or several run together, each starting with a capital letter, such as HardDisk.`);
    else if (!m.describe) problems.push(`The 3D model ${m.name} is named but never described. Describe it once, where it is first used: [3D: ${m.name} | what it is and looks like | parts: ... | animations: ...].`);
    else if (!m.parts.length) problems.push(`The 3D model ${m.name} lists no parts, so scenes cannot move any piece of it. Add "| parts: ..." to the line that describes it, or leave it if it only ever stands still.`);
  }
  return { models: [...found.values()], problems };
}

/** The brief a model is built from, written out of what the script says about it. */
export function modelBrief(m: ScriptModel): string {
  return [
    m.describe ? m.describe.replace(/\s*$/, "").replace(/([^.!?])$/, "$1.") : `A 3D model called ${m.name}.`,
    m.parts.length ? `Parts scenes move, each named exactly: ${m.parts.join(", ")}.` : "",
    m.animations.length ? `Animations scenes play, each named exactly: ${m.animations.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}
