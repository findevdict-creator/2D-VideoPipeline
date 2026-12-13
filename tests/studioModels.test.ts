import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadConfig } from "../packages/core/src/config.js";
import { ASSET_EXAMPLE, BLENDER_DIR } from "../packages/core/src/paths.js";
import { builtFrom, leaveOutScriptModel, modelPlan, planScriptModels, putBackScriptModel, saveModel, shareModel, usableInScenes } from "../packages/core/src/studio/models3d.js";
import { parseOwnScript, previewOwnScript, setOwnScript } from "../packages/core/src/studio/ownScript.js";
import { scriptSections } from "../packages/core/src/studio/script.js";
import { paragraphModels, scriptModels } from "../packages/core/src/studio/scriptModels.js";
import { writeCameraGlb } from "./helpers/glb.js";
import { blenderStatus, resolveBlenderPython } from "../packages/core/src/studio/renderers/blender.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { findAsset, getAsset, importAsset, listAssets } from "../packages/core/src/studio/store/assets.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { channelLibrary } from "../packages/core/src/studio/store/channels.js";
import { createGroup, groupLibrary, moveVideo } from "../packages/core/src/studio/store/groups.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { createRun, listRuns } from "../packages/core/src/studio/store/runs.js";
import { addScene, getScene, listScenes, saveSpec, setSceneStatus } from "../packages/core/src/studio/store/scenes.js";
import { approveShared, findShared, listShared, listSharedRequests, planShared, readShared, sharedVersions } from "../packages/core/src/studio/store/shared.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { REPO, SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

// Building a model runs Blender: after `npm run setup:blender`, or with BLENDER_PYTHON set.
const BLENDER = blenderStatus(loadConfig({ rootDir: REPO, runner: "mock" }));
const needsBlender = { skip: !BLENDER.available && "run npm run setup:blender, or set BLENDER_PYTHON, to run", timeout: 600_000 } as const;
const NO_PYTHON = { blender: { python: path.join(os.tmpdir(), "no-such-python") } };

const LID_BOX = `import bpy


def build(a):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    box = a.part(bpy.context.object, "Box")
    a.paint(box, "primary")
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.05))
    lid = a.part(bpy.context.object, "Lid")
    lid.scale = (1.1, 1.1, 0.1)
    a.paint(lid, "accent")
    a.animation("Open", 1.2).move(lid, 0, 1.2, rotation=(-100, 0, 0))
`;

