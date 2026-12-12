import { test } from "node:test";
import assert from "node:assert/strict";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { createShortFromPrompt, createShorts } from "../packages/core/src/studio/shorts.js";
import { holdsLook, lookOf, waitsForLook } from "../packages/core/src/studio/shortLook.js";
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

test("a Short planned before the long video has a look waits for it, and takes it once the shared parts are approved", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const long = createProject(studio, { description: DESCRIPTION, targetDurationSec: 120 });
  o.startStage(long.id);
  await o.idle();
  // Planned with nothing said about the look: it uses the long video's.
  const [early, own] = await createShorts(studio, long.id, { count: 2, lengthSec: 30 });
  assert.deepEqual([early!.sharesLook, own!.sharesLook, holdsLook(studio, early!.id)], [1, 1, false]);
  for (const short of [early!, own!]) o.startStage(short.id);
  await o.idle();

  // Its outline approved first, it writes no bible of its own: it waits, and says for what.
  assert.equal(o.approveStage(early!.id).stage, "bible");
  await o.idle();
  assert.equal(waitsForLook(studio, early!.id), true);
  assert.equal(latestDocument(studio, early!.id, "bible"), undefined);
  assert.deepEqual(kinds(studio, early!.id), ["outline"]);
  assert.match(o.stageStatus(early!.id).waitingOn.join(" "), /style guide and shared parts are not approved yet/);
  assert.throws(() => o.startStage(early!.id), /waits until that video's style guide and shared parts are approved/);

  // The long video's bible alone is not a look: its shared parts are still to be built.
  assert.equal(o.approveStage(long.id).stage, "bible");
  await o.idle();
  assert.equal(o.approveStage(long.id).stage, "foundation");
  await o.idle();
  assert.deepEqual([lookOf(studio, long.id).ready, waitsForLook(studio, early!.id)], [false, true]);

  // A waiting Short can still be given a look of its own, and then writes its bible straight away.
  assert.equal(o.approveStage(own!.id).stage, "bible");
  assert.equal(o.useLongVideoLook(own!.id, false).sharesLook, 0);
  await o.idle();
  assert.equal(latestDocument(studio, own!.id, "bible")!.createdBy, "art-director");

  // With the shared parts approved, the waiting Short takes them and goes on by itself.
  o.approveStage(long.id);
  await o.idle();
  assert.deepEqual([lookOf(studio, long.id).ready, holdsLook(studio, early!.id), waitsForLook(studio, early!.id)], [true, true, false]);
  assert.deepEqual(listShared(studio, early!.id).map((s) => [s.name, s.status]), [["Guide", "approved"], ["TopicBadge", "approved"]]);
  assert.ok(!kinds(studio, early!.id).includes("bible") && !kinds(studio, early!.id).includes("foundation"), "it made neither a bible nor shared parts of its own");
  assert.notEqual(getProject(studio, early!.id).stage, "bible");
  assert.ok(kinds(studio, early!.id).length > 1, "and its words are being written");

  // Switched off when it is planned, a Short gets its own. Past the outline the choice is made by reopening it.
  const [plain] = await createShorts(studio, long.id, { count: 1, lengthSec: 30 }, undefined, { sharesLook: false });
  assert.equal(plain!.sharesLook, 0);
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
