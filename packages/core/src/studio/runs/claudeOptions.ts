/**
 * Which model and how much effort a piece of Claude's work runs with. Each stage has its own
 * pair in the settings (claude.<stage>.model and claude.<stage>.effort), set like any other
 * setting for the studio, a project or a video, and for scene building also for one scene.
 * A model asked for when the studio was started (--model or PIPELINE_MODEL) replaces every
 * stage's model; efforts stay as set.
 */
import type { ClaudeStage } from "../model/project.js";
import { groupOfVideo, settingsFor, targetOfScene } from "../store/settingsLayers.js";
import type { Studio } from "../studio.js";

export interface ClaudeUse {
  /** Left out, Claude Code uses its own default model. */
  model?: string;
  /** Left out, the model's own effort applies. */
  effort?: string;
}

/** What the work is for: a scene, a video, or nothing in particular, which follows the studio's settings. */
export interface ClaudeFor {
  projectId?: string;
  sceneId?: string;
}

export function claudeFor(studio: Studio, stage: ClaudeStage, at: ClaudeFor = {}): ClaudeUse {
  const target = at.sceneId ? targetOfScene(studio, at.sceneId) : at.projectId ? { groupId: groupOfVideo(studio, at.projectId), projectId: at.projectId } : {};
  const set = settingsFor(studio, target).claude[stage];
  return { model: studio.config.modelOverride || set.model.trim() || undefined, effort: set.effort === "default" ? undefined : set.effort };
}

/** The same as command-line arguments for Claude Code. */
export function claudeArgs(use: ClaudeUse): string[] {
  return [...(use.model ? ["--model", use.model] : []), ...(use.effort ? ["--effort", use.effort] : [])];
}

/** For the run log: "opus, high effort". */
export function describeUse(use: ClaudeUse): string {
  return [use.model ?? "Claude Code's own model", use.effort ? `${use.effort} effort` : ""].filter(Boolean).join(", ");
}
