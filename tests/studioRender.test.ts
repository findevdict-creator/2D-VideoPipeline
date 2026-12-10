import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assemble, gatherClips, listRenders, planRender, summarizeScenes, type SceneProgress } from "../packages/core/src/studio/assemble.js";
import { FileServer } from "../packages/core/src/studio/media/fileServer.js";
import { probe } from "../packages/core/src/studio/media/ffmpeg.js";
import { layVoiceTrack, readWav, resample, writeWav } from "../packages/core/src/studio/media/wav.js";
import { fitFootage } from "../packages/core/src/studio/renderers/sceneData.js";
import { availableSceneTypes, knownSceneTypes, rendererFor, unavailableSceneTypes } from "../packages/core/src/studio/renderers/registry.js";
import { checkScene, clipCacheKey, qualitySettings, renderSceneClip, renderSceneStills, sceneContext } from "../packages/core/src/studio/scenes/render.js";
import { changeSettings } from "../packages/core/src/studio/settings.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { getClip, saveClip } from "../packages/core/src/studio/store/clips.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { addScene, approveScene, currentVersion, findScene, getScene, reviseScene, saveSpec, versionPaths } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { BROWSER, needsBrowser, SAMPLE_SPEC, sceneCode, tempStudio } from "./helpers/studio.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "studio-media-"));

/** A project with `count` short code scenes, each with its spec saved and its code written. */
function codeProject(studio: Studio, count: number) {
  const project = createProject(studio, { description: "How GPS finds you", targetDurationSec: 60 });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scenes = Array.from({ length: count }, (_, i) => {
    const scene = addScene(studio, chapter.id, { title: `Scene ${i + 1}`, type: "remotion-2d", narration: SAMPLE_SPEC.narration });
    const saved = saveSpec(studio, scene.id, { ...SAMPLE_SPEC, title: `Scene ${i + 1}` }, "test");
    assert.ok(saved.ok);
    fs.writeFileSync(versionPaths(studio, project, saved.version).source!, sceneCode(`Scene ${i + 1}`));
    return getScene(studio, scene.id);
  });
  return { project, chapter, scenes };
}

test("WAV files are read back as written, at any sample rate", () => {
  const dir = tmp();
  const samples = Int16Array.from({ length: 2400 }, (_, i) => Math.round(Math.sin(i / 10) * 12000));
  writeWav(path.join(dir, "a.wav"), { sampleRate: 24000, samples });
  const back = readWav(path.join(dir, "a.wav"));
  assert.equal(back.sampleRate, 24000);
  assert.deepEqual([...back.samples.slice(0, 50)], [...samples.slice(0, 50)]);
  assert.equal(resample(back, 48000).samples.length, 4800);
});

test("narration is laid on the frame grid, so scenes rounded to frames never drift", () => {
  const dir = tmp();
  // Three clips of 1.01s at 30 fps: each scene is 30 frames, each clip 10ms longer than its scene.
  const clip = { sampleRate: 24000, samples: new Int16Array(24240).fill(1000) };
  const items = [0, 1, 2].map((i) => {
    const file = path.join(dir, `${i}.wav`);
    writeWav(file, clip);
    return { file, startFrame: i * 30, frames: 30 };
  });
  const out = layVoiceTrack(items, 30, path.join(dir, "out.wav"));
  assert.equal(out.samples, 72000, "exactly 3 seconds");
  const laid = readWav(path.join(dir, "out.wav"));
  assert.equal(laid.samples.length, 72000);
  assert.ok(laid.samples.every((v) => v === 1000));
  // A short clip leaves silence before the next scene starts.
  writeWav(items[0]!.file, { sampleRate: 24000, samples: new Int16Array(12000).fill(1000) });
  layVoiceTrack(items, 30, path.join(dir, "out2.wav"));
  const padded = readWav(path.join(dir, "out2.wav"));
  assert.equal(padded.samples.length, 72000);
  assert.equal(padded.samples[11999], 1000);
  assert.equal(padded.samples[12000], 0);
  assert.equal(padded.samples[24000], 1000, "scene 2 starts on its frame");
});

