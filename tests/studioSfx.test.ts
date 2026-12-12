import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { startServer } from "../packages/server/src/server.js";
import { readWav, writeWav } from "../packages/core/src/studio/media/wav.js";
import { parseSpec } from "../packages/core/src/studio/model/scene.js";
import { parseOwnScript, previewOwnScript, setOwnScript, readJsonScript, readSoundNote, readVolume } from "../packages/core/src/studio/ownScript.js";
import { GpuBusy, gpuHolders, withGpu } from "../packages/core/src/studio/renderers/gpuGate.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { ensureSounds, forgetSound, forgetSoundFailures, keptSound, saveFreesoundKey, soundInfo, soundKey, soundStatus } from "../packages/core/src/studio/sound/described.js";
import { buildSoundtrack, duckingEnvelope, laySfx, MIX_RATE, type SfxEvent } from "../packages/core/src/studio/sound/mix.js";
import { listAssets } from "../packages/core/src/studio/store/assets.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { saveClip } from "../packages/core/src/studio/store/clips.js";
import { createProject, getProject, projectPaths, updateProject, type Project } from "../packages/core/src/studio/store/projects.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { addScene, currentVersion, getScene, listScenes, saveSpec } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { ensureVoice, getVoiceTrack } from "../packages/core/src/studio/voice.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

// A key in the environment of whoever runs the tests must not reach them, and neither must the real gate.
delete process.env.FREESOUND_API_KEY;
process.env.STUDIO_GPU_GATE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "studio-gate-"));

const PLANE = "jet airliner passing overhead, distant roar";

/** A video with one scene whose spec asks for the given sound effects, and its narration recorded. */
async function oneScene(studio: Studio, sfx: unknown[], description = "How a jet engine pushes an airliner forward.") {
  const project = createProject(studio, { description });
  const chapter = addChapter(studio, project.id, { title: "Take-off" });
  const scene = addScene(studio, chapter.id, { title: SAMPLE_SPEC.title, type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  const saved = saveSpec(studio, scene.id, { ...SAMPLE_SPEC, sfx }, "test");
  assert.ok(saved.ok, saved.ok ? "" : saved.problems.join("; "));
  await ensureVoice(studio, [scene.id]);
  const version = currentVersion(studio, getScene(studio, scene.id))!;
  return { project, scene, version, parts: [{ versionId: version.id, startFrame: 0, frames: version.durationFrames! }] };
}

const rms = (samples: Int16Array, fromSec: number, toSec: number, rate = MIX_RATE) => {
  let sum = 0;
  const from = Math.round(fromSec * rate);
  const to = Math.min(samples.length, Math.round(toSec * rate));
  for (let i = from; i < to; i++) sum += (samples[i]! / 32768) ** 2;
  return Math.sqrt(sum / Math.max(1, to - from));
};

function toneWav(seconds: number, hz = 300): Buffer {
  const file = path.join(os.tmpdir(), `tone-${process.pid}-${hz}-${seconds}.wav`);
  writeWav(file, { sampleRate: 44100, samples: Int16Array.from({ length: Math.round(seconds * 44100) }, (_, i) => Math.round(Math.sin((2 * Math.PI * hz * i) / 44100) * 9000)) });
  const data = fs.readFileSync(file);
  fs.rmSync(file);
  return data;
}

/** Stands in for Freesound: its search and its preview files on one port, recording what it was asked. */
async function fakeFreesound(opts: { status?: number; results?: (endpoint: string) => unknown[] } = {}) {
  const calls: { path: string; auth: string | undefined; query: URLSearchParams }[] = [];
  let endpoint = "";
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", endpoint);
    calls.push({ path: url.pathname, auth: req.headers.authorization, query: url.searchParams });
    if (url.pathname.startsWith("/previews/")) return void res.writeHead(200, { "content-type": "audio/mpeg" }).end(toneWav(3, url.pathname.includes("second") ? 700 : 300));
    if (opts.status) return void res.writeHead(opts.status).end("{}");
    if (url.pathname === "/search/") {
      const results = opts.results?.(endpoint) ?? [
        { id: 11, name: "Not free.wav", username: "someone", license: "https://creativecommons.org/licenses/by-nc/4.0/", previews: { "preview-hq-mp3": `${endpoint}/previews/nc.mp3` } },
        { id: 12, name: "Airliner overhead.wav", username: "planespotter", license: "http://creativecommons.org/publicdomain/zero/1.0/", url: "https://freesound.org/people/planespotter/sounds/12/", previews: { "preview-hq-mp3": `${endpoint}/previews/first.mp3` } },
        { id: 13, name: "Jet flyby 2.wav", username: "ada", license: "http://creativecommons.org/publicdomain/zero/1.0/", previews: { "preview-hq-mp3": `${endpoint}/previews/second.mp3` } },
      ];
      return void res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ count: results.length, results }));
    }
    res.writeHead(404).end("{}");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return { endpoint, calls, close: () => new Promise((resolve) => server.close(resolve)) };
}

