import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { askClaude } from "../packages/core/src/studio/length.js";
import { CLAUDE_DEFAULTS, CLAUDE_STAGES } from "../packages/core/src/studio/model/project.js";
import { claudeArgs, claudeFor } from "../packages/core/src/studio/runs/claudeOptions.js";
import { ClaudeCliStudioRunner } from "../packages/core/src/studio/runs/runner.js";
import { changeSettings, describeSettings } from "../packages/core/src/studio/settings.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { createProject } from "../packages/core/src/studio/store/projects.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { addScene } from "../packages/core/src/studio/store/scenes.js";
import { REPO, SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

/** A stand-in `claude` that records the arguments of every call and answers like a finished run. */
async function recordingClaude() {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "claude-args-")));
  const bin = path.join(dir, "fake-claude.mjs");
  const calls = path.join(dir, "calls.jsonl");
  await fs.writeFile(
    bin,
    `#!/usr/bin/env node
import fs from "node:fs";
fs.readFileSync(0, "utf8");
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify(process.argv.slice(2)) + "\\n");
process.stdout.write(JSON.stringify({ type: "result", subtype: "success", is_error: false, result: "ok", session_id: "s1" }) + "\\n");
`,
  );
  await fs.chmod(bin, 0o755);
  const flag = (args: string[], name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  return { dir, bin, flag, calls: async () => (await fs.readFile(calls, "utf8")).trim().split("\n").map((l) => JSON.parse(l) as string[]) };
}

test("each stage has its own model and effort: thought goes to the outline and script, and scene building runs at medium", async () => {
  const studio = await tempStudio();
  const video = createProject(studio, { description: DESCRIPTION });
  for (const stage of CLAUDE_STAGES) assert.deepEqual(claudeFor(studio, stage, { projectId: video.id }), CLAUDE_DEFAULTS[stage], stage);
  assert.deepEqual(claudeFor(studio, "outline"), { model: "opus", effort: "high" });
  assert.deepEqual(claudeFor(studio, "script"), { model: "opus", effort: "high" });
  assert.deepEqual(claudeFor(studio, "scene"), { model: "opus", effort: "medium" });
  assert.deepEqual(claudeArgs(claudeFor(studio, "scene")), ["--model", "opus", "--effort", "medium"]);
  studio.close();
});

test("a stage's model and effort are settings like any other, down to one scene for scene building", async () => {
  const studio = await tempStudio();
  const video = createProject(studio, { description: DESCRIPTION });
  const other = createProject(studio, { description: `${DESCRIPTION} Again.` });
  const chapter = addChapter(studio, video.id, { title: "Only chapter" });
  const hard = addScene(studio, chapter.id, { title: "Hard one", type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  const easy = addScene(studio, chapter.id, { title: "Easy one", type: "remotion-2d", narration: SAMPLE_SPEC.narration });

  changeSettings(studio, { level: "studio" }, { set: { "claude.scene.model": "sonnet" } });
  changeSettings(studio, { level: "video", id: video.id }, { set: { "claude.scene.effort": "low", "claude.outline.effort": "max" } });
  changeSettings(studio, { level: "scene", id: hard.id }, { set: { "claude.scene.effort": "high", "claude.scene.model": "opus" } });

  assert.deepEqual(claudeFor(studio, "scene", { sceneId: hard.id }), { model: "opus", effort: "high" });
  assert.deepEqual(claudeFor(studio, "scene", { sceneId: easy.id }), { model: "sonnet", effort: "low" });
  assert.deepEqual(claudeFor(studio, "scene", { projectId: other.id }), { model: "sonnet", effort: "medium" });
  assert.equal(claudeFor(studio, "outline", { projectId: video.id }).effort, "max");

  // "The model's own" and an empty model pass no flag at all.
  changeSettings(studio, { level: "studio" }, { set: { "claude.checks.effort": "default", "claude.checks.model": "" } });
  assert.deepEqual(claudeArgs(claudeFor(studio, "checks")), []);

  // Only scene building can be set on a scene, and an effort Claude Code does not have is refused.
  const keys = (level: "video" | "scene", id: string) => describeSettings(studio, { level, id }).settings.filter((s) => s.key.startsWith("claude.")).map((s) => s.key);
  assert.deepEqual(keys("scene", hard.id), ["claude.scene.model", "claude.scene.effort"]);
  assert.equal(keys("video", video.id).length, CLAUDE_STAGES.length * 2);
  assert.throws(() => changeSettings(studio, { level: "scene", id: hard.id }, { set: { "claude.script.effort": "low" } }), /whole video/);
  assert.throws(() => changeSettings(studio, { level: "studio" }, { set: { "claude.scene.effort": "ultra" } }));
  assert.equal(claudeFor(studio, "scene").effort, "medium");
  studio.close();
});

test("--model replaces every stage's model and leaves the efforts; a model in the config file is only the default", async () => {
  const flagged = await tempStudio({ model: "sonnet" });
  changeSettings(flagged, { level: "studio" }, { set: { "claude.script.model": "opus" } });
  for (const stage of CLAUDE_STAGES) assert.deepEqual(claudeFor(flagged, stage), { model: "sonnet", effort: CLAUDE_DEFAULTS[stage].effort }, stage);
  assert.equal(describeSettings(flagged, { level: "studio" }).modelOverride, "sonnet");
  flagged.close();

  const fromFile = await tempStudio({ fileModel: "haiku" });
  assert.equal(fromFile.config.modelOverride, undefined);
  assert.equal(claudeFor(fromFile, "outline").model, "haiku");
  const row = describeSettings(fromFile, { level: "studio" }).settings.find((s) => s.key === "claude.outline.model")!;
  assert.deepEqual([row.value, row.origin], ["haiku", "file"]);
  changeSettings(fromFile, { level: "studio" }, { set: { "claude.outline.model": "opus" } });
  assert.equal(claudeFor(fromFile, "outline").model, "opus");
  assert.equal(claudeFor(fromFile, "scene").model, "haiku");
  fromFile.close();

  // The repository's own config file pins no model, so the per-stage ones apply as shipped.
  assert.equal(loadConfig({ rootDir: REPO, runner: "mock" }).fileModel, undefined);
});

test("Claude Code is started with the stage's --model and --effort, for a run and for a one-off question", async () => {
  const studio = await tempStudio();
  const fake = await recordingClaude();
  studio.config.claudeBin = fake.bin;
  const video = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
  changeSettings(studio, { level: "video", id: video.id }, { set: { "claude.checks.effort": "xhigh" } });

  const run = createRun(studio, { projectId: video.id, kind: "outline", agent: "planner" });
  const use = claudeFor(studio, "outline", { projectId: video.id });
  await new ClaudeCliStudioRunner(fake.bin).run(studio, { run, project: video, systemPrompt: "You plan videos.", prompt: "Write the outline.", cwd: fake.dir, writesFiles: false, ...use, onLog: () => {}, onSession: () => {} });
  await askClaude(studio, "Does it hang together?", undefined, "Claude could not check", 30_000, { stage: "checks", projectId: video.id });
  await askClaude(studio, "How long should it be?");

  const [outline, check, helper] = await fake.calls();
  assert.deepEqual([fake.flag(outline!, "--model"), fake.flag(outline!, "--effort")], ["opus", "high"]);
  assert.deepEqual([fake.flag(check!, "--model"), fake.flag(check!, "--effort")], ["opus", "xhigh"]);
  assert.deepEqual([fake.flag(helper!, "--model"), fake.flag(helper!, "--effort")], ["sonnet", "medium"]);
  studio.close();
});