test("a clip shorter than its scene is fitted by the rule the spec names", () => {
  const base = { inSec: 0, minSpeed: 0.7 };
  // 7 seconds of scene, 4 seconds of footage, 30 fps.
  const long = fitFootage({ ...base, fit: "trim" }, 20, 210, 30);
  assert.deepEqual(long, { trimBeforeFrames: 0, playbackRate: 1, coveredFrames: 210, after: "hold" });

  const hold = fitFootage({ ...base, fit: "hold" }, 4, 210, 30);
  assert.equal(hold.playbackRate, 1);
  assert.equal(hold.coveredFrames, 119);
  assert.equal(hold.after, "hold");

  const slow = fitFootage({ ...base, fit: "slow" }, 4, 210, 30);
  assert.equal(slow.playbackRate, 0.7, "never slower than minSpeed");
  assert.equal(slow.coveredFrames, 170);
  assert.equal(slow.after, "hold");

  const slight = fitFootage({ ...base, fit: "slow" }, 6.5, 210, 30);
  assert.ok(slight.playbackRate > 0.9 && slight.playbackRate < 1);
  assert.ok(slight.coveredFrames >= 208);

  const loop = fitFootage({ ...base, fit: "loop" }, 4, 210, 30);
  assert.equal(loop.after, "loop");
  assert.equal(loop.coveredFrames, 119);

  const windowed = fitFootage({ inSec: 2, outSec: 5, minSpeed: 0.7, fit: "hold" }, 20, 210, 30);
  assert.equal(windowed.trimBeforeFrames, 60);
  assert.equal(windowed.coveredFrames, 89);
});

test("the file server serves project files with ranges and refuses paths outside its folder", async () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "p", "assets"), { recursive: true });
  fs.writeFileSync(path.join(dir, "p", "assets", "a b.txt"), "0123456789");
  fs.writeFileSync(path.join(os.tmpdir(), "outside.txt"), "secret");
  const server = await FileServer.start(dir);
  try {
    const ok = await fetch(`${server.baseUrl}/p/assets/a%20b.txt`);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), "0123456789");
    const part = await fetch(`${server.baseUrl}/p/assets/a%20b.txt`, { headers: { range: "bytes=2-5" } });
    assert.equal(part.status, 206);
    assert.equal(await part.text(), "2345");
    assert.equal((await fetch(`${server.baseUrl}/p/missing.txt`)).status, 404);
    const escape = await fetch(`${server.baseUrl}/..%2F..%2F${path.basename(os.tmpdir())}/outside.txt`);
    assert.notEqual(escape.status, 200);
  } finally {
    server.close();
  }
});

test("a clip's cache key changes with the scene's code or spec, and with nothing else", async () => {
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 2);
  const key = async (sceneId: string) => clipCacheKey(await sceneContext(studio, sceneId), qualitySettings(studio, "preview"));
  const [a1, b1] = [await key(scenes[0]!.id), await key(scenes[1]!.id)];
  assert.equal(await key(scenes[0]!.id), a1, "stable when nothing changes");
  assert.notEqual(a1, b1);

  const version = currentVersion(studio, getScene(studio, scenes[0]!.id))!;
  fs.writeFileSync(versionPaths(studio, project, version).source!, sceneCode("Changed"));
  assert.notEqual(await key(scenes[0]!.id), a1, "code changed");
  assert.equal(await key(scenes[1]!.id), b1, "the other scene is untouched");

  const final = clipCacheKey(await sceneContext(studio, scenes[1]!.id), qualitySettings(studio, "final"));
  assert.notEqual(await final, b1, "preview and final are different clips");
  studio.close();
});

test("checking a scene reports code problems before anything is rendered", async () => {
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 1);
  const scene = scenes[0]!;
  assert.deepEqual(await checkScene(studio, scene.id), []);

  const file = versionPaths(studio, project, currentVersion(studio, scene)!).source!;
  fs.writeFileSync(file, sceneCode("x") + `\nconst wrong: number = "text";\n`);
  const typeProblems = await checkScene(studio, scene.id);
  assert.equal(typeProblems.length, 1);
  assert.match(typeProblems[0]!, /^scene\.tsx\(\d+,\d+\): error TS2322/);
  assert.deepEqual(currentVersion(studio, getScene(studio, scene.id))!.checkProblems, typeProblems);

  fs.writeFileSync(file, `import fs from "node:fs";\n` + sceneCode("x"));
  assert.match((await checkScene(studio, scene.id)).join("\n"), /node:fs/);
  studio.close();
});