/** Ask the Python safety check about an asset's code, without Blender. */
function checkAsset(code: string): string[] {
  const script = `import json, sys\nsys.path.insert(0, ${JSON.stringify(BLENDER_DIR)})\nfrom scene_check import check_source\nprint(json.dumps(check_source(sys.stdin.read(), None, subject="asset")))`;
  const python = BLENDER.available ? resolveBlenderPython(loadConfig({ rootDir: REPO, runner: "mock" })) : process.platform === "win32" ? "python" : "python3";
  const run = spawnSync(python, ["-c", script], { input: code, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout) as string[];
}

test("an asset's code is checked like a scene's, in an asset's words", () => {
  assert.deepEqual(checkAsset(LID_BOX), []);
  assert.deepEqual(checkAsset(fs.readFileSync(ASSET_EXAMPLE, "utf8")), [], "the guide's example passes");
  const bad = checkAsset(`import os\nimport bpy\n\ndef build(a):\n    open("x")\n    bpy.ops.wm.save_mainfile()\n`);
  assert.equal(bad.length, 3);
  assert.match(bad[0]!, /"import os" is not allowed\. An asset may import only/);
  assert.match(bad[1]!, /An asset may not read or write files\. The studio saves the asset itself/);
  assert.match(checkAsset("import bpy\n\ndef make(a):\n    pass\n")[0]!, /must define build\(a\)/);
});

test("without Blender, no model is planned or built, and the person is told why", async () => {
  const studio = await tempStudio({ render: NO_PYTHON });
  const runner = new MockStudioRunner();
  runner.model3d = true;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = createProject(studio, { description: "How a toolbox is packed", targetDurationSec: 60 });
  const run = createRun(studio, { projectId: project.id, kind: "bible", agent: "test" });
  const refused = await callTool({ studio, projectId: project.id, run, log: () => {} }, "shared_plan", { items: [{ name: "ToolBox", kind: "model", brief: "A toolbox with a lid that opens." }] });
  assert.equal(refused.ok, false);
  assert.match(String(refused.output.refused), /ToolBox: 3D models are named in the script/);
  assert.throws(() => o.buildModel(project.id, "ToolBox", "A toolbox with a lid that opens."), /built with Blender, which is not set up/);
  const result = await saveModel(studio, project.id, { name: "ToolBox", code: LID_BOX, createdBy: "test" });
  assert.equal(result.saved, false);
  studio.close();
});

test("a model is built in Blender from its Python and kept as one asset through every version", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "How a toolbox is packed", targetDurationSec: 60 });
  planShared(studio, project.id, [{ name: "ToolBox", kind: "model", brief: "A toolbox. Parts: Box, Lid. Animations: Open." }]);
  const run = createRun(studio, { projectId: project.id, kind: "foundation", agent: "test" });

  // Code that fails in Blender is reported by line, and nothing is kept.
  const broken = await callTool({ studio, projectId: project.id, run, log: () => {} }, "model_save", { name: "ToolBox", code: "import bpy\n\n\ndef build(a):\n    a.part(None, 'Box')\n" });
  assert.equal(broken.output.saved, false);
  assert.match((broken.output.problems as string[])[0]!, /^line 5: AttributeError/);
  assert.equal(findShared(studio, project.id, "ToolBox")!.currentVersion, 0);
  assert.equal(listAssets(studio, project.id, "model").length, 0);

  const first = await callTool({ studio, projectId: project.id, run, log: () => {} }, "model_save", { name: "ToolBox", code: LID_BOX });
  assert.ok(first.ok, JSON.stringify(first.output));
  assert.equal(first.output.saved, true);
  assert.deepEqual(first.output.parts, ["Box", "Lid"]);
  assert.deepEqual(first.output.animations, [{ name: "Open", durationSec: 1.2 }]);
  const part = findShared(studio, project.id, "ToolBox")!;
  assert.equal(part.status, "needs_review");
  assert.equal(readShared(studio, project.id, "ToolBox"), LID_BOX, "the Python is kept as the newest version");
  const asset = getAsset(studio, part.assetId!);
  assert.equal(asset.kind, "model");
  assert.equal(asset.label, "ToolBox");
  assert.ok(asset.path.endsWith(".blend"));
  const p = projectPaths(studio, project);
  assert.ok(fs.existsSync(p.abs(asset.path)));
  assert.ok(fs.existsSync(p.abs(String(asset.meta.glb))));
  const model = asset.meta.model as { parts: { name: string }[]; animations: { name: string }[] };
  assert.deepEqual(model.parts.map((x) => x.name).sort(), ["Box", "Lid", "ToolBox"]);
  assert.deepEqual(model.animations.map((x) => x.name), ["Open"], "an animation is one glTF animation, named as built");
  assert.equal(builtFrom(asset)!.code, LID_BOX);
  assert.ok(!fs.readdirSync(p.sharedComponents).some((f) => f.endsWith(".py")), "a model's Python stays out of the components scenes import");

  // Until it is approved, scenes do not see it.
  assert.equal(usableInScenes(studio, project.id, asset), false);
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "The box", type: "blender", narration: SAMPLE_SPEC.narration });
  const sceneRun = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "test" });
  const hidden = await callTool({ studio, projectId: project.id, run: sceneRun, log: () => {} }, "asset_list", { kind: "model" });
  assert.equal((hidden.output.assets as unknown[]).length, 0);
  approveShared(studio, project.id, "ToolBox");
  const shown = await callTool({ studio, projectId: project.id, run: sceneRun, log: () => {} }, "asset_list", { kind: "model" });
  assert.deepEqual((shown.output.assets as { id: string; builtInBlender: unknown }[]).map((a) => [a.id, a.builtInBlender]), [[asset.id, { name: "ToolBox", version: 1, approved: true }]]);

  // A scene loads it and plays its animation; a new version keeps the asset id and sends that scene back to be rendered.
  const saved = saveSpec(studio, scene.id, { ...SAMPLE_SPEC, type: "blender", title: "The box", assets: [asset.id] }, "test");
  assert.ok(saved.ok, saved.ok ? "" : saved.problems.join("; "));
  setSceneStatus(studio, scene.id, "approved");
  const second = await saveModel(studio, project.id, { name: "ToolBox", code: LID_BOX.replace('"accent"', '"secondary"'), notes: "A purple lid", createdBy: "test" });
  assert.ok(second.saved);
  assert.equal(second.asset.id, asset.id);
  assert.equal(second.version.version, 2);
  assert.deepEqual(second.staleScenes, [scene.id]);
  assert.equal(getScene(studio, scene.id).status, "stale");
  assert.ok(!fs.existsSync(p.abs(asset.path)), "the old file is gone");
  assert.equal(sharedVersions(studio, part.id).length, 2);
  studio.close();
});

