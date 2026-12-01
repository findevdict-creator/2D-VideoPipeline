import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { startServer } from "../packages/server/src/server.js";
import { loadConfig } from "../packages/core/src/config.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { blenderStatus } from "../packages/core/src/studio/renderers/blender.js";
import { allowedSceneTypes, changeSettings, describeSettings, engineSwitch } from "../packages/core/src/studio/settings.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { createGroup } from "../packages/core/src/studio/store/groups.js";
import { createProject, getProject, updateProject } from "../packages/core/src/studio/store/projects.js";
import { addScene, getScene, saveSpec, setSceneStatus } from "../packages/core/src/studio/store/scenes.js";
import { migrateVideoSettings, readLayer, sceneSettings } from "../packages/core/src/studio/store/settingsLayers.js";
import { voiceSettings } from "../packages/core/src/studio/voice.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { REPO, SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";
const NO_BLENDER = { render: { blender: { python: path.join(os.tmpdir(), "no-such-python") } } };
const BLENDER = blenderStatus(loadConfig({ rootDir: REPO, runner: "mock" }));

const setting = (view: ReturnType<typeof describeSettings>, key: string) => {
  const found = view.settings.find((s) => s.key === key);
  assert.ok(found, `no setting ${key} at the ${view.level} level`);
  return found;
};

test("a setting is inherited from the level above until a level sets its own", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const group = createGroup(studio, { name: "Sound explained" });
  const inGroup = createProject(studio, { description: DESCRIPTION, groupId: group.id });
  const alone = createProject(studio, { description: `${DESCRIPTION} Again.` });
  const chapter = addChapter(studio, inGroup.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "Scene 1", type: "remotion-2d", narration: SAMPLE_SPEC.narration });

  // Nothing is set anywhere: three.js, and it comes from the built-in defaults.
  assert.equal(getProject(studio, inGroup.id).settings.three.engine, "three");
  assert.equal(setting(describeSettings(studio, { level: "video", id: inGroup.id }), "three.engine").origin, "default");
  assert.deepEqual(readLayer(studio, "video", inGroup.id), {}, "a new video stores nothing of its own");

  // The studio's choice reaches every video.
  changeSettings(studio, { level: "studio" }, { set: { "voice.kokoroVoice": "bm_george", "shorts.count": 5 } });
  assert.equal(getProject(studio, inGroup.id).settings.voice.kokoroVoice, "bm_george");
  assert.equal(getProject(studio, alone.id).settings.shorts.count, 5);

  // The project's choice wins over the studio's, for its videos only.
  changeSettings(studio, { level: "project", id: group.slug }, { set: { "voice.kokoroVoice": "af_bella" } });
  assert.equal(getProject(studio, inGroup.id).settings.voice.kokoroVoice, "af_bella");
  assert.equal(getProject(studio, alone.id).settings.voice.kokoroVoice, "bm_george");
  const video = setting(describeSettings(studio, { level: "video", id: inGroup.id }), "voice.kokoroVoice");
  assert.deepEqual([video.value, video.origin, video.own], ["af_bella", "project", false]);

  // The video's, then the scene's.
  changeSettings(studio, { level: "video", id: inGroup.id }, { set: { "voice.pace": "slow" } });
  changeSettings(studio, { level: "scene", id: scene.id }, { set: { "voice.kokoroVoice": "am_adam", captions: false } });
  assert.equal(voiceSettings(studio, getProject(studio, inGroup.id)).voice, "af_bella");
  assert.equal(voiceSettings(studio, getProject(studio, inGroup.id), scene.id).voice, "am_adam");
  assert.equal(sceneSettings(studio, scene.id).voice.pace, "slow");
  assert.equal(sceneSettings(studio, scene.id).captions, false);
  const own = setting(describeSettings(studio, { level: "scene", id: scene.id }), "voice.kokoroVoice");
  assert.deepEqual([own.value, own.origin, own.own, own.inherited, own.inheritedFrom], ["am_adam", "scene", true, "af_bella", "project"]);

  // Clearing goes back to what is inherited, and later changes above show through again.
  changeSettings(studio, { level: "scene", id: scene.id }, { clear: ["voice.kokoroVoice"] });
  changeSettings(studio, { level: "project", id: group.id }, { set: { "voice.kokoroVoice": "af_sky" } });
  assert.equal(sceneSettings(studio, scene.id).voice.kokoroVoice, "af_sky");

  // The older way of changing a video's settings writes only what changed.
  updateProject(studio, alone.id, { settings: { captions: false } });
  assert.deepEqual(readLayer(studio, "video", alone.id), { captions: false });
  studio.close();
});

test("a change is checked, and a setting is refused below the level it belongs to", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const project = createProject(studio, { description: DESCRIPTION });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "Scene 1", type: "remotion-2d", narration: SAMPLE_SPEC.narration });

  assert.throws(() => changeSettings(studio, { level: "studio" }, { set: { "no.such": 1 } }), /no setting called "no.such"/);
  assert.throws(() => changeSettings(studio, { level: "studio" }, { set: { "three.engine": "unreal" } }));
  assert.throws(() => changeSettings(studio, { level: "studio" }, { set: { "three.blender.cyclesSamples": 0 } }));
  assert.throws(() => changeSettings(studio, { level: "studio" }, { set: { sceneTypes: [] } }), /At least one scene type/);
  assert.throws(() => changeSettings(studio, { level: "scene", id: scene.id }, { set: { "shorts.count": 2 } }), /whole video/);
  assert.equal(describeSettings(studio, { level: "scene", id: scene.id }).settings.some((s) => s.key === "shorts.count"), false);
  // A refused change changes nothing.
  assert.deepEqual(readLayer(studio, "studio"), {});

  // Colours chosen by a person are kept when Claude writes the look.
  changeSettings(studio, { level: "video", id: project.id }, { set: { "theme.palette.primary": "#ff8800" } });
  const theme = getProject(studio, project.id).settings.theme;
  assert.deepEqual([theme.palette.primary, theme.locked], ["#FF8800", true]);

  // A rendered scene is marked out of date by a change to its picture, and not by one to its sound.
  setSceneStatus(studio, scene.id, "approved");
  assert.deepEqual(changeSettings(studio, { level: "studio" }, { set: { "voice.pace": "fast" } }).stale, []);
  assert.deepEqual(changeSettings(studio, { level: "studio" }, { set: { captions: false } }).stale, [scene.id]);
  assert.equal(getScene(studio, scene.id).status, "stale");
  studio.close();
});

