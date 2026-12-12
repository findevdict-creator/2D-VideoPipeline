import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { startServer, type StudioServer } from "../packages/server/src/server.js";
import { grayPng } from "../packages/core/src/studio/renderers/gpu.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { importAsset, listAssets } from "../packages/core/src/studio/store/assets.js";
import { syncAllShorts } from "../packages/core/src/studio/store/groups.js";
import { createProject, getProject, listProjects, shortsOf } from "../packages/core/src/studio/store/projects.js";
import { listRuns } from "../packages/core/src/studio/store/runs.js";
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

const PARAGRAPH = "Tide pools are small worlds that refill twice a day, and every animal in them has a way to wait out the dry hours between one tide and the next. ";
const ARTICLE = `<!doctype html><html><head><title>Tide pools</title></head><body><article><h1>How tide pools survive the dry hours</h1><p>${PARAGRAPH.repeat(6)}</p></article></body></html>`;

async function fakeWeb() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const send = (status: number, type: string, body: string | Buffer) => res.writeHead(status, { "content-type": type }).end(body);
    if (url.pathname === "/tide-pools") return send(200, "text/html; charset=utf-8", ARTICLE);
    if (url.pathname === "/limpet.png") return send(200, "image/png", grayPng(64, 36, [20, 90, 200]));
    if (url.pathname === "/crab.png") return send(200, "image/png", grayPng(48, 48, [90, 200, 20]));
    return send(404, "text/plain", "nothing");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}

const DESCRIPTION = "How the animals of a tide pool get through low tide.";
const card = (studio: { workspaceDir: string }, name: string, size: number) => {
  const file = path.join(studio.workspaceDir, name);
  writeTestCard(file, size, size);
  return file;
};

