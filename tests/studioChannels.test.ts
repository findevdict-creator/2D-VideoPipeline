import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { startServer, type StudioServer } from "../packages/server/src/server.js";
import { assemble } from "../packages/core/src/studio/assemble.js";
import { wantsBumpers } from "../packages/core/src/studio/channelBumpers.js";
import { ffmpeg, probe } from "../packages/core/src/studio/media/ffmpeg.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { clipCacheKey, qualitySettings, sceneContext } from "../packages/core/src/studio/scenes/render.js";
import { changeSettings, describeSettings, promoteSettings } from "../packages/core/src/studio/settings.js";
import { importAsset, listAssets } from "../packages/core/src/studio/store/assets.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { channelLibrary, createChannel, deleteChannel, defaultChannel, listChannels, setBumper } from "../packages/core/src/studio/store/channels.js";
import { saveClip } from "../packages/core/src/studio/store/clips.js";
import { createGroup, getGroup, groupLibrary, moveGroup, syncSharedAssets } from "../packages/core/src/studio/store/groups.js";
import { moveToChannel, previewMove } from "../packages/core/src/studio/moveChannel.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { addScene, approveScene, saveSpec, versionPaths } from "../packages/core/src/studio/store/scenes.js";
import { readLayer } from "../packages/core/src/studio/store/settingsLayers.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { writeTestCard } from "./helpers/media.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { SAMPLE_SPEC, sceneCode, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

test("every project is in a channel: the first one is there from the start and takes projects that name none", async () => {
  const studio = await tempStudio();
  try {
    const channels = listChannels(studio);
    assert.deepEqual(
      channels.map((c) => c.name),
      ["My channel"],
      "the database makes the first channel, which projects made before channels go into",
    );
    const physics = createGroup(studio, { name: "Physics" });
    assert.equal(physics.channelId, channels[0]!.id);
    const maths = createChannel(studio, { name: "Maths in motion" });
    const primes = createGroup(studio, { name: "Primes", channelId: maths.slug });
    assert.equal(primes.channelId, maths.id, "a project is made in the channel it names, by id or slug");
    assert.throws(() => createChannel(studio, { name: "x" }), /at least two letters/);
    assert.throws(() => deleteChannel(studio, channels[0]!.id), /first channel cannot be removed/);
    assert.throws(() => deleteChannel(studio, maths.id), /still has a project/);
    await moveGroup(studio, primes.id, channels[0]!.id);
    deleteChannel(studio, maths.id);
    assert.equal(listChannels(studio).length, 1, "an empty channel can go");
  } finally {
    studio.close();
  }
});

test("settings come from global, then the channel, then the project, the video and the scene", async () => {
  const studio = await tempStudio();
  try {
    const first = defaultChannel(studio);
    const other = createChannel(studio, { name: "Shorts only" });
    const group = createGroup(studio, { name: "Physics", channelId: other.id });
    const video = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60, groupId: group.id });
    const loose = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });

    changeSettings(studio, { level: "studio" }, { set: { tone: "global tone", audience: "global audience" } });
    changeSettings(studio, { level: "channel", id: other.slug }, { set: { tone: "channel tone", "upload.descriptionFooter": "Subscribe to Shorts only" } });
    changeSettings(studio, { level: "project", id: group.id }, { set: { audience: "project audience" } });
    const seen = getProject(studio, video.id).settings;
    assert.equal(seen.tone, "channel tone", "the channel outranks the global settings");
    assert.equal(seen.audience, "project audience", "the project outranks the channel");
    assert.equal(seen.upload.descriptionFooter, "Subscribe to Shorts only");
    assert.equal(getProject(studio, loose.id).settings.tone, "global tone", "a video in no project follows the first channel, which sets nothing");

    const view = describeSettings(studio, { level: "video", id: video.id });
    assert.equal(view.settings.find((s) => s.key === "tone")!.origin, "channel");
    assert.deepEqual(
      view.parents.map((p) => p.level),
      ["project", "channel", "studio"],
      "the page says where values come from, nearest first",
    );
    const channelView = describeSettings(studio, { level: "channel", id: other.id });
    assert.equal(channelView.settings.find((s) => s.key === "tone")!.own, true);
    assert.deepEqual(channelView.parents.map((p) => p.level), ["studio"]);

    // Only the settings that apply are shown, at the channel level too: with no intro and no outro, how long they last does not matter.
    const pictureSec = (v: ReturnType<typeof describeSettings>) => v.settings.find((s) => s.key === "branding.pictureSec")!;
    assert.equal(pictureSec(channelView).shown, true);
    changeSettings(studio, { level: "channel", id: other.id }, { set: { "branding.intro": false, "branding.outro": false } });
    const off = describeSettings(studio, { level: "channel", id: other.id });
    assert.equal(pictureSec(off).shown, false);
    assert.match(pictureSec(off).showsWhen!, /intro.*or.*outro.*is on/);
    assert.equal(pictureSec(describeSettings(studio, { level: "video", id: video.id })).shown, false, "a video in the channel follows it");
    changeSettings(studio, { level: "video", id: video.id }, { set: { "branding.outro": true } });
    assert.equal(pictureSec(describeSettings(studio, { level: "video", id: video.id })).shown, true);
    changeSettings(studio, { level: "video", id: video.id }, { clear: ["branding.outro"] });
    changeSettings(studio, { level: "channel", id: other.id }, { clear: ["branding.intro", "branding.outro"] });

    // Moving the project to the first channel: it follows that channel from then on.
    changeSettings(studio, { level: "channel", id: first.id }, { set: { tone: "first channel tone" } });
    await moveGroup(studio, group.id, first.id);
    assert.equal(getProject(studio, video.id).settings.tone, "first channel tone");
    assert.equal(getProject(studio, loose.id).settings.tone, "first channel tone");

    // Making a project's value global clears it from the channel in between too, so the value stays what it was.
    changeSettings(studio, { level: "project", id: group.id }, { set: { tone: "project tone" } });
    promoteSettings(studio, { level: "project", id: group.id }, ["tone"]);
    assert.equal(getProject(studio, video.id).settings.tone, "project tone");
    assert.equal(readLayer(studio, "channel", first.id).tone, undefined);
  } finally {
    studio.close();
  }
});

