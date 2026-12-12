import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { BLENDER_DIR, DRAWING_EXAMPLE } from "../packages/core/src/paths.js";
import { approveCard, cardOf, castSheet, findCast, listCast, saveCard } from "../packages/core/src/studio/cartoon.js";
import { castOfTarget, castTarget, drawCastMember, drawnFrom } from "../packages/core/src/studio/castDraw.js";
import { systemPrompt, taskPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { blenderStatus, eeveeWorks, resolveBlenderPython } from "../packages/core/src/studio/renderers/blender.js";
import { getAsset, importAsset } from "../packages/core/src/studio/store/assets.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { createRun, getRun, listRuns } from "../packages/core/src/studio/store/runs.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { REPO, tempStudio } from "./helpers/studio.js";

// Drawings are made by Blender. Their pictures are drawn by Eevee, which the sheet needs.
const CONFIG = loadConfig({ rootDir: REPO, runner: "mock" });
const HAS_BLENDER = blenderStatus(CONFIG).available;
const CAN_DRAW = HAS_BLENDER && eeveeWorks(CONFIG);
const needsBlender = { skip: !HAS_BLENDER && "needs Blender (npm run setup:blender)", timeout: 600_000 } as const;
const needsEevee = { skip: !CAN_DRAW && "needs Blender with a working Eevee (npm run setup:blender, and a graphics card or software GL)", timeout: 900_000 } as const;

const EXAMPLE = fs.readFileSync(DRAWING_EXAMPLE, "utf8");

test("a run that draws a cast member is told what to draw, after which shared part, and gets the drawing guide", () => {
  const project = { title: "Kites", mode: "story" } as unknown as Parameters<typeof taskPrompt>[0];
  const run = { targetKind: "foundation", targetId: castTarget("Pip"), task: "build", payload: {} } as unknown as Parameters<typeof taskPrompt>[1];
  const task = taskPrompt(project, run, { cast: { name: "Pip", role: "character", brief: "A small round kid in a striped scarf.", from: "BoneNeedle" } });
  assert.match(task, /Draw a character called "Pip"/);
  assert.match(task, /BoneNeedle/);
  assert.match(task, /striped scarf/);
  const change = taskPrompt(project, { ...run, task: "revise", payload: { notes: "Make the scarf red." } } as typeof run, { cast: { name: "Pip", role: "character", brief: "A kid." } });
  assert.match(change, /Make the scarf red/);
  assert.match(change, /keep every look/);
  const system = systemPrompt("foundation", { castDraw: true, story: true });
  assert.match(system, /DRAWING\.md/);
  assert.match(system, /cast_draw/);
  assert.equal(castOfTarget(castTarget("Old Tree")), "Old Tree");
  assert.equal(castOfTarget("sa_123"), undefined);
});

test("Claude's drawing becomes a cast member whose card waits for approval, with lip-sync, blinking and looks", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "Pip loses a kite and finds it again", targetDurationSec: 60, mode: "story" });
  const drawn = await drawCastMember(studio, project.id, { name: "Pip", role: "character", code: EXAMPLE, brief: "A small round kid in a scarf.", createdBy: "test" });
  assert.ok(drawn.saved, drawn.saved ? "" : drawn.problems.join("; "));
  const asset = getAsset(studio, drawn.asset.id);
  assert.equal(asset.kind, "drawing");
  const card = cardOf(asset)!;
  assert.equal(card.name, "Pip");
  assert.equal(card.approved, false);
  assert.equal(card.mouth?.layer, "Mouth");
  assert.equal(Object.keys(card.mouth!.shapes).length, 9);
  assert.deepEqual(card.blink, { layer: "Eyes", open: 1, shut: 3 });
  for (const look of ["wave", "point", "happy", "surprised", "angry", "sad"]) assert.ok(card.looks[look], `no look "${look}"`);
  assert.equal(drawnFrom(asset)!.version, 1);
  assert.equal(listCast(studio, project.id).length, 1);

  // The person chooses its voice and approves it.
  const voiced = saveCard(studio, asset.id, { ...card, voice: "am_puck" });
  assert.ok(voiced.ok);
  approveCard(studio, asset.id);

  // Drawn again: the same asset, a new version, the voice kept and the approval taken back.
  const again = await drawCastMember(studio, project.id, { name: "pip", role: "character", code: EXAMPLE.replace("#FDBA74", "#A7F3D0"), createdBy: "test" });
  assert.ok(again.saved, again.saved ? "" : again.problems.join("; "));
  assert.equal(again.asset.id, asset.id);
  assert.equal(again.version, 2);
  assert.notEqual(getAsset(studio, asset.id).sha256, asset.sha256);
  const after = findCast(studio, project.id, "Pip")!.card;
  assert.equal(after.voice, "am_puck");
  assert.equal(after.approved, false);
  assert.equal(drawnFrom(getAsset(studio, asset.id))!.brief, "A small round kid in a scarf.");
});

