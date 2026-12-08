import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DESIGN_GUIDE, LIB_EXAMPLE, LIB_README, MANIM_README } from "../packages/core/src/paths.js";
import { askClaude } from "../packages/core/src/studio/length.js";
import { sceneBriefing } from "../packages/core/src/studio/runs/briefing.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { ClaudeCliStudioRunner } from "../packages/core/src/studio/runs/runner.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { saveDocument } from "../packages/core/src/studio/store/documents.js";
import { createProject } from "../packages/core/src/studio/store/projects.js";
import { countLook, createRun, looksTaken, updateRun } from "../packages/core/src/studio/store/runs.js";
import { addScene } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { describeUsage, usageReport } from "../packages/core/src/studio/usage.js";
import { SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

function video(studio: Studio) {
  const project = createProject(studio, { description: DESCRIPTION });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: SAMPLE_SPEC.title, type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  saveDocument(studio, project.id, "bible", "# Bible\n\nDeep navy background, one orange accent.", { createdBy: "run_test" });
  return { project, chapter, scene };
}

/** A stand-in `claude` that records the arguments and the system prompt file of every call. */
async function recordingClaude() {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "claude-args-")));
  const bin = path.join(dir, "fake-claude.mjs");
  const calls = path.join(dir, "calls.jsonl");
  await fs.writeFile(
    bin,
    `#!/usr/bin/env node
import fs from "node:fs";
fs.readFileSync(0, "utf8");
const args = process.argv.slice(2);
const at = args.findIndex((a) => a === "--system-prompt-file" || a === "--append-system-prompt-file");
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ args, system: at >= 0 ? fs.readFileSync(args[at + 1], "utf8") : "" }) + "\\n");
process.stdout.write(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s1" }) + "\\n");
`,
  );
  await fs.chmod(bin, 0o755);
  return { dir, bin, calls: async () => (await fs.readFile(calls, "utf8")).trim().split("\n").map((l) => JSON.parse(l) as { args: string[]; system: string }) };
}

test("a scene run is handed its scene, the bible and its guides with the task, and a continued one only its scene", async () => {
  const studio = await tempStudio();
  const { project, chapter, scene } = video(studio);
  const run = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder" });

  const first = await sceneBriefing(studio, run);
  assert.match(first, /What project_get returns/);
  assert.match(first, /What scene_get returns for your scene/);
  assert.ok(first.includes(SAMPLE_SPEC.narration), "the scene's narration is in it");
  assert.ok(first.includes("Deep navy background"), "the bible is in it");
  for (const file of [DESIGN_GUIDE, LIB_README, LIB_EXAMPLE]) {
    assert.ok(first.includes(file), `names ${path.basename(file)}`);
    assert.ok(first.includes((await fs.readFile(file, "utf8")).trim().slice(0, 200)), `carries ${path.basename(file)}`);
  }
  assert.ok(!first.includes("## The Manim guide"), "only the guides of the scene's own type");

  // A Manim scene gets Manim's guide and not the Remotion library's.
  const maths = addScene(studio, chapter.id, { title: "The curve", type: "manim", narration: "The curve bends upward, slowly at first." });
  const mathsRun = createRun(studio, { projectId: project.id, kind: "scene", targetId: maths.id, agent: "scene-builder" });
  const manim = await sceneBriefing(studio, mathsRun);
  assert.ok(manim.includes(`## The Manim guide, the file ${MANIM_README}`) && !manim.includes("## The example scene"));

  // A revision continues the conversation that already read the guides: only the scene is sent again.
  const revise = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder", task: "revise", notes: "Bigger title.", resumeFrom: "s1" });
  const again = await sceneBriefing(studio, revise);
  assert.match(again, /What scene_get returns for your scene/);
  assert.ok(!again.includes(DESIGN_GUIDE) && !again.includes("What project_get returns"));
  assert.ok(again.length < first.length / 2);

  // Other kinds of run get nothing added, and the scene builder is told not to fetch what it was handed.
  assert.equal(await sceneBriefing(studio, createRun(studio, { projectId: project.id, kind: "outline", agent: "planner" })), "");
  assert.match(systemPrompt("scene"), /do not fetch it again/);
  studio.close();
});