/**
 * Stands in for the Python that runs a sound model: a Node script that takes the job on stdin,
 * writes a tone for each item and answers the way sfx_generate.py does. It notes the job it was given.
 */
function fakePython(dir: string, opts: { failIds?: boolean; exit?: number; message?: string } = {}) {
  const file = path.join(dir, "fake-python");
  fs.writeFileSync(
    file,
    `#!/usr/bin/env node
const fs = require("fs");
let input = "";
process.stdin.on("data", (d) => (input += d)).on("end", () => {
  const job = JSON.parse(input);
  fs.writeFileSync(${JSON.stringify(path.join(dir, "job.json"))}, JSON.stringify({ job, script: process.argv[2], gate: fs.readdirSync(process.env.STUDIO_GPU_GATE_DIR) }));
  if (${opts.exit ?? 0}) { console.error(${JSON.stringify(opts.message ?? "it broke")}); process.exit(${opts.exit ?? 0}); }
  console.error("Loading the fake model (cuda, half precision)...");
  const items = job.items.map((item) => {
    if (${Boolean(opts.failIds)}) return { id: item.id, error: "CUDA out of memory" };
    const n = Math.round(item.durationSec * 44100), data = Buffer.alloc(44 + n * 2);
    data.write("RIFF", 0); data.writeUInt32LE(36 + n * 2, 4); data.write("WAVEfmt ", 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
    data.writeUInt32LE(44100, 24); data.writeUInt32LE(88200, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write("data", 36); data.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin(i / 20 + item.seed) * 6000), 44 + i * 2);
    fs.writeFileSync(item.outFile, data);
    return { id: item.id };
  });
  console.log(JSON.stringify({ items }));
});
`,
    { mode: 0o755 },
  );
  return { file, job: () => JSON.parse(fs.readFileSync(path.join(dir, "job.json"), "utf8")) as { job: { engine: string; fullPrecision: boolean; items: { id: string; prompt: string; durationSec: number; video?: string; seed: number }[] }; script: string; gate: string[] } };
}

test("a script says which sounds are heard: as sfx in JSON, or as [Sound: ...] lines in plain text", () => {
  const json = readJsonScript(
    JSON.stringify({
      title: "Why planes fly",
      chapters: [
        {
          title: "Take-off",
          scenes: [
            { narration: "An airliner climbs out over the city at dawn, and every window below rattles.", visual: "A plane crosses the frame", sfx: { cue: "airplane flyover", at: "start", volume: "low" } },
            { narration: "Then the cabin goes quiet as the wings take the weight.", sfx: ["soft cabin hum", { describe: "seatbelt ding", at: "the wings take", volume: 0.8 }, { at: 2 }] },
            { narration: "Nothing here makes a sound worth hearing.", sound: { cue: "wind [strong] | gusts", at: 2.5, volume: "deafening" } },
          ],
        },
      ],
    }),
  );
  assert.ok(json?.ok);
  assert.match(json.text, /\[Sound: airplane flyover \| start \| 30%\]/);
  assert.match(json.text, /\[Sound: seatbelt ding \| on "the wings take" \| 80%\]/);
  // Brackets and bars in a cue cannot break the line it is kept in.
  assert.match(json.text, /\[Sound: wind \(strong\) \/ gusts \| at 2\.5s\]/);
  assert.equal(json.ignored.length, 0, "sfx is part of the format");
  assert.match(json.warnings.join("\n"), /says nothing of what is heard/);
  assert.match(json.warnings.join("\n"), /"deafening" is not a volume/);

  const parsed = parseOwnScript(json.text);
  assert.deepEqual(parsed.paragraphs[0]!.sounds, [{ cue: "airplane flyover", at: "start", volume: 0.3 }]);
  assert.deepEqual(parsed.paragraphs[1]!.sounds, [{ cue: "soft cabin hum" }, { cue: "seatbelt ding", at: "the wings take", volume: 0.8 }]);
  assert.deepEqual(parsed.paragraphs[2]!.sounds, [{ cue: "wind (strong) / gusts", at: "2.5" }]);
  // No sound line is ever spoken.
  assert.ok(!/sound|flyover|ding/i.test(parsed.paragraphs.map((p) => p.text).join(" ").replace("a sound worth hearing", "")));
  assert.equal(previewOwnScript(json.text).sounds, 4);

  // Plain text: under the paragraph it belongs to, with when and how loud in either order.
  const plain = parseOwnScript("The door slams and the house shakes with it, top to bottom.\n[Sound: heavy door slam | 50% | at 1.5s]\n(SFX: rain on a tin roof)\n\n[music]\n\nOutside, the storm has only just begun to gather.\n\n[Sound: thunder | end | loud]");
  assert.deepEqual(plain.paragraphs[0]!.sounds, [{ cue: "heavy door slam", volume: 0.5, at: "1.5" }, { cue: "rain on a tin roof" }]);
  assert.deepEqual(plain.paragraphs[1]!.sounds, [{ cue: "thunder", at: "end", volume: 0.9 }]);
  assert.deepEqual(plain.leftOut, ["[music]"]);
  assert.equal(readVolume("quiet"), 0.3);
  assert.equal(readVolume(40), 0.4);
  assert.equal(readVolume("somewhat"), undefined);
  assert.equal(readSoundNote("x"), undefined);
});