test("a Short takes its long video's research and assets, including what is added later", async () => {
  const web = await fakeWeb();
  const studio = await tempStudio();
  const runner = new MockStudioRunner();
  runner.researchItems = [
    { kind: "article", url: `${web.base}/tide-pools`, title: "How tide pools survive", why: "Explains the three ways animals wait out low tide." },
    { kind: "image", url: `${web.base}/limpet.png`, title: "A limpet on its scar", why: "Shows the scar the narration talks about.", licence: "CC BY-SA 4.0", creator: "Ines Okafor" },
    { kind: "image", url: `${web.base}/crab.png`, title: "A crab under weed", why: "Shows where the crab waits.", licence: "Public domain" },
  ];
  const o = new NoRenderOrchestrator(studio, runner);
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok, upload } = client(server);
  try {
    // The Shorts are planned first, with nothing in the long video yet: the case that used to leave them empty.
    const made = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", start: false, shorts: { count: 2, lengthSec: 30 } });
    const [first, second] = made.shorts as [string, string];
    assert.equal((await ok("GET", `/api/projects/${first}`)).assets.length, 0);

    // A file added to the long video afterwards reaches both Shorts.
    await upload(made.slug, card(studio, "pool.png", 300));
    for (const slug of [first, second]) assert.deepEqual((await ok("GET", `/api/projects/${slug}`)).assets.map((a: any) => a.label), ["pool"]);

    // So does research: what is imported, and the brief once it is kept.
    await ok("POST", `/api/projects/${made.slug}/research`, { focus: "limpets" });
    await o.idle();
    let long = await ok("GET", `/api/projects/${made.slug}`);
    const pick = (title: string) => long.research.found.items.find((i: any) => i.title === title).id;
    await ok("POST", `/api/projects/${made.slug}/research/import`, { items: [pick("How tide pools survive"), pick("A limpet on its scar")] });
    await ok("POST", `/api/projects/${made.slug}/research/brief`, {});
    let short = await ok("GET", `/api/projects/${first}`);
    const labels = (snap: any) => snap.assets.map((a: any) => a.label).sort();
    assert.deepEqual(labels(short), ["A limpet on its scar", "How tide pools survive the dry hours", "Research brief", "pool"]);
    assert.equal(short.assets.find((a: any) => a.label === "A limpet on its scar").research.licence, "CC BY-SA 4.0", "where it came from is kept with the copy");
    assert.equal(short.assets.find((a: any) => a.label === "Research brief").use, "source");

    // The Short's Research tab is the long video's research, with its own copies marked as imported.
    assert.equal(short.research.from.slug, made.slug);
    assert.equal(short.research.found.focus, "limpets");
    assert.equal(short.research.found.briefKept, true);
    assert.deepEqual(short.research.found.items.map((i: any) => i.status), ["imported", "imported", "proposed"]);
    const own = new Set(short.assets.map((a: any) => a.id));
    assert.ok(short.research.found.items.filter((i: any) => i.status === "imported").every((i: any) => own.has(i.assetId)));

    // Imported from a Short, it lands in the long video and from there in every Short.
    const done = await ok("POST", `/api/projects/${first}/research/import`, { items: [short.research.found.items[2].id] });
    assert.equal(done.added.length, 1);
    long = await ok("GET", `/api/projects/${made.slug}`);
    assert.ok(labels(long).includes("A crab under weed"));
    for (const slug of [first, second]) assert.ok(labels(await ok("GET", `/api/projects/${slug}`)).includes("A crab under weed"), slug);
    // Research asked for from a Short is done for the long video.
    await ok("POST", `/api/projects/${second}/research`, { focus: "crabs" });
    await o.idle();
    assert.equal((await ok("GET", `/api/projects/${made.slug}`)).research.found.focus, "crabs");
    assert.equal(listRuns(studio, getProject(studio, second).id, {}).filter((r) => r.targetKind === "research").length, 0);

    // What the person takes out of a Short stays out, while the other Short keeps it.
    short = await ok("GET", `/api/projects/${first}`);
    await ok("DELETE", `/api/assets/${short.assets.find((a: any) => a.label === "pool").id}`);
    await upload(made.slug, card(studio, "rock.png", 200));
    assert.deepEqual([labels(await ok("GET", `/api/projects/${first}`)).includes("pool"), labels(await ok("GET", `/api/projects/${first}`)).includes("rock")], [false, true]);
    assert.ok(labels(await ok("GET", `/api/projects/${second}`)).includes("pool"));

    // A file that reaches the long video without the page, such as one a run adds, is brought over before the Short's next run.
    await importAsset(studio, getProject(studio, made.slug).id, card(studio, "late.png", 120), { label: "late" });
    // The Short's outline waits, like the long video's, until the research they share is decided.
    const waits = await call("POST", `/api/projects/${second}/stage/start`, {});
    assert.equal(waits.status, 400);
    assert.match(waits.data.error, /Research is not decided yet/);
    await ok("POST", `/api/projects/${second}/research/brief`, {});
    await ok("POST", `/api/projects/${second}/stage/start`, {});
    await o.idle();
    assert.ok(labels(await ok("GET", `/api/projects/${second}`)).includes("late"));
  } finally {
    await server.close();
    studio.close();
    await web.close();
  }
});

