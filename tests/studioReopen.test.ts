import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { startServer, type StudioServer } from "../packages/server/src/server.js";
import { projectSnapshot } from "../packages/server/src/snapshot.js";
import { reopenInfo } from "../packages/core/src/studio/reopen.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { taskPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { approvedScript } from "../packages/core/src/studio/script.js";
import { importAsset, listAssets } from "../packages/core/src/studio/store/assets.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { latestDocument, listDocuments } from "../packages/core/src/studio/store/documents.js";
import { createProject, getProject, shortsOf, updateProject } from "../packages/core/src/studio/store/projects.js";
import { listRuns } from "../packages/core/src/studio/store/runs.js";
import { listScenes } from "../packages/core/src/studio/store/scenes.js";
import { listShared, sharedVersions } from "../packages/core/src/studio/store/shared.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { writeTestCard } from "./helpers/media.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";
const SCRIPT_FIRST = { settings: { script: { fullFirst: true } } };

/** A video planned all the way to its scene lists, with no scene built: outline, bible, shared components and script approved. */
async function plannedVideo(studio: Studio, o: NoRenderOrchestrator) {
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 360, settings: SCRIPT_FIRST.settings });
  o.startStage(project.id);
  await o.idle();
  for (const stage of ["script", "bible", "foundation", "chapters"]) {
    assert.equal(o.approveStage(project.id).stage, stage);
    await o.idle();
  }
  return project;
}

const status = (studio: Studio, projectId: string, kind: "outline" | "bible" | "script") => {
  const doc = latestDocument(studio, projectId, kind)!;
  return [doc.version, doc.status];
};

test("the outline can be reopened while no scene is built, and kept as it was", async () => {
  const studio = await tempStudio(SCRIPT_FIRST);
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 3;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = await plannedVideo(studio, o);
  assert.equal(listScenes(studio, project.id).length, 9);

  // The confirmation names what approving a new outline would have written again.
  let info = reopenInfo(studio, project.id);
  assert.deepEqual([info.allowed, info.reopened, info.redo], [true, false, ["the style guide", "1 shared part", "the script", "the scene lists of 3 chapters (9 scenes)"]]);
  assert.deepEqual(projectSnapshot(studio, o, project.slug).reopen, info);

  // Reopening removes nothing: the outline is a draft again and everything after it stays.
  assert.equal(o.reopenOutline(project.id).stage, "outline");
  assert.deepEqual(status(studio, project.id, "outline"), [1, "needs_review"]);
  assert.deepEqual(status(studio, project.id, "bible"), [1, "approved"]);
  assert.equal(approvedScript(studio, project.id)!.version, 1);
  assert.equal(listScenes(studio, project.id).length, 9);
  assert.deepEqual(o.stageStatus(project.id).waitingOn, []);
  info = reopenInfo(studio, project.id);
  assert.deepEqual([info.allowed, info.reopened, info.canKeep], [false, true, true]);
  assert.throws(() => o.reopenOutline(project.id), /already reopened/);

  // Nothing is written or built from the old outline in the meantime.
  const chapter = listChapters(studio, project.id)[0]!;
  assert.throws(() => o.reviseScript(project.id, "Shorter."), /outline of this video is reopened/);
  assert.throws(() => o.reviseChapter(chapter.id, "Shorter."), /outline of this video is reopened/);
  assert.throws(() => o.approveChapter(chapter.id), /after the outline/);
  assert.throws(() => o.buildScene(listScenes(studio, project.id)[0]!.id), /outline of this video is reopened/);

  // Kept as it was: the video is back where it stood, with no run and nothing changed.
  const runs = listRuns(studio, project.id).length;
  assert.equal(o.keepOutline(project.id).stage, "chapters");
  assert.deepEqual(status(studio, project.id, "outline"), [1, "approved"]);
  assert.equal(getProject(studio, project.id).reopened, null);
  assert.equal(listScenes(studio, project.id).length, 9);
  assert.equal(listRuns(studio, project.id).length, runs);
  assert.throws(() => o.keepOutline(project.id), /not reopened/);
  o.stop();
});