test("a spec describes a sound in words, as one of the three ways to name one", () => {
  const sfx = (entry: unknown) => parseSpec({ ...SAMPLE_SPEC, sfx: [entry] });
  const ok = sfx({ describe: PLANE, durationSec: 6, at: { sec: 0 }, volume: 0.4 });
  assert.ok(ok.ok);
  assert.equal(ok.spec.sfx[0]!.describe, PLANE);
  assert.ok(sfx({ describe: PLANE, sync: true, at: { sec: 0 } }).ok);
  const bad = (entry: unknown) => {
    const r = sfx(entry);
    return r.ok ? "" : r.problems.join("; ");
  };
  assert.match(bad({ describe: PLANE, sound: "pop", at: { sec: 0 } }), /exactly one of sound, assetId or describe/);
  assert.match(bad({ sound: "pop", sync: true, at: { sec: 0 } }), /go with describe only/);
  assert.match(bad({ describe: PLANE, durationSec: 60, at: { sec: 0 } }), /durationSec/);
  // The same words are the same sound, however they are capitalised; another length is another sound.
  assert.equal(soundKey({ describe: "Jet airliner, passing overhead" }), soundKey({ describe: "jet airliner passing overhead" }));
  assert.notEqual(soundKey({ describe: PLANE }), soundKey({ describe: PLANE, durationSec: 9 }));
});

test("a described sound is made once, mixed in where the spec says, shown under Assets, and reused by the next video for nothing", async () => {
  const studio = await tempStudio();
  assert.equal(soundStatus(studio).engine, "mock");
  const { project, parts } = await oneScene(studio, [{ describe: PLANE, durationSec: 2, at: { sec: 0.5 }, volume: 0.5 }, { sound: "pop", at: { cue: "sat" } }]);
  const log: string[] = [];
  const sound = await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "mix1"), (m) => log.push(m));
  assert.deepEqual(sound.effects.map((e) => e.label).sort(), [PLANE, "pop"].sort());
  assert.equal(sound.effects.find((e) => e.label === PLANE)!.atSec, 0.5);
  const track = readWav(sound.sfx!);
  assert.ok(rms(track.samples, 1, 2) > 0.01, "the sound is in the effects track");

  // Kept in the workspace, outside the project, as a tidy mono file at the mixing rate.
  const key = soundKey({ describe: PLANE, durationSec: 2 });
  const kept = keptSound(studio, key)!;
  assert.equal(path.dirname(kept.file), path.join(studio.workspaceDir, "sounds"));
  assert.equal(readWav(kept.file).sampleRate, MIX_RATE);
  assert.ok(Math.abs(kept.durationSec - 2) < 0.1);
  // And a file of the project, where it can be heard, saying where it came from.
  const asset = listAssets(studio, project.id, "audio_sfx").find((a) => soundInfo(a)?.key === key)!;
  assert.equal(asset.label, PLANE);
  assert.match(asset.sourceNote, /from the words "jet airliner/);

  // A Short, which is a project of its own, asks for the same words: nothing is made again.
  const madeAt = fs.statSync(kept.file).mtimeMs;
  const short = await oneScene(studio, [{ describe: "Jet airliner passing overhead; distant roar!", durationSec: 2, at: { sec: 0 } }], "The same plane, as a Short.");
  const again: string[] = [];
  const second = await buildSoundtrack(studio, short.project, short.parts, path.join(studio.workspaceDir, "mix2"), (m) => again.push(m));
  assert.equal(second.effects.length, 1);
  assert.equal(fs.statSync(kept.file).mtimeMs, madeAt);
  assert.equal(fs.readdirSync(path.join(studio.workspaceDir, "sounds")).filter((f) => f.endsWith(".wav")).length, 1);
  assert.ok(listAssets(studio, short.project.id, "audio_sfx").some((a) => soundInfo(a)?.key === key), "the Short lists it under its own assets too");

  // Switched off for the video, nothing is made or placed.
  const off = { ...project, settings: { ...project.settings, sfx: { ...project.settings.sfx, enabled: false } } } as Project;
  assert.equal((await buildSoundtrack(studio, off, parts, path.join(studio.workspaceDir, "mix3"))).sfx, undefined);
  studio.close();
});