test("a channel's assets reach every video in it; its clips stay for the intro and outro", async () => {
  const studio = await tempStudio();
  try {
    const first = defaultChannel(studio);
    const other = createChannel(studio, { name: "Second" });
    const group = createGroup(studio, { name: "Physics" });
    const video = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60, groupId: group.id });
    const loose = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });

    const logo = path.join(studio.workspaceDir, "logo.png");
    writeTestCard(logo, 400, 250);
    const clip = path.join(studio.workspaceDir, "sting.mp4");
    await ffmpeg(["-y", "-f", "lavfi", "-i", "nullsrc=s=320x180:r=30:d=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", clip]);
    const shelf = channelLibrary(studio, first.id);
    const logoAsset = await importAsset(studio, shelf.id, logo, { label: "Logo" });
    const clipAsset = await importAsset(studio, shelf.id, clip, { label: "Sting" });
    assert.equal(clipAsset.kind, "video");

    for (const v of [video, loose]) await syncSharedAssets(studio, v.id);
    assert.deepEqual(listAssets(studio, video.id).map((a) => a.label), ["Logo"], "the logo is copied, the clip is not");
    assert.deepEqual(listAssets(studio, loose.id).map((a) => a.label), ["Logo"], "a video in no project belongs to the first channel");

    // The project's own shared files still come too.
    const project = groupLibrary(studio, group.id);
    const card = path.join(studio.workspaceDir, "card.png");
    writeTestCard(card, 300, 300);
    await importAsset(studio, project.id, card, { label: "Card" });
    await syncSharedAssets(studio, video.id);
    assert.deepEqual(listAssets(studio, video.id).map((a) => a.label).sort(), ["Card", "Logo"]);

    // Intro and outro: a picture or clip of this channel, nothing else.
    assert.throws(() => setBumper(studio, other.id, "intro", logoAsset.id), /not one of this channel's assets/);
    assert.throws(() => setBumper(studio, first.id, "intro", listAssets(studio, project.id)[0]!.id), /not one of this channel's assets/);
    const set = setBumper(studio, first.id, "outro", clipAsset.id);
    assert.equal(set.outroAssetId, clipAsset.id);
    assert.equal(setBumper(studio, first.id, "outro", null).outroAssetId, null);

    // Shorts go without unless asked, and a video can leave either out.
    const v = getProject(studio, video.id);
    assert.deepEqual(wantsBumpers(v), { intro: true, outro: true });
    assert.deepEqual(wantsBumpers({ ...v, shortOf: "prj_x" }), { intro: false, outro: false });
    changeSettings(studio, { level: "video", id: video.id }, { set: { "branding.intro": false } });
    assert.deepEqual(wantsBumpers(getProject(studio, video.id)), { intro: false, outro: true });
  } finally {
    studio.close();
  }
});