test("approving a reopened outline has the script, style guide, shared components and scene lists written again", async () => {
  const studio = await tempStudio(SCRIPT_FIRST);
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 3;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = await plannedVideo(studio, o);
  const picture = path.join(studio.workspaceDir, "pool.png");
  writeTestCard(picture, 300, 300);
  await importAsset(studio, project.id, picture, { label: "pool" });

  // Written again without notes: a new run in a session of its own, told that the outline was reopened, saves a new version.
  o.reopenOutline(project.id);
  o.startStage(project.id);
  await o.idle();
  const rewrite = listRuns(studio, project.id).filter((r) => r.targetKind === "outline")[0]!;
  assert.deepEqual([rewrite.task, rewrite.status, rewrite.payload.resumeFrom], ["build", "done", undefined]);
  assert.match(taskPrompt(getProject(studio, project.id), rewrite), /reopened it to have it written again/);
  assert.deepEqual(status(studio, project.id, "outline"), [2, "needs_review"]);
  assert.throws(() => o.keepOutline(project.id), /has been worked on/);
  assert.equal(o.approveStage(project.id).stage, "script");
  await o.idle();
  for (const stage of ["bible", "foundation", "chapters"]) {
    assert.equal(o.approveStage(project.id).stage, stage);
    await o.idle();
  }

  // Asking for changes writes the outline again, in the session that wrote it, with the person's notes.
  o.reopenOutline(project.id);
  updateProject(studio, project.id, { targetDurationSec: 200 });
  o.startStage(project.id, "Two chapters are enough.");
  await o.idle();
  const [revision, before] = listRuns(studio, project.id).filter((r) => r.targetKind === "outline");
  assert.deepEqual([revision!.task, revision!.payload.resumeFrom], ["revise", before!.claudeSessionId]);
  assert.deepEqual(status(studio, project.id, "outline"), [3, "needs_review"]);
  // The chapter the new outline leaves out is gone with its scene list; the others wait for the approval.
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.position), [1, 2]);
  assert.equal(listScenes(studio, project.id).length, 6);
  assert.equal(reopenInfo(studio, project.id).canKeep, false);
  assert.throws(() => o.keepOutline(project.id), /has been worked on since it was reopened/);

  // Approving it: the scene lists go, earlier versions of everything else stay, and the script is written again first.
  assert.equal(o.approveStage(project.id).stage, "script");
  assert.equal(getProject(studio, project.id).reopened, null);
  assert.equal(listScenes(studio, project.id).length, 0);
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.status), ["planned", "planned"]);
  assert.equal(approvedScript(studio, project.id), undefined);
  assert.deepEqual(listShared(studio, project.id).map((s) => [s.status, s.currentVersion, s.approvedVersion]), [["planned", 2, null]]);
  for (const run of listRuns(studio, project.id, { active: true })) o.cancel(run.id);
  await o.idle();
  assert.match(o.stageStatus(project.id).waitingOn.join(), /script has not been written again from the new outline yet/);
  o.startStage(project.id);
  await o.idle();
  assert.deepEqual(status(studio, project.id, "script"), [3, "needs_review"]);

  // Then the style guide, from the new script.
  assert.equal(o.approveStage(project.id).stage, "bible");
  await o.idle();
  assert.deepEqual(status(studio, project.id, "bible"), [3, "needs_review"]);
  assert.deepEqual(listDocuments(studio, project.id).filter((d) => d.kind === "bible").map((d) => d.status), ["superseded", "superseded", "needs_review"]);

  // Each later stage waits for its work to be done again, and does not pass on what the old outline left.
  assert.equal(o.approveStage(project.id).stage, "foundation");
  for (const run of listRuns(studio, project.id, { active: true })) o.cancel(run.id);
  await o.idle();
  assert.match(o.stageStatus(project.id).waitingOn.join(), /TopicBadge has not been built again from the new outline yet/);
  assert.throws(() => o.approveStage(project.id), /not ready to approve/);
  o.startStage(project.id);
  await o.idle();
  const badge = listShared(studio, project.id)[0]!;
  assert.deepEqual([badge.status, sharedVersions(studio, badge.id).map((v) => v.version)], ["needs_review", [1, 2, 3]]);

  assert.equal(o.approveStage(project.id).stage, "chapters");
  await o.idle();
  assert.equal(approvedScript(studio, project.id)!.sections.length, 2);
  assert.equal(listScenes(studio, project.id).length, 6);
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.status), ["script_review", "script_review"]);

  // What the person gave the video is as it was.
  assert.equal(getProject(studio, project.id).description, DESCRIPTION);
  assert.deepEqual(listAssets(studio, project.id).map((a) => a.label), ["pool"]);
  o.stop();
});

