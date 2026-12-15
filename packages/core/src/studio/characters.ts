/**
 * The Characters step: one list, decided from the script, of every character, object and set
 * that comes back, and how each is made. The 3D models (models3d.ts), the cartoon cast
 * (scriptCast.ts) and the shared 2D parts are planned from it, so a thing is decided once.
 *
 * A video without a list (one made before the step existed, or whose script names nothing that
 * recurs) is planned as before, from the script's own "[3D: ...]" and "[Cast: ...]" lines.
 */
import { findCast } from "./cartoon.js";
import { castDrawing } from "./castDraw.js";
import { latestDocument } from "./store/documents.js";
import { getProject } from "./store/projects.js";
import { characterProblems, findCharacter, listCharacters, removeCharacter, saveCharacter, type Character, type CharacterInput } from "./store/characters.js";
import { findShared, listShared, planShared } from "./store/shared.js";
import { blenderStatus } from "./renderers/blender.js";
import { blenderOnly, sceneTypesFor } from "./settings.js";
import type { Studio } from "./studio.js";

export { listCharacters, findCharacter, type Character, type CharacterInput };

/** The stages in which the list can still change: until the shared parts are built. */
const CHOOSING: string[] = ["outline", "script", "bible", "models"];

export const hasCharacterList = (studio: Studio, projectId: string) => listCharacters(studio, projectId).length > 0;

/** Whether the person can change the list now, and if not, why. */
export function charactersOpen(studio: Studio, projectId: string): { open: boolean; why: string | null } {
  const project = getProject(studio, projectId);
  if (project.mode === "story") return { open: false, why: "A story's cast is chosen on its Cast page." };
  if (!CHOOSING.includes(project.stage)) return { open: false, why: "The characters are settled once the shared parts are built. A new one can still be built under 3D models, Shared parts or Cast." };
  return { open: true, why: null };
}

/** What became of one entry: built or drawn already, so it can no longer change how it is made. */
export function characterMade(studio: Studio, projectId: string, c: Pick<Character, "name" | "madeAs">): boolean {
  if (c.madeAs === "cast") return Boolean(findCast(studio, projectId, c.name));
  return (findShared(studio, projectId, c.name)?.currentVersion ?? 0) > 0;
}

/** Why a way of making a thing cannot be used here. Null when it can. */
function madeAsRefusal(studio: Studio, projectId: string, c: CharacterInput): string | null {
  // Made only in Blender: nothing is drawn by the 2D engine, so a recurring thing is a 3D model or a Grease Pencil drawing.
  if ((c.madeAs ?? "2d") === "2d" && blenderOnly(studio, getProject(studio, projectId).settings)) {
    const cast = sceneTypesFor(studio, getProject(studio, projectId)).includes("cartoon") && castDrawing(studio).ready;
    return `${c.name}: this video is made only in Blender, so nothing is a 2D part. Make it "3d", a model built in Blender${cast ? ', or "cast", a Grease Pencil drawing that cartoon scenes stage (the way for people, animals and mascots)' : ""}.`;
  }
  if (c.madeAs === "3d" && !blenderStatus(studio.config).available) return `${c.name}: 3D models are built in Blender, which is not set up here. Make it "2d".`;
  if (c.madeAs === "cast" && !castDrawing(studio).ready) return `${c.name}: cast members are drawn in Blender, which is not set up here. Make it "2d".`;
  return null;
}

/** The brief a shared 2D part is built from, out of its entry. */
export const partBrief = (c: Character) =>
  [c.describe, c.look && `Looks: ${c.look}`, c.personality && `Personality: ${c.personality}`].filter(Boolean).map((s) => s.replace(/([^.!?])$/, "$1.")).join(" ");

/**
 * Put each entry made as a 2D part on the shared build list, so the shared-parts stage builds
 * it. Only while the shared parts are still to be built: a video that took its look before its
 * script has its shared parts settled already.
 */
export function planCharacterParts(studio: Studio, projectId: string): void {
  const project = getProject(studio, projectId);
  if (!CHOOSING.includes(project.stage)) return;
  if (project.stage === "script" && latestDocument(studio, projectId, "bible")?.status === "approved") return;
  const items = listCharacters(studio, projectId, "2d")
    .filter((c) => !characterMade(studio, projectId, c) && findShared(studio, projectId, c.name)?.kind !== "model")
    .map((c) => ({ name: c.name, brief: partBrief(c), kind: c.kind === "character" ? ("character" as const) : ("component" as const) }));
  if (items.length) planShared(studio, projectId, items);
}

/** Take a 2D part off the build list when its entry stops being one, unless it is built. */
function dropPlannedPart(studio: Studio, projectId: string, name: string): void {
  const part = findShared(studio, projectId, name);
  if (part && part.kind !== "model" && !part.currentVersion) {
    studio.db.run("DELETE FROM shared_assets WHERE id = ?", [part.id]);
    studio.emit("shared.changed", { projectId, data: { name } });
  }
}

