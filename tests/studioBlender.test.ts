import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { BLENDER_EXAMPLE } from "../packages/core/src/paths.js";
import { ffmpeg, probe } from "../packages/core/src/studio/media/ffmpeg.js";
import { blenderStatus, renderSettings } from "../packages/core/src/studio/renderers/blender.js";
import { availableSceneTypes, rendererFor } from "../packages/core/src/studio/renderers/registry.js";
import { checkScene, clipCacheKey, qualitySettings, renderSceneClip, renderSceneStills, sceneContext } from "../packages/core/src/studio/scenes/render.js";
import { changeSettings } from "../packages/core/src/studio/settings.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { createProject, getProject, projectPaths, type Project } from "../packages/core/src/studio/store/projects.js";
import { addScene, currentVersion, getScene, saveSpec, versionPaths } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { ProjectSettingsSchema } from "../packages/core/src/studio/model/project.js";
import { shareOfPixels } from "./helpers/media.js";
import { BROWSER, REPO, SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

// Blender tests run where the bpy module is installed: after `npm run setup:blender`, or with BLENDER_PYTHON set.
const BLENDER = blenderStatus(loadConfig({ rootDir: REPO, runner: "mock" }));
const needsBlender = { skip: !BLENDER.available && "run npm run setup:blender, or set BLENDER_PYTHON, to run", timeout: 600_000 } as const;
const needsBlenderAndBrowser = { skip: (!BLENDER.available && "needs Blender") || (!BROWSER && "set REMOTION_BROWSER_EXECUTABLE to run"), timeout: 900_000 } as const;

const NO_PYTHON = { blender: { python: path.join(os.tmpdir(), "no-such-python") } };
/** Few samples and no denoising, so a test frame takes a second on a processor. */
const FAST = { three: { engine: "blender-cycles", blender: { cyclesSamples: 2, cyclesPreviewSamples: 1, denoise: false, maxBounces: 1 } } };

/** A project with one Blender scene whose code is `code`, with the sample narration and its cues "sat" and "phone". */
function blenderScene(studio: Studio, code: string, project?: Project) {
  project ??= createProject(studio, { description: "How a satellite stays in orbit around a planet", targetDurationSec: 60, settings: FAST });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "In orbit", type: "blender", narration: SAMPLE_SPEC.narration });
  const saved = saveSpec(studio, scene.id, { ...SAMPLE_SPEC, type: "blender", title: "In orbit" }, "test");
  assert.ok(saved.ok, saved.ok ? "" : saved.problems.join("; "));
  const file = versionPaths(studio, project, saved.version).source!;
  fs.writeFileSync(file, code);
  return { project, chapter, scene, file };
}

const body = (lines: string) => `import bpy


def build(s):
${lines
  .trim()
  .split("\n")
  .map((l) => `    ${l}`)
  .join("\n")}
`;

/** A glowing red cube fills the left of the frame from the moment "sat" is spoken. Nothing fades: the frame it happens in can be found. */
const ON_CUE = body(`
s.background("#000000")
bpy.ops.mesh.primitive_cube_add(size=2, location=(-2.2, 0, 1))
cube = bpy.context.object
s.paint(cube, "#FF0000", emission=4.0)
s.key(cube, "scale", 0, (0.0001, 0.0001, 0.0001), "hold")
s.key(cube, "scale", "sat", (1, 1, 1), "hold")
s.shot(0, (0, -9, 1), look_at=(0, 0, 1))
s.anchor("cube", cube)
`);

const red = (r: number, g: number, b: number) => r > 150 && g < 90 && b < 90;

test("without Blender installed, a Blender scene says what to run, and the type is not offered", async () => {
  const studio = await tempStudio({ render: NO_PYTHON });
  assert.ok(!availableSceneTypes(studio).includes("blender"));
  const { scene } = blenderScene(studio, ON_CUE);
  const problems = await checkScene(studio, scene.id);
  assert.equal(problems.length, 1);
  assert.match(problems[0]!, /npm run setup:blender/);
  await assert.rejects(renderSceneClip(studio, scene.id, "preview"), /npm run setup:blender/);
  studio.close();
});

test("Blender's render settings follow the engine and the quality, and the defaults fit a card with 8 GB", () => {
  const b = ProjectSettingsSchema.parse({}).three.blender;
  assert.deepEqual(renderSettings(b, "cycles", true), { engine: "cycles", samples: 128, denoise: true, device: "auto", textureLimit: "2048", tileSize: 1024, maxBounces: 6, motionBlur: false, colour: "standard" });
  assert.equal(renderSettings(b, "cycles", false).samples, 24);
  assert.equal(renderSettings(b, "eevee", true).samples, 64);
  assert.equal(renderSettings(b, "eevee", false).samples, 16);
});