test("settings a video kept before there were levels become that video's own, and only where they differ", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const project = createProject(studio, { description: DESCRIPTION });
  const full = { ...getProject(studio, project.id).settings, captions: false, voice: { kokoroVoice: "bm_george", pace: "slow" } };
  studio.db.run("UPDATE projects SET settings_json = ? WHERE id = ?", [JSON.stringify(full), project.id]);
  studio.db.run("DELETE FROM settings_layers");
  studio.db.run("DELETE FROM schema_migrations WHERE name = 'settings-layers-from-videos'");
  migrateVideoSettings(studio);
  assert.deepEqual(readLayer(studio, "video", project.id), { captions: false, voice: { kokoroVoice: "bm_george", pace: "slow" } });
  // What it did not differ in follows the studio from now on.
  changeSettings(studio, { level: "studio" }, { set: { "shorts.lengthSec": 30, "voice.pace": "fast" } });
  const now = getProject(studio, project.id).settings;
  assert.deepEqual([now.shorts.lengthSec, now.voice.pace, now.captions], [30, "slow", false]);
  studio.close();
});

test("without Blender on this computer, 3D scenes stay three.js whatever the engine says", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const project = createProject(studio, { description: DESCRIPTION, settings: { three: { engine: "blender-cycles" } } });
  const types = allowedSceneTypes(studio, getProject(studio, project.id));
  assert.ok(types.includes("r3f") && !types.includes("blender"));
  const view = describeSettings(studio, { level: "studio" });
  assert.equal(view.blender.available, false);
  assert.match(view.blender.why ?? "", /setup:blender/);
  studio.close();
});

test("the 3D engine decides the type of 3D scene, and a change of engine asks for the scene to be built again", { skip: !BLENDER.available && "run npm run setup:blender to run" }, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const planned = addScene(studio, chapter.id, { title: "Planned", type: "r3f", narration: SAMPLE_SPEC.narration });
  const built = addScene(studio, chapter.id, { title: "Built", type: "r3f", narration: `${SAMPLE_SPEC.narration} Then it waits.` });
  const flat = addScene(studio, chapter.id, { title: "Flat", type: "remotion-2d", narration: "Each satellite is tiny. Your phone listens anyway." });
  assert.ok(saveSpec(studio, built.id, { ...SAMPLE_SPEC, type: "r3f", title: "Built", narration: `${SAMPLE_SPEC.narration} Then it waits.` }, "test").ok);
  setSceneStatus(studio, built.id, "approved");

  let types = allowedSceneTypes(studio, getProject(studio, project.id));
  assert.ok(types.includes("r3f") && !types.includes("blender"), "three.js is the engine until one is chosen");

  const result = changeSettings(studio, { level: "video", id: project.id }, { set: { "three.engine": "blender-cycles" } });
  types = allowedSceneTypes(studio, getProject(studio, project.id));
  assert.ok(types.includes("blender") && !types.includes("r3f"));
  assert.equal(getScene(studio, planned.id).type, "blender", "a scene that is only planned takes the other type at once");
  assert.deepEqual(result.rebuild, [built.id]);
  assert.equal(getScene(studio, built.id).status, "stale");
  assert.match(getScene(studio, built.id).staleReason ?? "", /Blender Cycles/);
  assert.equal(engineSwitch(studio, getScene(studio, built.id)), "blender");
  assert.equal(engineSwitch(studio, getScene(studio, flat.id)), undefined);

  // Between the two Blender engines nothing is written again.
  assert.deepEqual(changeSettings(studio, { level: "video", id: project.id }, { set: { "three.engine": "blender-eevee" } }).rebuild, [built.id]);
  // One scene can go its own way: back to three.js, so it needs nothing.
  changeSettings(studio, { level: "scene", id: built.id }, { set: { "three.engine": "three" } });
  assert.equal(engineSwitch(studio, getScene(studio, built.id)), undefined);
  studio.close();
});

test("the settings are read and changed over the API", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const server = await startServer(studio, { port: 0, orchestrator: new NoRenderOrchestrator(studio, new MockStudioRunner()) });
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(server.url + url, { method, headers: { "x-studio": "1", ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    const project = createProject(studio, { description: DESCRIPTION });
    const before = await call("GET", "/api/settings/studio");
    assert.equal(before.status, 200);
    assert.equal(before.data.settings.find((s: any) => s.key === "three.engine").value, "three");

    const changed = await call("PUT", "/api/settings/studio", { set: { "shorts.count": 4 } });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    const video = await call("GET", `/api/settings/video/${project.slug}`);
    const count = video.data.settings.find((s: any) => s.key === "shorts.count");
    assert.deepEqual([count.value, count.origin], [4, "studio"]);

    const refused = await call("PUT", `/api/settings/video/${project.id}`, { set: { "shorts.count": 99 } });
    assert.equal(refused.status, 400);
    assert.equal((await call("GET", "/api/settings/planet/x")).status, 400);
  } finally {
    await server.close();
    studio.close();
  }
});
