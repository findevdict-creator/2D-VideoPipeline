import { test } from "node:test";
import assert from "node:assert/strict";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { createShortFromPrompt, createShorts } from "../packages/core/src/studio/shorts.js";
import { holdsLook, lookOf } from "../packages/core/src/studio/shortLook.js";
import { latestDocument, readDocument } from "../packages/core/src/studio/store/documents.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { listRuns } from "../packages/core/src/studio/store/runs.js";
import { listScenes } from "../packages/core/src/studio/store/scenes.js";
import { findShared, listShared, readShared, sharedVersions } from "../packages/core/src/studio/store/shared.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { startServer } from "../packages/server/src/server.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound, told by a presenter character.";

/** A long video planned up to its scenes, with a shared component and a character built and approved. */
async function longVideo(studio: Studio, o: NoRenderOrchestrator) {
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 120 });
  o.startStage(project.id);
  await o.idle();
  for (const stage of ["bible", "foundation", "chapters"]) {
    assert.equal(o.approveStage(project.id).stage, stage);
    await o.idle();
  }
  return getProject(studio, project.id);
}

const kinds = (studio: Studio, id: string) => listRuns(studio, id).map((r) => r.targetKind);

test("a Short written from a prompt uses the long video's bible, colours and shared parts, and skips its own", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = await longVideo(studio, o);
  assert.equal(o.approveStage(long.id).stage, "scenes");
  await o.idle();
  assert.deepEqual(lookOf(studio, long.id), { ready: true, parts: 2 });

  await assert.rejects(createShortFromPrompt(studio, long.id, { prompt: "too short", lengthSec: 30 }), /at least a sentence/);
  await assert.rejects(createShortFromPrompt(studio, long.id, { prompt: "Why the second microphone matters most.", lengthSec: 5 }), /15 to 180 seconds/);

  const short = await createShortFromPrompt(studio, long.id, { prompt: "Make a short about why the second microphone is the one that matters. End on the silence.", lengthSec: 30 });
  assert.equal(short.shortOf, long.id);
  assert.equal(short.aspect, "9:16");
  assert.equal(short.targetDurationSec, 30);
  assert.equal(short.sharesLook, 1);
  assert.equal(short.title, "Why the second microphone is the one that matters");
  assert.match(short.description, /second microphone[\s\S]*How noise-cancelling headphones/);
  await assert.rejects(createShortFromPrompt(studio, short.id, { prompt: "Another one from this Short, please.", lengthSec: 30 }), /itself a Short/);

  // The look is there before anything is written: the bible, the colours, and each part as an approved copy.
  assert.equal(holdsLook(studio, short.id), true);
  assert.equal(readDocument(studio, latestDocument(studio, short.id, "bible")!), readDocument(studio, latestDocument(studio, long.id, "bible")!));
  assert.deepEqual({ ...short.settings.theme, locked: true }, { ...long.settings.theme, locked: true });
  assert.equal(short.settings.theme.locked, true, "so nothing picks other colours for it");
  const parts = listShared(studio, short.id);
  assert.deepEqual(parts.map((s) => [s.name, s.kind, s.status]), [["Guide", "character", "approved"], ["TopicBadge", "component", "approved"]]);
  assert.equal(readShared(studio, short.id, "TopicBadge"), readShared(studio, long.id, "TopicBadge"));
  assert.equal(parts[0]!.fromAssetId, findShared(studio, long.id, "Guide")!.id);

  // Its outline is written, and approving it goes straight to the scene list: no bible run, no shared parts built.
  o.startStage(short.id);
  await o.idle();
  assert.equal(o.approveStage(short.id).stage, "chapters");
  await o.idle();
  assert.deepEqual(kinds(studio, short.id).sort(), ["chapter", "outline"]);
  assert.ok(listScenes(studio, short.id).length > 0);
  assert.equal(o.approveStage(short.id).stage, "scenes");
  await o.idle();
  const scenes = listScenes(studio, short.id);
  assert.ok(scenes.every((s) => s.status === "needs_review"), scenes.map((s) => s.status).join());
  o.stop();
});

test("a Short planned without the look, or before the long video has one, gets its own", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = createProject(studio, { description: DESCRIPTION, targetDurationSec: 120 });
  // Asked to share while the long video has no bible: the Short writes its own.
  const [early] = await createShorts(studio, long.id, { count: 1, lengthSec: 30 }, undefined, { sharesLook: true });
  assert.equal(early!.sharesLook, 1);
  assert.equal(holdsLook(studio, early!.id), false);
  o.startStage(early!.id);
  await o.idle();
  assert.equal(o.approveStage(early!.id).stage, "bible");
  await o.idle();
  assert.equal(latestDocument(studio, early!.id, "bible")!.createdBy, "art-director");

  const [plain] = await createShorts(studio, long.id, { count: 1, lengthSec: 30 });
  assert.equal(plain!.sharesLook, 0);

  // Switched at the outline, either way; not after it.
  assert.throws(() => o.useLongVideoLook(early!.id, false), /Reopen its outline/);
  assert.equal(o.useLongVideoLook(plain!.id, true).sharesLook, 1);
  assert.equal(o.useLongVideoLook(plain!.id, false).sharesLook, 0);
  assert.throws(() => o.useLongVideoLook(long.id, true), /Only a Short/);
  o.stop();
});