test("a longer effect is turned down while the narrator speaks and comes back in the pause; a pop is left alone", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-duck-"));
  const steady = new Float32Array(MIX_RATE * 6).fill(0.5);
  const pop = new Float32Array(Math.round(MIX_RATE * 0.1)).fill(0.5);
  const events: SfxEvent[] = [
    { atSec: 0, startSec: 0, samples: steady, gain: 1, label: "engine", duck: true },
    { atSec: 7, startSec: 7, samples: pop, gain: 1, label: "pop" },
  ];
  // Somebody speaks from 1 s to 3 s, and again over the pop.
  const under = duckingEnvelope([[1, 3], [6.9, 7.5]], 8, { under: 0.4, full: 1, attackSec: 0.15, holdSec: 0.2, releaseSec: 0.45 });
  laySfx(events, 8, path.join(dir, "ducked.wav"), under);
  const ducked = readWav(path.join(dir, "ducked.wav")).samples;
  assert.ok(Math.abs(rms(ducked, 1.2, 2.8) - 0.2) < 0.01, "40% under the voice");
  assert.ok(Math.abs(rms(ducked, 4.5, 5.5) - 0.5) < 0.01, "back to full in the pause");
  assert.ok(Math.abs(rms(ducked, 0.1, 0.5) - 0.5) < 0.01, "full before the first word");
  assert.ok(Math.abs(rms(ducked, 7.01, 7.09) - 0.5) < 0.01, "the pop keeps its level under the voice");
  // No step anywhere in the long sound: the level moves, it does not jump.
  for (let i = MIX_RATE / 2; i < MIX_RATE * 5.9; i++) assert.ok(Math.abs(ducked[i]! - ducked[i - 1]!) < 200, `a jump at ${i / MIX_RATE}s`);
  // Without an envelope, everything stays as it was.
  laySfx(events, 8, path.join(dir, "plain.wav"));
  assert.ok(Math.abs(rms(readWav(path.join(dir, "plain.wav")).samples, 1.2, 2.8) - 0.5) < 0.01);
});

test("in a video's mix, a described sound sits lower under the words than in the silence after them, unless the video says not to", async () => {
  // Three seconds of silence after the narration, for the sound to come back up in.
  const studio = await tempStudio({ voice: { padAfterSec: 3 } } as never);
  const { project, parts, version } = await oneScene(studio, [{ describe: "steady engine drone", durationSec: 15, at: { sec: 0 }, volume: 1 }]);
  const speechEnd = getVoiceTrack(studio, version.voiceTrackId!)!.speechEndSec;
  const total = parts[0]!.frames / project.fps;
  const first = await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "a"));
  const a = readWav(first.sfx!).samples;
  const underVoice = rms(a, 1, speechEnd - 0.5);
  const inPause = rms(a, speechEnd + 1.5, total - 0.2);
  assert.ok(Math.abs(underVoice / inPause - 0.4) < 0.05, `under the voice it is ${(underVoice / inPause).toFixed(2)} of its level in the pause`);

  const flat = updateProject(studio, project.id, { settings: { sfx: { duck: false } } });
  const b = readWav((await buildSoundtrack(studio, flat, parts, path.join(studio.workspaceDir, "b"))).sfx!).samples;
  assert.ok(Math.abs(rms(b, 1, speechEnd - 0.5) / rms(b, speechEnd + 1.5, total - 0.2) - 1) < 0.05);
  studio.close();
});