test("once a scene is built, the outline stays", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
  o.startStage(project.id);
  await o.idle();
  assert.equal(reopenInfo(studio, project.id).allowed, false, "at its outline there is nothing to reopen");
  assert.throws(() => o.reopenOutline(project.id), /ask for changes to it there/);
  while (getProject(studio, project.id).stage !== "scenes") {
    o.approveStage(project.id);
    await o.idle();
  }
  const info = reopenInfo(studio, project.id);
  assert.equal(info.allowed, false);
  assert.match(info.reason, /already built/);
  assert.throws(() => o.reopenOutline(project.id), /already built/);
  assert.equal(getProject(studio, project.id).stage, "scenes");
  o.stop();
});

function client(server: StudioServer) {
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(server.url + url, { method, headers: { "x-studio": "1", ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, data: (await res.json()) as any };
  };
  const ok = async (method: string, url: string, body?: unknown) => {
    const res = await call(method, url, body);
    assert.equal(res.status, 200, `${method} ${url}: ${JSON.stringify(res.data)}`);
    return res.data;
  };
  return { call, ok };
}

test("Short first: a held video's outline is reopened, its Shorts stay, and it is held again", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok } = client(server);
  try {
    const made = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", shortFirst: true, shorts: { count: 2, lengthSec: 45 } });
    await o.idle();
    assert.equal((await call("POST", `/api/projects/${made.slug}/outline/reopen`, {})).status, 400, "still at its outline");
    assert.equal((await ok("POST", `/api/projects/${made.slug}/stage/approve`, {})).shorts.length, 2);
    await o.idle();
    // Short first, the long video is held once its bible and shared parts are approved.
    for (const stage of ["foundation", "chapters"]) {
      assert.equal((await ok("POST", `/api/projects/${made.slug}/stage/approve`, {})).stage, stage);
      await o.idle();
    }
    const long = getProject(studio, made.slug);
    const shorts = () => shortsOf(studio, long.id).map((s) => [s.id, s.stage, latestDocument(studio, s.id, "outline")?.version]);
    const before = shorts();

    // The bible and the shared parts were written from the outline, so they are redone; the Shorts are named as staying.
    let snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.shortFirst, snap.reopen.allowed, snap.reopen.shorts], ["held", true, 2]);
    assert.equal((await ok("POST", `/api/projects/${made.slug}/outline/reopen`, {})).stage, "outline");
    snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.stage, snap.project.shortFirst, snap.documents.outline.status, snap.reopen.canKeep], ["outline", "waiting", "needs_review", true]);

    // Kept as it was, the video is on hold again.
    assert.equal((await ok("POST", `/api/projects/${made.slug}/outline/keep`, {})).stage, "chapters");
    assert.equal(getProject(studio, long.id).shortFirst, "held");

    // Changed and approved, its bible and shared parts are made again and it is then held again. The Shorts are not planned again.
    await ok("POST", `/api/projects/${made.slug}/outline/reopen`, {});
    await ok("POST", `/api/projects/${made.slug}/stage/start`, { notes: "Open on the airplane cabin." });
    await o.idle();
    assert.equal((await call("POST", `/api/projects/${made.slug}/outline/keep`, {})).status, 400);
    const approved = await ok("POST", `/api/projects/${made.slug}/stage/approve`, {});
    assert.deepEqual([approved.stage, approved.shorts], ["bible", undefined]);
    await o.idle();
    snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.shortFirst, snap.documents.outline.version, snap.documents.outline.status], ["waiting", 2, "approved"]);
    for (const stage of ["foundation", "chapters"]) {
      assert.equal((await ok("POST", `/api/projects/${made.slug}/stage/approve`, {})).stage, stage);
      await o.idle();
    }
    assert.equal(getProject(studio, long.id).shortFirst, "held");
    assert.deepEqual(shorts(), before);
  } finally {
    o.stop();
    await server.close();
    studio.close();
  }
});
