import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { startServer } from "../packages/server/src/server.js";
import { addPhoto, photoCredits, photoInfo, photoKey, photoStatus, savePhotoKey, searchPhotos } from "../packages/core/src/studio/photos.js";
import { grayPng } from "../packages/core/src/studio/renderers/gpu.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { listAssets } from "../packages/core/src/studio/store/assets.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { createProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { addScene, saveSpec } from "../packages/core/src/studio/store/scenes.js";
import { fullDescription } from "../packages/core/src/studio/youtube.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { pngSize } from "./helpers/media.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

// A key in the environment of whoever runs the tests must not reach them.
delete process.env.UNSPLASH_ACCESS_KEY;

const DESCRIPTION = "How a lighthouse lens throws its beam thirty kilometres out to sea.";
const KEY = "unsplashTestKey_0123456789abcdefghijklmnop";
const PNG = grayPng(160, 90, [40, 80, 200]);

/** Stands in for Unsplash: its API and its image server on one port, recording what it was asked. */
async function fakeUnsplash(opts: { status?: number; body?: string } = {}) {
  const calls: { path: string; auth: string | undefined; version: string | undefined }[] = [];
  let endpoint = "";
  const photo = (id: string) => ({
    id,
    width: 4000,
    height: 2250,
    color: "#2850c8",
    description: null,
    alt_description: `a lighthouse on a cliff (${id})`,
    urls: { raw: `${endpoint}/img/${id}?ixid=abc`, regular: `${endpoint}/img/${id}?w=1080`, small: `${endpoint}/img/${id}?w=400`, thumb: `${endpoint}/img/${id}?w=200` },
    links: { html: `https://unsplash.com/photos/${id}`, download_location: `${endpoint}/photos/${id}/download?ixid=abc` },
    user: { name: "Ada Keeper", username: "adakeeper", links: { html: "https://unsplash.com/@adakeeper" } },
  });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", endpoint);
    calls.push({ path: `${url.pathname}${url.search}`, auth: req.headers.authorization, version: req.headers["accept-version"] as string | undefined });
    const json = (body: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (url.pathname.startsWith("/img/")) return void res.writeHead(200, { "content-type": "image/png" }).end(PNG);
    if (opts.status) return void res.writeHead(opts.status, { "content-type": "text/plain" }).end(opts.body ?? "");
    if (url.pathname === "/search/photos") return json({ total: 2, total_pages: 1, results: [photo("abc123XYZ_-"), photo("def456")] });
    const m = /^\/photos\/([^/]+)(\/download)?$/.exec(url.pathname);
    if (m?.[2]) return json({ url: `${endpoint}/img/${m[1]}?download` });
    if (m) return json(photo(m[1]!));
    res.writeHead(404).end("{}");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return { endpoint, calls, close: () => new Promise((resolve) => server.close(resolve)) };
}

test("the stand-in engine finds and adds placeholder photos without a key or a call", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION });
  assert.deepEqual([photoStatus(studio).ready, photoStatus(studio).engine, photoStatus(studio).keyFrom], [true, "mock", null]);
  const found = await searchPhotos(studio, { query: "lighthouse storm", orientation: "portrait" }, project.id);
  assert.equal(found.results.length, 6);
  assert.deepEqual(found.results.map((r) => r.id), (await searchPhotos(studio, { query: "lighthouse storm", orientation: "portrait" })).results.map((r) => r.id), "the same words find the same photos");
  await assert.rejects(searchPhotos(studio, { query: " " }), /what the photo should show/);

  const { asset, added } = await addPhoto(studio, project.id, { photoId: found.results[0]!.id, by: "you" });
  assert.equal(added, true);
  assert.deepEqual([asset.kind, asset.width, asset.height], ["image", 180, 320]);
  assert.deepEqual(pngSize(projectPaths(studio, project).abs(asset.path)), { width: 180, height: 320 });
  assert.equal(photoInfo(asset)?.photographer, "Stand-in Photographer");
  // Adding it again gives the same asset, and the search says it is there.
  assert.deepEqual([(await addPhoto(studio, project.id, { photoId: found.results[0]!.id, by: "you" })).added, listAssets(studio, project.id).length], [false, 1]);
  assert.equal((await searchPhotos(studio, { query: "lighthouse storm", orientation: "portrait" }, project.id)).results[0]!.assetId, asset.id);
  await assert.rejects(addPhoto(studio, project.id, { photoId: "../../etc", by: "you" }), /not the id of an Unsplash photo/);
  studio.close();
});