test("every scene type has a renderer, and one that needs something not installed is not offered", async () => {
  assert.deepEqual(knownSceneTypes().sort(), ["blender", "cartoon", "footage", "illustration", "manim", "r3f", "remotion-2d"]);
  // A studio whose Pythons are not there: Manim and Blender scenes cannot be built, the rest can.
  const none = path.join(os.tmpdir(), "no-such-python");
  const studio = await tempStudio({ render: { manim: { python: none, timeoutSec: 600, latex: "auto" }, blender: { python: none } } });
  assert.deepEqual(availableSceneTypes(studio).sort(), ["footage", "illustration", "r3f", "remotion-2d"]);
  const missing = unavailableSceneTypes(studio);
  assert.deepEqual(missing.map((m) => m.type).sort(), ["blender", "cartoon", "manim"]);
  assert.match(missing.find((m) => m.type === "manim")!.why, /npm run setup:manim/);
  assert.match(missing.find((m) => m.type === "blender")!.why, /npm run setup:blender/);
  studio.close();
});

test("final assembly refuses scenes you have not approved", async () => {
  const studio = await tempStudio();
  const { project } = codeProject(studio, 2);
  await assert.rejects(assemble(studio, project.id, { quality: "final" }), /needs every scene approved[\s\S]*1\.1 Scene 1: not approved yet/);
  studio.close();
});

/** Record a preview clip for the scene as if it had just been rendered, with `bytes` as its file. */
async function fakePreview(studio: Studio, sceneId: string, bytes: string, scale = 1) {
  const ctx = await sceneContext(studio, sceneId);
  const file = versionPaths(studio, ctx.project, ctx.version).clip("preview");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
  const key = await clipCacheKey(ctx, qualitySettings(studio, "preview", ctx.project));
  const frames = ctx.data.scenes[0]!.durationInFrames;
  return saveClip(studio, { sceneVersionId: ctx.version.id, quality: "preview", cacheKey: key, path: projectPaths(studio, ctx.project).rel(file), durationFrames: frames, width: Math.round(ctx.project.width * scale), height: Math.round(ctx.project.height * scale) });
}

test("a preview made with the final render's settings is reused as the final clip", async () => {
  // No browser is set, so anything that tried to render would fail.
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 2);
  const crf = getProject(studio, project.id).settings.quality.crf;
  changeSettings(studio, { level: "video", id: project.id }, { set: { "quality.previewScale": 1, "quality.previewCrf": crf } });
  const p = projectPaths(studio, project);
  const previews = [await fakePreview(studio, scenes[0]!.id, "picture one"), await fakePreview(studio, scenes[1]!.id, "picture two")];

  const { clip, cached } = await renderSceneClip(studio, scenes[0]!.id, "final");
  assert.equal(cached, true, "the preview stands in for the final clip");
  assert.equal(clip.quality, "final");
  assert.equal(clip.cacheKey, previews[0]!.cacheKey);
  assert.notEqual(clip.path, previews[0]!.path, "the final clip is its own file, so a later preview cannot change it");
  assert.equal(fs.readFileSync(p.abs(clip.path), "utf8"), "picture one");
  assert.equal(clip.durationFrames, previews[0]!.durationFrames);

  // The final video counts both scenes as reused: one already copied, one copied now.
  for (const scene of scenes) approveScene(studio, scene.id);
  const gathered = await gatherClips(studio, project.id, { quality: "final" });
  assert.equal(gathered.rendered, 0);
  assert.equal(gathered.reused, 2);
  assert.equal(fs.readFileSync(gathered.parts[1]!.file, "utf8"), "picture two");

  // It works the other way too: with the preview gone, the final clip is used for a preview.
  const version = currentVersion(studio, getScene(studio, scenes[0]!.id))!;
  studio.db.run("DELETE FROM clips WHERE scene_version_id = ? AND quality = 'preview'", [version.id]);
  assert.equal((await renderSceneClip(studio, scenes[0]!.id, "preview")).cached, true);
  studio.close();
});

test("the list of scenes says which clips were reused while the video is put together", async () => {
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 2);
  const crf = getProject(studio, project.id).settings.quality.crf;
  changeSettings(studio, { level: "video", id: project.id }, { set: { "quality.previewScale": 1, "quality.previewCrf": crf } });
  for (const scene of scenes) await fakePreview(studio, scene.id, scene.title);
  for (const scene of scenes) approveScene(studio, scene.id);

  const reports: SceneProgress[][] = [];
  await gatherClips(studio, project.id, { quality: "final", onScenes: (s) => reports.push(s) });
  assert.deepEqual(reports[0]!.map((s) => s.state), ["waiting", "waiting"], "every scene starts out waiting");
  assert.ok(reports.some((r) => r[0]!.state === "checking"));
  const last = reports.at(-1)!;
  assert.deepEqual(last.map((s) => [s.label, s.title, s.state]), [["1.1", "Scene 1", "reused"], ["1.2", "Scene 2", "reused"]]);
  assert.equal(summarizeScenes(last), "2 reused");
  studio.close();
});

