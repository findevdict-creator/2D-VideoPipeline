import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startServer, type StudioServer } from "../packages/server/src/server.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { findingNote, findingPlace } from "../packages/web/src/findings.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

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

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

test("a video can be archived and restored, or deleted with its files", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok } = client(server);
  try {
    const { slug: group } = await ok("POST", "/api/groups", { name: "Physics channel" });
    const keep = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9", groupId: group, start: false });
    const gone = await ok("POST", "/api/projects", { description: `${DESCRIPTION} Again.`, targetDurationSec: 60, aspect: "16:9", groupId: group, start: false });

    await ok("POST", `/api/projects/${keep.slug}/archive`, { archived: true });
    let home = await ok("GET", "/api/projects");
    assert.deepEqual(home.projects.map((p: any) => p.slug), [gone.slug], "an archived video leaves the list");
    assert.deepEqual(home.archived.map((p: any) => p.slug), [keep.slug]);
    assert.ok(home.archived[0].archivedAt);
    assert.equal((await ok("GET", `/api/groups/${group}`)).videos.length, 1, "and its project's list");
    assert.ok((await ok("GET", `/api/projects/${keep.slug}`)).project.archivedAt, "it can still be opened");
    assert.ok(fs.existsSync(studio.projectDir(keep.slug)), "nothing of it is removed");

    await ok("POST", `/api/projects/${keep.slug}/archive`, { archived: false });
    home = await ok("GET", "/api/projects");
    assert.equal(home.projects.length, 2);
    assert.equal(home.archived.length, 0);

    assert.ok(fs.existsSync(studio.projectDir(gone.slug)));
    const goneId: string = (await ok("GET", `/api/projects/${gone.slug}`)).project.id;
    await ok("DELETE", `/api/projects/${gone.slug}`);
    assert.ok(!fs.existsSync(studio.projectDir(gone.slug)), "its folder is removed");
    assert.equal((await call("GET", `/api/projects/${gone.slug}`)).status, 404);
    assert.deepEqual((await ok("GET", "/api/projects")).projects.map((p: any) => p.slug), [keep.slug]);
    assert.equal(studio.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM documents WHERE project_id = ?", [goneId])!.n, 0);
    assert.equal(studio.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM projects WHERE id = ?", [goneId])!.n, 0);

    // The hidden row that holds a project's shared assets is not a video.
    const { librarySlug } = await ok("GET", `/api/groups/${group}`);
    assert.equal((await call("DELETE", `/api/projects/${librarySlug}`)).status, 400);
    assert.equal((await call("POST", `/api/projects/${librarySlug}/archive`, {})).status, 400);
  } finally {
    await server.close();
    studio.close();
  }
});

test("a video Claude is working on is not archived or deleted", async () => {
  const studio = await tempStudio();
  const runner = new MockStudioRunner();
  const o = new NoRenderOrchestrator(studio, runner);
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok } = client(server);
  try {
    const { slug } = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9" });
    const busy = await call("DELETE", `/api/projects/${slug}`);
    await o.idle();
    // The outline may already be written by the time the request lands; when it was not, the request was refused.
    if (busy.status !== 200) {
      assert.equal(busy.status, 400);
      assert.match(busy.data.error, /still working/);
      await ok("DELETE", `/api/projects/${slug}`);
    }
    assert.equal((await ok("GET", "/api/projects")).projects.length, 0);
  } finally {
    await server.close();
    studio.close();
  }
});

test("every scene waiting for review is approved across the whole video, and a finding is sent on", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok } = client(server);
  try {
    const { slug } = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 120, aspect: "16:9" });
    const at = `/api/projects/${slug}`;
    await o.idle();
    for (const _ of ["outline", "bible", "foundation"]) {
      await ok("POST", `${at}/stage/approve`, {});
      await o.idle();
    }
    assert.equal((await call("POST", `${at}/approve-scenes`, {})).status, 400, "nothing is rendered yet");
    let snap = await ok("GET", at);

    // A finding about a scene that is only planned goes to its chapter's scene list.
    const planned = snap.scenes[0];
    const place = findingPlace(`${planned.label} ${planned.title}`, snap.scenes, snap.chapters)!;
    assert.equal(place.sceneId, planned.id);
    assert.equal((await call("POST", `${at}/findings/send`, { sceneId: planned.id, notes: " " })).status, 400);
    assert.equal((await call("POST", `${at}/findings/send`, { notes: "Too slow." })).status, 400);
    assert.equal((await ok("POST", `${at}/findings/send`, { sceneId: place.sceneId, chapterId: place.chapterId, notes: findingNote("1.1", "The term is not explained", "Say what it means") })).sent, "chapter");
    await o.idle();

    await ok("POST", `${at}/stage/approve`, {});
    await o.idle();
    snap = await ok("GET", at);
    assert.ok(snap.chapters.length > 1);
    const waiting = snap.scenes.filter((s: any) => s.status === "needs_review").length;
    assert.equal(waiting, snap.scenes.length);
    await ok("POST", `/api/scenes/${snap.scenes[0].id}/approve`, {});
    assert.equal((await ok("POST", `${at}/approve-scenes`, {})).approved, waiting - 1);
    snap = await ok("GET", at);
    assert.ok(snap.scenes.every((s: any) => s.status === "approved"));
    assert.equal((await call("POST", `${at}/approve-scenes`, {})).status, 400);

    // A finding about a scene that is built goes to the scene, which is built again and comes back for review.
    const last = snap.scenes[snap.scenes.length - 1];
    assert.equal((await ok("POST", `${at}/findings/send`, { sceneId: last.id, notes: "Ending: It wraps up for too long. Change: End on the answer." })).sent, "scene");
    await o.idle();
    snap = await ok("GET", at);
    const again = snap.scenes.find((s: any) => s.id === last.id);
    assert.equal(again.status, "needs_review");
    assert.ok(again.version > last.version);
  } finally {
    await server.close();
    studio.close();
  }
});

test("a finding's place is read as a scene, a chapter, or nothing", () => {
  const chapters = [
    { id: "c1", position: 1, title: "The problem with noise" },
    { id: "c2", position: 2, title: "Fighting sound with sound" },
  ];
  const scenes = [
    { id: "s1", chapterId: "c1", label: "1.1", title: "A loud cabin" },
    { id: "s2", chapterId: "c1", label: "1.2", title: "What sound is" },
    { id: "s3", chapterId: "c2", label: "2.1", title: "The counter-wave" },
  ];
  const at = (where: string) => findingPlace(where, scenes, chapters);
  assert.deepEqual(at("2.1 The counter-wave"), { sceneId: "s3", chapterId: "c2", name: "scene 2.1" });
  assert.equal(at("Scene 1.2")?.sceneId, "s2");
  assert.deepEqual(at("Chapter 2"), { chapterId: "c2", name: "chapter 2" });
  assert.equal(at("the middle of chapter 1")?.chapterId, "c1");
  assert.equal(at("Opening")?.sceneId, "s1");
  assert.equal(at("Ending")?.sceneId, "s3");
  assert.equal(at("In “What sound is”")?.sceneId, "s2");
  assert.equal(at("Fighting sound with sound")?.chapterId, "c2");
  assert.equal(at("9.9 Nowhere"), undefined);
  assert.equal(at("Throughout"), undefined);
  assert.equal(at(""), undefined);
  assert.equal(findingNote("2.1 The counter-wave", "The term is not explained", "Say what it means."), "2.1 The counter-wave: The term is not explained. Change: Say what it means.");
  assert.equal(findingNote("Opening", "Slow."), "Opening: Slow.");
});
