import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../packages/core/src/config.js";
import { changeCharacter, dropCharacter, hasCharacterList, listCharacters, namesMadeAs, writeCharacters } from "../packages/core/src/studio/characters.js";
import { modelPlan } from "../packages/core/src/studio/models3d.js";
import { blenderStatus } from "../packages/core/src/studio/renderers/blender.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { castPlan } from "../packages/core/src/studio/scriptCast.js";
import { createProject, getProject, updateProject } from "../packages/core/src/studio/store/projects.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { findShared, listShared } from "../packages/core/src/studio/store/shared.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { REPO, tempStudio } from "./helpers/studio.js";

const HAS_BLENDER = blenderStatus(loadConfig({ rootDir: REPO, runner: "mock" })).available;
const needsBlender = { skip: !HAS_BLENDER && "needs Blender (npm run setup:blender)" } as const;

const MIA = { name: "Mia", kind: "character" as const, madeAs: "2d" as const, describe: "A young engineer who guides the viewer", look: "Short black hair, yellow overalls", personality: "Curious and quick to laugh" };
const BELT = { name: "Conveyor", kind: "prop" as const, madeAs: "2d" as const, describe: "The factory belt every part rides on" };

test("the Characters list is one place: a 2D entry goes on the shared build list, with its look and personality in the brief", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "How a factory robot sorts parts", targetDurationSec: 120 });
  updateProject(studio, project.id, { stage: "script" });
  const { refused } = writeCharacters(studio, project.id, [MIA, BELT]);
  assert.deepEqual(refused, []);
  assert.equal(hasCharacterList(studio, project.id), true);
  assert.deepEqual(listShared(studio, project.id).map((s) => [s.name, s.kind]), [["Conveyor", "component"], ["Mia", "character"]]);
  assert.match(findShared(studio, project.id, "Mia")!.brief, /young engineer who guides the viewer\. Looks: Short black hair, yellow overalls\. Personality: Curious and quick to laugh\./);

  // A list Claude saves again replaces the one before: an entry it leaves out, not built yet, goes, with its planned part.
  writeCharacters(studio, project.id, [MIA]);
  assert.deepEqual(listCharacters(studio, project.id).map((c) => c.name), ["Mia"]);
  assert.equal(findShared(studio, project.id, "Conveyor"), undefined);

  // The same thing twice, or a bad name, is refused, and nothing is saved.
  const twice = writeCharacters(studio, project.id, [MIA, { ...MIA }]);
  assert.match(twice.refused.join(" "), /Mia is on the list twice/);
  assert.match(writeCharacters(studio, project.id, [{ name: "old tree", describe: "A tree" }]).refused.join(" "), /not a usable name/);
  assert.deepEqual(listCharacters(studio, project.id).map((c) => c.name), ["Mia"]);

  // The person takes one off.
  dropCharacter(studio, project.id, "Mia");
  assert.equal(hasCharacterList(studio, project.id), false);
  assert.equal(findShared(studio, project.id, "Mia"), undefined);
  studio.close();
});

test("how each is made decides the plans: 3D entries are the models, cast entries the cast, and a 2D part is never planned for them", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "How a factory robot sorts parts", targetDurationSec: 120 });
  updateProject(studio, project.id, { stage: "script" });
  writeCharacters(studio, project.id, [
    MIA,
    { name: "RobotArm", kind: "prop", madeAs: "3d", describe: "A yellow factory arm", look: "About 1 m tall", parts: ["Base", "Claw"], animations: ["Grab"] },
    { name: "Pip", kind: "character", madeAs: "cast", describe: "A cheerful bolt", look: "Silver, with big eyes" },
  ]);
  assert.deepEqual(modelPlan(studio, project.id).models.map((m) => [m.name, m.describe, m.parts]), [["RobotArm", "A yellow factory arm. About 1 m tall.", ["Base", "Claw"]]]);
  assert.deepEqual(castPlan(studio, project.id).members.map((m) => [m.name, m.role, m.describe]), [["Pip", "character", "A cheerful bolt. Silver, with big eyes."]]);
  assert.deepEqual(listShared(studio, project.id).map((s) => s.name), ["Mia"], "only the 2D entry is a shared part");

  // A paragraph's tags are read through the list, whichever line tagged them.
  assert.deepEqual(namesMadeAs(studio, project.id, { models: ["RobotArm"], cast: ["Pip"] }, "3d"), ["RobotArm"]);
  assert.deepEqual(namesMadeAs(studio, project.id, { models: ["Pip"], cast: [] }, "cast"), ["Pip"]);

  // The style guide may not plan a 2D part for something made another way.
  const run = createRun(studio, { projectId: project.id, kind: "bible", agent: "test" });
  const refused = await callTool({ studio, projectId: project.id, run, log: () => {} }, "shared_plan", { items: [{ name: "Pip", kind: "character", brief: "A bolt, drawn flat." }] });
  assert.match(String(refused.output.refused), /Pip: the script names this as a 3D model or a cast member/);

  // The person makes the arm a 2D part instead: it leaves the models and goes on the shared build list.
  changeCharacter(studio, project.id, { name: "RobotArm", madeAs: "2d" });
  assert.deepEqual(modelPlan(studio, project.id).models, []);
  assert.deepEqual(listShared(studio, project.id).map((s) => s.name).sort(), ["Mia", "RobotArm"]);
  // And back to 3D: the planned 2D part goes again.
  changeCharacter(studio, project.id, { name: "RobotArm", madeAs: "3d" });
  assert.deepEqual(listShared(studio, project.id).map((s) => s.name), ["Mia"]);

  // Once the shared parts are built the list is settled.
  updateProject(studio, project.id, { stage: "chapters" });
  assert.throws(() => changeCharacter(studio, project.id, { name: "Mia", madeAs: "cast" }), /settled once the shared parts are built/);
  studio.close();
});

test("the script run writes the list and the script marks where each is seen; the prompts say so", async () => {
  assert.match(systemPrompt("script"), /characters_save[\s\S]*\[3D: HardDisk\][\s\S]*\[Cast: Pip, Meadow\]/);
  assert.match(systemPrompt("bible"), /Characters list[\s\S]*do not plan them again/);

  const studio = await tempStudio({ settings: { script: { fullFirst: true } } });
  const runner = new MockStudioRunner();
  runner.model3d = HAS_BLENDER;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = createProject(studio, { description: "How a toolbox is packed", targetDurationSec: 360 });
  o.startStage(project.id);
  await o.idle();
  assert.equal(o.approveStage(project.id).stage, "script");
  await o.idle();
  if (HAS_BLENDER) {
    assert.deepEqual(listCharacters(studio, project.id).map((c) => [c.name, c.madeAs]), [["ToolBox", "3d"]]);
    assert.deepEqual(modelPlan(studio, project.id).models.map((m) => m.name), ["ToolBox"]);
  }
  // A Claude run of another kind cannot write the list.
  const run = createRun(studio, { projectId: project.id, kind: "bible", agent: "test" });
  const refused = await callTool({ studio, projectId: project.id, run, log: () => {} }, "characters_save", { characters: [MIA] });
  assert.ok(refused.output.refused || refused.output.error, JSON.stringify(refused.output));
  assert.equal(getProject(studio, project.id).stage, "script");
  studio.close();
});