test("a photo is searched for, reported as used and stored with its photographer, as Unsplash's terms ask", async () => {
  const unsplash = await fakeUnsplash();
  const studio = await tempStudio({ studio: { photos: { engine: "unsplash", endpoint: unsplash.endpoint, appName: "my-studio", width: 1920 } } });
  try {
    const project = createProject(studio, { description: DESCRIPTION });
    assert.equal(photoStatus(studio).ready, false);
    await assert.rejects(searchPhotos(studio, { query: "lighthouse" }), /no Unsplash access key yet/);
    await assert.rejects(addPhoto(studio, project.id, { photoId: "abc123XYZ_-", by: "you" }), /no Unsplash access key yet/);
    assert.equal(unsplash.calls.length, 0, "without a key nothing is asked");

    savePhotoKey(studio, `UNSPLASH_ACCESS_KEY="${KEY}"\n`);
    assert.deepEqual(photoKey(studio), { key: KEY, from: "studio" });
    const found = await searchPhotos(studio, { query: "  lighthouse   storm ", orientation: "landscape", page: 2 }, project.id);
    assert.deepEqual(unsplash.calls[0], { path: "/search/photos?query=lighthouse+storm&page=2&per_page=12&content_filter=high&orientation=landscape", auth: `Client-ID ${KEY}`, version: "v1" });
    assert.deepEqual([found.total, found.results.length, found.results[0]!.id, found.results[0]!.photographer], [2, 2, "abc123XYZ_-", "Ada Keeper"]);
    // Results are shown from Unsplash's own addresses, and every link back names the application.
    assert.equal(found.results[0]!.thumbUrl, `${unsplash.endpoint}/img/abc123XYZ_-?w=400`);
    assert.equal(found.results[0]!.photographerUrl, "https://unsplash.com/@adakeeper?utm_source=my-studio&utm_medium=referral");
    assert.equal(found.results[0]!.pageUrl, "https://unsplash.com/photos/abc123XYZ_-?utm_source=my-studio&utm_medium=referral");

    unsplash.calls.length = 0;
    const { asset } = await addPhoto(studio, project.id, { photoId: "abc123XYZ_-", label: "Lighthouse on a cliff", by: "you" });
    assert.deepEqual(
      unsplash.calls.map((c) => [c.path, c.auth]),
      [
        ["/photos/abc123XYZ_-", `Client-ID ${KEY}`],
        // The use is reported, which is what counts the download for the photographer.
        ["/photos/abc123XYZ_-/download?ixid=abc", `Client-ID ${KEY}`],
        // The file itself is fetched in the size asked for, and without the key.
        ["/img/abc123XYZ_-?ixid=abc&w=1920&fit=max&fm=jpg&q=85", undefined],
      ],
    );
    assert.deepEqual([asset.kind, asset.label, asset.width, asset.height, asset.sourceNote], ["image", "Lighthouse on a cliff", 160, 90, "Photo by Ada Keeper on Unsplash: a lighthouse on a cliff (abc123XYZ_-)"]);
    assert.ok(fs.readFileSync(projectPaths(studio, project).abs(asset.path)).equals(PNG));
    const info = photoInfo(asset)!;
    assert.deepEqual([info.id, info.photographer, info.photographerUrl, info.by], ["abc123XYZ_-", "Ada Keeper", "https://unsplash.com/@adakeeper?utm_source=my-studio&utm_medium=referral", "you"]);

    // The video's description thanks the photographers of the photos its scenes show, and of no others.
    assert.equal(photoCredits(studio, project.id), "");
    const chapter = addChapter(studio, project.id, { title: "Only chapter" });
    const scene = addScene(studio, chapter.id, { title: "The lens", type: "illustration", narration: "A lighthouse lens gathers a small flame into one bright beam." });
    saveSpec(studio, scene.id, { type: "illustration", title: "The lens", purpose: "Show the lighthouse", narration: "A lighthouse lens gathers a small flame into one bright beam.", visual: { description: "The photo, slowly pushing in" }, illustration: { shots: [{ assetId: asset.id }] } }, "test");
    assert.equal(photoCredits(studio, project.id), "Photo by Ada Keeper on Unsplash (https://unsplash.com)");
    const details = { title: "T", alternativeTitles: [], description: "About lighthouses.", tags: [], hashtags: ["lighthouse"], createdAt: "" };
    assert.equal(fullDescription(details, [], photoCredits(studio, project.id)), "About lighthouses.\n\nPhoto by Ada Keeper on Unsplash (https://unsplash.com)\n\n#lighthouse");
  } finally {
    studio.close();
    await unsplash.close();
  }
});