test("without a model and without a key the sound is left out, the reason is said, and the video is mixed all the same", async () => {
  const studio = await tempStudio({ studio: { sounds: { engine: "stable-audio" } } });
  forgetSoundFailures();
  const status = soundStatus(studio);
  assert.equal(status.modelReady, false);
  assert.equal(status.ready, false);
  assert.equal(status.setup, "npm run setup:sfx");
  const { project, parts, scene } = await oneScene(studio, [{ describe: PLANE, at: { sec: 0 } }, { sound: "pop", at: { cue: "sat" } }]);
  const log: string[] = [];
  const sound = await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "mix"), (m) => log.push(m));
  assert.deepEqual(sound.effects.map((e) => e.label), ["pop"]);
  assert.ok(fs.existsSync(sound.mix));
  assert.match(log.join("\n"), /"jet airliner passing overhead, distant roar" is left out: Stable Audio Open is not installed \(npm run setup:sfx\) and there is no Freesound key/);
  // The scene builder is told not to describe sounds here, and still gets the ones that work.
  const run = createRun(studio, { projectId: project.id, kind: "scene", targetId: scene.id, agent: "scene-builder" });
  const offered = (await callTool({ studio, projectId: project.id, run, log: () => {} }, "scene_get", {})).output.sounds as { builtIn: object; described: { available: boolean; note: string } };
  assert.equal(offered.described.available, false);
  assert.ok(Object.keys(offered.builtIn).includes("whoosh"));
  studio.close();
});

test("Freesound gives a public-domain sound when no model is installed, and the next one when asked for another", async () => {
  const fake = await fakeFreesound();
  const studio = await tempStudio({ studio: { sounds: { engine: "off", freesound: { endpoint: fake.endpoint } } } });
  forgetSoundFailures();
  assert.equal(soundStatus(studio).freesoundReady, false);
  saveFreesoundKey(studio, "  FREESOUND_API_KEY=abcDEF123456 ");
  const status = soundStatus(studio);
  assert.deepEqual([status.freesoundReady, status.freesoundKeyFrom, status.ready, status.modelReady], [true, "studio", true, false]);

  const { project, parts } = await oneScene(studio, [{ describe: PLANE, durationSec: 2, at: { sec: 0 } }]);
  const log: string[] = [];
  const sound = await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "mix"), (m) => log.push(m));
  assert.equal(sound.effects.length, 1);
  const search = fake.calls.find((c) => c.path === "/search/")!;
  assert.equal(search.auth, "Token abcDEF123456");
  assert.equal(search.query.get("query"), "jet airliner passing overhead distant roar");
  assert.match(search.query.get("filter")!, /license:"Creative Commons 0"/);
  // The first hit is not public domain, so the second is the one taken; its three seconds are cut to the two asked for.
  assert.ok(fake.calls.some((c) => c.path === "/previews/first.mp3"));
  assert.ok(!fake.calls.some((c) => c.path === "/previews/nc.mp3"));
  const key = soundKey({ describe: PLANE, durationSec: 2 });
  const kept = keptSound(studio, key)!;
  assert.deepEqual([kept.source, kept.madeBy, kept.author, kept.round], ["freesound", "Airliner overhead.wav", "planespotter", 0]);
  assert.ok(kept.durationSec <= 2.01);
  assert.match(kept.licence, /public domain/);
  const asset = listAssets(studio, project.id, "audio_sfx")[0]!;
  assert.match(asset.sourceNote, /"Airliner overhead.wav" by planespotter on Freesound, public domain/);
  assert.match(log.join("\n"), /Took "Airliner overhead.wav" from Freesound/);

  // "Take another one": the kept sound and its copy go, and the next mix takes the next hit.
  forgetSound(studio, key);
  assert.equal(keptSound(studio, key), undefined);
  assert.equal(listAssets(studio, project.id, "audio_sfx").length, 0);
  await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "mix"));
  assert.deepEqual([keptSound(studio, key)!.madeBy, keptSound(studio, key)!.round], ["Jet flyby 2.wav", 1]);
  await fake.close();
  studio.close();
});

