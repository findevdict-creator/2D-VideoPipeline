import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MockSpeechEngine } from "../packages/core/src/voice/engine.js";
import { dubLanguage, forSpeech, pieces, recordLanguage, serializeCues, subtitleCues, type DubPart } from "../packages/core/src/studio/dub.js";
import { probe } from "../packages/core/src/studio/media/ffmpeg.js";
import { readWav } from "../packages/core/src/studio/media/wav.js";
import { getLanguage, LANGUAGES } from "../packages/core/src/studio/model/language.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { changeSettings, describeSettings } from "../packages/core/src/studio/settings.js";
import { MIX_RATE } from "../packages/core/src/studio/sound/mix.js";
import { importAsset } from "../packages/core/src/studio/store/assets.js";
import { createProject, getProject, projectPaths, updateProject } from "../packages/core/src/studio/store/projects.js";
import { currentVersion, listScenes } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { getTranslation, parseLines, sampleTranslator, saveTranslation, type LineToShorten, type Translator } from "../packages/core/src/studio/translations.js";
import { getVoiceTrack } from "../packages/core/src/studio/voice.js";
import { writeWav } from "../packages/core/src/studio/media/wav.js";
import { Orchestrator } from "../packages/core/src/studio/workflow.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { BROWSER, needsBrowser, tempStudio } from "./helpers/studio.js";
import { startServer } from "../packages/server/src/server.js";
import { projectSnapshot } from "../packages/server/src/snapshot.js";
import { addLanguages, exportVideo, listExports } from "../packages/core/src/studio/export.js";
import { newId, nowIso } from "../packages/core/src/studio/ids.js";
import { saveYouTubeDetails } from "../packages/core/src/studio/youtube.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

async function built(studio: Studio, o: Orchestrator, seconds = 100) {
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: seconds });
  o.startStage(project.id);
  await o.idle();
  for (const stage of ["bible", "foundation", "chapters", "scenes"]) {
    assert.equal(o.approveStage(project.id).stage, stage);
    await o.idle();
  }
  return project;
}

/** Where each scene starts and how long it is, the way the assembler lays them out. */
function layoutOf(studio: Studio, projectId: string): DubPart[] {
  let start = 0;
  return listScenes(studio, projectId).map((scene) => {
    const version = currentVersion(studio, scene)!;
    const part = { sceneId: scene.id, versionId: version.id, startFrame: start, frames: version.durationFrames! };
    start += part.frames;
    return part;
  });
}

const words = (n: number) => Array.from({ length: n }, (_, i) => `shabd${i}`).join(" ");
const count = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** A translator whose lines are a chosen share of the English line's length, and that notes what it was asked to shorten. */
function stretching(shares: number[]): Translator & { shortened: LineToShorten[]; translated: number } {
  const sample = sampleTranslator();
  const t = {
    shortened: [] as LineToShorten[],
    translated: 0,
    translate: async (lines: { id: string; english: string }[]) => {
      t.translated += lines.length;
      return new Map(lines.map((l, i) => [l.id, words(Math.round(count(l.english) * (shares[i] ?? 1)))]));
    },
    shorten: async (lines: LineToShorten[], context: Parameters<Translator["shorten"]>[1]) => {
      t.shortened.push(...lines);
      return sample.shorten(lines, context);
    },
  };
  return t;
}