test("what Unsplash refuses is said in plain words, and a file from elsewhere is not fetched", async () => {
  const limited = await fakeUnsplash({ status: 403, body: "Rate Limit Exceeded" });
  const wrong = await fakeUnsplash({ status: 401, body: JSON.stringify({ errors: ["OAuth error: The access token is invalid"] }) });
  try {
    for (const [fake, expected] of [
      [limited, /Unsplash refused \(403\): Rate Limit Exceeded.*50 times an hour/],
      [wrong, /Unsplash refused \(401\): OAuth error: The access token is invalid.*not the Secret key/],
    ] as const) {
      const studio = await tempStudio({ studio: { photos: { engine: "unsplash", endpoint: fake.endpoint, accessKey: KEY } } });
      assert.equal(photoKey(studio).from, "config");
      await assert.rejects(searchPhotos(studio, { query: "lighthouse" }), expected);
      studio.close();
    }
  } finally {
    await limited.close();
    await wrong.close();
  }

  // A photo whose file is said to be on another site is refused before anything is fetched from there.
  const elsewhere = http.createServer((req, res) => {
    const id = "abc123";
    if (req.url?.includes("/download")) return void res.writeHead(200, { "content-type": "application/json" }).end("{}");
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id, urls: { raw: "http://169.254.169.254/latest/meta-data" }, user: { name: "X" } }));
  });
  await new Promise<void>((resolve) => elsewhere.listen(0, "127.0.0.1", resolve));
  const studio = await tempStudio({ studio: { photos: { engine: "unsplash", endpoint: `http://127.0.0.1:${(elsewhere.address() as { port: number }).port}`, accessKey: KEY } } });
  try {
    const project = createProject(studio, { description: DESCRIPTION });
    await assert.rejects(addPhoto(studio, project.id, { photoId: "abc123", by: "you" }), /169\.254\.169\.254, which is not Unsplash/);
    assert.equal(listAssets(studio, project.id).length, 0);
  } finally {
    studio.close();
    await new Promise((resolve) => elsewhere.close(resolve));
  }
});

