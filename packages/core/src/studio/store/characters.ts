/**
 * The video's characters: one list of every character, object and set that comes back in
 * more than one scene, with how each one is made. See migration 019_characters.sql.
 *
 * Claude writes the list with the script (or, for the person's own script, with the outline),
 * and the person approves it with the script. It is the one place a recurring thing is
 * decided: the 3D models, the cartoon cast and the shared 2D parts are all planned from it.
 */
import { newId, nowIso } from "../ids.js";
import type { Studio } from "../studio.js";
import { SHARED_NAME } from "./shared.js";

export const CHARACTER_KINDS = ["character", "prop", "set"] as const;
export type CharacterKind = (typeof CHARACTER_KINDS)[number];
/** "2d": a shared part drawn in code. "3d": a model built in Blender. "cast": a Grease Pencil cast member for cartoon scenes. */
export const MADE_AS = ["2d", "3d", "cast"] as const;
export type MadeAs = (typeof MADE_AS)[number];

export interface Character {
  id: string;
  projectId: string;
  position: number;
  name: string;
  kind: CharacterKind;
  madeAs: MadeAs;
  /** Who or what it is, and what it does in the video. */
  describe: string;
  /** How it looks: build, shape, colours, clothes, size. */
  look: string;
  /** For a character: how it behaves and comes across. */
  personality: string;
  /** For a 3D model: the pieces scenes move, and the movements scenes play. */
  parts: string[];
  animations: string[];
  /** For a cast member: a shared 2D part to draw it after. */
  after: string | null;
}

export type CharacterInput = Pick<Character, "name"> & Partial<Omit<Character, "id" | "projectId" | "position" | "name">>;

interface Row {
  id: string;
  project_id: string;
  position: number;
  name: string;
  kind: string;
  made_as: string;
  describe: string;
  look: string;
  personality: string;
  parts_json: string;
  animations_json: string;
  after: string | null;
}

const fromRow = (r: Row): Character => ({
  id: r.id,
  projectId: r.project_id,
  position: r.position,
  name: r.name,
  kind: (CHARACTER_KINDS as readonly string[]).includes(r.kind) ? (r.kind as CharacterKind) : "character",
  madeAs: (MADE_AS as readonly string[]).includes(r.made_as) ? (r.made_as as MadeAs) : "2d",
  describe: r.describe,
  look: r.look,
  personality: r.personality,
  parts: JSON.parse(r.parts_json) as string[],
  animations: JSON.parse(r.animations_json) as string[],
  after: r.after,
});

export function listCharacters(studio: Studio, projectId: string, madeAs?: MadeAs): Character[] {
  const rows = studio.db.all<Row>("SELECT * FROM characters WHERE project_id = ? ORDER BY position, name", [projectId]).map(fromRow);
  return madeAs ? rows.filter((c) => c.madeAs === madeAs) : rows;
}

export function findCharacter(studio: Studio, projectId: string, name: string): Character | undefined {
  const row = studio.db.get<Row>("SELECT * FROM characters WHERE project_id = ? AND lower(name) = lower(?)", [projectId, name]);
  return row ? fromRow(row) : undefined;
}

/** What is wrong with one entry, in the words the person or Claude reads. Empty when nothing is. */
export function characterProblems(c: CharacterInput): string[] {
  const problems: string[] = [];
  if (!SHARED_NAME.test(c.name)) problems.push(`"${c.name}" is not a usable name. Use one word or several run together, each starting with a capital letter, such as RobotArm or OldTree.`);
  if (c.kind && !(CHARACTER_KINDS as readonly string[]).includes(c.kind)) problems.push(`${c.name}: the kind is "character", "prop" or "set".`);
  if (c.madeAs && !(MADE_AS as readonly string[]).includes(c.madeAs)) problems.push(`${c.name}: it is made as "2d", "3d" or "cast".`);
  if (!c.describe?.trim() && !(c.madeAs === "cast" && c.after)) problems.push(`${c.name}: say who or what it is.`);
  return problems;
}

/** Add an entry, or change the one with that name. What is left out of the input stays as it was. */
export function saveCharacter(studio: Studio, projectId: string, input: CharacterInput): Character {
  const had = findCharacter(studio, projectId, input.name);
  // What is left out keeps what the entry had, so a change of one field is checked as the whole entry it makes.
  const problems = characterProblems({ ...had, ...Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)), name: input.name });
  if (problems.length) throw new Error(problems.join(" "));
  const now = nowIso();
  const c = {
    kind: input.kind ?? had?.kind ?? "character",
    madeAs: input.madeAs ?? had?.madeAs ?? "2d",
    describe: (input.describe ?? had?.describe ?? "").trim(),
    look: (input.look ?? had?.look ?? "").trim(),
    personality: (input.personality ?? had?.personality ?? "").trim(),
    parts: input.parts ?? had?.parts ?? [],
    animations: input.animations ?? had?.animations ?? [],
    after: input.after !== undefined ? input.after || null : (had?.after ?? null),
  };
  if (had) {
    studio.db.run(
      "UPDATE characters SET kind = ?, made_as = ?, describe = ?, look = ?, personality = ?, parts_json = ?, animations_json = ?, after = ?, updated_at = ? WHERE id = ?",
      [c.kind, c.madeAs, c.describe, c.look, c.personality, JSON.stringify(c.parts), JSON.stringify(c.animations), c.after, now, had.id],
    );
  } else {
    const position = (studio.db.get<{ n: number }>("SELECT COALESCE(MAX(position), 0) + 1 AS n FROM characters WHERE project_id = ?", [projectId])?.n ?? 1);
    studio.db.run(
      `INSERT INTO characters (id, project_id, position, name, kind, made_as, describe, look, personality, parts_json, animations_json, after, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId("chr"), projectId, position, input.name, c.kind, c.madeAs, c.describe, c.look, c.personality, JSON.stringify(c.parts), JSON.stringify(c.animations), c.after, now, now],
    );
  }
  studio.emit("characters.changed", { projectId, data: { name: input.name } });
  return findCharacter(studio, projectId, input.name)!;
}

export function removeCharacter(studio: Studio, projectId: string, name: string): void {
  studio.db.run("DELETE FROM characters WHERE project_id = ? AND lower(name) = lower(?)", [projectId, name]);
  studio.emit("characters.changed", { projectId, data: { name } });
}