test("a sound's file is fetched from Freesound only, and a refusal or an empty result leaves the sound out without stopping the mix", async () => {
  const elsewhere = await fakeFreesound({ results: () => [{ id: 5, name: "Elsewhere", license: "http://creativecommons.org/publicdomain/zero/1.0/", previews: { "preview-hq-mp3": "http://files.example.invalid/x.mp3" } }] });
  let studio = await tempStudio({ studio: { sounds: { engine: "off", freesound: { endpoint: elsewhere.endpoint, apiKey: "configKey123" } } } });
  forgetSoundFailures();
  assert.equal(soundStatus(studio).freesoundKeyFrom, "config");
  let made = await oneScene(studio, [{ describe: PLANE, at: { sec: 0 } }]);
  let log: string[] = [];
  let sound = await buildSoundtrack(studio, made.project, made.parts, path.join(studio.workspaceDir, "mix"), (m) => log.push(m));
  assert.equal(sound.sfx, undefined);
  assert.match(log.join("\n"), /left out: the sound's file is at files\.example\.invalid, which is not Freesound/);
  await elsewhere.close();
  studio.close();

  const refusing = await fakeFreesound({ status: 401 });
  studio = await tempStudio({ studio: { sounds: { engine: "off", freesound: { endpoint: refusing.endpoint, apiKey: "wrongKey123" } } } });
  forgetSoundFailures();
  made = await oneScene(studio, [{ describe: PLANE, at: { sec: 0 } }]);
  log = [];
  sound = await buildSoundtrack(studio, made.project, made.parts, path.join(studio.workspaceDir, "mix"), (m) => log.push(m));
  assert.ok(fs.existsSync(sound.mix));
  assert.match(log.join("\n"), /left out: Freesound refused \(401\).*Check the API key/);
  // A sound that just failed is not asked for again with every preview.
  const calls = refusing.calls.length;
  await buildSoundtrack(studio, made.project, made.parts, path.join(studio.workspaceDir, "mix"));
  assert.equal(refusing.calls.length, calls);
  await refusing.close();
  studio.close();
});

test("an installed model makes the sounds in one run with the graphics card to itself, watching the picture when it can", { skip: process.platform === "win32" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-fake-python-"));
  const python = fakePython(dir);
  const studio = await tempStudio({ studio: { sounds: { engine: "mmaudio", python: python.file } } });
  forgetSoundFailures();
  const status = soundStatus(studio);
  assert.deepEqual([status.modelReady, status.canWatch, status.engineName], [true, true, "MMAudio"]);
  assert.match(status.licence, /CC-BY-NC/);

  const { project, parts, version, scene } = await oneScene(studio, [
    { describe: PLANE, durationSec: 4, at: { sec: 1 } },
    { describe: "propeller plane crossing left to right", sync: true, at: { sec: 2 } },
  ]);
  // The scene has a clip, so the second sound can be made to it.
  const clipFile = path.join(projectPaths(studio, project).dir, "scenes", scene.id, "clip-preview.mp4");
  fs.mkdirSync(path.dirname(clipFile), { recursive: true });
  fs.writeFileSync(clipFile, "not really a video");
  saveClip(studio, { sceneVersionId: version.id, quality: "preview", cacheKey: "k", path: projectPaths(studio, project).rel(clipFile), durationFrames: parts[0]!.frames, width: 960, height: 540 });

  const log: string[] = [];
  const sound = await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "mix"), (m) => log.push(m));
  const { job, script, gate } = python.job();
  assert.match(script, /python[\\/]sfx[\\/]sfx_generate\.py$/);
  assert.equal(job.engine, "mmaudio");
  assert.equal(job.fullPrecision, false, "half precision, which is what fits 8 GB");
  assert.equal(job.items.length, 2, "both sounds in one run, so the model is loaded once");
  assert.equal(job.items[0]!.video, undefined);
  assert.equal(job.items[1]!.video, clipFile);
  assert.equal(gate.length, 1, "the model held the gate while it ran");
  assert.deepEqual(gpuHolders(), [], "and gave it back");
  assert.match(log.join("\n"), /Making 2 sound effect\(s\) with MMAudio/);
  assert.match(log.join("\n"), /Loading the fake model/);
  // The sound made to the picture runs from the scene's first frame, whatever the spec's "at" says.
  assert.deepEqual(sound.effects.map((e) => e.atSec), [1, 0]);
  const info = listAssets(studio, project.id, "audio_sfx").map((a) => soundInfo(a)!);
  assert.deepEqual(info.map((i) => [i.source, Boolean(i.synced)]).sort(), [["mmaudio", false], ["mmaudio", true]]);

  // Asked for another one, the model gets another seed.
  const key = soundKey({ describe: PLANE, durationSec: 4 });
  const seed = job.items[0]!.seed;
  forgetSound(studio, key);
  await buildSoundtrack(studio, project, parts, path.join(studio.workspaceDir, "mix"));
  assert.deepEqual(python.job().job.items.map((i) => i.prompt), [PLANE]);
  assert.notEqual(python.job().job.items[0]!.seed, seed);

  // Another model is chosen, for its licence: what MMAudio made is not used any more.
  const other = await tempStudio({ studio: { sounds: { engine: "stable-audio", python: python.file } } });
  fs.cpSync(path.join(studio.workspaceDir, "sounds"), path.join(other.workspaceDir, "sounds"), { recursive: true });
  assert.equal(keptSound(other, key), undefined);
  assert.equal(keptSound(studio, key)!.source, "mmaudio");
  other.close();
  studio.close();
});

