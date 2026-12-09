import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { createShortFromScenes, describeSources, keptSources, parseSuggestion, sourceBriefing, sourceScenes, suggestScenes } from "../packages/core/src/studio/fromScenes.js";
import { taskPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { sceneBriefing } from "../packages/core/src/studio/runs/briefing.js";
import { holdsLook } from "../packages/core/src/studio/shortLook.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { listRuns } from "../packages/core/src/studio/store/runs.js";
import { listScenes, updatePlan } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { startServer } from "../packages/server/src/server.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound, told by a presenter character.";

/** A long video with its scenes built. */
async function builtVideo(studio: Studio, o: NoRenderOrchestrator) {
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 120 });
  o.startStage(project.id);
  await o.idle();
  for (let i = 0; i < 6 && getProject(studio, project.id).stage !== "scenes"; i++) {
    o.approveStage(project.id);
    await o.idle();
  }
  assert.equal(getProject(studio, project.id).stage, "scenes");
  return getProject(studio, project.id);
}

test("a Short is built from scenes the long video has: they are suggested, copied, and handed to the runs that write and redraw it", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = await builtVideo(studio, o);
  const scenes = sourceScenes(studio, long.id);
  assert.ok(scenes.length >= 2, "the built scenes of the long video are offered");
  assert.deepEqual(Object.keys(scenes[0]!).sort(), ["chapter", "id", "label", "narration", "seconds", "still", "title", "type", "visualIdea"]);

  // A title is needed, and the suggestion keeps to the scenes there are.
  await assert.rejects(suggestScenes(studio, long.id, { title: "", lengthSec: 30 }), /Give the Short a title/);
  await assert.rejects(suggestScenes(studio, long.id, { title: "The second microphone", lengthSec: 500 }), /15 to 180 seconds/);
  const suggested = await suggestScenes(studio, long.id, { title: "Why the second microphone matters", lengthSec: 30 });
  assert.ok(suggested.sceneIds.length >= 2 && suggested.sceneIds.every((id) => scenes.some((s) => s.id === id)));
  assert.deepEqual(parseSuggestion(`Here: {"scenes": ["nope", "${scenes[1]!.id}", "${scenes[0]!.id}", "${scenes[1]!.id}"], "why": "They show it."}`, scenes), { sceneIds: [scenes[1]!.id, scenes[0]!.id], why: "They show it." });
  assert.throws(() => parseSuggestion('{"scenes": ["nope"]}', scenes), /did not suggest any scenes/);

  // The person's pick, in their order, is what the Short is built from.
  await assert.rejects(createShortFromScenes(studio, long.id, { title: "The second microphone", lengthSec: 30, sceneIds: [] }), /Tick at least one scene/);
  await assert.rejects(createShortFromScenes(studio, long.id, { title: "The second microphone", lengthSec: 30, sceneIds: ["nope"] }), /no longer built/);
  const short = await createShortFromScenes(studio, long.id, { title: "The second microphone", about: "End on the silence.", lengthSec: 30, sceneIds: [scenes[1]!.id, scenes[0]!.id] });
  assert.deepEqual([short.shortOf, short.aspect, short.targetDurationSec, short.sharesLook, short.title], [long.id, "9:16", 30, 1, "The second microphone"]);
  assert.match(short.description, /built from 2 scenes[\s\S]*End on the silence|End on the silence[\s\S]*built from 2 scenes/);
  assert.equal(holdsLook(studio, short.id), true, "it is drawn with the long video's shared parts");
  await assert.rejects(createShortFromScenes(studio, short.id, { title: "Another one", lengthSec: 30, sceneIds: [scenes[0]!.id] }), /itself a Short/);

  const kept = keptSources(studio, short.id);
  assert.deepEqual(kept.map((s) => [s.n, s.id]), [[1, scenes[1]!.id], [2, scenes[0]!.id]]);
  const p = projectPaths(studio, short);
  for (const source of kept) {
    assert.ok(fs.existsSync(p.abs(source.spec)), "its spec is copied into the Short");
    if (source.code) assert.ok(fs.existsSync(p.abs(source.code)), "and its code");
  }
  assert.deepEqual(keptSources(studio, long.id), []);

  // The runs that plan it are told the scenes; the words are written new.
  const listed = describeSources(kept);
  assert.match(listed, new RegExp(`^1\\. "${scenes[1]!.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
  o.startStage(short.id);
  await o.idle();
  const [outline] = listRuns(studio, short.id).filter((r) => r.targetKind === "outline");
  const task = taskPrompt(short, outline!, { fromScenes: listed });
  assert.match(task, /built from scenes the long video already has/);
  assert.match(task, /Its words are written new/);
  assert.ok(task.includes(scenes[0]!.title));
  assert.match(taskPrompt(short, { ...outline!, targetKind: "chapter" }, { label: "1", title: "One", fromScenes: listed }), /give "from" the number of its source scene[\s\S]*Write the narration new/);
  assert.doesNotMatch(taskPrompt(long, { ...outline!, targetKind: "chapter" }, { label: "1", title: "One" }), /source scene/);

  // A scene that names its source is handed that scene's spec and code, and told to redraw it.
  for (let i = 0; i < 4 && !listScenes(studio, short.id).length; i++) {
    o.approveStage(short.id);
    await o.idle();
  }
  const [scene] = listScenes(studio, short.id);
  assert.ok(scene, "the Short has scenes of its own");
  assert.equal(sourceBriefing(studio, short.id, undefined), "");
  assert.equal(sourceBriefing(studio, short.id, 9), "");
  assert.equal(updatePlan(studio, scene!.id, { from: 2 }).plan.from, 2);
  const brief = sourceBriefing(studio, short.id, 2);
  assert.match(brief, new RegExp(`source scene 2, "${scenes[0]!.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
  assert.match(brief, /drawn for a 16:9 frame/);
  if (kept[1]!.code) assert.ok(brief.includes(fs.readFileSync(p.abs(kept[1]!.code), "utf8").trim()));
  const run = { ...outline!, targetKind: "scene" as const, targetId: scene!.id, payload: {} };
  assert.ok((await sceneBriefing(studio, run)).includes("this one is redrawn from: source scene 2"));
  assert.match(taskPrompt(short, run, { label: "1.1", title: scene!.title, from: 2 }), /redrawn from source scene 2[\s\S]*lay it out again for the vertical frame[\s\S]*new cues/);
  o.stop();
});

test("the server suggests scenes and builds the Short from the ones picked", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = await builtVideo(studio, o);
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const post = async (url: string, body: unknown) => {
    const res = await fetch(`${server.url}${url}`, { method: "POST", headers: { "content-type": "application/json", "x-studio": "1" }, body: JSON.stringify(body) });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    const snap = (await (await fetch(`${server.url}/api/projects/${long.slug}`)).json()) as any;
    assert.ok(snap.sceneSources.length >= 2);
    assert.deepEqual([snap.fromScenes, snap.fromScenesMax], [[], 12]);
    assert.equal((await post(`/api/projects/${long.slug}/shorts/suggest-scenes`, { title: "x", lengthSec: 30 })).status, 400);
    const suggested = await post(`/api/projects/${long.slug}/shorts/suggest-scenes`, { title: "Why the second microphone matters", lengthSec: 30 });
    assert.equal(suggested.status, 200);
    const made = await post(`/api/projects/${long.slug}/shorts/from-scenes`, { title: "Why the second microphone matters", lengthSec: 30, sceneIds: suggested.data.sceneIds });
    assert.equal(made.status, 200);
    await o.idle();
    const short = (await (await fetch(`${server.url}/api/projects/${made.data.short}`)).json()) as any;
    assert.deepEqual([short.shortOf.slug, short.fromScenes.length, short.sceneSources, short.started], [long.slug, suggested.data.sceneIds.length, [], true]);
    assert.equal((await (await fetch(`${server.url}/api/projects/${long.slug}`)).json() as any).shorts.length, 1);
  } finally {
    o.stop();
    await server.close();
    studio.close();
  }
});
