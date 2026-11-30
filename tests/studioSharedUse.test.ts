import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { checkScene, mentionsShared } from "../packages/core/src/studio/scenes/render.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { currentVersion, getScene, listScenes, saveSpec, setSpecUses, versionPaths } from "../packages/core/src/studio/store/scenes.js";
import { readShared, saveShared } from "../packages/core/src/studio/store/shared.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

test("a shared asset's name is found in a plan however it is spelled out", () => {
  assert.ok(mentionsShared("The topic badge slides in from the left", "TopicBadge"));
  assert.ok(mentionsShared("Two topic-badges side by side", "TopicBadge"));
  assert.ok(mentionsShared("TopicBadge at the top", "TopicBadge"));
  assert.ok(mentionsShared("Mia points at the chart", "Mia"));
  assert.ok(!mentionsShared("A badge about the topic", "TopicBadge"));
  assert.ok(!mentionsShared("A premium headset", "Mia"));
});

test("a scene's list of shared assets comes from its code, and a planned asset the code leaves out is noted", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: "How noise-cancelling headphones erase sound with more sound.", targetDurationSec: 120 });
  o.startStage(project.id);
  await o.idle();
  for (const stage of ["bible", "foundation", "chapters", "scenes"]) {
    assert.equal(o.approveStage(project.id).stage, stage);
    await o.idle();
  }
  const [first, second] = listScenes(studio, project.id).filter((s) => s.type === "remotion-2d");
  const version = (id: string) => currentVersion(studio, getScene(studio, id))!;
  const names = (id: string) => version(id).spec.uses.map((u) => u.name);
  assert.ok(names(first!.id).includes("TopicBadge"));
  assert.deepEqual(version(first!.id).checkNotes, []);

  // A scene that imports the badge but does not say so is still found when the badge changes.
  setSpecUses(studio, version(second!.id).id, []);
  assert.deepEqual(names(second!.id), []);
  assert.deepEqual(await checkScene(studio, second!.id), []);
  assert.ok(names(second!.id).includes("TopicBadge"));

  // A scene that says it uses the badge, and is planned around it, but draws its own.
  const v = version(first!.id);
  const saved = saveSpec(studio, first!.id, { ...v.spec, visual: { ...v.spec.visual, description: "The topic badge slides in and a line grows under it" } }, "test");
  assert.ok(saved.ok);
  const file = versionPaths(studio, getProject(studio, project.id), version(first!.id)).source!;
  fs.writeFileSync(file, 'import { AbsoluteFill } from "remotion";\nexport default function Scene() {\n  return <AbsoluteFill />;\n}\n');
  assert.deepEqual(await checkScene(studio, first!.id), [], "it still passes: this is a note for the review, not an error");
  assert.ok(!names(first!.id).includes("TopicBadge"));
  assert.match(version(first!.id).checkNotes.join("\n"), /shared component "TopicBadge".*does not import it from "@shared\/TopicBadge"/);

  // So a change to the badge marks the scene that draws it, and not the one that does not.
  const changed = saveShared(studio, project.id, { name: "TopicBadge", code: readShared(studio, project.id, "TopicBadge")! + "\n// thicker border\n", createdBy: "test" });
  assert.ok(changed.staleScenes.includes(second!.id));
  assert.ok(!changed.staleScenes.includes(first!.id));
  studio.close();
});