test("a scene that cannot reuse its preview says why, and a failed render shows on its row", async () => {
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 2);
  const { width, height } = getProject(studio, project.id);
  // A half-size preview made before previews were switched to full size and the final quality.
  await fakePreview(studio, scenes[0]!.id, "small", 0.5);
  const crf = getProject(studio, project.id).settings.quality.crf;
  changeSettings(studio, { level: "video", id: project.id }, { set: { "quality.previewScale": 1, "quality.previewCrf": crf } });
  await fakePreview(studio, scenes[1]!.id, "full");
  for (const scene of scenes) approveScene(studio, scene.id);

  const renderer = rendererFor("remotion-2d");
  const render = renderer.render;
  renderer.render = async (_ctx, _q, _out, onProgress) => {
    onProgress(0.5);
    throw new Error("the GPU ran out of memory\nmore detail");
  };
  const reports: SceneProgress[][] = [];
  try {
    await assert.rejects(gatherClips(studio, project.id, { quality: "final", onScenes: (s) => reports.push(s) }), /Scene 1.1 Scene 1 could not be rendered/);
  } finally {
    renderer.render = render;
  }
  const rendering = reports.find((r) => r[0]!.state === "rendering")![0]!;
  assert.equal(rendering.reason, `Its preview is ${width / 2}×${height / 2} and the final video is ${width}×${height}. Previews are full size now, so a new preview would be reused.`);
  assert.ok(reports.some((r) => r[0]!.state === "rendering" && r[0]!.progress === 0.5), "the row follows the scene's own render");
  const last = reports.at(-1)!;
  assert.equal(last[0]!.state, "failed");
  assert.equal(last[0]!.reason, "the GPU ran out of memory");
  studio.close();
});

test("before a final render, the plan says which scenes will be reused and why the rest render again", async () => {
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 3);
  const { width, height } = getProject(studio, project.id);
  await fakePreview(studio, scenes[0]!.id, "small", 0.5);
  const crf = getProject(studio, project.id).settings.quality.crf;
  changeSettings(studio, { level: "video", id: project.id }, { set: { "quality.previewScale": 1, "quality.previewCrf": crf } });
  await fakePreview(studio, scenes[1]!.id, "full");
  await fakePreview(studio, scenes[2]!.id, "full too");
  approveScene(studio, scenes[0]!.id);
  approveScene(studio, scenes[1]!.id);

  const renderer = rendererFor("remotion-2d");
  const render = renderer.render;
  renderer.render = async () => {
    throw new Error("a plan must not render");
  };
  try {
    const plan = await planRender(studio, project.id);
    assert.deepEqual(plan.scenes.map((s) => [s.label, s.reuse]), [["1.1", false], ["1.2", true]]);
    assert.equal(plan.scenes[0]!.reason, `Its preview is ${width / 2}×${height / 2} and the final video is ${width}×${height}. Previews are full size now, so a new preview would be reused.`);
    assert.deepEqual(plan.blocked.map((s) => s.label), ["1.3"]);
    assert.equal(plan.summary, "1 will be reused, 1 will render again, 1 not approved yet");
  } finally {
    renderer.render = render;
  }
  const version = currentVersion(studio, getScene(studio, scenes[1]!.id))!;
  assert.equal(getClip(studio, version.id, "final"), undefined, "the plan copies no clip either");
  studio.close();
});

test("why a final clip is rendered: no preview, or previews made at another size and quality", async () => {
  const studio = await tempStudio();
  const { project, scenes } = codeProject(studio, 2);
  await fakePreview(studio, scenes[1]!.id, "made with today's preview settings", getProject(studio, project.id).settings.quality.previewScale);
  const reasons: string[] = [];
  const renderer = rendererFor("remotion-2d");
  const render = renderer.render;
  renderer.render = async () => {
    throw new Error("asked to render");
  };
  try {
    for (const scene of scenes) await assert.rejects(renderSceneClip(studio, scene.id, "final", undefined, undefined, undefined, (why) => reasons.push(why)), /asked to render/);
  } finally {
    renderer.render = render;
  }
  assert.equal(reasons[0], "It has no preview to reuse.");
  assert.match(reasons[1]!, /^Its preview is \d+×\d+ and the final video is \d+×\d+\.$/);
  studio.close();
});