test("the languages are settings at every level, and a voice has to speak the language it is chosen for", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = await built(studio, o, 60);
  const [first] = listScenes(studio, project.id);

  assert.deepEqual(getProject(studio, project.id).settings.languages.codes, [], "no language is made unless one is chosen");
  assert.equal(getLanguage("Hindi").code, "hi");
  assert.throws(() => getLanguage("ur"), /not a language the studio can narrate in.*hi \(Hindi\)/);
  const keys = describeSettings(studio, { level: "scene", id: first!.id }).settings.map((s) => s.key);
  assert.ok(keys.includes("languages.voices.hi") && keys.includes("languages.maxSpeedUp") && keys.includes("languages.keepTerms"), "a scene can have its own voice, speed limit and kept words");
  assert.ok(!keys.includes("languages.codes"), "which languages are made is decided for a whole video");

  changeSettings(studio, { level: "studio" }, { set: { "languages.codes": ["hi"], "languages.maxSpeedUp": 1.1 } });
  changeSettings(studio, { level: "video", id: project.id }, { set: { "languages.codes": ["hi", "es"] } });
  changeSettings(studio, { level: "scene", id: first!.id }, { set: { "languages.voices.hi": "hm_omega" } });
  assert.deepEqual(getProject(studio, project.id).settings.languages.codes, ["hi", "es"]);
  assert.equal(getProject(studio, project.id).settings.languages.maxSpeedUp, 1.1, "what the video does not set comes from the studio");
  assert.throws(() => changeSettings(studio, { level: "video", id: project.id }, { set: { "languages.codes": ["xx"] } }), /Narrate also in/);
  changeSettings(studio, { level: "video", id: project.id }, { set: { "languages.codes": [] } });
  assert.deepEqual(getProject(studio, project.id).settings.languages.codes, [], "a video can make none where the studio makes some");

  const parts = layoutOf(studio, project.id);
  await recordLanguage(studio, project.id, "hi", parts, { translator: sampleTranslator() });
  const spoken = MockSpeechEngine.last!.items;
  assert.deepEqual([...new Set(spoken.map((i) => i.lang))], ["h"]);
  assert.equal(spoken.length, 1, "a scene with a voice of its own is recorded in a run of its own");

  changeSettings(studio, { level: "scene", id: first!.id }, { set: { "languages.voices.hi": "af_heart" } });
  await assert.rejects(recordLanguage(studio, project.id, "hi", parts, { translator: sampleTranslator() }), /af_heart does not speak Hindi.*hf_alpha/);
});

