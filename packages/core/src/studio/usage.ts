/**
 * What a video's runs cost, by stage and by scene. Claude Code reports a cost with every run
 * it finishes, in US dollars at API prices; on a subscription nothing is charged per run, and
 * the figure is a measure of how much of the plan a run used. One-off questions (the script
 * checks, the length advice, translations) are not runs and are not counted here.
 */
import { getProject } from "./store/projects.js";
import type { RunKind } from "./store/runs.js";
import { getScene, sceneLabel } from "./store/scenes.js";
import type { Studio } from "./studio.js";

export interface StageUsage {
  stage: RunKind;
  runs: number;
  /** Of those, the runs that answered review notes. */
  revisions: number;
  costUsd: number;
  minutes: number;
  /** This stage's part of the total, from 0 to 1. */
  share: number;
}

export interface SceneUsage {
  sceneId: string;
  /** "1.3", or empty for a scene that has since been removed. */
  label: string;
  title: string;
  runs: number;
  costUsd: number;
}

export interface UsageReport {
  totalUsd: number;
  runs: number;
  /** Runs that reported no cost: cancelled or failed ones, and the stand-in runner's. */
  runsWithoutCost: number;
  /** Most expensive first. */
  stages: StageUsage[];
  /** Most expensive first. */
  scenes: SceneUsage[];
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function usageReport(studio: Studio, projectId: string): UsageReport {
  const project = getProject(studio, projectId);
  const rows = studio.db.all<{ kind: RunKind; target: string | null; task: string; cost: number | null; ms: number | null }>(
    "SELECT target_kind AS kind, target_id AS target, task, cost_usd AS cost, duration_ms AS ms FROM agent_runs WHERE project_id = ? AND status NOT IN ('queued', 'running')",
    [project.id],
  );
  const stages = new Map<RunKind, StageUsage>();
  const scenes = new Map<string, SceneUsage>();
  let total = 0;
  let without = 0;
  for (const row of rows) {
    const cost = row.cost ?? 0;
    if (row.cost == null) without++;
    total += cost;
    const stage = stages.get(row.kind) ?? { stage: row.kind, runs: 0, revisions: 0, costUsd: 0, minutes: 0, share: 0 };
    stage.runs++;
    if (row.task === "revise") stage.revisions++;
    stage.costUsd += cost;
    stage.minutes += (row.ms ?? 0) / 60_000;
    stages.set(row.kind, stage);
    if (row.kind === "scene" && row.target) {
      const scene = scenes.get(row.target) ?? { sceneId: row.target, label: "", title: "(removed scene)", runs: 0, costUsd: 0 };
      scene.runs++;
      scene.costUsd += cost;
      scenes.set(row.target, scene);
    }
  }
  for (const scene of scenes.values()) {
    try {
      const found = getScene(studio, scene.sceneId);
      scene.label = sceneLabel(studio, found);
      scene.title = found.title;
    } catch {
      // Removed since: its cost still counts.
    }
  }
  return {
    totalUsd: cents(total),
    runs: rows.length,
    runsWithoutCost: without,
    stages: [...stages.values()]
      .sort((a, b) => b.costUsd - a.costUsd)
      .map((s) => ({ ...s, share: total > 0 ? s.costUsd / total : 0, costUsd: cents(s.costUsd), minutes: Math.round(s.minutes * 10) / 10 })),
    scenes: [...scenes.values()].sort((a, b) => b.costUsd - a.costUsd).map((s) => ({ ...s, costUsd: cents(s.costUsd) })),
  };
}

/** The report as lines of text, for the command line. */
export function describeUsage(report: UsageReport): string[] {
  if (!report.runs) return ["No runs have finished for this video yet."];
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const count = (n: number) => `${n} run${n === 1 ? "" : "s"}`;
  const lines = [`Total: ${usd(report.totalUsd)} over ${count(report.runs)}, at API prices. On a subscription this is a measure of usage, not a charge.`, "", "By stage:"];
  for (const s of report.stages) {
    lines.push(`  ${s.stage.padEnd(11)} ${usd(s.costUsd).padStart(8)}  ${`${Math.round(s.share * 100)}%`.padStart(4)}  ${count(s.runs)}${s.revisions ? `, ${s.revisions} of them revisions` : ""}, ${s.minutes} min`);
  }
  if (report.scenes.length) {
    lines.push("", "By scene, most expensive first:");
    for (const s of report.scenes.slice(0, 15)) lines.push(`  ${(s.label || "-").padEnd(6)} ${usd(s.costUsd).padStart(8)}  ${count(s.runs)}  ${s.title}`);
    if (report.scenes.length > 15) lines.push(`  and ${report.scenes.length - 15} more`);
  }
  if (report.runsWithoutCost) lines.push("", `${count(report.runsWithoutCost)} reported no cost (cancelled, failed, or made by the stand-in runner).`);
  return lines;
}