test("a scene run gets one look at its stills and maxFixRounds more, and is then told to hand over", async () => {
  const studio = await tempStudio();
  studio.config.studio.maxFixRounds = 2;
  const { project, scene } = video(studio);
  const run = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder" });
  const ctx = { studio, projectId: project.id, run, log: () => {} };
  assert.equal((await callTool(ctx, "scene_save_spec", { spec: { ...SAMPLE_SPEC, cues: [] } })).output.saved, true);

  // A scene that fails its check is not drawn, and that costs no look.
  const unchecked = await callTool(ctx, "scene_stills", {});
  assert.equal(unchecked.output.rendered, false);
  assert.equal(looksTaken(studio, run), 0);

  // The count is kept with the run, not in the process, so it holds across the processes that serve one run.
  assert.deepEqual([countLook(studio, run), countLook(studio, run), countLook(studio, run)], [1, 2, 3]);
  const spent = await callTool(ctx, "scene_stills", {});
  assert.equal(spent.output.rendered, false);
  assert.equal(spent.output.looksLeft, 0);
  assert.match(String(spent.output.note), /looked at this scene 3 times.*scene_submit/s);
  assert.equal(looksTaken(studio, run), 3, "a refused look is not counted");

  // The person's notes start a new run, which has its own looks.
  const revise = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder", task: "revise", notes: "Bigger title." });
  assert.equal(looksTaken(studio, revise), 0);
  studio.close();
});

test("the studio's prompt replaces Claude Code's own unless the config keeps it", async () => {
  const studio = await tempStudio();
  const fake = await recordingClaude();
  studio.config.claudeBin = fake.bin;
  const { project, scene } = video(studio);
  const run = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder" });
  const request = { run, project, systemPrompt: "You build scenes.", prompt: "Build it.", cwd: fake.dir, writesFiles: true, onLog: () => {}, onSession: () => {} };

  assert.equal(studio.config.studio.basePrompt, "slim");
  await new ClaudeCliStudioRunner(fake.bin).run(studio, request);
  await askClaude(studio, "How long should it be?");
  studio.config.studio.basePrompt = "claude-code";
  await new ClaudeCliStudioRunner(fake.bin).run(studio, request);
  await askClaude(studio, "How long should it be?");

  const [slim, slimQuestion, full, fullQuestion] = await fake.calls();
  assert.ok(slim!.args.includes("--system-prompt-file") && !slim!.args.includes("--append-system-prompt-file"));
  assert.match(slim!.system, /^You build scenes\./);
  assert.ok(slim!.system.includes(fake.dir), "the slim prompt names the working folder, which Claude Code's own would have");
  assert.ok(slimQuestion!.args.includes("--system-prompt"));
  assert.ok(full!.args.includes("--append-system-prompt-file") && !full!.args.includes("--system-prompt-file"));
  assert.equal(full!.system, "You build scenes.");
  assert.ok(!fullQuestion!.args.includes("--system-prompt"));
  studio.close();
});

test("the usage report adds up what a video's runs cost, by stage and by scene", async () => {
  const studio = await tempStudio();
  const { project, chapter, scene } = video(studio);
  const other = addScene(studio, chapter.id, { title: "The second scene", type: "remotion-2d", narration: "And then the sound is gone." });
  const finished = (input: Parameters<typeof createRun>[1], costUsd: number | null, minutes = 1) =>
    updateRun(studio, createRun(studio, input).id, { status: costUsd == null ? "cancelled" : "done", costUsd, durationMs: minutes * 60_000 });
  finished({ projectId: project.id, kind: "outline", agent: "planner" }, 0.5);
  finished({ projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder" }, 1.2, 4);
  finished({ projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder", task: "revise", notes: "Bigger." }, 0.8, 2);
  finished({ projectId: project.id, kind: "scene", targetId: other.id, agent: "scene-builder" }, 1.5, 5);
  finished({ projectId: project.id, kind: "scene", targetId: other.id, agent: "scene-builder" }, null);
  // A run still going is not counted yet.
  createRun(studio, { projectId: project.id, kind: "thumbnail", agent: "thumbnail-designer" });

  const report = usageReport(studio, project.id);
  assert.equal(report.totalUsd, 4);
  assert.deepEqual([report.runs, report.runsWithoutCost], [5, 1]);
  assert.deepEqual(report.stages.map((s) => [s.stage, s.costUsd, s.runs, s.revisions]), [["scene", 3.5, 4, 1], ["outline", 0.5, 1, 0]]);
  assert.equal(report.stages[0]!.share, 0.875);
  assert.equal(report.stages[0]!.minutes, 12);
  assert.deepEqual(report.scenes.map((s) => [s.label, s.title, s.costUsd, s.runs]), [["1.1", SAMPLE_SPEC.title, 2, 2], ["1.2", "The second scene", 1.5, 2]]);
  const text = describeUsage(report).join("\n");
  assert.match(text, /Total: \$4\.00 over 5 runs/);
  assert.match(text, /scene\s+\$3\.50\s+88%\s+4 runs, 1 of them revisions/);

  // Another video's runs are its own.
  assert.equal(usageReport(studio, createProject(studio, { description: `${DESCRIPTION} Again.` }).id).runs, 0);
  studio.close();
});
