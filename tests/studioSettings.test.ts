import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { startServer } from "../packages/server/src/server.js";
import { loadConfig } from "../packages/core/src/config.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { blenderStatus } from "../packages/core/src/studio/renderers/blender.js";
import { SETTINGS, SETTING_TABS, allowedSceneTypes, changeSettings, describeSettings, engineSwitch, promoteSettings } from "../packages/core/src/studio/settings.js";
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
  changeSettings(studio, { level: "studio" }, { set: { "voice.kokoroVoice": "bm_george", "quality.crf": 5 } });
  assert.equal(getProject(studio, inGroup.id).settings.voice.kokoroVoice, "bm_george");
  assert.equal(getProject(studio, alone.id).settings.quality.crf, 5);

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
  assert.throws(() => changeSettings(studio, { level: "scene", id: scene.id }, { set: { "quality.crf": 2 } }), /whole video/);
  assert.equal(describeSettings(studio, { level: "scene", id: scene.id }).settings.some((s) => s.key === "quality.crf"), false);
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

test("set once globally, every video in every project follows, and a video's own change stays with that video", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const first = createGroup(studio, { name: "Sound explained" });
  const second = createGroup(studio, { name: "Maths explained" });
  const a = createProject(studio, { description: DESCRIPTION, groupId: first.id });
  const b = createProject(studio, { description: `${DESCRIPTION} Again.`, groupId: second.id });
  const loose = createProject(studio, { description: `${DESCRIPTION} Once more.` });
  const pace = (id: string) => getProject(studio, id).settings.voice.pace;

  changeSettings(studio, { level: "studio" }, { set: { "voice.pace": "slow" } });
  assert.deepEqual([a, b, loose].map((v) => pace(v.id)), ["slow", "slow", "slow"]);
  const later = createProject(studio, { description: `${DESCRIPTION} Later.`, groupId: second.id });
  assert.equal(pace(later.id), "slow", "a video made afterwards starts from the global settings");
  assert.deepEqual(readLayer(studio, "video", later.id), {}, "and keeps no copy of them");

  changeSettings(studio, { level: "video", id: a.id }, { set: { "voice.pace": "fast" } });
  assert.deepEqual([a, b, loose, later].map((v) => pace(v.id)), ["fast", "slow", "slow", "slow"], "a video's change is that video's only");
  changeSettings(studio, { level: "studio" }, { set: { "voice.pace": "normal" } });
  assert.deepEqual([a, b, loose, later].map((v) => pace(v.id)), ["fast", "normal", "normal", "normal"], "and it keeps its own when the global one changes");
  changeSettings(studio, { level: "video", id: a.id }, { clear: ["voice.pace"] });
  assert.equal(pace(a.id), "normal");
  studio.close();
});

test("values set in one video or project can be made the global ones", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const first = createGroup(studio, { name: "Sound explained" });
  const second = createGroup(studio, { name: "Maths explained" });
  const a = createProject(studio, { description: DESCRIPTION, groupId: first.id });
  const sibling = createProject(studio, { description: `${DESCRIPTION} Sibling.`, groupId: first.id });
  const b = createProject(studio, { description: `${DESCRIPTION} Again.`, groupId: second.id });
  const own = createProject(studio, { description: `${DESCRIPTION} Own.`, groupId: second.id });
  const count = (id: string) => getProject(studio, id).settings.quality.crf;

  // From a project: every other project gets it too, and the project keeps nothing of its own.
  changeSettings(studio, { level: "project", id: first.id }, { set: { "quality.crf": 5, tone: "dry" } });
  changeSettings(studio, { level: "video", id: own.id }, { set: { "quality.crf": 2 } });
  assert.equal(count(b.id), 18);
  const moved = promoteSettings(studio, { level: "project", id: first.id }, ["quality.crf", "tone", "audience"]);
  assert.deepEqual(readLayer(studio, "project", first.id), {});
  assert.deepEqual(readLayer(studio, "studio"), { quality: { crf: 5 }, tone: "dry" }, "what was not set in the project is left alone");
  assert.equal(setting(moved.view, "quality.crf").origin, "studio");
  assert.deepEqual([a, sibling, b, own].map((v) => count(v.id)), [5, 5, 5, 2], "a video that set its own keeps it");

  // From a video whose project sets the same thing: the project stops setting it, so the video still gets the value.
  changeSettings(studio, { level: "project", id: first.id }, { set: { "voice.pace": "slow" } });
  changeSettings(studio, { level: "video", id: a.id }, { set: { "voice.pace": "fast" } });
  promoteSettings(studio, { level: "video", id: a.id }, ["voice.pace"]);
  assert.deepEqual(readLayer(studio, "video", a.id), {});
  assert.deepEqual([a, sibling, b].map((v) => getProject(studio, v.id).settings.voice.pace), ["fast", "fast", "fast"]);

  assert.throws(() => promoteSettings(studio, { level: "video", id: a.id }, ["voice.pace"]), /nothing to make global/);
  assert.throws(() => promoteSettings(studio, { level: "studio" }, ["voice.pace"]), /global settings already/);
  studio.close();
});