test("when the model fails, Freesound is asked; when it is not installed for its Python, the person is told what to run", { skip: process.platform === "win32" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-fake-python-"));
  const fake = await fakeFreesound();
  let studio = await tempStudio({ studio: { sounds: { engine: "stable-audio", python: fakePython(dir, { failIds: true }).file, freesound: { endpoint: fake.endpoint, apiKey: "key12345" } } } });
  forgetSoundFailures();
  let made = await oneScene(studio, [{ describe: PLANE, durationSec: 2, at: { sec: 0 } }]);
  const sound = await buildSoundtrack(studio, made.project, made.parts, path.join(studio.workspaceDir, "mix"));
  assert.equal(sound.effects.length, 1);
  assert.equal(keptSound(studio, soundKey({ describe: PLANE, durationSec: 2 }))!.source, "freesound");
  await fake.close();
  studio.close();

  const gated = "Stable Audio Open's files cannot be downloaded yet. Open https://huggingface.co/stabilityai/stable-audio-open-1.0 while signed in to Hugging Face, accept the licence there, then run: npm run setup:sfx";
  studio = await tempStudio({ studio: { sounds: { engine: "stable-audio", python: fakePython(dir, { exit: 3, message: gated }).file } } });
  forgetSoundFailures();
  made = await oneScene(studio, [{ describe: PLANE, at: { sec: 0 } }]);
  const log: string[] = [];
  const mix = await buildSoundtrack(studio, made.project, made.parts, path.join(studio.workspaceDir, "mix"), (m) => log.push(m));
  assert.ok(fs.existsSync(mix.mix));
  assert.match(log.join("\n"), /The sound model could not be used: Stable Audio Open's files cannot be downloaded yet/);
  assert.deepEqual(gpuHolders(), []);
  studio.close();
});

test("the graphics card is shared by renders and voices, and held alone by a sound model", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-gate-test-"));
  const order: string[] = [];
  const hold = (name: string, ms: number) => async () => {
    order.push(`${name} starts`);
    await new Promise((r) => setTimeout(r, ms));
    order.push(`${name} ends`);
  };
  // Two renders run side by side, as they always have.
  await Promise.all([withGpu("shared", { who: "Blender", dir }, hold("render A", 150)), withGpu("shared", { who: "Blender", dir }, hold("render B", 150))]);
  assert.deepEqual(order.slice(0, 2).sort(), ["render A starts", "render B starts"]);

  // The model waits for a render that is running; a render that arrives while it waits queues behind it.
  order.length = 0;
  const waits: string[] = [];
  const first = withGpu("shared", { who: "Blender", dir }, hold("render", 500));
  await new Promise((r) => setTimeout(r, 50));
  const model = withGpu("alone", { who: "the sound model", dir, log: (m) => waits.push(m) }, hold("model", 300));
  await new Promise((r) => setTimeout(r, 100));
  const late = withGpu("shared", { who: "the narration", dir, log: (m) => waits.push(m) }, hold("voice", 10));
  await Promise.all([first, model, late]);
  assert.deepEqual(order, ["render starts", "render ends", "model starts", "model ends", "voice starts", "voice ends"]);
  assert.match(waits.join("\n"), /Waiting for the graphics card: Blender is using it/);
  assert.match(waits.join("\n"), /Waiting for the graphics card: the sound model needs it to itself/);

  // A model that cannot get the card in time gives up, and its job is not run; a render goes ahead instead of failing.
  const long = withGpu("shared", { who: "Blender", dir }, hold("long render", 700));
  await new Promise((r) => setTimeout(r, 50));
  let ran = false;
  await assert.rejects(withGpu("alone", { who: "the sound model", dir, waitSec: 0.2, whenBusy: "skip" }, async () => void (ran = true)), GpuBusy);
  assert.equal(ran, false);
  await long;
  const stuck = withGpu("alone", { who: "the sound model", dir }, hold("slow model", 1500));
  await new Promise((r) => setTimeout(r, 50));
  const said: string[] = [];
  await withGpu("shared", { who: "Blender", dir, waitSec: 0.2, log: (m) => said.push(m) }, hold("impatient render", 10));
  assert.match(said.join("\n"), /Going ahead anyway/);
  await stuck;

  // A holder whose process is gone is forgotten.
  fs.writeFileSync(path.join(dir, "999999999-1.json"), JSON.stringify({ pid: 999999999, use: "alone", who: "a crashed model", at: Date.now() }));
  await withGpu("shared", { who: "Blender", dir, waitSec: 5 }, hold("after a crash", 10));
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("a video from the person's script carries their sounds to the scene plan, the scene builder and the mix, and the page shows where each came from", async () => {
  const studio = await tempStudio();
  const script = [
    "## Take-off",
    "An airliner climbs out over the city at dawn, and every window below it rattles in its frame for a moment.",
    "[Visual: A plane crosses the frame from left to right above rooftops]",
    "[Sound: jet airliner passing overhead | start | low]",
    "",
    "Four forces decide whether it stays up there: lift, weight, thrust and drag, and they are never at rest.",
    "",
    "## Landing",
    "Coming down is the same four forces again, only now the pilot lets weight win, a little at a time.",
  ].join("\n");
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const api = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(`${server.url}${url}`, { method, headers: { "x-studio": "1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    assert.ok(res.ok, `${method} ${url}: ${text}`);
    return JSON.parse(text);
  };
  try {
    const preview = await api("POST", "/api/own-script/preview", { script });
    assert.equal(preview.sounds, 1);
    const made = createProject(studio, { description: "Why planes stay up." });
    setOwnScript(studio, made.id, script);
    const slug = made.slug;
    o.startStage(made.id);
    await o.idle();
    // A script with nothing to decide has its outline approved by itself, and the style guide is written.
    assert.equal(getProject(studio, made.id).stage, "bible");
    for (const stage of ["foundation", "chapters", "scenes"]) {
      assert.equal(o.approveStage(made.id).stage, stage);
      await o.idle();
    }
    const project = (await api("GET", `/api/projects/${slug}`)) as { project: { id: string }; sounds: { engine: string; ready: boolean } };
    const scenes = listScenes(studio, project.project.id);
    const opening = scenes.find((s) => /airliner climbs/.test(s.plan.narration))!;
    assert.deepEqual(opening.plan.sounds, [{ cue: "jet airliner passing overhead", at: "start", volume: 0.3 }]);
    assert.ok(scenes.filter((s) => s !== opening).every((s) => !s.plan.sounds));
    // The scene builder was told what the plan asks for, and put it in the spec as a described sound.
    const spec = currentVersion(studio, getScene(studio, opening.id))!.spec;
    assert.deepEqual(spec.sfx.find((s) => s.describe), { describe: "jet airliner passing overhead", at: { sec: 0 }, volume: 0.3 });
    assert.deepEqual(project.sounds.engine, "mock");

    // Mixed, it is a sound file of the video, and the page says where it came from.
    const version = currentVersion(studio, getScene(studio, opening.id))!;
    const sound = await buildSoundtrack(studio, getProject(studio, project.project.id), [{ versionId: version.id, startFrame: 0, frames: version.durationFrames! }], path.join(studio.workspaceDir, "mix"));
    assert.ok(sound.effects.some((e) => e.label === "jet airliner passing overhead" && e.atSec === 0));
    const after = await api("GET", `/api/projects/${slug}`);
    const shown = after.assets.find((a: { sound: { describe: string } | null }) => a.sound?.describe === "jet airliner passing overhead");
    assert.equal(shown.sound.source, "mock");
    assert.ok(shown.url);

    // The Freesound key is kept and never sent back; "make another" forgets the kept sound.
    await api("POST", "/api/sound-key", { key: "abcDEF123456" });
    assert.ok(!JSON.stringify(await api("GET", `/api/projects/${slug}`)).includes("abcDEF123456"));
    await api("POST", `/api/sounds/${shown.sound.key}/again`);
    assert.equal(keptSound(studio, shown.sound.key), undefined);
    const refused = await fetch(`${server.url}/api/sounds/not-a-key/again`, { method: "POST", headers: { "x-studio": "1" } });
    assert.equal(refused.status >= 400 && refused.status < 500, true);
  } finally {
    await server.close();
    studio.close();
  }
});
