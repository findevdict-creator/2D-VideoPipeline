import { test } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../packages/core/src/config.js";
import { approveCard, listCast } from "../packages/core/src/studio/cartoon.js";
import { castBrief, isCastLine, scriptCast } from "../packages/core/src/studio/castLines.js";
import { castOfTarget } from "../packages/core/src/studio/castDraw.js";
import { describeOwnScript, parseOwnScript, setOwnScript } from "../packages/core/src/studio/ownScript.js";
import { blenderStatus } from "../packages/core/src/studio/renderers/blender.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { castOpen, castPlan, castToDraw, castWaiting, leaveOutScriptCast, putBackScriptCast } from "../packages/core/src/studio/scriptCast.js";
import { withoutModelLines } from "../packages/core/src/studio/scriptModels.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { listRuns } from "../packages/core/src/studio/store/runs.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { REPO, tempStudio } from "./helpers/studio.js";

const HAS_BLENDER = blenderStatus(loadConfig({ rootDir: REPO, runner: "mock" })).available;
const needsBlender = { skip: !HAS_BLENDER && "needs Blender (npm run setup:blender)", timeout: 900_000 } as const;

const SCRIPT = `# Inside the bone

## The marrow

Deep inside your bones, a soft red factory never stops working.
[Visual: A cartoon cut-away of a thigh bone.]
[Cast: Pip | character | A small round red blood cell with big eyes, cheerful and a bit clumsy]
[Cast: Marrow | set | A warm pink cave with soft walls]

Every second, it sends out millions of new cells.
[Cast: Pip]
[Cast: Needle | prop | after: BoneNeedle]

## The checkup

A doctor can take a tiny sample to see how the factory is doing.
[Cast: Doc]
`;

test("a script names its Grease Pencil cast with [Cast: ...] lines, which are never spoken", () => {
  assert.equal(isCastLine("[Cast: Pip]"), true);
  assert.equal(isCastLine("- [cast: Pip | set | a meadow]"), true);
  assert.equal(isCastLine("[Visual: Pip waves]"), false);

  const { members, problems } = scriptCast(SCRIPT);
  assert.deepEqual(members.map((m) => [m.name, m.role]), [["Pip", "character"], ["Marrow", "set"], ["Needle", "prop"], ["Doc", "character"]]);
  // Named again by name alone, Pip keeps its description.
  assert.match(members[0]!.describe, /red blood cell/);
  assert.equal(members[2]!.after, "BoneNeedle");
  // Doc is named but never described, which is advice: nothing waits on it.
  assert.equal(problems.length, 1);
  assert.match(problems[0]!, /Doc is named but never described/);
  assert.equal(castBrief(members[1]!), "A warm pink cave with soft walls.");
  assert.match(castBrief({ name: "Needle", role: "prop", describe: "", after: "BoneNeedle" }), /shared part BoneNeedle/);

  // The lines are not narration, and are taken out with the 3D lines.
  const parsed = parseOwnScript(SCRIPT);
  assert.doesNotMatch(parsed.paragraphs.map((p) => p.text).join(" "), /Cast|Pip/);
  assert.deepEqual(parsed.paragraphs[0]!.cast, ["Pip", "Marrow"]);
  assert.deepEqual(parsed.paragraphs[1]!.cast, ["Pip", "Needle"]);
  assert.doesNotMatch(withoutModelLines(SCRIPT), /\[Cast/);
  assert.match(withoutModelLines(SCRIPT), /soft red factory/);
});

test("the cast a script names is set against the video's cast, and can be left out and put back", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: describeOwnScript(SCRIPT) });
  setOwnScript(studio, project.id, SCRIPT);
  const plan = castPlan(studio, project.id);
  assert.deepEqual(plan.members.map((m) => [m.name, m.state]), [["Pip", "to draw"], ["Marrow", "to draw"], ["Needle", "to draw"], ["Doc", "to draw"]]);
  assert.equal(castOpen(studio, project.id), true);
  assert.equal(castWaiting(studio, project.id).length, 4);

  leaveOutScriptCast(studio, project.id, "Doc");
  assert.deepEqual(castPlan(studio, project.id).leftOut.map((m) => m.name), ["Doc"]);
  assert.deepEqual(castPlan(studio, project.id).members.map((m) => m.name), ["Pip", "Marrow", "Needle"]);
  assert.throws(() => leaveOutScriptCast(studio, project.id, "Nobody"), /names no cast member called Nobody/);
  putBackScriptCast(studio, project.id, "doc");
  assert.deepEqual(castPlan(studio, project.id).leftOut, []);

  if (HAS_BLENDER) {
    // Doc has nothing to be drawn from, and Needle's shared part does not exist yet: only Pip and Marrow can be drawn.
    assert.deepEqual(castToDraw(studio, project.id).map((m) => m.name), ["Pip", "Marrow"]);
  } else {
    assert.deepEqual(castToDraw(studio, project.id), []);
  }
});

test("once the script and the look are approved, Claude draws the cast the script names, and each waits for approval", needsBlender, async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: describeOwnScript(SCRIPT) });
  setOwnScript(studio, project.id, SCRIPT);
  leaveOutScriptCast(studio, project.id, "Marrow");

  o.startStage(project.id);
  await o.idle();
  if (getProject(studio, project.id).stage === "outline") {
    o.approveStage(project.id);
    await o.idle();
  }
  // The person's script is approved with the outline. The look is not settled yet, so nothing is drawn.
  assert.equal(getProject(studio, project.id).stage, "bible");
  assert.equal(listRuns(studio, project.id).filter((r) => castOfTarget(r.targetId)).length, 0);

  o.approveStage(project.id);
  await o.idle();
  const drawRuns = listRuns(studio, project.id).filter((r) => castOfTarget(r.targetId));
  // Marrow was left out, Doc has no description and Needle's shared part does not exist: Pip alone is drawn.
  assert.deepEqual(drawRuns.map((r) => castOfTarget(r.targetId)), ["Pip"]);
  assert.equal(drawRuns[0]!.status, "done");
  const pip = listCast(studio, project.id).find((m) => m.card.name === "Pip")!;
  assert.equal(pip.card.approved, false);
  assert.equal(castPlan(studio, project.id).members.find((m) => m.name === "Pip")!.state, "waiting");
  assert.ok(castWaiting(studio, project.id).some((w) => /Pip is drawn and waits for your approval/.test(w)));

  // Approving it again draws nothing more: Pip is in the cast.
  assert.equal(o.drawScriptCast(project.id).length, 0);
  approveCard(studio, pip.assetId);
  assert.equal(castPlan(studio, project.id).members.find((m) => m.name === "Pip")!.state, "have");
  // Needle and Doc still keep the cartoon scenes waiting until they are drawn or left out.
  assert.equal(castOpen(studio, project.id), true);
  leaveOutScriptCast(studio, project.id, "Needle");
  leaveOutScriptCast(studio, project.id, "Doc");
  assert.equal(castOpen(studio, project.id), false);
});