test("a Blender scene plays a built model's animation only when it asks for it", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "How a toolbox is packed", targetDurationSec: 60 });
  const built = await saveModel(studio, project.id, { name: "ToolBox", code: LID_BOX, brief: "A toolbox", createdBy: "test" });
  assert.ok(built.saved);
  const file = projectPaths(studio, project).abs(built.asset.path);
  const probe = (play: string) => `import json, math, sys
sys.path.insert(0, ${JSON.stringify(BLENDER_DIR)})
import bpy
from pipeline_blender import Studio
bpy.ops.wm.read_factory_settings(use_empty=True)
data = {"title": "t", "narration": "", "fps": 24, "width": 64, "height": 36, "durationSec": 3, "durationInFrames": 72, "style": {"palette": {"background": "#000000", "surface": "#111111", "primary": "#38BDF8", "secondary": "#A78BFA", "accent": "#FBBF24", "text": "#FFFFFF"}}, "cues": [{"id": "open", "startFrame": 10, "endFrame": 20}]}
s = Studio(data, {"box": {"file": ${JSON.stringify(file)}, "label": "ToolBox"}})
root = s.model("box")
${play}
lid = s.part(root, "Lid")
out = []
for f in (0, 10, 25, 40, 71):
    s.scene.frame_set(f)
    out.append(round(math.degrees(lid.rotation_euler.x)))
print("ANGLES " + json.dumps({"angles": out, "animations": s.animations_of(root)}))
`;
  const run = (play: string) => {
    const r = spawnSync(BLENDER.python, ["-c", probe(play)], { encoding: "utf8", timeout: 300_000 });
    const line = r.stdout.split("\n").find((l) => l.startsWith("ANGLES "));
    assert.ok(line, r.stderr.slice(-2000));
    return JSON.parse(line!.slice(7)) as { angles: number[]; animations: string[] };
  };
  const still = run("");
  assert.deepEqual(still.angles, [0, 0, 0, 0, 0], "a loaded model stands still");
  assert.deepEqual(still.animations, ["Open"]);
  const played = run('s.play(root, "Open", "open")');
  assert.equal(played.angles[0], 0);
  assert.equal(played.angles[1], 0, "nothing moves before the cue");
  assert.ok(played.angles[2]! < -10 && played.angles[2]! > -100, `half open at frame 25: ${played.angles[2]}`);
  assert.equal(played.angles[3], -100, "open 1.2 s after the cue, at 24 frames a second");
  assert.equal(played.angles[4], -100, "and it stays open");
  studio.close();
});

