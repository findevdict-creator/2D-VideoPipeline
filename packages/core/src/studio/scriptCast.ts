/**
 * The Grease Pencil cast a script asks for.
 *
 * Cartoon shots can only stage the video's Grease Pencil cast. Whoever writes the script,
 * Claude or the person, names each character, set or prop a cartoon scene shows with a line
 * under its paragraph, the way a 3D model is named with "[3D: ...]":
 *
 *     [Cast: Pip | character | A small round kid in a striped scarf, curious and a bit clumsy]
 *     [Cast: Meadow | set | A sunny meadow with one big tree on the left]
 *     [Cast: BoneNeedle | character | after: BoneNeedle]
 *
 * The first time a member is named it is described; after that its name alone is enough:
 * "[Cast: Pip]". "after: <SharedPart>" has it drawn after one of the video's shared 2D parts.
 * The lines are not narration: they are taken out before the words are measured or spoken.
 *
 * When the script is approved, the studio sets what it names against the cast the video has.
 * Those it does not have are drawn by Claude, one run each, unless the person left them out,
 * and each waits for the person's approval before the cartoon scenes that show it are built.
 */
import { nowIso } from "./ids.js";
import { findCast } from "./cartoon.js";
import { castDrawing, castOfTarget, drawnFrom } from "./castDraw.js";
import { scriptCast, type ScriptCastMember } from "./castLines.js";
import { getAsset } from "./store/assets.js";
import { ownScript, scriptText } from "./ownScript.js";
import { latestDocument, readDocument } from "./store/documents.js";
import { getProject } from "./store/projects.js";
import { listRuns } from "./store/runs.js";
import { findShared } from "./store/shared.js";
import { listCharacters } from "./store/characters.js";
import type { Studio } from "./studio.js";

// ---------- The cast a script names, set against the video ----------

/** The script the cast is read from: the person's own as they pasted it, else the newest one Claude wrote. */
export function scriptForCast(studio: Studio, projectId: string): string | undefined {
  const own = ownScript(studio, projectId);
  if (own) return scriptText(own.raw);
  const doc = latestDocument(studio, projectId, "script");
  return doc && doc.status !== "superseded" ? readDocument(studio, doc) : undefined;
}

export interface CastPlan {
  /** Every member the script names that the person did not leave out. */
  members: (ScriptCastMember & {
    /** "have": the video has it and the person approved it; "waiting": it is drawn and waits for approval; "drawing": Claude is drawing it; "to draw": not drawn yet. */
    state: "have" | "waiting" | "drawing" | "to draw";
    assetId: string | null;
    /** Claude drew it, rather than the person. */
    drawn: boolean;
  })[];
  /** What the script leaves unclear about them. Advice: nothing waits on it. */
  problems: string[];
  /** Those the script names that the person chose not to have drawn. */
  leftOut: ScriptCastMember[];
}

const listLeftOut = (studio: Studio, projectId: string) => studio.db.all<{ name: string }>("SELECT name FROM cast_left_out WHERE project_id = ?", [projectId]).map((r) => r.name.toLowerCase());

/** What the script asks for, set against the cast the video has. Changes nothing. */
export function castPlan(studio: Studio, projectId: string): CastPlan {
  const text = scriptForCast(studio, projectId);
  // With a Characters list, the list decides who is in the cast and what each is like; the script only says which scenes show them.
  const list = listCharacters(studio, projectId);
  if (!text && !list.length) return { members: [], problems: [], leftOut: [] };
  const named: { members: ScriptCastMember[]; problems: string[] } = list.length
    ? {
        members: list
          .filter((c) => c.madeAs === "cast")
          .map((c) => ({ name: c.name, role: c.kind, describe: [c.describe, c.look, c.personality].filter(Boolean).map((t) => t.replace(/([^.!?])$/, "$1.")).join(" "), ...(c.after ? { after: c.after } : {}) })),
        problems: [],
      }
    : scriptCast(text ?? "");
  const out = new Set(listLeftOut(studio, projectId));
  const drawing = new Set(listRuns(studio, projectId, { active: true }).flatMap((r) => (r.targetKind === "foundation" && castOfTarget(r.targetId) ? [castOfTarget(r.targetId)!.toLowerCase()] : [])));
  const members = named.members
    .filter((m) => !out.has(m.name.toLowerCase()))
    .map((m) => {
      const have = findCast(studio, projectId, m.name);
      const state: CastPlan["members"][number]["state"] = drawing.has(m.name.toLowerCase()) ? "drawing" : !have ? "to draw" : have.card.approved ? "have" : "waiting";
      return { ...m, state, assetId: have?.assetId ?? null, drawn: Boolean(have && drawnFrom(getAsset(studio, have.assetId))) };
    });
  return { members, problems: named.problems, leftOut: named.members.filter((m) => out.has(m.name.toLowerCase())) };
}

/** True when the video's script names cast members that are not in the cast, approved, yet. */
export function castOpen(studio: Studio, projectId: string): boolean {
  return castPlan(studio, projectId).members.some((m) => m.state !== "have");
}

/** What a cartoon scene list waits on: each member the script names that is not drawn and approved yet. */
export function castWaiting(studio: Studio, projectId: string): string[] {
  return castPlan(studio, projectId).members.flatMap((m) =>
    m.state === "have"
      ? []
      : [
          m.state === "drawing"
            ? `Claude is drawing ${m.name} for the cartoon scenes.`
            : m.state === "waiting"
              ? `${m.name} is drawn and waits for your approval under Files, Cast.`
              : `${m.name}, whom the script names for the cartoon scenes, is not drawn yet.`,
        ],
  );
}

/** Leave a member the script names off the list to draw, without changing the script. One already drawn stays in the cast. */
export function leaveOutScriptCast(studio: Studio, projectId: string, name: string): void {
  if (listCharacters(studio, projectId).length) throw new Error(`This video has a Characters list: change how ${name} is made, or take it off, on the Characters page.`);
  if (!scriptCast(scriptForCast(studio, projectId) ?? "").members.some((m) => m.name.toLowerCase() === name.toLowerCase())) throw new Error(`The script names no cast member called ${name}.`);
  if (findCast(studio, projectId, name)) throw new Error(`${name} is already in the cast. Remove it under Files, Cast if you do not want it.`);
  studio.db.run("INSERT OR IGNORE INTO cast_left_out (project_id, name, left_at) VALUES (?, ?, ?)", [projectId, name, nowIso()]);
  studio.emit("cast.changed", { projectId });
}

/** Put a member that was left out back on the list. */
export function putBackScriptCast(studio: Studio, projectId: string, name: string): void {
  studio.db.run("DELETE FROM cast_left_out WHERE project_id = ? AND lower(name) = lower(?)", [projectId, name]);
  studio.emit("cast.changed", { projectId });
}

/**
 * The members Claude should draw now: those the script names, kept on the list, not in the
 * cast and not being drawn. Only once the script is settled, and only where drawing works.
 */
export function castToDraw(studio: Studio, projectId: string): ScriptCastMember[] {
  const project = getProject(studio, projectId);
  if (project.kind !== "video" || !castDrawing(studio).ready) return [];
  return castPlan(studio, projectId)
    .members.filter((m) => m.state === "to draw")
    .map(({ name, role, describe, after }) => ({ name, role, describe, ...(after && findShared(studio, projectId, after) ? { after } : {}) }))
    // Named only, after a shared part the video does not have: there is nothing to draw it from.
    .filter((m) => m.describe || m.after);
}