test("Shorts live inside their long video: they are not listed apart, and are archived and deleted with it", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok } = client(server);
  try {
    const { slug: group } = await ok("POST", "/api/groups", { name: "Shore life" });
    const { slug: other } = await ok("POST", "/api/groups", { name: "Elsewhere" });
    const made = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", groupId: group, start: false, shorts: { count: 3, lengthSec: 30 } });
    const long = getProject(studio, made.slug);

    // One item in every list, which says how many Shorts are inside it.
    let home = await ok("GET", "/api/projects");
    assert.deepEqual(home.projects.map((p: any) => [p.slug, p.shortCount]), [[made.slug, 3]]);
    assert.deepEqual([home.groups.find((g: any) => g.slug === group).videos, home.groups.find((g: any) => g.slug === group).shorts], [1, 3]);
    assert.deepEqual((await ok("GET", `/api/groups/${group}`)).videos.map((v: any) => v.slug), [made.slug]);
    assert.equal(listProjects(studio).length, 1);
    // The Shorts come with it, so a list can show them beneath it and open each one.
    assert.deepEqual(home.projects[0].shortList.map((v: any) => [v.slug, v.shortOf]), made.shorts.map((slug: string) => [slug, long.id]));
    assert.deepEqual((await ok("GET", `/api/groups/${group}`)).videos[0].shortList.map((v: any) => v.slug), made.shorts);
    assert.equal((await ok("GET", `/api/projects/${made.slug}`)).shorts.length, 3);

    // A Short goes where its long video goes, and is not moved by itself.
    assert.equal((await call("POST", `/api/projects/${made.shorts[0]}/move`, { group: other })).status, 400);
    await ok("POST", `/api/projects/${made.slug}/move`, { group: other });
    assert.ok(shortsOf(studio, long.id).every((s) => s.groupId === getProject(studio, made.slug).groupId));
    assert.deepEqual((await ok("GET", `/api/groups/${group}`)).videos, []);

    // A Short put away by itself is the one Short the archive lists, so it can be brought back.
    await ok("POST", `/api/projects/${made.shorts[0]}/archive`, { archived: true });
    home = await ok("GET", "/api/projects");
    assert.deepEqual([home.projects[0].shortCount, home.archived.map((p: any) => p.slug)], [2, [made.shorts[0]]]);

    // Archiving the long video takes the rest with it, as one item, and restoring brings back those that went with it.
    await ok("POST", `/api/projects/${made.slug}/archive`, { archived: true });
    home = await ok("GET", "/api/projects");
    assert.deepEqual([home.projects.length, home.archived.map((p: any) => p.slug)], [0, [made.slug]]);
    assert.equal((await call("POST", `/api/projects/${made.shorts[1]}/archive`, { archived: false })).status, 400, "a Short comes back with its long video");
    await ok("POST", `/api/projects/${made.slug}/archive`, { archived: false });
    home = await ok("GET", "/api/projects");
    assert.deepEqual([home.projects[0].shortCount, home.archived.map((p: any) => p.slug)], [2, [made.shorts[0]]]);

    // Deleting a Short leaves the rest. Deleting the long video removes every Short with it, archived or not, and their files.
    await ok("DELETE", `/api/projects/${made.shorts[1]}`);
    assert.equal((await ok("GET", `/api/projects/${made.slug}`)).shorts.length, 1);
    const folders = [made.slug, made.shorts[0], made.shorts[2]].map((slug) => studio.projectDir(slug));
    assert.ok(folders.every((dir) => fs.existsSync(dir)));
    await ok("DELETE", `/api/projects/${made.slug}`);
    assert.ok(folders.every((dir) => !fs.existsSync(dir)));
    assert.equal(studio.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM projects WHERE kind = 'video'")!.n, 0);
  } finally {
    await server.close();
    studio.close();
  }
});