test("the script names a model, the 3D models stage builds it, the scenes load it, and an approved model is shared with the project and the channel", needsBlender, async () => {
  const studio = await tempStudio({ settings: { script: { fullFirst: true } } });
  const runner = new MockStudioRunner();
  runner.model3d = true;
  const o = new NoRenderOrchestrator(studio, runner);
  const group = createGroup(studio, { name: "Workshop" });
  const project = createProject(studio, { description: "How a toolbox is packed", targetDurationSec: 360 });
  await moveVideo(studio, project.id, group.id);
  const sibling = createProject(studio, { description: "How a drill works", targetDurationSec: 60 });
  await moveVideo(studio, sibling.id, group.id);

  o.startStage(project.id);
  await o.idle();
  // Outline, then the script, which suggests the 3D models.
  assert.equal(o.approveStage(project.id).stage, "script");
  await o.idle();
  assert.deepEqual(modelPlan(studio, project.id).models.map((m) => [m.name, m.parts, m.animations]), [["ToolBox", ["Box", "Lid"], ["Open"]]]);
  assert.equal(o.approveStage(project.id).stage, "bible");
  await o.idle();
  // The bible plans no model: the script names them.
  assert.deepEqual(listShared(studio, project.id).map((s) => [s.name, s.kind]), [["TopicBadge", "component"]]);
  // The 3D models come before the shared parts: the list is shown, and nothing is built until the person approves it.
  assert.equal(o.approveStage(project.id).stage, "models");
  await o.idle();
  assert.equal(findShared(studio, project.id, "ToolBox")!.currentVersion, 0);
  assert.match(findShared(studio, project.id, "ToolBox")!.brief, /A red toolbox about 0\.5 m wide\. Parts scenes move, each named exactly: Box, Lid\./);
  assert.deepEqual(o.stageStatus(project.id).waitingOn, [], "the list is ready to approve: the builds start when it is");
  // Approving the list builds the models beside the shared parts; the shared parts run leaves the models to their own runs.
  assert.equal(o.approveStage(project.id).stage, "foundation");
  const runs = listRuns(studio, project.id, { active: true });
  assert.equal(runs.length, 2, "one run for the components, one for the model");
  await o.idle();
  const box = findShared(studio, project.id, "ToolBox")!;
  assert.equal(box.currentVersion, 1);
  assert.equal(sharedVersions(studio, box.id).length, 1, "the model is built once, by its own run");
  assert.equal(findShared(studio, project.id, "TopicBadge")!.currentVersion, 1);
  await assert.rejects(shareModel(studio, project.id, "ToolBox", "project"), /Approve ToolBox first/);
  // The shared parts and the models are approved together, and the scene lists come next: the models are settled.
  assert.equal(o.approveStage(project.id).stage, "chapters");
  assert.equal(findShared(studio, project.id, "ToolBox")!.status, "approved");
  await o.idle();
  // The scene that says the paragraph the model is named under carries it, as a 3D scene.
  const withModel = listScenes(studio, project.id).filter((s) => s.plan.models?.length);
  assert.equal(withModel.length, 1);
  assert.deepEqual(withModel[0]!.plan.models, ["ToolBox"]);
  assert.ok(["r3f", "blender"].includes(withModel[0]!.type), withModel[0]!.type);

  // Shared with the project: every video in it gets a copy that carries the Python.
  const toProject = await shareModel(studio, project.id, "ToolBox", "project");
  assert.equal(toProject.videos, 1);
  const inLibrary = listAssets(studio, groupLibrary(studio, group.id).id, "model");
  assert.equal(inLibrary.length, 1);
  const copy = listAssets(studio, sibling.id, "model")[0]!;
  assert.equal(builtFrom(copy)!.name, "ToolBox");
  assert.deepEqual((copy.meta.model as { animations: { name: string }[] }).animations.map((a) => a.name), ["Open"], "the copy's .glb keeps the animation");
  assert.equal(usableInScenes(studio, sibling.id, copy), true, "a copy from the project is approved already");
  assert.equal(listAssets(studio, project.id, "model").length, 1, "the video it was built in holds it once");

  const toChannel = await shareModel(studio, project.id, "ToolBox", "channel");
  assert.equal(toChannel.videos, 0, "both videos have it already");
  assert.equal(listAssets(studio, channelLibrary(studio, group.channelId).id, "model").length, 1);

  // A scene asks for a model; the person has it built.
  const chapter = addChapter(studio, sibling.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "The drill", type: "blender", narration: SAMPLE_SPEC.narration });
  const sceneRun = createRun(studio, { projectId: sibling.id, kind: "scene", targetId: scene.id, agent: "test" });
  const asked = await callTool({ studio, projectId: sibling.id, run: sceneRun, log: () => {} }, "shared_request", { name: "PowerDrill", kind: "model", why: "A cordless drill. Parts: Body, Chuck. Animations: Spin." });
  assert.ok(asked.ok, JSON.stringify(asked.output));
  const [request] = listSharedRequests(studio, sibling.id, "open");
  assert.equal(request!.kind, "model");
  const build = o.buildRequestedModel(request!.id);
  assert.equal(build.task, "build");
  assert.equal(listSharedRequests(studio, sibling.id, "open").length, 0);
  assert.throws(() => o.buildModel(sibling.id, "PowerDrill", "Another drill, please"), /working on the shared parts/);
  await o.idle();
  const drill = findShared(studio, sibling.id, "PowerDrill")!;
  assert.equal(drill.kind, "model");
  assert.equal(drill.status, "needs_review");
  assert.ok(findAsset(studio, sibling.id, drill.assetId!));
  assert.throws(() => o.buildModel(sibling.id, "PowerDrill", "A drill with a light"), /already built\. Ask for a change/);
  studio.close();
});