test("the Blender check: allowed imports only, no files, real cues, the studio's own settings, and errors with their line", needsBlender, async () => {
  const studio = await tempStudio();
  assert.ok(availableSceneTypes(studio).includes("blender"));
  const { scene, file } = blenderScene(studio, ON_CUE);
  assert.deepEqual(await checkScene(studio, scene.id), []);
  const notes = currentVersion(studio, getScene(studio, scene.id))!.checkNotes.join("\n");
  assert.match(notes, /anchors are on screen.*cube: sat \(0\.\d\d, 0\.\d\d\), phone/s, "the check says where a named point is at each cue");
  const check = async (code: string) => {
    fs.writeFileSync(file, code);
    return (await checkScene(studio, scene.id)).join("\n");
  };

  assert.match(await check(`import os\n${ON_CUE}`), /line 1: "import os" is not allowed\. Scenes may import only: bpy, bmesh, mathutils/);
  assert.match(await check(`import subprocess\n${ON_CUE}`), /"import subprocess" is not allowed/);
  assert.match(await check(body(`data = open("/etc/passwd").read()`)), /Scenes may not read or write files/);
  assert.match(await check(body(`bpy.ops.wm.save_as_mainfile(filepath="/tmp/x.blend")`)), /bpy\.ops\.wm opens, saves and quits files/);
  assert.match(await check(body(`bpy.ops.render.render(animation=True)`)), /The studio renders the scene/);
  assert.match(await check(body(`bpy.context.scene.render.engine = "CYCLES"`)), /chosen in the studio's settings/);
  assert.match(await check(body(`bpy.context.scene.frame_end = 500`)), /The studio sets the frame range/);
  assert.match(await check(body(`f = s.cue("nope")`)), /There is no cue with the id "nope"\. The cues are: phone, sat/);
  assert.match(await check(`import bpy\n\ndef make(s):\n    pass\n`), /must define build\(s\)/);
  assert.match(await check(body(`bpy.ops.mesh.primitive_cube_add()\nx = 1 / 0`)), /line 6: ZeroDivisionError/);
  assert.match(await check(body(`s.shot(0, (0, -9, 1))`)), /nothing to show/);
  assert.match(await check(body(`bpy.ops.mesh.primitive_cube_add()\ns.key(bpy.context.object, "location", 0, (0, 0, 0))\nbpy.context.object.keyframe_insert("location", frame=99999)`)), /A keyframe is set at frame 99999, but the scene ends at frame \d+/);
  assert.deepEqual(await checkScene(studio, scene.id).then(() => check(fs.readFileSync(BLENDER_EXAMPLE, "utf8").replace(/"planet"|"satellite"|"orbit"/g, (m) => (m === '"orbit"' ? '"phone"' : '"sat"')))), "", "the example in the guide passes with this scene's cues");
  studio.close();
});

test("a Blender scene is rendered, timed to its cues, with the studio's labels and captions on top", needsBlenderAndBrowser, async () => {
  const studio = await tempStudio({ render: { browserExecutable: BROWSER! } });
  const { project, scene } = blenderScene(studio, ON_CUE);
  const saved = saveSpec(studio, scene.id, { ...SAMPLE_SPEC, type: "blender", title: "In orbit", overlays: [{ kind: "label", text: "CUBE", x: 0.7, y: 0.3 }] }, "test");
  assert.ok(saved.ok);
  assert.deepEqual(await checkScene(studio, scene.id), []);
  const ctx = await sceneContext(studio, scene.id);
  const cue = ctx.data.scenes[0]!.cues.find((c) => c.elementId === "sat")!.startFrame;
  const last = ctx.data.scenes[0]!.durationInFrames - 1;
  assert.ok(cue > 2, "the cue is not on the first frames");

  // Stills render only the frames asked for.
  const stills = await renderSceneStills(studio, scene.id, { frames: [0, last] });
  const p = projectPaths(studio, project);
  assert.ok((await shareOfPixels(ffmpeg, p.abs(stills[0]!.file), red)) < 0.005, "before the cue there is no cube");
  assert.ok((await shareOfPixels(ffmpeg, p.abs(stills[1]!.file), red)) > 0.02, "after the cue the cube is there, in the colour the scene asked for");

  const { clip, cached } = await renderSceneClip(studio, scene.id, "preview");
  assert.equal(cached, false);
  assert.equal(clip.durationFrames, last + 1, "the clip is exactly as long as the narration");
  const info = await probe(p.abs(clip.path));
  assert.equal(info.width, project.width * project.settings.quality.previewScale);
  assert.equal((await renderSceneClip(studio, scene.id, "preview")).cached, true, "nothing changed, so nothing is rendered again");

  // A Blender setting changed for this one scene makes its clip out of date, and no other's.
  const q = qualitySettings(studio, "preview", getProject(studio, project.id));
  const keyBefore = await clipCacheKey(await sceneContext(studio, scene.id), q);
  changeSettings(studio, { level: "scene", id: scene.id }, { set: { "three.blender.cyclesPreviewSamples": 2 } });
  assert.notEqual(await clipCacheKey(await sceneContext(studio, scene.id), q), keyBefore);
  studio.close();
});

test("a Blender preview stands in for the final clip only when both are drawn with the same samples at full size", async () => {
  const studio = await tempStudio();
  const { project, scene } = blenderScene(studio, body("pass"));
  const same = async () => rendererFor("blender").sameAtEveryQuality!(await sceneContext(studio, scene.id));
  assert.equal(await same(), false, "the final clip has more samples than the preview");
  changeSettings(studio, { level: "video", id: project.id }, { set: { "three.blender.cyclesPreviewSamples": 2 } });
  assert.equal(await same(), true);
  changeSettings(studio, { level: "video", id: project.id }, { set: { "three.blender.resolutionPercent": 50 } });
  assert.equal(await same(), false, "the final clip is drawn at half size");
  const why = rendererFor("blender").qualityDifference!(await sceneContext(studio, scene.id));
  assert.equal(why, "Final frames are drawn at 50% size and scaled up, so the preview cannot stand in for the final clip.");
  changeSettings(studio, { level: "video", id: project.id }, { set: { "three.blender.cyclesPreviewSamples": 24, "three.blender.cyclesSamples": 128, "three.blender.resolutionPercent": 100 } });
  const samples = rendererFor("blender").qualityDifference!(await sceneContext(studio, scene.id));
  assert.match(samples!, /^(Cycles draws previews with 24 samples and the final video with 128|EEVEE draws previews with \d+ samples and the final video with \d+), so the preview cannot stand in for the final clip\.$/);
  studio.close();
});