test("the GUI searches and adds photos, and is never sent the key", async () => {
  const unsplash = await fakeUnsplash();
  const studio = await tempStudio({ studio: { photos: { engine: "unsplash", endpoint: unsplash.endpoint } } });
  const server = await startServer(studio, { port: 0, orchestrator: new NoRenderOrchestrator(studio, new MockStudioRunner()) });
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(`${server.url}${url}`, { method, headers: { "x-studio": "1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, text: await res.text() };
  };
  try {
    const project = createProject(studio, { description: DESCRIPTION });
    const none = await call("GET", `/api/projects/${project.slug}/photos?query=lighthouse`);
    assert.deepEqual([none.status, /no Unsplash access key yet/.test(none.text)], [400, true]);
    assert.equal((await call("POST", "/api/photo-key", { key: "not a key" })).status, 400);
    assert.equal((await call("POST", "/api/photo-key", { key: ` ${KEY}\n` })).status, 200);

    const found = await call("GET", `/api/projects/${project.slug}/photos?query=lighthouse&orientation=sideways`);
    assert.equal(found.status, 200);
    assert.equal(JSON.parse(found.text).results.length, 2);
    assert.ok(!unsplash.calls.at(-1)!.path.includes("orientation"), "a shape that does not exist is left out");
    const added = await call("POST", `/api/projects/${project.slug}/photos`, { photoId: "def456" });
    assert.deepEqual([added.status, JSON.parse(added.text).added], [200, true]);

    const snap = await call("GET", `/api/projects/${project.slug}`);
    assert.ok(!snap.text.includes(KEY), "the key never leaves the server");
    const view = JSON.parse(snap.text);
    assert.deepEqual([view.photos.ready, view.photos.keyFrom], [true, "studio"]);
    assert.deepEqual([view.assets[0].unsplash.photographer, view.assets[0].unsplash.id], ["Ada Keeper", "def456"]);
    assert.equal(JSON.parse((await call("GET", `/api/projects/${project.slug}/photos?query=lighthouse`)).text).results[1].assetId, view.assets[0].id);

    assert.equal((await call("POST", "/api/photo-key", { key: "" })).status, 200);
    assert.deepEqual(photoKey(studio), { key: "", from: null });
  } finally {
    await server.close();
    studio.close();
    await unsplash.close();
  }
});

test("Claude can search for photos in any run and add one only in a planning or scene run", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "The lens", type: "illustration", narration: "A lighthouse lens gathers a small flame into one bright beam that sweeps the sea." });
  const run = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder" });
  const ctx = { studio, projectId: project.id, run, log: () => {} };

  const told = (await callTool(ctx, "project_get", {})).output.photos as { available: boolean; note: string };
  assert.equal(told.available, true);
  assert.match(told.note, /photo_search/);
  const found = await callTool(ctx, "photo_search", { query: "lighthouse storm" });
  assert.equal(found.ok, true);
  const photos = found.output.photos as { id: string; width: number; height: number }[];
  assert.ok(photos.length > 0 && photos[0]!.width > photos[0]!.height, "the video's own shape is asked for");

  const added = await callTool(ctx, "photo_add", { photoId: photos[0]!.id, label: "Lighthouse in a storm" });
  assert.equal(added.ok, true);
  assert.equal(added.images.length, 1, "Claude is shown the photo it added");
  const asset = listAssets(studio, project.id)[0]!;
  assert.deepEqual([added.output.assetId, asset.label, photoInfo(asset)?.by], [asset.id, "Lighthouse in a storm", "claude"]);
  const listed = (await callTool(ctx, "asset_list", {})).output.assets as { photograph?: boolean; showAsItIs?: string }[];
  assert.deepEqual([listed[0]!.photograph, /no credit/.test(listed[0]!.showAsItIs ?? "")], [true, true]);

  const bible = createRun(studio, { projectId: project.id, kind: "bible", agent: "bible-writer" });
  const refused = await callTool({ ...ctx, run: bible }, "photo_add", { photoId: photos[1]!.id, label: "Another one" });
  assert.equal(refused.ok, false);
  assert.equal(listAssets(studio, project.id).length, 1);

  // Without a key, the real engine tells Claude not to plan around photos.
  const real = await tempStudio({ studio: { photos: { engine: "unsplash" } } });
  const other = createProject(real, { description: DESCRIPTION });
  const realCtx = { studio: real, projectId: other.id, run: createRun(real, { projectId: other.id, kind: "outline", agent: "outline-writer" }), log: () => {} };
  assert.equal(((await callTool(realCtx, "project_get", {})).output.photos as { available: boolean }).available, false);
  assert.match(JSON.stringify((await callTool(realCtx, "photo_search", { query: "lighthouse" })).output), /No Unsplash access key/);
  real.close();
  studio.close();
});