const HARD_DISK_JSON = JSON.stringify({
  title: "Inside a hard drive",
  models: { "hard disk": { describe: "A 3.5-inch hard drive with its lid off", parts: ["Case", "Platter", "Arm"], animations: ["Spin"] }, Camera: { describe: "A small camera" } },
  chapters: [
    {
      title: "The disc",
      scenes: [
        { narration: "Under the lid is a disc spinning seven thousand times a minute, faster than a car engine at full speed.", models: ["HardDisk"] },
        { narration: "A thin arm swings across it and reads the disc without ever touching it at all.", models: ["HardDisk", "Camera"] },
        { narration: "And all of it fits in the palm of your hand, sealed against every speck of dust.", models: ["Laptop"] },
      ],
    },
  ],
});

test("a script names its 3D models the same way in JSON and in text, and they are never spoken", () => {
  const preview = previewOwnScript(HARD_DISK_JSON);
  assert.deepEqual(preview.models, ["HardDisk", "Camera", "Laptop"]);
  assert.deepEqual(preview.modelProblems, [
    "The 3D model Camera lists no parts, so scenes cannot move any piece of it. Add \"| parts: ...\" to the line that describes it, or leave it if it only ever stands still.",
    "The 3D model Laptop is named but never described. Describe it once, where it is first used: [3D: Laptop | what it is and looks like | parts: ... | animations: ...].",
  ]);
  const parsed = parseOwnScript(HARD_DISK_JSON);
  assert.deepEqual(parsed.paragraphs.map((p) => p.models), [["HardDisk"], ["HardDisk", "Camera"], ["Laptop"]]);
  assert.ok(parsed.paragraphs.every((p) => !p.text.includes("3D")), "the tag lines are not narration");

  // Typed by hand, or written by Claude, the line under a paragraph says the same.
  const text = "Under the lid is a disc spinning seven thousand times a minute.\n[3D: hard disk | A 3.5-inch hard drive | parts: Case, Platter | animations: Spin]\n\nA thin arm swings across it.\n[3D: HardDisk]";
  const own = parseOwnScript(text);
  assert.deepEqual(own.paragraphs.map((p) => [p.text, p.models]), [
    ["Under the lid is a disc spinning seven thousand times a minute.", ["HardDisk"]],
    ["A thin arm swings across it.", ["HardDisk"]],
  ]);
  const { models, problems } = scriptModels(text);
  assert.deepEqual(models, [{ name: "HardDisk", describe: "A 3.5-inch hard drive", parts: ["Case", "Platter"], animations: ["Spin"] }]);
  assert.deepEqual(problems, []);
  const [section] = scriptSections(`# Video\n\n## The disc\n\n${text}`);
  assert.equal(section!.text, "Under the lid is a disc spinning seven thousand times a minute.\n\nA thin arm swings across it.");
  assert.deepEqual(paragraphModels(section!.withModels!).map((p) => p.models), [["HardDisk"], ["HardDisk"]]);
});