/** A real clip for each scene, of the length its narration needs, saved as its preview. */
async function realPreviews(studio: Studio, count: number) {
  const project = createProject(studio, { description: "How GPS finds you", targetDurationSec: 60 });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scenes = [];
  for (let i = 0; i < count; i++) {
    const scene = addScene(studio, chapter.id, { title: `Scene ${i + 1}`, type: "remotion-2d", narration: SAMPLE_SPEC.narration });
    const saved = saveSpec(studio, scene.id, { ...SAMPLE_SPEC, title: `Scene ${i + 1}` }, "test");
    assert.ok(saved.ok);
    fs.writeFileSync(versionPaths(studio, project, saved.version).source!, sceneCode(`Scene ${i + 1}`));
    const ctx = await sceneContext(studio, scene.id);
    const q = qualitySettings(studio, "preview", ctx.project);
    const frames = ctx.data.scenes[0]!.durationInFrames;
    const file = versionPaths(studio, ctx.project, ctx.version).clip("preview");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const w = Math.round((ctx.project.width * q.scale) / 2) * 2;
    const h = Math.round((ctx.project.height * q.scale) / 2) * 2;
    await ffmpeg(["-y", "-f", "lavfi", "-i", `nullsrc=s=${w}x${h}:r=${ctx.project.fps}`, "-frames:v", String(frames), "-c:v", "libx264", "-pix_fmt", "yuv420p", file]);
    saveClip(studio, { sceneVersionId: ctx.version.id, quality: "preview", cacheKey: await clipCacheKey(ctx, q), path: projectPaths(studio, ctx.project).rel(file), durationFrames: frames, width: w, height: h });
    approveScene(studio, scene.id);
    scenes.push(scene);
  }
  return { project: getProject(studio, project.id), scenes };
}

