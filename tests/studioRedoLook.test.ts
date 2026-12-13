import { test } from "node:test";
import assert from "node:assert/strict";
import { projectSnapshot } from "../packages/server/src/snapshot.js";
import { redoLookInfo } from "../packages/core/src/studio/redoLook.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { approvedScript } from "../packages/core/src/studio/script.js";
import { setFilmStyle } from "../packages/core/src/studio/settings.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { latestDocument } from "../packages/core/src/studio/store/documents.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { listScenes, setSceneStatus } from "../packages/core/src/studio/store/scenes.js";
import { listShared } from "../packages/core/src/studio/store/shared.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

const SCRIPT_FIRST = { settings: { script: { fullFirst: true } } };

test("after a style change, the style guide and shared parts are made again and the script is kept", async () => {
  const studio = await tempStudio(SCRIPT_FIRST);
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 3;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = createProject(studio, { description: "How noise-cancelling headphones erase sound with more sound.", targetDurationSec: 360, settings: SCRIPT_FIRST.settings });
  o.startStage(project.id);
  await o.idle();

  // Before the style guide is approved there is nothing to make again.
  assert.equal(o.approveStage(project.id).stage, "script");
  await o.idle();
  assert.equal(redoLookInfo(studio, project.id).allowed, false);
  assert.throws(() => o.redoLook(project.id), /not approved yet/);
  for (const stage of ["bible", "foundation", "chapters"]) {
    assert.equal(o.approveStage(project.id).stage, stage);
    await o.idle();
  }
  assert.equal(listScenes(studio, project.id).length, 9);
  const script = approvedScript(studio, project.id)!;

  setFilmStyle(studio, { level: "video", id: project.id }, "stick-explainer");
  const info = redoLookInfo(studio, project.id);
  assert.deepEqual([info.allowed, info.redo], [true, ["the style guide", "1 shared part", "the scene lists of 3 chapters (9 scenes)"]]);
  assert.deepEqual(projectSnapshot(studio, o, project.slug).redoLook, { ...info, style: "Stick-figure Explainer" });

  // Back at the style guide, written again in a new run; the script is the same version.
  const done = o.redoLook(project.id);
  assert.equal(done.stage, "bible");
  assert.deepEqual(done.redo, info.redo);
  await o.idle();
  const bible = latestDocument(studio, project.id, "bible")!;
  assert.deepEqual([bible.version, bible.status], [2, "needs_review"]);
  assert.equal(approvedScript(studio, project.id)!.version, script.version);
  assert.deepEqual(listShared(studio, project.id).map((s) => [s.status, s.approvedVersion]), [["planned", null]]);
  assert.equal(listScenes(studio, project.id).length, 0);
  assert.deepEqual(new Set(listChapters(studio, project.id).map((c) => c.status)), new Set(["planned"]));

  // From there the video goes on as usual: shared parts built again, then scene lists cut from the kept script.
  assert.equal(o.approveStage(project.id).stage, "foundation");
  await o.idle();
  assert.deepEqual(listShared(studio, project.id).map((s) => [s.status, s.currentVersion]), [["needs_review", 2]]);
  assert.equal(o.approveStage(project.id).stage, "chapters");
  await o.idle();
  assert.equal(listScenes(studio, project.id).length, 9);
  assert.equal(latestDocument(studio, project.id, "script")!.version, script.version);

  // Once a scene is built, the look stays.
  setSceneStatus(studio, listScenes(studio, project.id)[0]!.id, "in_production");
  assert.equal(redoLookInfo(studio, project.id).allowed, false);
  assert.throws(() => o.redoLook(project.id), /already built/);
  assert.equal(getProject(studio, project.id).stage, "chapters");
  o.stop();
});