test("the build list leaves out a model the video already has, and the bible is told models come from the script", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "Inside a hard drive", targetDurationSec: 60 });
  setOwnScript(studio, project.id, "Under the lid is a disc spinning seven thousand times a minute.\n[3D: Camera | A small camera | parts: Body]\n\nA thin arm swings across it and reads the disc without ever touching it.\n[3D: HardDisk | A hard drive | parts: Case]");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "models-"));
  const camera = await importAsset(studio, project.id, writeCameraGlb(path.join(dir, "camera.glb")));
  const plan = modelPlan(studio, project.id);
  assert.deepEqual(plan.reused, [{ name: "Camera", assetId: camera.id, label: camera.label }]);
  assert.deepEqual(plan.build, ["HardDisk"]);
  if (BLENDER.available) {
    planScriptModels(studio, project.id);
    assert.deepEqual(listShared(studio, project.id).map((s) => [s.name, s.kind]), [["HardDisk", "model"]], "only the model it lacks goes on the list");
  }
  const run = createRun(studio, { projectId: project.id, kind: "bible", agent: "test" });
  const refused = await callTool({ studio, projectId: project.id, run, log: () => {} }, "shared_plan", { items: [{ name: "HardDisk", kind: "model", brief: "A hard drive with its lid off." }] });
  assert.match(String(refused.output.refused), /HardDisk: 3D models are named in the script/);
  // Nor is a 2D version planned of a model the script names: it would be drawn twice.
  const twice = await callTool({ studio, projectId: project.id, run, log: () => {} }, "shared_plan", { items: [{ name: "HardDisk", kind: "component", brief: "A hard drive, drawn flat." }] });
  assert.match(String(twice.output.refused), /HardDisk: the script names this as a 3D model or a cast member, made once that way/);
  studio.close();
});

test("an imported script goes from the style guide to the 3D models it names, and then to the shared parts", needsBlender, async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: "Inside a hard drive", targetDurationSec: 60 });
  setOwnScript(studio, project.id, HARD_DISK_JSON);
  o.startStage(project.id);
  await o.idle();
  // The outline of a script with nothing to look at is approved by itself, and the style guide is written.
  assert.equal(getProject(studio, project.id).stage, "bible");
  assert.equal(o.approveStage(project.id).stage, "models", "an imported script has no script stage: its models come after the style guide");
  assert.deepEqual(listShared(studio, project.id).filter((s) => s.kind === "model").map((s) => s.name).sort(), ["Camera", "HardDisk", "Laptop"]);
  assert.equal(listRuns(studio, project.id, { active: true }).length, 0, "nothing is built until the person approves the list");
  // One left out is taken off the list, and the script stays as it is; put back, it is listed again.
  leaveOutScriptModel(studio, project.id, "Laptop");
  assert.deepEqual(listShared(studio, project.id).filter((s) => s.kind === "model").map((s) => s.name).sort(), ["Camera", "HardDisk"]);
  assert.deepEqual(modelPlan(studio, project.id).leftOut.map((m) => m.name), ["Laptop"]);
  putBackScriptModel(studio, project.id, "Laptop");
  assert.deepEqual(listShared(studio, project.id).filter((s) => s.kind === "model").map((s) => s.name).sort(), ["Camera", "HardDisk", "Laptop"]);
  leaveOutScriptModel(studio, project.id, "Laptop");
  assert.equal(o.approveStage(project.id).stage, "foundation");
  await o.idle();
  assert.deepEqual(listShared(studio, project.id).filter((s) => s.kind === "model").map((s) => [s.name, s.currentVersion]).sort(), [["Camera", 1], ["HardDisk", 1]]);
  assert.throws(() => putBackScriptModel(studio, project.id, "Laptop"), /settled once the shared parts are built/);
  studio.close();
});