test("a Short made before Shorts took assets this way is caught up when the studio starts", async () => {
  const studio = await tempStudio();
  try {
    const long = createProject(studio, { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9" });
    const short = createProject(studio, { description: `A Short about ${DESCRIPTION}`, targetDurationSec: 30, aspect: "9:16" }, { shortOf: long.id, shortIdea: "The limpet's scar." });
    await importAsset(studio, long.id, card(studio, "pool.png", 300), { label: "pool" });
    assert.equal(listAssets(studio, short.id).length, 0);
    assert.deepEqual((await syncAllShorts(studio)).map((a) => [a.projectId, a.label]), [[short.id, "pool"]]);
    assert.deepEqual(await syncAllShorts(studio), [], "nothing is copied twice");
  } finally {
    studio.close();
  }
});

test("Short first: the long video makes its bible and shared parts for the Shorts, then waits until the full video is asked for", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok, upload } = client(server);
  try {
    assert.equal((await call("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 30, aspect: "9:16", shortFirst: true })).status, 400, "a vertical video is not made Short first");
    const made = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 180, aspect: "16:9", shortFirst: true, shorts: { count: 2, lengthSec: 45 } });
    assert.deepEqual(made.shorts, [], "no Short is planned before there is an outline");
    await upload(made.slug, card(studio, "pool.png", 300));
    await o.idle();
    let snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.stage, snap.project.shortFirst, snap.shorts.length, Boolean(snap.documents.outline)], ["outline", "waiting", 0, true]);

    // Approving the outline plans the Shorts from it and starts them. The long video goes on to its bible and shared parts only.
    const approved = await ok("POST", `/api/projects/${made.slug}/stage/approve`, {});
    assert.equal(approved.shorts.length, 2);
    await o.idle();
    snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.stage, snap.project.shortFirst, snap.documents.outline.status, Boolean(snap.documents.bible)], ["bible", "waiting", "approved", true]);
    for (const short of snap.shorts) assert.deepEqual([short.aspect, short.targetDurationSec, short.started], ["9:16", 45, true]);
    assert.deepEqual((await ok("GET", `/api/projects/${approved.shorts[0]}`)).assets.map((a: any) => a.label), ["pool"]);

    // A Short whose outline is approved before then waits for the long video's look instead of drawing its own.
    assert.equal((await ok("POST", `/api/projects/${approved.shorts[0]}/stage/approve`, {})).stage, "bible");
    await o.idle();
    let short = await ok("GET", `/api/projects/${approved.shorts[0]}`);
    assert.deepEqual([short.project.sharesLook, short.documents.bible, short.look.held], [1, null, false]);
    assert.match(short.stage.waitingOn.join(" "), /style guide and shared parts are not approved yet/);

    // With the bible and the shared parts approved, the long video is on hold and the waiting Short has its look.
    assert.equal((await ok("POST", `/api/projects/${made.slug}/stage/approve`, {})).stage, "foundation");
    await o.idle();
    const settled = await ok("POST", `/api/projects/${made.slug}/stage/approve`, {});
    assert.equal(settled.shorts, undefined, "the Shorts are not planned a second time");
    await o.idle();
    snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.shortFirst, snap.look.ready, snap.shorts.length], ["held", true, 2]);
    assert.ok(!["outline", "bible", "foundation"].includes(snap.project.stage));
    assert.deepEqual([...new Set(snap.runs.map((r: any) => r.targetKind))].sort(), ["bible", "foundation", "outline"], "none of the long video's words are written");
    short = await ok("GET", `/api/projects/${approved.shorts[0]}`);
    assert.deepEqual([short.look.held, short.documents.bible.status], [true, "approved"]);
    assert.notEqual(short.project.stage, "bible");
    assert.equal((await ok("GET", "/api/projects")).projects[0].shortFirst, "held");
    const refused = await call("POST", `/api/projects/${made.slug}/stage/start`, {});
    assert.notEqual(refused.status, 200);
    assert.match(refused.data.error, /on hold while its Shorts are made/);

    // Later: the full video carries on from the same outline, bible and assets.
    const heldAt = snap.project.stage;
    await ok("POST", `/api/projects/${made.slug}/short-first`, { on: false });
    await o.idle();
    snap = await ok("GET", `/api/projects/${made.slug}`);
    assert.deepEqual([snap.project.stage, snap.project.shortFirst, snap.documents.outline.version], [heldAt, "", 1]);
    assert.ok(snap.runs.some((r: any) => r.targetKind === "script" || r.targetKind === "chapter"), "its words are being written now");
    assert.deepEqual(snap.assets.map((a: any) => a.label), ["pool"]);

    // A video still at its outline can be made Short first from its page, and that can be taken back.
    const plain = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 120, aspect: "16:9", start: false });
    await ok("POST", `/api/projects/${plain.slug}/short-first`, { on: true, shorts: { count: 1, lengthSec: 20 } });
    snap = await ok("GET", `/api/projects/${plain.slug}`);
    assert.deepEqual([snap.project.shortFirst, snap.project.settings.shorts.count, snap.project.settings.shorts.lengthSec], ["waiting", 1, 20]);
    await ok("POST", `/api/projects/${plain.slug}/short-first`, { on: false });
    assert.equal((await ok("GET", `/api/projects/${plain.slug}`)).project.shortFirst, "");
    assert.equal((await call("POST", `/api/projects/${made.slug}/short-first`, { on: true })).status, 400, "not once the outline is approved");
  } finally {
    await server.close();
    studio.close();
  }
});