test("an approved shared part can be changed: its scenes are rendered again, in the long video and in Shorts that use its look", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = await longVideo(studio, o);
  o.approveStage(long.id);
  await o.idle();
  const short = await createShortFromPrompt(studio, long.id, { prompt: "Why the second microphone is the one that matters most.", lengthSec: 30 });
  o.startStage(short.id);
  await o.idle();
  o.approveStage(short.id);
  await o.idle();
  o.approveStage(short.id);
  await o.idle();
  for (const id of [long.id, short.id]) for (const scene of listScenes(studio, id)) o.approveScene(scene.id);
  const before = { long: o.rendered.length, guide: findShared(studio, long.id, "Guide")!.currentVersion };

  assert.throws(() => o.reviseShared(long.id, "TopicBadge", " "), /Say what should change/);
  assert.throws(() => o.reviseShared(long.id, "Nothing", "Bigger"), /no shared asset/);
  const run = o.reviseShared(long.id, "TopicBadge", "Make the badge wider");
  assert.equal(run.targetKind, "foundation");
  assert.throws(() => o.reviseShared(long.id, "Guide", "Taller"), /working on the shared parts/);
  await o.idle();

  // Only the one asked about got a new version.
  const badge = findShared(studio, long.id, "TopicBadge")!;
  assert.equal(badge.currentVersion, 2);
  assert.equal(badge.status, "needs_review");
  assert.equal(findShared(studio, long.id, "Guide")!.currentVersion, before.guide);
  assert.match(readShared(studio, long.id, "TopicBadge")!, /Make the badge wider/);

  // Every scene that draws it was rendered again and is back up for review with the new picture, approved ones included.
  const longScenes = listScenes(studio, long.id);
  assert.ok(longScenes.length > 0 && longScenes.every((s) => s.status === "needs_review"), longScenes.map((s) => s.status).join());
  for (const scene of longScenes) assert.ok(o.rendered.slice(before.long).includes(scene.id), `scene ${scene.title} was rendered again`);

  // The Short got the new version too, and its scenes were rendered again.
  const copy = findShared(studio, short.id, "TopicBadge")!;
  assert.equal(copy.currentVersion, 2);
  assert.equal(copy.status, "approved");
  assert.equal(copy.fromVersion, 2);
  assert.equal(readShared(studio, short.id, "TopicBadge"), readShared(studio, long.id, "TopicBadge"));
  const shortScenes = listScenes(studio, short.id);
  assert.ok(shortScenes.every((s) => s.status === "needs_review"));
  for (const scene of shortScenes) assert.ok(o.rendered.slice(before.long).includes(scene.id));

  // Approving the new version is one press and holds nothing back.
  o.approveSharedPart(long.id, "TopicBadge");
  assert.equal(findShared(studio, long.id, "TopicBadge")!.status, "approved");

  // A part changed in the Short itself is the Short's own from then on.
  o.reviseShared(short.id, "Guide", "Give the guide a hat");
  await o.idle();
  assert.equal(sharedVersions(studio, findShared(studio, short.id, "Guide")!.id).at(-1)!.createdBy, "foundation-builder");
  o.reviseShared(long.id, "Guide", "Longer arms");
  await o.idle();
  assert.match(readShared(studio, short.id, "Guide")!, /hat/);
  assert.doesNotMatch(readShared(studio, short.id, "Guide")!, /Longer arms/);

  // A finished video whose shared part changes waits for a new render.
  studio.db.run("UPDATE projects SET stage = 'done' WHERE id = ?", [long.id]);
  o.reviseShared(long.id, "TopicBadge", "Rounder corners");
  await o.idle();
  assert.equal(getProject(studio, long.id).stage, "assembly");
  o.stop();
});

test("the server makes a Short from a prompt and changes a shared part", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = await longVideo(studio, o);
  o.approveStage(long.id);
  await o.idle();
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const post = async (url: string, body: unknown) => {
    const res = await fetch(server.url + url, { method: "POST", headers: { "x-studio": "1", "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    assert.equal((await post(`/api/projects/${long.slug}/shorts/write`, { prompt: "short", lengthSec: 30 })).status, 400);
    const made = await post(`/api/projects/${long.slug}/shorts/write`, { prompt: "The one sound these headphones cannot erase, and why.", lengthSec: 45 });
    assert.equal(made.status, 200, JSON.stringify(made.data));
    assert.equal(made.data.sharesLook, true);
    await o.idle();
    const snap = (await (await fetch(`${server.url}/api/projects/${made.data.short}`, { headers: { "x-studio": "1" } })).json()) as any;
    assert.equal(snap.project.sharesLook, 1);
    assert.deepEqual(snap.look, { ready: true, parts: 2, held: true });
    assert.deepEqual(snap.shared.map((s: any) => [s.name, s.fromLongVideo]), [["Guide", true], ["TopicBadge", true]]);
    assert.ok(snap.documents.outline, "its outline was started straight away");

    const planned = await post(`/api/projects/${long.slug}/shorts`, { count: 1, lengthSec: 30, start: false, sharesLook: true });
    assert.equal(planned.status, 200);
    assert.equal(getProject(studio, planned.data.shorts[0]).sharesLook, 1);

    assert.equal((await post(`/api/projects/${long.slug}/shared/TopicBadge/revise`, { notes: "" })).status, 400);
    const revise = await post(`/api/projects/${long.slug}/shared/TopicBadge/revise`, { notes: "Bolder outline" });
    assert.equal(revise.status, 200, JSON.stringify(revise.data));
    await o.idle();
    assert.equal(findShared(studio, long.id, "TopicBadge")!.currentVersion, 2);
    assert.equal((await post(`/api/projects/${long.slug}/shared/TopicBadge/approve`, {})).status, 200);
    assert.equal(findShared(studio, long.id, "TopicBadge")!.status, "approved");
  } finally {
    o.stop();
    await server.close();
  }
});