test("the channel's intro and outro open and close the whole video, and the scenes, captions and chapters move after the intro", async () => {
  const studio = await tempStudio();
  try {
    const { project } = await realPreviews(studio, 2);
    const plain = await assemble(studio, project.id);
    const plainInfo = await probe(plain.file);
    const sceneFrames = plain.render.sceneVersions.reduce((n, v) => n + v.frames, 0);
    assert.equal(plainInfo.frames, sceneFrames, "without an intro or outro the video is the scenes alone");

    const channel = defaultChannel(studio);
    const shelf = channelLibrary(studio, channel.id);
    const logo = path.join(studio.workspaceDir, "logo.png");
    writeTestCard(logo, 400, 250);
    const sting = path.join(studio.workspaceDir, "sting.mp4");
    // A clip of another size, frame rate and sound: it is fitted to the video.
    await ffmpeg(["-y", "-f", "lavfi", "-i", "nullsrc=s=320x240:r=25:d=1.5", "-f", "lavfi", "-i", "sine=frequency=440:duration=1.5", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", sting]);
    setBumper(studio, channel.id, "intro", (await importAsset(studio, shelf.id, logo, { label: "Logo" })).id);
    setBumper(studio, channel.id, "outro", (await importAsset(studio, shelf.id, sting, { label: "Sting" })).id);
    changeSettings(studio, { level: "channel", id: channel.id }, { set: { "branding.pictureSec": 2 } });

    const logs: string[] = [];
    const made = await assemble(studio, project.id, { log: (m) => logs.push(m) });
    const fps = project.fps;
    const intro = 2 * fps;
    // The clip of 1.5 seconds holds 37 frames at 25 fps, which is 44 or 45 at the video's 30.
    const outro = Math.round(made.render.durationSec * fps) - intro - sceneFrames;
    assert.ok(outro >= 44 && outro <= 45, `the outro is ${outro} frames`);
    const info = await probe(made.file);
    assert.equal(info.frames, intro + sceneFrames + outro, "intro, scenes and outro, frame for frame");
    assert.equal(info.hasAudio, true);
    assert.equal(made.render.sceneVersions[0]!.startFrame, intro, "the first scene starts after the intro");
    assert.equal(info.width, plainInfo.width, "the intro and outro take the size of the scenes");
    assert.ok(logs.some((l) => /intro "Logo" and the outro "Sting"/.test(l)));
    const srt = fs.readFileSync(projectPaths(studio, project).abs(made.render.srtPath!), "utf8");
    const firstCue = /(\d\d):(\d\d):(\d\d),(\d{3}) -->/.exec(srt)!;
    assert.ok(Number(firstCue[3]) + Number(firstCue[4]) / 1000 >= 2, "captions start after the intro");

    // A video set to go without them, and a chapter preview, are the scenes alone.
    changeSettings(studio, { level: "video", id: project.id }, { set: { "branding.intro": false, "branding.outro": false } });
    const without = await assemble(studio, project.id);
    assert.equal((await probe(without.file)).frames, sceneFrames);
  } finally {
    studio.close();
  }
});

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

test("the studio's pages: channels list, a channel page, its logo reaching videos, its intro, and moving a project", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const { call, ok, upload } = client(server);
  try {
    const list = await ok("GET", "/api/projects");
    assert.deepEqual(list.channels.map((c: any) => [c.name, c.first]), [["My channel", true]]);
    assert.equal((await call("POST", "/api/channels", { name: "x" })).status, 400);
    const { slug: channel } = await ok("POST", "/api/channels", { name: "Maths in motion", description: "Animated proofs" });
    const { slug: group } = await ok("POST", "/api/groups", { name: "Primes", channel });
    const page = await ok("GET", `/api/channels/${channel}`);
    assert.equal(page.channel.name, "Maths in motion");
    assert.deepEqual(page.groups.map((g: any) => g.slug), [group]);
    assert.equal((await ok("GET", `/api/groups/${group}`)).channel.slug, channel);

    const video = await ok("POST", "/api/projects", { description: DESCRIPTION, targetDurationSec: 60, aspect: "16:9", groupId: group, start: false });
    const logo = path.join(studio.workspaceDir, "logo.png");
    writeTestCard(logo, 400, 250);
    const asset = await upload(page.librarySlug, logo);
    const snap = await ok("GET", `/api/projects/${video.slug}`);
    assert.equal(snap.channel.slug, channel);
    assert.equal(snap.assets.length, 1, "the channel's logo was copied into the video already there");

    assert.equal((await call("PUT", `/api/channels/${channel}/middle`, { asset: asset.id })).status, 400);
    await ok("PUT", `/api/channels/${channel}/intro`, { asset: asset.id });
    const after = await ok("GET", `/api/channels/${channel}`);
    assert.equal(after.channel.intro.label, "logo");
    assert.deepEqual(after.bumperChoices.map((a: any) => a.id), [asset.id]);

    // The channel's settings page, and the project moving to the first channel.
    await ok("PUT", `/api/settings/channel/${after.channel.id}`, { set: { "branding.pictureSec": 4 } });
    assert.equal((await ok("GET", `/api/settings/video/${video.slug}`)).settings.find((s: any) => s.key === "branding.pictureSec").origin, "channel");
    assert.equal((await call("DELETE", `/api/channels/${channel}`)).status, 400, "a channel with projects stays");
    await ok("POST", `/api/groups/${group}/channel`, { channel: "my-channel" });
    assert.equal((await ok("GET", `/api/settings/video/${video.slug}`)).settings.find((s: any) => s.key === "branding.pictureSec").value, 3);
    await ok("DELETE", `/api/channels/${channel}`);
    assert.equal((await ok("GET", "/api/projects")).channels.length, 1);
  } finally {
    await server.close();
    o.stop();
    studio.close();
  }
});

test("moving a project says first what changes, and can take out the old channel's files no scene uses", async () => {
  const studio = await tempStudio();
  try {
    const first = defaultChannel(studio);
    const other = createChannel(studio, { name: "Science" });
    const group = createGroup(studio, { name: "Physics" });
    const video = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60, groupId: group.id });
    const logo = path.join(studio.workspaceDir, "logo.png");
    writeTestCard(logo, 400, 250);
    await importAsset(studio, channelLibrary(studio, first.id).id, logo, { label: "Old logo" });
    const badge = path.join(studio.workspaceDir, "badge.png");
    writeTestCard(badge, 200, 200);
    await importAsset(studio, channelLibrary(studio, other.id).id, badge, { label: "Science badge" });
    await syncSharedAssets(studio, video.id);
    changeSettings(studio, { level: "channel", id: other.id }, { set: { "voice.pace": "slow" } });

    const preview = previewMove(studio, group.slug, other.slug);
    assert.deepEqual([preview.from.name, preview.to.name, preview.videos], ["My channel", "Science", 1]);
    assert.deepEqual(preview.adds, ["Science badge"]);
    assert.deepEqual(preview.unused, ["Old logo"]);
    assert.equal(preview.settings.length, 1);
    assert.match(`${preview.settings[0]!.from} ${preview.settings[0]!.to}`, /the default slow/);
    assert.equal(getGroup(studio, group.id).channelId, first.id, "a preview moves nothing");

    const done = await moveToChannel(studio, group.slug, other.slug, { dropUnused: true });
    assert.equal(done.removed, 1);
    assert.equal(getGroup(studio, group.id).channelId, other.id);
    assert.deepEqual(listAssets(studio, video.id).map((a) => a.label), ["Science badge"]);
  } finally {
    studio.close();
  }
});
