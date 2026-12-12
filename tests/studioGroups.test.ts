import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { startServer, type StudioServer } from "../packages/server/src/server.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { checkNoCredits } from "../packages/core/src/studio/scenes/validate.js";
import { checkShortsRequest, parseShortIdeas, sampleShortIdeas, shortDescription } from "../packages/core/src/studio/shorts.js";
import { listAssets } from "../packages/core/src/studio/store/assets.js";
import { createGroup, groupLibrary } from "../packages/core/src/studio/store/groups.js";
import { listProjects } from "../packages/core/src/studio/store/projects.js";
import { splitSections } from "../packages/web/src/sections.js";
import { writeTestCard } from "./helpers/media.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

function client(server: StudioServer) {
  const call = async (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
    const isFile = body instanceof Uint8Array;
    const res = await fetch(server.url + url, {
      method,
      headers: { "x-studio": "1", ...(body !== undefined && !isFile ? { "content-type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : isFile ? Buffer.from(body) : JSON.stringify(body),
    });
    return { status: res.status, data: (await res.json()) as any };
  };
  const ok = async (method: string, url: string, body?: unknown, headers?: Record<string, string>) => {
    const res = await call(method, url, body, headers);
    assert.equal(res.status, 200, `${method} ${url}: ${JSON.stringify(res.data)}`);
    return res.data;
  };
  const upload = (slug: string, file: string) => ok("POST", `/api/projects/${slug}/assets`, new Uint8Array(fs.readFileSync(file)), { "x-file-name": path.basename(file), "content-type": "application/octet-stream" });
  return { call, ok, upload };
}

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

test("a project groups videos, and its shared assets reach every video in it", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok, upload } = client(server);
  try {
    assert.equal((await call("POST", "/api/groups", { name: "x" })).status, 400);
    const { slug: group } = await ok("POST", "/api/groups", { name: "Physics channel", description: "Short explainers" });
    const made = await ok("GET", `/api/groups/${group}`);
    assert.equal(made.group.name, "Physics channel");
    assert.deepEqual(made.videos, []);

    // A video made before anything is shared, in the project.
    const first = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9", groupId: group, start: false });
    const logo = path.join(studio.workspaceDir, "logo.png");
    writeTestCard(logo, 400, 250);
    const shared = await upload(made.librarySlug, logo);
    await ok("PATCH", `/api/assets/${shared.id}`, { label: "Channel logo", reference: { role: "style", note: "The colours" } });

    let snap = await ok("GET", `/api/projects/${first.slug}`);
    assert.equal(snap.group.slug, group);
    assert.equal(snap.assets.length, 1, "the video that was already there got its copy");
    assert.equal(snap.assets[0].label, "Channel logo", "what is said about a shared asset is said in its copies");
    assert.equal(snap.assets[0].reference.role, "style");
    assert.equal(snap.assets[0].fromShared, true);
    assert.notEqual(snap.assets[0].id, shared.id, "a copy, kept in the video's own folder");
    assert.ok(fs.existsSync(path.join(studio.projectDir(first.slug), snap.assets[0].path)));

    // A video made afterwards starts with it, before its outline is written.
    const second = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9", groupId: group, start: false });
    snap = await ok("GET", `/api/projects/${second.slug}`);
    assert.equal(snap.assets.length, 1);
    assert.equal(snap.assets[0].reference.note, "The colours");

    // Taken out of one video, it stays out when something else is shared.
    await ok("DELETE", `/api/assets/${snap.assets[0].id}`);
    const card = path.join(studio.workspaceDir, "card.png");
    writeTestCard(card, 300, 300);
    await upload(made.librarySlug, card);
    assert.deepEqual((await ok("GET", `/api/projects/${second.slug}`)).assets.map((a: any) => a.label), ["card"]);
    assert.equal((await ok("GET", `/api/projects/${first.slug}`)).assets.length, 2);

    // The lists: the library is not a video, and a project says what is in it.
    const all = await ok("GET", "/api/projects");
    assert.equal(all.projects.length, 2);
    assert.deepEqual(all.groups.map((g: any) => [g.name, g.videos, g.sharedAssets]), [["Physics channel", 2, 2]]);
    assert.equal(listProjects(studio).length, 2);

    // A video in no project can take a file from anywhere, and can be moved in.
    const loose = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9", start: false });
    const { sources } = await ok("GET", `/api/projects/${loose.slug}/sources`);
    const library = sources.find((s: any) => s.shared);
    assert.equal(library.name, "Files of the project Physics channel");
    assert.equal(library.assets.length, 2);
    await ok("POST", `/api/projects/${loose.slug}/assets/copy`, { assetIds: [library.assets[0].id] });
    assert.equal((await ok("GET", `/api/projects/${loose.slug}`)).assets.length, 1);
    await ok("POST", `/api/projects/${loose.slug}/move`, { group });
    snap = await ok("GET", `/api/projects/${loose.slug}`);
    assert.equal(snap.group.slug, group);
    assert.equal(snap.assets.length, 2, "moving in brings the rest of the shared assets, and no file twice");

    // Removing a project keeps its videos.
    await ok("DELETE", `/api/groups/${group}`);
    assert.equal((await call("GET", `/api/groups/${group}`)).status, 404);
    snap = await ok("GET", `/api/projects/${first.slug}`);
    assert.equal(snap.group, null);
    assert.equal(snap.assets.length, 2);
  } finally {
    await server.close();
    studio.close();
  }
});

test("a video can wait for its files: nothing is written until it is started", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { ok } = client(server);
  try {
    const { slug } = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9", start: false });
    await o.idle();
    let snap = await ok("GET", `/api/projects/${slug}`);
    assert.equal(snap.started, false);
    assert.equal(snap.runs.length, 0);
    assert.equal(snap.documents.outline, null);
    assert.equal((await ok("GET", "/api/projects")).projects[0].started, false);

    await ok("POST", `/api/projects/${slug}/stage/start`, {});
    await o.idle();
    snap = await ok("GET", `/api/projects/${slug}`);
    assert.equal(snap.started, true);
    assert.match(snap.documents.outline.markdown, /noise-cancelling/);

    // Left out, a new video starts straight away as before.
    const { slug: other } = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9" });
    await o.idle();
    assert.equal((await ok("GET", `/api/projects/${other}`)).started, true);
  } finally {
    await server.close();
    studio.close();
  }
});