test("a preview made with other settings is never used as the final clip", async () => {
  const studio = await tempStudio();
  const { scenes } = codeProject(studio, 1);
  await fakePreview(studio, scenes[0]!.id, "a smaller picture");
  // Stand in for the renderer, so the test sees a render being asked for without making one.
  const renderer = rendererFor("remotion-2d");
  const render = renderer.render;
  renderer.render = async () => {
    throw new Error("asked to render");
  };
  try {
    await assert.rejects(renderSceneClip(studio, scenes[0]!.id, "final"), /asked to render/);
  } finally {
    renderer.render = render;
  }
  const version = currentVersion(studio, getScene(studio, scenes[0]!.id))!;
  assert.equal(getClip(studio, version.id, "final"), undefined);
  studio.close();
});

test("each scene renders to its own clip, one change re-renders one clip, and the video is the clips joined", needsBrowser, async () => {
  const studio = await tempStudio({ render: { browserExecutable: BROWSER } });
  const { project, scenes } = codeProject(studio, 3);
  const p = projectPaths(studio, project);
  const fps = project.fps;

  // Stills first: the quick look an agent takes before a full render.
  const stills = await renderSceneStills(studio, scenes[0]!.id, { cues: ["sat"] });
  assert.equal(stills.length, 1);
  assert.ok(fs.statSync(p.abs(stills[0]!.file)).size > 1000);

  const first = await assemble(studio, project.id);
  assert.equal(first.rendered, 3);
  assert.equal(first.reused, 0);
  assert.deepEqual(first.skipped, []);
  let total = 0;
  for (const scene of scenes) {
    const ctx = await sceneContext(studio, scene.id);
    const expected = ctx.data.scenes[0]!.durationInFrames;
    const clip = (await renderSceneClip(studio, scene.id)).clip;
    const info = await probe(p.abs(clip.path));
    assert.equal(info.frames, expected, "the clip is exactly as long as its narration");
    assert.equal(info.hasAudio, false);
    assert.equal(getScene(studio, scene.id).status, "rendered");
    total += expected;
  }
  const video = await probe(first.file);
  assert.equal(video.frames, total);
  assert.ok(Math.abs(video.durationSec! - total / fps) < 0.05);
  assert.equal(video.hasAudio, true);
  assert.deepEqual(first.render.sceneVersions.map((s) => s.startFrame), [0, first.render.sceneVersions[0]!.frames, first.render.sceneVersions[0]!.frames + first.render.sceneVersions[1]!.frames]);
  assert.match(fs.readFileSync(p.abs(first.render.srtPath!), "utf8"), /^1\n00:00:0\d,\d{3} --> /);

  // Nothing changed: nothing is rendered.
  const again = await assemble(studio, project.id);
  assert.equal(again.rendered, 0);
  assert.equal(again.reused, 3);

  // Change one scene through a revision: only its clip is rendered.
  const before = scenes.map((s) => fs.statSync(versionPaths(studio, project, currentVersion(studio, s)!).clip("preview")).mtimeMs);
  approveScene(studio, scenes[1]!.id);
  const v2 = reviseScene(studio, scenes[1]!.id, "make the title say something else");
  fs.writeFileSync(versionPaths(studio, project, v2).source!, sceneCode("A different title"));
  const third = await assemble(studio, project.id);
  assert.equal(third.rendered, 1);
  assert.equal(third.reused, 2);
  assert.equal(third.render.sceneVersions[1]!.version, 2);
  for (const i of [0, 2]) {
    const file = versionPaths(studio, project, currentVersion(studio, scenes[i]!)!).clip("preview");
    assert.equal(fs.statSync(file).mtimeMs, before[i], "untouched clips are not rewritten");
  }
  assert.equal((await probe(third.file)).frames, total);

  // With approved versions only, scene 2 goes back to version 1 and the others are left out.
  const approved = await assemble(studio, project.id, { approvedOnly: true });
  assert.equal(approved.rendered, 0);
  assert.deepEqual(approved.render.sceneVersions.map((s) => s.version), [1]);
  assert.equal(approved.skipped.length, 2);
  assert.equal(listRenders(studio, project.id).length, 4);
  assert.equal(findScene(studio, project.id, "2").id, scenes[1]!.id);
  studio.close();
});