/** The person changes one entry, or adds one. */
export function changeCharacter(studio: Studio, projectId: string, input: CharacterInput): Character {
  const gate = charactersOpen(studio, projectId);
  if (!gate.open) throw new Error(gate.why!);
  const had = findCharacter(studio, projectId, input.name);
  if (had && input.madeAs && input.madeAs !== had.madeAs && characterMade(studio, projectId, had)) throw new Error(`${had.name} is already ${had.madeAs === "cast" ? "drawn" : "built"}, so it stays as it is made.`);
  const refusal = madeAsRefusal(studio, projectId, { ...had, ...input });
  if (refusal) throw new Error(refusal);
  const saved = saveCharacter(studio, projectId, input);
  if (had && had.madeAs === "2d" && saved.madeAs !== "2d") dropPlannedPart(studio, projectId, had.name);
  planCharacterParts(studio, projectId);
  return saved;
}

/** The person takes an entry off the list: it is then made in no way of its own. */
export function dropCharacter(studio: Studio, projectId: string, name: string): void {
  const gate = charactersOpen(studio, projectId);
  if (!gate.open) throw new Error(gate.why!);
  const had = findCharacter(studio, projectId, name);
  if (!had) throw new Error(`There is no ${name} on the list.`);
  if (characterMade(studio, projectId, had)) throw new Error(`${had.name} is already ${had.madeAs === "cast" ? "drawn" : "built"}. It stays, so the scenes that use it keep working.`);
  removeCharacter(studio, projectId, had.name);
  if (had.madeAs === "2d") dropPlannedPart(studio, projectId, had.name);
}

/**
 * Claude writes the whole list. Entries it leaves out are taken off unless they are built;
 * one already built keeps how it is made. Returns what was refused, entry by entry.
 */
export function writeCharacters(studio: Studio, projectId: string, entries: CharacterInput[]): { saved: Character[]; refused: string[] } {
  const refused: string[] = [];
  const ok: CharacterInput[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    const problems = [...characterProblems(e), ...(seen.has(e.name.toLowerCase()) ? [`${e.name} is on the list twice. Put it on once, made one way.`] : [])];
    const refusal = madeAsRefusal(studio, projectId, e);
    if (refusal) problems.push(refusal);
    const had = findCharacter(studio, projectId, e.name);
    if (had && e.madeAs && e.madeAs !== had.madeAs && characterMade(studio, projectId, had)) problems.push(`${had.name} is already made as ${had.madeAs}, and stays so.`);
    seen.add(e.name.toLowerCase());
    if (problems.length) refused.push(...problems);
    else ok.push(e);
  }
  if (refused.length) return { saved: listCharacters(studio, projectId), refused };
  studio.db.tx(() => {
    for (const c of listCharacters(studio, projectId)) {
      if (seen.has(c.name.toLowerCase()) || characterMade(studio, projectId, c)) continue;
      removeCharacter(studio, projectId, c.name);
      if (c.madeAs === "2d") dropPlannedPart(studio, projectId, c.name);
    }
    for (const e of ok) {
      const had = findCharacter(studio, projectId, e.name);
      saveCharacter(studio, projectId, e);
      if (had?.madeAs === "2d" && e.madeAs && e.madeAs !== "2d") dropPlannedPart(studio, projectId, had.name);
    }
  });
  planCharacterParts(studio, projectId);
  return { saved: listCharacters(studio, projectId), refused: [] };
}

/** The names the list makes in a way other than "2d": a shared 2D part must not be planned for them. */
export function notDrawnIn2d(studio: Studio, projectId: string): Character[] {
  return listCharacters(studio, projectId).filter((c) => c.madeAs !== "2d");
}

/**
 * Of the names a paragraph of the script tags, those made the given way. With a list, the list
 * decides, whichever line tagged them; without one, the line does ("[3D: ...]" or "[Cast: ...]").
 */
export function namesMadeAs(studio: Studio, projectId: string, tagged: { models: string[]; cast: string[] }, madeAs: "3d" | "cast"): string[] {
  const list = listCharacters(studio, projectId);
  if (!list.length) return madeAs === "3d" ? tagged.models : tagged.cast;
  const names = [...tagged.models, ...tagged.cast].map((n) => list.find((c) => c.name.toLowerCase() === n.toLowerCase())).filter((c): c is Character => c?.madeAs === madeAs).map((c) => c.name);
  return [...new Set(names)];
}

/** Every shared part the list leads to, for the shared-parts tab: which entry it was planned from. */
export function partOfCharacter(studio: Studio, projectId: string, name: string): Character | undefined {
  const c = findCharacter(studio, projectId, name);
  return c && listShared(studio, projectId).some((s) => s.name === c.name) ? c : undefined;
}