test("long text is cut into pieces for the voice and for subtitles, at sentence ends first", () => {
  const hindi = "यह पहला वाक्य है। यह दूसरा वाक्य है, जो थोड़ा लंबा है। और यह तीसरा।";
  assert.deepEqual(pieces(hindi, 30), ["यह पहला वाक्य है।", "यह दूसरा वाक्य है,", "जो थोड़ा लंबा है। और यह तीसरा।"]);
  const long = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} goes here.`).join(" ");
  const spoken = forSpeech(long, getLanguage("es")).split("\n");
  assert.ok(spoken.length >= 2 && spoken.every((s) => s.length <= 160), "no piece is long enough for the voice to drop its end");
  assert.equal(spoken.join(" "), long, "and nothing is lost");
  assert.deepEqual(pieces("一二三四五六七八九十", 4, true), ["一二三四", "五六七八", "九十"], "a language without spaces is cut by character");

  const cues = subtitleCues("One short part. Then a second part that is about twice as long as the first.", 10, 16);
  assert.equal(cues.length, 1, "what fits in one subtitle stays in one");
  const two = subtitleCues(`${"word ".repeat(15)}end. ${"more ".repeat(30)}end.`, 10, 16);
  assert.equal(two.length >= 2, true);
  assert.equal(two[0]!.startSec, 10);
  assert.ok(Math.abs(two.at(-1)!.endSec - 16) < 1e-9, "the subtitles take up exactly the time the line is spoken in");
  assert.ok(two[0]!.endSec - two[0]!.startSec < two[1]!.endSec - two[0]!.endSec + 6, "each for its share of the characters");
  assert.equal(serializeCues([{ startSec: 3661.5, endSec: 3662.25, text: "नमस्ते" }]), "1\n01:01:01,500 --> 01:01:02,250\nनमस्ते\n");
  assert.deepEqual([...parseLines('Here you go:\n```json\n{"lines": [{"id": "a", "text": " एक "}, {"id": "b", "text": ""}]}\n```')], [["a", "एक"]]);
  assert.throws(() => parseLines("I could not do that."), /could not be read/);
  assert.equal(LANGUAGES.every((l) => l.voices.every((v) => v[0] === l.kokoro)), true, "every listed voice speaks its language");
});

test("a line that runs over is sped up within the limit, then shortened, and a person's own line is never rewritten", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = await built(studio, o);
  const parts = layoutOf(studio, project.id);
  assert.equal(parts.length, 4);
  const fps = project.fps;

  // The same length, a tenth longer, more than half as long again, and shorter.
  const translator = stretching([1, 1.1, 1.6, 0.7]);
  const first = await recordLanguage(studio, project.id, "hi", parts, { translator });
  assert.equal(translator.translated, 4);
  assert.deepEqual(first.lines.map((l) => l.status), ["fits", "sped_up", "shortened", "fits"]);
  for (const [i, line] of first.lines.entries()) {
    const part = parts[i]!;
    const english = getVoiceTrack(studio, currentVersion(studio, listScenes(studio, project.id)[i]!)!.voiceTrackId!)!;
    assert.ok(line.speechSec <= line.roomSec + 0.03, `line ${i} is said in the time its scene has`);
    assert.ok(line.track.speechEndSec <= part.frames / fps, "and ends before the scene does");
    assert.equal(line.track.speechStartSec, english.speechStartSec, "it starts where the English line starts");
    assert.ok(line.speedUp <= 1.15 + 1e-9, "nothing is sped up past the limit");
    assert.ok(fs.existsSync(projectPaths(studio, project).abs(line.track.audioPath)));
  }
  assert.equal(first.lines[0]!.speedUp, 1);
  assert.ok(first.lines[1]!.speedUp > 1.01, "a tenth too long is spoken a little faster");
  assert.match(first.lines[1]!.note!, /^Spoken 1\.\d+x faster to fit\.$/);
  assert.deepEqual(translator.shortened.map((l) => l.id), [parts[2]!.sceneId], "only the line that speeding up could not save was shortened");
  assert.ok(translator.shortened[0]!.share > 0.5 && translator.shortened[0]!.share < 0.8, `asked to come down to its share: ${translator.shortened[0]!.share}`);
  assert.ok(count(first.lines[2]!.text) < Math.round(count(first.lines[2]!.english) * 1.6), "the shorter wording is the one kept");
  assert.equal(getTranslation(studio, parts[2]!.sceneId, "hi")!.text, first.lines[2]!.text);
  assert.equal(getTranslation(studio, parts[2]!.sceneId, "hi")!.status, "shortened");

  // Again: nothing is translated and nothing is recorded.
  const before = MockSpeechEngine.last;
  const again = await recordLanguage(studio, project.id, "hi", parts, { translator });
  assert.equal(translator.translated, 4);
  assert.equal(MockSpeechEngine.last, before, "every recording was reused");
  assert.deepEqual(again.lines.map((l) => [l.status, l.track.id]), first.lines.map((l) => [l.status, l.track.id]), "and a shortened line is still known as one");

  // A person's own wording, far too long: said as fast as it takes, reported, and left as written.
  const own = words(count(first.lines[0]!.english) * 2);
  saveTranslation(studio, parts[0]!.sceneId, "hi", own, first.lines[0]!.english);
  const third = await recordLanguage(studio, project.id, "hi", parts, { translator });
  assert.equal(third.lines[0]!.status, "over_limit");
  assert.equal(third.lines[0]!.text, own);
  assert.equal(translator.shortened.length, 1, "it was not handed to Claude to shorten");
  assert.ok(third.lines[0]!.speedUp > 1.5);
  assert.ok(third.lines[0]!.speechSec <= third.lines[0]!.roomSec + 0.03, "it still ends inside its scene");
  assert.match(third.lines[0]!.note!, /past the limit of 1\.15x.*Your own wording is never rewritten/);
  assert.equal(translator.translated, 4, "and the other lines were left alone");

  // Emptying it gives the line back to Claude.
  saveTranslation(studio, parts[0]!.sceneId, "hi", "", first.lines[0]!.english);
  const fourth = await recordLanguage(studio, project.id, "hi", parts, { translator: stretching([1]) });
  assert.equal(fourth.lines[0]!.status, "fits");

  // A higher limit on one scene lets its line through without shortening.
  changeSettings(studio, { level: "scene", id: parts[2]!.sceneId }, { set: { "languages.maxSpeedUp": 1.5 } });
  const lenient = stretching([1.3, 1.3, 1.3, 1.3]);
  const es = await recordLanguage(studio, project.id, "es", parts, { translator: lenient });
  assert.deepEqual(es.lines.map((l) => l.status), ["shortened", "shortened", "sped_up", "shortened"]);
  assert.deepEqual([...new Set(MockSpeechEngine.last!.items.map((i) => i.voice))], ["ef_dora"]);
});

test("a language is one audio file as long as the video, with the music under its own speech, and subtitles in step with it", async () => {
  // Two and a half seconds of silence after each scene's narration, so there are pauses for the music to come back in.
  const studio = await tempStudio({ voice: { padAfterSec: 2.5 } } as never);
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = await built(studio, o, 60);
  const p = projectPaths(studio, project);
  const parts = layoutOf(studio, project.id);
  const total = parts.reduce((n, part) => n + part.frames, 0) / project.fps;

  // A steady tone for music, so any change in level is the studio's doing.
  const tone = path.join(studio.workspaceDir, "tone.wav");
  writeWav(tone, { sampleRate: MIX_RATE, samples: Int16Array.from({ length: Math.round(total * MIX_RATE) }, (_, i) => Math.round(Math.sin((2 * Math.PI * 440 * i) / MIX_RATE) * 0.5 * 32767)) });
  const music = await importAsset(studio, project.id, tone, { label: "Tone" });
  updateProject(studio, project.id, { settings: { music: { assetId: music.id, volume: 0.1, gapVolume: 0.5 }, sfx: { enabled: false }, languages: { format: "wav" } } });

  const folder = path.join(studio.workspaceDir, "out");
  fs.mkdirSync(folder);
  // The Hindi lines are half as long as the English ones: the music has to come back where Hindi stops, not where English does.
  const made = await dubLanguage(studio, project.id, "hi", parts, { folder, name: "video" }, { translator: stretching([0.5, 0.5]) });
  assert.deepEqual([made.language, made.name, made.lines, made.spedUp, made.shortened, made.overLimit], ["hi", "Hindi", 2, 0, 0, 0]);
  assert.equal(made.audio, p.rel(path.join(folder, "video.hi.wav")));
  assert.equal(made.subtitles, p.rel(path.join(folder, "video.hi.srt")));
  assert.equal(made.youtube, null, "no upload details were written, so there are none to translate");

  const info = await probe(path.join(folder, "video.hi.wav"));
  assert.ok(Math.abs(info.durationSec! - total) < 0.03, `the track is as long as the video: ${info.durationSec} against ${total}`);
  const pcm = readWav(path.join(folder, "video.hi.wav"));
  const level = (fromSec: number, toSec: number) => {
    let sum = 0;
    let n = 0;
    for (let i = Math.round(fromSec * pcm.sampleRate); i < Math.round(toSec * pcm.sampleRate) && i < pcm.samples.length; i++, n++) sum += (pcm.samples[i]! / 32768) ** 2;
    return Math.sqrt(sum / Math.max(1, n));
  };
  const scene = listScenes(studio, project.id)[0]!;
  const english = getVoiceTrack(studio, currentVersion(studio, scene)!.voiceTrackId!)!;
  const hindi = (await recordLanguage(studio, project.id, "hi", parts, { translator: sampleTranslator() })).lines[0]!.track;
  assert.ok(hindi.speechEndSec < english.speechEndSec - 1, "the Hindi line ends well before the English one");
  const under = level(hindi.speechStartSec + 0.5, hindi.speechEndSec - 0.3);
  const after = level(hindi.speechEndSec + 1, english.speechEndSec - 0.2);
  assert.ok(after > under * 3, `the music is back up once the Hindi line is over, while English would still be speaking: ${under} then ${after}`);

  const srt = fs.readFileSync(path.join(folder, "video.hi.srt"), "utf8");
  const cues = [...srt.matchAll(/(\d\d):(\d\d):(\d\d),(\d\d\d) --> (\d\d):(\d\d):(\d\d),(\d\d\d)\n(.+)/g)].map((m) => ({ start: +m[1]! * 3600 + +m[2]! * 60 + +m[3]! + +m[4]! / 1000, end: +m[5]! * 3600 + +m[6]! * 60 + +m[7]! + +m[8]! / 1000, text: m[9]! }));
  assert.ok(cues.length >= 2);
  assert.ok(Math.abs(cues[0]!.start - hindi.speechStartSec) < 0.002, "the first subtitle appears with the first word");
  const second = parts[1]!.startFrame / project.fps;
  assert.ok(cues.some((c) => c.start >= second), "the second scene's subtitles are timed from where that scene starts");
  assert.ok(cues.every((c, i) => c.end > c.start && (i === 0 || c.start >= cues[i - 1]!.end - 0.002)), "they follow each other without overlapping");
  assert.equal(cues.map((c) => c.text).join(" "), listScenes(studio, project.id).map((s) => getTranslation(studio, s.id, "hi")!.text).join(" "), "and together they are the lines as spoken");
});

/** An export as an earlier run left it: its row and its folder, without the browser a real one needs. */
function pretendExport(studio: Studio, projectId: string) {
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const folder = path.join(p.exports, "video-landscape-001");
  fs.mkdirSync(folder, { recursive: true });
  const parts = layoutOf(studio, projectId);
  const files = { video: p.rel(path.join(folder, "video-landscape-001.mp4")), subtitles: p.rel(path.join(folder, "video-landscape-001.srt")), thumbnail: null, description: p.rel(path.join(folder, "description.txt")), manifest: p.rel(path.join(folder, "export.json")) };
  fs.writeFileSync(path.join(folder, "export.json"), JSON.stringify({ project: project.title, files: { video: "video-landscape-001.mp4" } }));
  const id = newId("ex");
  studio.db.run(
    "INSERT INTO exports (id, project_id, format, scope, folder, files_json, width, height, duration_sec, scene_versions_json, notes_json, created_at) VALUES (?, ?, 'landscape', 'project', ?, ?, 1920, 1080, ?, ?, '[]', ?)",
    [id, project.id, p.rel(folder), JSON.stringify(files), parts.reduce((n, part) => n + part.frames, 0) / project.fps, JSON.stringify(parts.map((part) => ({ ...part, version: 1 }))), nowIso()],
  );
  return { id, folder, parts };
}

test("languages are added to a video that is already exported, from the page: lines are shown, changed and made again", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const call = async (method: string, url: string, body?: unknown) => {
    const res = await fetch(`${server.url}${url}`, { method, headers: { "x-studio": "1", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    const project = await built(studio, o, 60);
    const p = projectPaths(studio, project);
    await assert.rejects(addLanguages(studio, project.id, { languages: ["hi"] }), /Export the video first/);
    const made = pretendExport(studio, project.id);
    await assert.rejects(addLanguages(studio, project.id), /Choose at least one language first/);
    saveYouTubeDetails(studio, project.id, { title: "Why silence takes sound", description: "A wave and its mirror image add up to nothing.", tags: ["noise"], hashtags: ["sound"] });

    assert.equal((await call("PUT", `/api/settings/video/${project.slug}`, { set: { "languages.codes": ["hi", "es"] } })).status, 200);
    let view = projectSnapshot(studio, o, project.id).languages;
    assert.deepEqual(view.chosen, ["hi", "es"]);
    assert.deepEqual(view.made.map((m) => [m.code, m.lines.length, m.lines.every((l) => l.text === "" && l.english.length > 0)]), [["hi", 2, true], ["es", 2, true]]);

    assert.equal((await call("POST", `/api/projects/${project.slug}/languages`, { languages: ["klingon"] })).status, 400);
    assert.deepEqual((await call("POST", `/api/projects/${project.slug}/languages`)).data, { started: true });
    await o.idle();
    const record = listExports(studio, project.id)[0]!;
    assert.deepEqual(record.files.languages!.map((l) => [l.language, path.basename(l.audio), path.basename(l.subtitles!), path.basename(l.youtube!)]), [
      ["hi", "video-landscape-001.hi.m4a", "video-landscape-001.hi.srt", "youtube.hi.txt"],
      ["es", "video-landscape-001.es.m4a", "video-landscape-001.es.srt", "youtube.es.txt"],
    ]);
    const audio = await probe(p.abs(record.files.languages![0]!.audio));
    assert.ok(Math.abs(audio.durationSec! - record.durationSec) < 0.06, `the audio is as long as the video: ${audio.durationSec} against ${record.durationSec}`);
    const sheet = fs.readFileSync(p.abs(record.files.languages![0]!.youtube!), "utf8");
    assert.ok(sheet.startsWith("TITLE (Hindi)\nWhy silence takes sound\n\nDESCRIPTION (Hindi)\nA wave and its mirror image add up to nothing."), sheet);
    assert.ok(sheet.includes(`0:00 ${listChapters(studio, project.id)[0]!.title}`) || listChapters(studio, project.id).length < 2, "with the chapter times");
    const manifest = JSON.parse(fs.readFileSync(path.join(made.folder, "export.json"), "utf8"));
    assert.deepEqual(manifest.files.languages.map((l: { language: string; audio: string }) => [l.language, l.audio]), [["hi", "video-landscape-001.hi.m4a"], ["es", "video-landscape-001.es.m4a"]]);

    const snap = projectSnapshot(studio, o, project.id);
    assert.ok(snap.exports[0]!.languages[0]!.audioUrl!.includes("video-landscape-001.hi.m4a"));
    view = snap.languages;
    const line = view.made[0]!.lines[0]!;
    assert.deepEqual([line.status, line.edited, line.outdated, line.speedUp], ["fits", false, false, 1]);
    assert.match(line.audioUrl!, /\/voice\/.+\/hi\/.+\.wav/);

    // A person's own wording, saved from the page.
    const own = words(4);
    assert.equal((await call("PUT", `/api/scenes/${line.sceneId}/translations/hi`, { text: own })).data.translation.text, own);
    assert.equal((await call("PUT", `/api/scenes/${line.sceneId}/translations/xx`, { text: own })).status, 400);
    let changed = projectSnapshot(studio, o, project.id).languages.made[0]!.lines[0]!;
    assert.deepEqual([changed.text, changed.edited, changed.status, changed.audioUrl], [own, true, null, null], "a new wording has no recording yet");
    const before = MockSpeechEngine.last;
    await o.languages(project.id, { languages: ["hi"] });
    assert.notEqual(MockSpeechEngine.last, before);
    assert.deepEqual(MockSpeechEngine.last!.items.map((i) => i.text), [own], "only the changed line was recorded again");
    assert.deepEqual(listExports(studio, project.id)[0]!.files.languages!.map((l) => l.language), ["es", "hi"], "the other language's files stay");
    changed = projectSnapshot(studio, o, project.id).languages.made[0]!.lines[0]!;
    assert.deepEqual([changed.text, changed.status], [own, "fits"]);

    // Emptied, the line goes back to Claude.
    assert.equal((await call("PUT", `/api/scenes/${line.sceneId}/translations/hi`, { text: "" })).data.translation, null);
    assert.equal(getTranslation(studio, line.sceneId, "hi"), undefined);
  } finally {
    await server.close();
    o.stop();
  }
});

test("with real rendering: an export makes the languages ticked in the settings, each as long as the video", needsBrowser, async () => {
  const studio = await tempStudio({ render: { browserExecutable: BROWSER, resolution: 360 } } as never);
  const runner = new MockStudioRunner();
  runner.stills = false;
  const o = new Orchestrator(studio, runner);
  try {
    const project = await built(studio, o, 60);
    const p = projectPaths(studio, project);
    for (const scene of listScenes(studio, project.id)) o.approveScene(scene.id);
    changeSettings(studio, { level: "video", id: project.id }, { set: { "languages.codes": ["hi"] } });
    const result = await exportVideo(studio, project.id, { concurrency: 2 });
    assert.deepEqual(result.export.notes.filter((n) => /audio was not made/.test(n)), []);
    const [hi] = result.export.files.languages!;
    assert.equal(hi!.language, "hi");
    const video = await probe(result.file);
    const audio = await probe(p.abs(hi!.audio));
    assert.ok(Math.abs(audio.durationSec! - video.durationSec!) < 0.06, `${audio.durationSec} against ${video.durationSec}`);
    assert.ok(fs.existsSync(p.abs(hi!.subtitles!)));
    const without = await exportVideo(studio, project.id, { concurrency: 2, languages: false });
    assert.equal(without.export.files.languages, undefined, "an export can be asked for without them");
  } finally {
    o.stop();
  }
});