test("a drawing that breaks the rules is refused with the reason, and nothing is kept", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "A story about a small robot", targetDurationSec: 60, mode: "story" });
  const draw = (code: string, role: "character" | "prop" = "character") => drawCastMember(studio, project.id, { name: "Bot", role, code, createdBy: "test" });
  const imports = await draw(`import os\n\ndef build(d):\n    d.layer("Body").circle(0, 1, 0.5)\n`);
  assert.ok(!imports.saved && /import os/.test(imports.problems.join(" ")));
  const tiny = await draw(`def build(d):\n    d.layer("Body").circle(0, 0.05, 0.05)\n`);
  assert.ok(!tiny.saved && /tall/.test(tiny.problems.join(" ")));
  const crash = await draw(`def build(d):\n    d.layer("Body").shape([(0, 0)])\n`);
  assert.ok(!crash.saved && /line 2/.test(crash.problems.join(" ")));
  const reserved = await draw(`def build(d):\n    d.layer("Mouth").circle(0, 1, 0.5)\n`);
  assert.ok(!reserved.saved && /d\.face\(\)/.test(reserved.problems.join(" ")));
  assert.equal(listCast(studio, project.id).length, 0);
  // A prop needs no face, and stands on the ground.
  const kite = await draw(`def build(d):\n    red = d.paint("red", fill="#DC2626")\n    d.layer("Kite").shape([(0, 0), (0.25, 0.35), (0, 0.8), (-0.25, 0.35)], red)\n`, "prop");
  assert.ok(kite.saved, kite.saved ? "" : kite.problems.join("; "));
  assert.equal(kite.card.role, "prop");
  assert.equal(kite.card.mouth, null);
});

test("a name the person's own drawing has is theirs: Claude draws under another", needsEevee, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "Pip loses a kite and Bo helps", targetDurationSec: 60, mode: "story" });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-cast-"));
  execFileSync(resolveBlenderPython(CONFIG), [path.join(BLENDER_DIR, "make_sample_cast.py"), dir], { stdio: "pipe" });
  await importAsset(studio, project.id, path.join(dir, "pip.blend"));
  const refused = await drawCastMember(studio, project.id, { name: "Pip", role: "character", code: EXAMPLE, createdBy: "test" });
  assert.ok(!refused.saved && /person's own/.test(refused.problems.join(" ")));
});

test("the person asks for a cast member, Claude draws it in a run, and it waits on the Cast list with its sheet", needsEevee, async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio);
  const project = createProject(studio, { description: "A kite story", targetDurationSec: 60, mode: "story" });
  assert.throws(() => o.drawCast(project.id, { name: "Pip", brief: "short" }), /sentence/);
  assert.throws(() => o.drawCast(project.id, { name: "Pip", brief: "A small round kid.", from: "BoneNeedle" }), /BoneNeedle/);
  const run = o.drawCast(project.id, { name: "Pip", role: "character", brief: "A small round kid in a striped scarf." });
  assert.equal(run.targetId, castTarget("Pip"));
  assert.equal(run.payload.cast?.name, "Pip");
  await o.idle();
  assert.equal(getRun(studio, run.id).status, "done", getRun(studio, run.id).error ?? "");
  const pip = findCast(studio, project.id, "Pip")!;
  assert.ok(pip);
  assert.equal(pip.card.approved, false);
  assert.ok((await castSheet(studio, pip.assetId)).length > 9);
  assert.throws(() => o.drawCast(project.id, { name: "Pip", brief: "Another Pip, taller." }), /already has a cast member/);

  // Asking for a change draws it again in the same asset.
  const change = o.redrawCast(project.id, pip.assetId, "Make the scarf red.");
  assert.equal(change.task, "revise");
  await o.idle();
  assert.equal(drawnFrom(getAsset(studio, pip.assetId))!.version, 2);
  assert.ok(listRuns(studio, project.id).every((r) => r.status === "done"));

  // Only a run drawing that member may save it.
  const other = createRun(studio, { projectId: project.id, kind: "foundation", targetId: castTarget("Bo"), agent: "foundation-builder", cast: { name: "Bo", role: "character", brief: "A tall friend." } });
  const wrong = await callTool({ studio, projectId: project.id, run: other, log: () => {} }, "cast_draw", { name: "Pip", code: EXAMPLE });
  assert.match(String(wrong.output.refused), /draws "Bo"/);
  assert.equal(getProject(studio, project.id).mode, "story");
});