test("Shorts are planned from a video's description, as many and as long as asked", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok, upload } = client(server);
  try {
    const group = createGroup(studio, { name: "Sound" });
    groupLibrary(studio, group.id);
    // A mistake in the Shorts leaves no video behind.
    assert.equal((await call("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", shorts: { count: 0, lengthSec: 30 } })).status, 400);
    assert.equal((await call("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", shorts: { count: 2, lengthSec: 600 } })).status, 400);
    assert.equal(listProjects(studio).length, 0);

    const made = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", groupId: group.slug, start: false, shorts: { count: 3, lengthSec: 30 } });
    assert.equal(made.shorts.length, 3);
    let snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.equal(snap.shorts.length, 3);
    for (const short of snap.shorts) {
      assert.equal(short.aspect, "9:16");
      assert.equal(short.targetDurationSec, 30);
      assert.equal(short.groupId, group.id);
      assert.equal(short.started, false, "created with the video, and waiting like it");
    }
    assert.equal(new Set(snap.shorts.map((s: any) => s.title)).size, 3, "each takes its own angle");
    const short = await ok("GET", `/api/projects/${made.shorts[0]}`);
    assert.equal(short.shortOf.slug, made.slug);
    assert.match(short.project.description, /YouTube Short of 30 seconds/);
    assert.match(short.project.description, /noise-cancelling headphones/);

    // Asked for later, on the video's own page: they carry the video's files, and start by default.
    const card = path.join(studio.workspaceDir, "card.png");
    writeTestCard(card, 300, 300);
    await upload(made.slug, card);
    const more = await ok("POST", `/api/projects/${made.slug}/shorts`, { count: 1, lengthSec: 45 });
    await o.idle();
    const later = await ok("GET", `/api/projects/${more.shorts[0]}`);
    assert.equal(later.project.targetDurationSec, 45);
    assert.equal(later.assets.length, 1);
    assert.equal(later.started, true);
    assert.equal((await ok("GET", `/api/projects/${made.slug}`)).shorts.length, 4);
    assert.equal((await call("POST", `/api/projects/${made.slug}/shorts`, { count: 11, lengthSec: 45 })).status, 400);
  } finally {
    await server.close();
    studio.close();
  }
});

test("a plan for Shorts is read from Claude's answer", () => {
  assert.deepEqual(checkShortsRequest({ count: 3, lengthSec: 45 }), { count: 3, lengthSec: 45 });
  assert.throws(() => checkShortsRequest({ count: 2.5, lengthSec: 45 }), /whole number from 1 to 10/);
  assert.throws(() => checkShortsRequest({ count: 2, lengthSec: 10 }), /from 15 to 180 seconds/);

  const answer = 'Here they are:\n```json\n{"shorts": [{"title": "Silence is a sound", "angle": "The one fact: the headphones add sound.", "hook": "Your headphones are singing."}, {"title": "", "angle": "no title"}, {"title": "Why voices get through", "angle": "High notes are too fast to cancel.", "hook": "It cannot hear you coming."}, {"title": "Extra", "angle": "More than was asked for."}]}\n```';
  const ideas = parseShortIdeas(answer, 2);
  assert.deepEqual(ideas.map((i) => i.title), ["Silence is a sound", "Why voices get through"]);
  assert.throws(() => parseShortIdeas("I would make three.", 3), /did not plan any Shorts/);
  assert.equal(sampleShortIdeas("Tides", 7).length, 7);

  const text = shortDescription(ideas[0]!, 30, { title: "Headphones", description: DESCRIPTION });
  assert.match(text, /^A YouTube Short of 30 seconds/);
  assert.match(text, /Your headphones are singing\./);
  assert.ok(text.endsWith(DESCRIPTION));
});