test("every setting is on exactly one tab, at every level", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const sections = SETTING_TABS.flatMap((t) => t.sections);
  assert.equal(new Set(sections).size, sections.length, "no section is on two tabs");
  assert.deepEqual([...new Set(SETTINGS.map((s) => s.section))].filter((s) => !sections.includes(s)), [], "no section is left off the tabs");
  const video = createProject(studio, { description: DESCRIPTION });
  const scene = addScene(studio, addChapter(studio, video.id, { title: "Only chapter" }).id, { title: "Scene 1", type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  for (const scope of [{ level: "studio" }, { level: "video", id: video.id }, { level: "scene", id: scene.id }] as const) {
    const view = describeSettings(studio, scope);
    const shown = view.tabs.flatMap((t) => t.sections);
    assert.deepEqual([...new Set(view.settings.filter((s) => s.shown).map((s) => s.section))].filter((s) => !shown.includes(s)), []);
    assert.ok(view.tabs.every((t) => t.sections.length > 0), "a tab with nothing to set at this level is not shown");
  }
  assert.ok(describeSettings(studio, { level: "scene", id: scene.id }).tabs.length < describeSettings(studio, { level: "studio" }).tabs.length);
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

    const changed = await call("PUT", "/api/settings/studio", { set: { "quality.crf": 4 } });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    const video = await call("GET", `/api/settings/video/${project.slug}`);
    const count = video.data.settings.find((s: any) => s.key === "quality.crf");
    assert.deepEqual([count.value, count.origin], [4, "studio"]);

    const refused = await call("PUT", `/api/settings/video/${project.id}`, { set: { "quality.crf": 99 } });
    assert.equal(refused.status, 400);
    assert.equal((await call("GET", "/api/settings/planet/x")).status, 400);

    await call("PUT", `/api/settings/video/${project.id}`, { set: { "quality.crf": 6 } });
    const promoted = await call("POST", `/api/settings/video/${project.id}/promote`, { keys: ["quality.crf"] });
    assert.equal(promoted.status, 200, JSON.stringify(promoted.data));
    assert.equal((await call("GET", "/api/settings/studio")).data.settings.find((s: any) => s.key === "quality.crf").value, 6);
    assert.equal((await call("POST", `/api/settings/video/${project.id}/promote`, { keys: ["quality.crf"] })).status, 400);
  } finally {
    await server.close();
    studio.close();
  }
});

test("a settings page lists only what applies: the chosen engine's settings, and what a switch or a ticked language turns on", async () => {
  const studio = await tempStudio(NO_BLENDER);
  const shown = (scope: Parameters<typeof describeSettings>[1]) => new Set(describeSettings(studio, scope).settings.filter((s) => s.shown).map((s) => s.key));
  const video = createProject(studio, { description: DESCRIPTION });
  const chapter = addChapter(studio, video.id, { title: "Only chapter" });
  const flat = addScene(studio, chapter.id, { title: "Flat", type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  const deep = addScene(studio, chapter.id, { title: "Deep", type: "r3f", narration: SAMPLE_SPEC.narration });

  // three.js: the engine alone, with a line saying what brings the rest.
  let studioView = shown({ level: "studio" });
  assert.ok(studioView.has("three.engine"));
  assert.ok(!studioView.has("three.blender.eeveeSamples") && !studioView.has("three.blender.cyclesSamples") && !studioView.has("three.blender.motionBlur"));
  const hidden = setting(describeSettings(studio, { level: "studio" }), "three.blender.cyclesSamples");
  assert.equal(hidden.showsWhen, "the 3D engine is Blender Cycles");
  assert.equal(setting(describeSettings(studio, { level: "studio" }), "languages.voices.es").showsWhen, "their language is ticked in \"Narrate also in\"");

  // Eevee: Blender's shared settings and Eevee's, none of Cycles'.
  changeSettings(studio, { level: "studio" }, { set: { "three.engine": "blender-eevee" } });
  studioView = shown({ level: "studio" });
  assert.ok(studioView.has("three.blender.eeveeSamples") && studioView.has("three.blender.motionBlur"));
  assert.ok(!studioView.has("three.blender.cyclesSamples") && !studioView.has("three.blender.denoise") && !studioView.has("three.blender.device"));

  // A video that changes to Cycles sees Cycles' settings, while the studio still sees Eevee's.
  changeSettings(studio, { level: "video", id: video.id }, { set: { "three.engine": "blender-cycles" } });
  const videoView = shown({ level: "video", id: video.id });
  assert.ok(videoView.has("three.blender.cyclesSamples") && !videoView.has("three.blender.eeveeSamples"));
  assert.ok(shown({ level: "studio" }).has("three.blender.eeveeSamples"));

  // A 2D scene has no 3D settings at all; a 3D scene follows its video's engine.
  assert.ok(!shown({ level: "scene", id: flat.id }).has("three.engine"));
  assert.ok(shown({ level: "scene", id: deep.id }).has("three.blender.cyclesSamples"));
  assert.ok(!describeSettings(studio, { level: "scene", id: flat.id }).tabs.some((t) => t.sections.includes("3D scenes")), "a section left with nothing that applies is not shown");

  // A hidden value is kept and applies again once its setting shows again.
  changeSettings(studio, { level: "video", id: video.id }, { set: { "three.blender.cyclesSamples": 64 } });
  changeSettings(studio, { level: "video", id: video.id }, { set: { "three.engine": "blender-eevee" } });
  assert.equal((readLayer(studio, "video", video.id) as { three?: { blender?: { cyclesSamples?: number } } }).three?.blender?.cyclesSamples, 64);

  // Switches: caption style with captions on, the gap volume with ducking, a language's voice once it is ticked.
  changeSettings(studio, { level: "video", id: video.id }, { set: { captions: false, "music.duck": false, "sfx.enabled": false, "languages.codes": ["hi"] } });
  const after = shown({ level: "video", id: video.id });
  assert.ok(!after.has("captionStyle.fontSize") && !after.has("music.gapVolume") && !after.has("sfx.volume") && !after.has("sfx.underVoice"));
  assert.ok(after.has("languages.voices.hi") && !after.has("languages.voices.es") && after.has("languages.format"));
  studio.close();
});
