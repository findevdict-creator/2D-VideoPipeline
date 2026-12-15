/**
 * What a scene run needs before it can start, handed over with its task. A run that fetches
 * these itself spends a step on each, and every step sends the whole conversation so far again.
 * Handed over at the start, the same text is sent once.
 */
import { sourceBriefing } from "../fromScenes.js";
import fs from "node:fs";
import { BLENDER_EXAMPLE, BLENDER_FLAT_EXAMPLE, BLENDER_README, DESIGN_GUIDE, LIB_EXAMPLE, LIB_EXAMPLE_3D, LIB_README, LIB_README_3D, MANIM_EXAMPLE, MANIM_README } from "../../paths.js";
import type { AgentRun } from "../store/runs.js";
import { getScene } from "../store/scenes.js";
import type { Studio } from "../studio.js";
import { callTool } from "../tools/index.js";

/** The guide and the example a scene type is built from. Types without code need neither. */
const FILES_BY_TYPE: Record<string, { what: string; file: string }[]> = {
  "remotion-2d": [
    { what: "The library guide", file: LIB_README },
    { what: "The example scene", file: LIB_EXAMPLE },
  ],
  r3f: [
    { what: "The library guide", file: LIB_README },
    { what: "The 3D guide", file: LIB_README_3D },
    { what: "The 3D example scene", file: LIB_EXAMPLE_3D },
  ],
  blender: [
    { what: "The Blender guide", file: BLENDER_README },
    { what: "The Blender example scene", file: BLENDER_EXAMPLE },
    { what: "The Blender example of a flat scene (words, a chart, an equation)", file: BLENDER_FLAT_EXAMPLE },
  ],
  manim: [
    { what: "The Manim guide", file: MANIM_README },
    { what: "The Manim example scene", file: MANIM_EXAMPLE },
  ],
};

/**
 * The text added to a scene run's task. A first build gets everything. A run that continues an
 * earlier conversation already read the guides and the bible there, so it gets only what may
 * have changed since: its scene, with the person's newest notes.
 */
export async function sceneBriefing(studio: Studio, run: AgentRun, log: (message: string) => void = () => {}): Promise<string> {
  if (run.targetKind !== "scene" || !run.targetId) return "";
  const ctx = { studio, projectId: run.projectId, run, log };
  const parts: string[] = [];
  const tool = async (name: string, input: Record<string, unknown>, heading: string) => {
    const result = await callTool(ctx, name, input);
    // A tool that fails here is left for the run to call itself, where it can read the refusal.
    if (result.ok) parts.push(`## ${heading}\n\n${JSON.stringify(result.output)}`);
  };
  const file = (what: string, at: string) => {
    if (fs.existsSync(at)) parts.push(`## ${what}, the file ${at}\n\n${fs.readFileSync(at, "utf8").trim()}`);
  };

  const continues = Boolean(run.payload.resumeFrom);
  if (!continues) await tool("project_get", {}, "What project_get returns");
  await tool("scene_get", {}, "What scene_get returns for your scene");
  if (!continues) {
    await tool("document_read", { kind: "bible" }, 'What document_read returns for the bible (kind "bible")');
    file("The design guide", DESIGN_GUIDE);
    for (const f of FILES_BY_TYPE[getScene(studio, run.targetId).type] ?? []) file(f.what, f.file);
  }
  // In a Short built from the long video's scenes: the scene this one is redrawn from, with its code.
  if (!continues) {
    const source = sourceBriefing(studio, run.projectId, getScene(studio, run.targetId).plan.from);
    if (source) parts.push(source);
  }
  if (!parts.length) return "";
  const intro = continues
    ? "Below is what scene_get returns for your scene now, so you need not call it before you start."
    : "Below is what you would otherwise read in your first steps, each part under a heading that says where it comes from. It is current as of this moment: do not call these tools or read these files again before you start.";
  return `\n\n---\n\n${intro}\n\n${parts.join("\n\n")}\n`;
}