test("every rendered scene of a chapter is approved in one go", async () => {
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
    let snap = await ok("GET", at);
    const [one, two] = snap.chapters;
    assert.equal((await call("POST", `/api/chapters/${one.id}/approve-scenes`, {})).status, 400, "nothing is rendered yet");
    await ok("POST", `${at}/stage/approve`, {});
    await o.idle();
    snap = await ok("GET", at);
    const inOne = snap.scenes.filter((s: any) => s.chapterId === one.id);
    // One scene of the chapter is sent back: it is not waiting for review, so it is left alone.
    await ok("POST", `/api/scenes/${inOne[0].id}/approve`, {});
    assert.equal((await ok("POST", `/api/chapters/${one.id}/approve-scenes`, {})).approved, inOne.length - 1);
    snap = await ok("GET", at);
    assert.ok(snap.scenes.filter((s: any) => s.chapterId === one.id).every((s: any) => s.status === "approved"));
    assert.ok(snap.scenes.filter((s: any) => s.chapterId === two.id).every((s: any) => s.status === "needs_review"), "the other chapter is untouched");
    assert.equal((await call("POST", `/api/chapters/${one.id}/approve-scenes`, {})).status, 400);
    await ok("POST", `/api/chapters/${two.id}/approve-scenes`, {});
    assert.equal((await ok("POST", `${at}/stage/approve`, {})).stage, "assembly");
  } finally {
    await server.close();
    studio.close();
  }
});

test("an overlay that credits the person's image or says it is AI-generated is refused", () => {
  const spec = (type: string, texts: string[]) => ({ type, overlays: texts.map((text) => ({ kind: "label", text })) }) as any;
  for (const text of ["Image: AI generated", "AI-generated", "Credit: NASA", "Source: Wikipedia", "© 2024 Studio", "Photo by Jane", "Courtesy of ESA", "Made with Midjourney"]) {
    assert.equal(checkNoCredits(spec("illustration", [text])).length, 1, text);
  }
  for (const text of ["Light source: the sun", "Credit card", "The lens", "Open source", "Image sensor", "Generated by the turbine"]) {
    assert.equal(checkNoCredits(spec("footage", [text])).length, 0, text);
  }
  assert.match(checkNoCredits(spec("footage", ["Credit: NASA"]))[0]!, /shown as they are/);
  // Only where the person's own files are the picture, and not when their note asks for a credit.
  assert.equal(checkNoCredits(spec("remotion-2d", ["Credit: NASA"])).length, 0);
  assert.equal(checkNoCredits(spec("illustration", ["Credit: NASA"]), "Please add a credit to NASA").length, 0);
  assert.equal(checkNoCredits({ type: "illustration", overlays: [{ kind: "text-card", title: "The engine", body: "Source: Rolls-Royce" }, { kind: "arrow" }] } as any).length, 0, "only a line that is a credit by itself");
});

test("a long planning document is cut into sections at its headings", () => {
  const doc = ["# The video", "", "## Promise", "- Viewer: adults", "", "## Premise", "One paragraph.", "", "```", "## not a heading", "```", "", "## Chapter 1: The hum", "### Beats", "- one", ""].join("\n");
  const { intro, sections } = splitSections(doc);
  assert.equal(intro, "", "the document's own title is not repeated");
  assert.deepEqual(sections.map((s) => s.title), ["Promise", "Premise", "Chapter 1: The hum"]);
  assert.match(sections[1]!.body, /## not a heading/);
  assert.match(sections[2]!.body, /### Beats/);
  assert.deepEqual(splitSections("Just a paragraph.\n\nAnd another."), { intro: "Just a paragraph.\n\nAnd another.", sections: [] });
  // Text before the first heading is kept, and a document with one level of heading is cut at it.
  const flat = splitSections("An opening line.\n\n# Voice\nWarm.\n\n# Look\nFlat.");
  assert.equal(flat.intro, "An opening line.");
  assert.deepEqual(flat.sections, [{ title: "Voice", body: "Warm." }, { title: "Look", body: "Flat." }]);
});
