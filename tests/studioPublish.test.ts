import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startServer } from "../packages/server/src/server.js";
import { changeSettings } from "../packages/core/src/studio/settings.js";
import { DESIGN_GUIDE, RETENTION_GUIDE, SHORTS_GUIDE, THUMBNAIL_GUIDE } from "../packages/core/src/paths.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { listRuns } from "../packages/core/src/studio/store/runs.js";
import { checkImageBrief, composeImagePrompt, IMAGE_PROMPT_RULES, IMAGE_PROMPT_RULES_SHORT, saveThumbnail, thumbnailSize, thumbnailUploadSize, checkThumbnail, checkThumbnailText, getThumbnail, THUMBNAIL_SIZE } from "../packages/core/src/studio/thumbnail.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { checkVoice, previewVoice, setVoice, VOICES } from "../packages/core/src/studio/voices.js";
import { voiceSettings } from "../packages/core/src/studio/voice.js";
import { chapterNote, chapterTimes, checkDescription, checkTitles, fullDescription, getYouTubeDetails, parseDetails, TAGS_MAX, tidyDetails, uploadSheet, videoBrief, writeYouTubeDetails } from "../packages/core/src/studio/youtube.js";
import { getRetentionCheck, measuredFindings, measureScript, packaging, parseRetentionCheck, retentionReport, scriptLines, writeRetentionCheck } from "../packages/core/src/studio/retention.js";
import { answerReport, answerStatus, getAnswerCheck, parseAnswerCheck, scriptFingerprint } from "../packages/core/src/studio/answer.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { pngSize } from "./helpers/media.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { BROWSER, needsBrowser, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

// ---------- Design guides ----------

test("the design guides exist and the runs that draw are told to read them", () => {
  const scene = fs.readFileSync(DESIGN_GUIDE, "utf8");
  for (const heading of ["## One idea, one focal point", "## Layout", "## Text", "## Colour", "## Motion", "## Before you hand the scene over"]) assert.ok(scene.includes(heading), heading);
  const thumbnail = fs.readFileSync(THUMBNAIL_GUIDE, "utf8");
  for (const heading of ["## The three-element rule", "## Curiosity", "## Text", "## Colour and contrast", "## Stand out from the feed", "## One style across videos", "## The image prompt", "## The stamp test"]) assert.ok(thumbnail.includes(heading), heading);
  assert.ok(systemPrompt("scene").includes(DESIGN_GUIDE));
  assert.ok(systemPrompt("foundation").includes(DESIGN_GUIDE));
  assert.ok(systemPrompt("thumbnail").includes(THUMBNAIL_GUIDE));
  assert.ok(!systemPrompt("chapter").includes(DESIGN_GUIDE), "a run that only writes is not sent to the design guide");
});

// ---------- Voice ----------

test("a project's narrator and pace can be chosen, and a sample is recorded once per voice", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION });
  assert.equal(project.settings.voice.kokoroVoice, "af_heart");
  assert.ok(VOICES.length >= 20);
  assert.equal(new Set(VOICES.map((v) => v.id)).size, VOICES.length);
  assert.deepEqual(VOICES.find((v) => v.id === "bm_george"), { id: "bm_george", name: "George", accent: "British", gender: "male" });
  for (const v of VOICES) assert.equal(checkVoice(v.id), v.id);

  const changed = setVoice(studio, project.id, { voice: "BM_George", pace: "slow" });
  assert.deepEqual([changed.settings.voice.kokoroVoice, changed.settings.voice.pace], ["bm_george", "slow"]);
  const settings = voiceSettings(studio, changed);
  assert.equal(settings.voice, "bm_george");
  assert.equal(settings.language, "b", "a British voice is spoken as British English");
  // Only the pace: the voice stays.
  const faster = setVoice(studio, project.id, { pace: "fast" }).settings.voice;
  assert.deepEqual([faster.kokoroVoice, faster.pace], ["bm_george", "fast"]);
  assert.throws(() => setVoice(studio, project.id, { voice: "George" }), /"George" is not a voice\. A voice is named like af_heart/);
  assert.throws(() => setVoice(studio, project.id, { pace: "brisk" }), /pace is one of: slow, normal, fast/);
  assert.equal(getProject(studio, project.id).settings.voice.kokoroVoice, "bm_george");

  const p = projectPaths(studio, project);
  const sample = await previewVoice(studio, project.id, { voice: "af_bella", pace: "normal" });
  assert.equal(sample.silent, true, "the stand-in voice is silent, and says so");
  assert.ok(fs.statSync(p.abs(sample.file)).size > 1000);
  const made = fs.statSync(p.abs(sample.file)).mtimeMs;
  assert.equal((await previewVoice(studio, project.id, { voice: "af_bella", pace: "normal" })).file, sample.file);
  assert.equal(fs.statSync(p.abs(sample.file)).mtimeMs, made, "the same sample is not recorded twice");
  assert.notEqual((await previewVoice(studio, project.id, { voice: "af_bella", pace: "slow" })).file, sample.file);
  // Listening to a voice does not choose it.
  assert.equal(getProject(studio, project.id).settings.voice.kokoroVoice, "bm_george");
  await assert.rejects(previewVoice(studio, project.id, { voice: "nobody" }), /is not a voice/);
  studio.close();
});

// ---------- Upload details ----------

test("upload details are brought inside what YouTube accepts", () => {
  const tidy = tidyDetails({
    title: `  How   <b>GPS</b> works ${"very ".repeat(30)}well `,
    description: "Line one.\r\n\r\nLine <two>.",
    tags: ["GPS", "gps", "#satellites", "how gps works", "a,b", ...Array.from({ length: 80 }, (_, i) => `filler tag number ${i}`)],
    hashtags: ["#GPS", "space travel!", "gps", "maps", "extra"],
    alternativeTitles: ["How does GPS find you?", "How does GPS find you?"],
  });
  assert.ok(tidy.title.length <= 100 && tidy.title.endsWith("…") && tidy.title.startsWith("How bGPS/b works"), tidy.title);
  assert.equal(tidy.description, "Line one.\n\nLine two.");
  assert.deepEqual(tidy.tags.slice(0, 4), ["gps", "satellites", "how gps works", "ab"]);
  const cost = tidy.tags.reduce((n, t, i) => n + t.length + (t.includes(" ") ? 2 : 0) + (i ? 1 : 0), 0);
  assert.ok(cost <= TAGS_MAX && cost > TAGS_MAX - 30, `the tags use ${cost} of ${TAGS_MAX} characters`);
  assert.deepEqual(tidy.hashtags, ["GPS", "spacetravel", "gps"]);
  assert.deepEqual(tidy.alternativeTitles, ["How does GPS find you?"]);
  assert.throws(() => tidyDetails({ title: "Only a title" }), /did not give a title and a description/);

  // Five titles, each under 60 characters, hook word first.
  const five = { title: "Why your phone needs a fourth satellite", alternativeTitles: ["4 satellites: why GPS needs one more than you think", "GPS is a clock problem, not a map problem", "What if one GPS satellite went dark?", "How GPS finds you from 20,000 km away"] };
  assert.deepEqual(checkTitles(five), []);
  const broken = checkTitles({ title: "The surprising way that satellites and atomic clocks find your phone", alternativeTitles: ["How GPS works"] });
  assert.match(broken.join(" "), /There are 2 different titles\. Give 5/);
  assert.match(broken.join(" "), /has 68 characters\. Every title stays under 60/);
  assert.match(broken.join(" "), /opens on "the"\. Put the hook word first/);
  assert.match(checkTitles({ ...five, title: "x".repeat(60) }).join(" "), /has 60 characters/);
  assert.deepEqual(checkTitles({ ...five, title: "x".repeat(59) }), []);
  // YouTube's advice: capitals and emoji sparingly. One stressed word and a name in capitals are fine.
  assert.deepEqual(checkTitles({ ...five, title: "Why GPS NEVER loses you" }), []);
  assert.match(checkTitles({ ...five, title: "GPS will NEVER EVER LOSE you" }).join(" "), /has 3 words in capitals \("NEVER", "EVER", "LOSE"\)/);
  assert.match(checkTitles({ ...five, title: "Why GPS never loses you 🛰️🔥" }).join(" "), /has 2 emoji/);

  // The description's first lines carry the hook and a main word of the title.
  const said = { title: "Why your phone needs a fourth satellite", description: "Three satellites can place you, so why does every phone wait for one more? The answer is a clock." };
  assert.deepEqual(checkDescription(said), []);
  assert.match(checkDescription({ ...said, description: `In this video we look at positioning. ${said.description}` }).join(" "), /opens on "In this video"/);
  assert.match(checkDescription({ ...said, description: `${"Navigation depends on timing signals from orbit, measured very carefully indeed. ".repeat(2)}${said.description}` }).join(" "), /share no main word with the title .* \("phone", "fourth", "satellite"\)/);

  // Claude's answer, with a sentence and a code fence around it.
  const parsed = parseDetails('Here it is:\n```json\n{"title": "How GPS works", "description": "Satellites and clocks.", "tags": "gps, satellites", "hashtags": ["gps"]}\n```');
  assert.deepEqual([parsed.title, parsed.tags, parsed.hashtags], ["How GPS works", ["gps", "satellites"], ["gps"]]);
  assert.throws(() => parseDetails("I would call it GPS."), /could not be read/);

  const chapters = [
    { title: "The question", time: "0:00" },
    { title: "How it works", time: "0:31" },
  ];
  assert.equal(fullDescription(parsed, chapters), "Satellites and clocks.\n\nChapters\n0:00 The question\n0:31 How it works\n\n#gps");
  assert.equal(fullDescription(parsed, chapters.slice(0, 1)), "Satellites and clocks.\n\n#gps", "one chapter is no chapter list");
  // YouTube reads chapters only from a list that starts at 0:00 with every chapter at least ten seconds long.
  const uneven = [{ title: "Hook", time: "0:02" }, { title: "Too soon", time: "0:08" }, { title: "How it works", time: "0:31" }, { title: "The answer", time: "1:02:03" }];
  assert.deepEqual(chapterTimes(uneven).map((c) => `${c.time} ${c.title}`), ["0:00 Hook", "0:31 How it works", "1:02:03 The answer"]);
  assert.match(chapterNote(uneven)!, /^1 chapter starts less than 10 seconds after the one before/);
  assert.match(chapterNote(chapters)!, /YouTube makes chapters from 3 or more times .* This video has 2, so the times in the description are links without chapter marks/);
  assert.equal(chapterNote(uneven.filter((c) => c.title !== "Too soon")), undefined);
  assert.equal(chapterNote(chapters.slice(0, 1)), undefined);
  // The channel's closing lines sit under the chapters and above the hashtags.
  assert.equal(fullDescription(parsed, chapters, "", " More on navigation: https://example.com/playlist "), "Satellites and clocks.\n\nChapters\n0:00 The question\n0:31 How it works\n\nMore on navigation: https://example.com/playlist\n\n#gps");
  const sheet = uploadSheet(parsed, chapters);
  assert.match(sheet, /^TITLE\nHow GPS works\n\nDESCRIPTION\nSatellites and clocks\./);
  assert.match(sheet, /TAGS \(paste into the Tags box\)\ngps, satellites\n$/);
});

test("upload details are written from the video's plan and narration, kept with the project and editable", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${server.url}${path}`, { method, headers: { "x-studio": "1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
    o.startStage(project.id);
    await o.idle();
    for (const stage of ["bible", "foundation", "chapters", "scenes"]) {
      assert.equal(o.approveStage(project.id).stage, stage);
      await o.idle();
    }
    assert.equal(getYouTubeDetails(studio, project.id), undefined);
    assert.equal((await call("GET", `/api/projects/${project.slug}`)).data.youtube, null);

    // What Claude is given: the request, the outline, the chapters and every word of narration.
    const brief = videoBrief(studio, project.id, "Aim it at students.");
    for (const part of [DESCRIPTION, "Outline:", "Chapters:", "Narration:", "Aim it at students."]) assert.ok(brief.includes(part), part);

    const written = await call("POST", `/api/projects/${project.slug}/youtube`, {});
    assert.equal(written.status, 200, JSON.stringify(written.data));
    assert.equal(written.data.title, project.title);
    assert.ok(written.data.tags.includes("animated explainer"));
    assert.equal(written.data.hashtags.length, 3);
    assert.deepEqual((await call("GET", `/api/projects/${project.slug}`)).data.youtube.title, project.title);

    // The person's edits are held to the same limits, and what they did not touch stays.
    const edited = await call("PATCH", `/api/projects/${project.slug}/youtube`, { title: "How headphones cancel noise", tags: "Noise Cancelling, headphones, noise cancelling" });
    assert.deepEqual([edited.data.title, edited.data.tags], ["How headphones cancel noise", ["noise cancelling", "headphones"]]);
    assert.equal(edited.data.description, written.data.description);
    const emptied = await call("PATCH", `/api/projects/${project.slug}/youtube`, { title: "  " });
    assert.equal(emptied.status, 400);
    assert.equal(getYouTubeDetails(studio, project.id)!.title, "How headphones cancel noise", "an empty title is refused and nothing changes");
    // Written again: the stand-in runner's answer replaces the edits.
    assert.equal((await writeYouTubeDetails(studio, project.id)).title, project.title);
  } finally {
    await server.close();
    o.stop();
    studio.close();
  }
});

// ---------- Retention ----------

test("the retention guide exists and the runs that plan and write are told to read it", () => {
  const retentionGuide = fs.readFileSync(RETENTION_GUIDE, "utf8");
  for (const heading of ["## The promise", "## Start from what the viewer believes", "## The first thirty seconds", "## Order by curiosity, not by textbook", "## But and therefore", "## The ending", "## A Short is a different thing"]) assert.ok(retentionGuide.includes(heading), heading);
  assert.ok(systemPrompt("outline").includes(RETENTION_GUIDE));
  assert.ok(systemPrompt("chapter").includes(RETENTION_GUIDE));
  assert.ok(!systemPrompt("scene").includes(RETENTION_GUIDE), "a run that only draws is not sent to the story guide");
  // The outline carries the promise that the title and the thumbnail are made from.
  for (const line of ['"Promise"', '"Working title:"', '"Thumbnail idea:"', '"Key visual:"', '"Opening line:"', '"Stakes:"', "under 60 characters, hook word first", "five to eight minutes"]) assert.ok(systemPrompt("outline").includes(line), line);
  // The hook: the most dramatic moment first, the stakes and the key visual by ten seconds, a reveal every 30 to 45 seconds.
  for (const kind of ["script", "chapter"] as const) {
    for (const rule of ["most dramatic true moment or claim", "no channel name", "within the first ten seconds", "every 30 to 45 seconds"]) assert.ok(systemPrompt(kind).includes(rule), `${kind}: ${rule}`);
  }
  for (const fromScript of [true, false]) assert.match(systemPrompt("chapter", { fromScript }), /"Key visual".*on screen within the first ten seconds/);
  const guide = fs.readFileSync(RETENTION_GUIDE, "utf8");
  for (const rule of ["## The title", "## Length", "five to eight minutes", "By ten seconds the key visual is on screen", "Every 30 to 45 seconds", "hook word comes first"]) assert.ok(guide.includes(rule), rule);
  assert.ok(fs.readFileSync(THUMBNAIL_GUIDE, "utf8").includes("## The image prompt"));
  assert.match(systemPrompt("thumbnail"), /never repeats a word of the title/);
  assert.match(systemPrompt("chapter"), /no recap of what was covered/);
});

test("a script is measured for how it opens, what stalls and what runs long", () => {
  const lines = [
    { where: "1.1 Hello", chapter: "1. Start", narration: "Hey guys, welcome to the channel. In this video we look at GPS." },
    { where: "1.2 Middle", chapter: "1. Start", narration: Array.from({ length: 70 }, (_, i) => `word${i}`).join(" ") + "." },
    { where: "2.1 End", chapter: "2. End", narration: "To recap, four satellites. Thanks for watching, and subscribe." },
  ];
  const m = measureScript(lines);
  assert.equal(m.firstSentence, "Hey guys, welcome to the channel.");
  assert.equal(m.opening.split(" ").length, 75);
  assert.deepEqual(m.longScenes, ["1.2 Middle"]);
  const findings = measuredFindings(m, lines);
  assert.ok(findings.some((f) => f.where === "Opening" && f.severity === "high" && /a greeting/.test(f.problem)));
  assert.ok(findings.some((f) => f.where === "Ending" && f.severity === "high" && /thanks for watching/.test(f.problem)));
  assert.ok(findings.some((f) => f.where === "1.2 Middle" && f.severity === "low"));
  // A clean script raises nothing.
  const clean = [{ where: "1.1 A", chapter: "1. A", narration: "Your phone needs four satellites, not three. The fourth one tells the time." }];
  assert.deepEqual(measuredFindings(measureScript(clean), clean), []);

  // Claude's answer is brought into shape, and what was counted is added to what was judged.
  const check = parseRetentionCheck('Here: {"summary": "It opens slowly.", "promise": "Why four satellites.", "findings": [{"where": "1.2 Middle", "problem": "Restates 1.1.", "fix": "Cut it.", "severity": "urgent"}, {"where": "x", "problem": "", "fix": ""}], "short": {"chapter": "2. End", "openingLine": "Three satellites are not enough."}}', m, findings);
  assert.equal(check.verdict, "fix-first");
  assert.equal(check.findings[0]!.severity, "high", "the most severe come first");
  assert.ok(check.findings.some((f) => f.problem === "Restates 1.1." && f.severity === "medium"), "an unknown severity is medium, and an empty finding is dropped");
  assert.deepEqual(check.short, { chapter: "2. End", openingLine: "Three satellites are not enough." });
  assert.match(retentionReport(check), /^FIX FIRST[\s\S]*WHAT TO CHANGE[\s\S]*Best Short: chapter 2\. End/);
  assert.equal(parseRetentionCheck('{"summary": "Good.", "findings": []}', m).verdict, "ready");
  assert.throws(() => parseRetentionCheck("no json", m), /could not be read/);
});

test("the retention check reads the scene lists, is kept with the project, and the title and thumbnail learn of each other", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${server.url}${path}`, { method, headers: { "x-studio": "1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
    await assert.rejects(writeRetentionCheck(studio, project.id), /no narration to check yet/);
    assert.equal((await call("POST", `/api/projects/${project.slug}/retention`, {})).status, 400);
    o.startStage(project.id);
    await o.idle();
    for (const stage of ["bible", "foundation", "chapters", "scenes"]) {
      assert.equal(o.approveStage(project.id).stage, stage);
      await o.idle();
    }
    assert.equal((await call("GET", `/api/projects/${project.slug}`)).data.retention, null);
    const lines = scriptLines(studio, project.id);
    assert.ok(lines.length > 0);
    assert.match(lines[0]!.where, /^1\.1 /);

    const checked = await call("POST", `/api/projects/${project.slug}/retention`, { notes: "40% at 0:30" });
    assert.equal(checked.status, 200, JSON.stringify(checked.data));
    assert.equal(checked.data.measures.scenes, lines.length);
    assert.ok(checked.data.measures.firstSentence.length > 0);
    assert.equal((await call("GET", `/api/projects/${project.slug}`)).data.retention.createdAt, checked.data.createdAt);
    assert.equal(getRetentionCheck(studio, project.id)!.verdict, checked.data.verdict);

    // The title and the thumbnail each learn of the other through the same place.
    assert.deepEqual([packaging(studio, project.id).title, packaging(studio, project.id).thumbnailText], [null, null]);
    await writeYouTubeDetails(studio, project.id);
    assert.equal(packaging(studio, project.id).title, project.title);
    const run = listRuns(studio, project.id).find((r) => r.targetKind === "outline")!;
    const got = (await callTool({ studio, projectId: project.id, run, log: () => {} }, "project_get", {})).output as any;
    assert.equal(got.packaging.title, project.title);
  } finally {
    await server.close();
    o.stop();
    studio.close();
  }
});

// ---------- Answer check ----------

test("the answer check's verdict is read, and a broken promise or a missing reveal asks for confirmation", () => {
  const good = parseAnswerCheck(
    'Sure: {"payoff": {"promise": "Why four satellites.", "answer": "The fourth sets the clock.", "rating": "Kept", "why": "It answers at the depth promised."}, "reveal": {"found": true, "where": "2.1 The clock", "what": "The receiver has no good clock."}, "explainBack": ["a", "b", "c", "d"], "gaps": [{"where": "1.2 Orbits", "kind": "term", "problem": "Trilateration is not explained.", "fix": "Say it is finding a place from distances."}, {"where": "x", "problem": ""}], "claimsChecked": 9, "claims": [{"where": "1.1 Open", "claim": "31 satellites", "state": "supported", "note": ""}, {"where": "2.2 Speed", "claim": "Signals take 67 ms", "state": "something else", "note": "Check the figure."}]}',
    "abc",
    false,
  );
  assert.deepEqual([good.payoff.rating, good.reveal.found, good.confirm, good.confirmedAt, good.script], ["kept", true, [], null, "abc"]);
  assert.equal(good.explainBack.length, 3);
  assert.deepEqual(good.gaps.map((g) => g.kind), ["term"], "a gap with no problem is dropped");
  assert.equal(good.claimsChecked, 9);
  // With no documents nothing can be called supported, and an unknown state is one to verify.
  assert.deepEqual(good.claims.map((c) => c.state), ["verify", "verify"]);
  assert.equal(parseAnswerCheck('{"payoff": {"rating": "kept"}, "reveal": {"found": true}, "claims": [{"claim": "31 satellites", "state": "supported"}, {"claim": "In orbit since 1978", "state": "contradicted", "note": "Page 3 says 1973."}]}', "abc", true).claims.length, 1, "a claim the documents support is counted, not listed");

  const bad = parseAnswerCheck('{"payoff": {"promise": "p", "answer": "a", "rating": "not_kept", "why": "It explains orbits instead."}, "reveal": {"found": false, "what": "Every step is the expected one."}}', "abc", false);
  assert.equal(bad.payoff.rating, "not kept");
  assert.equal(bad.confirm.length, 2);
  assert.match(bad.confirm[0]!, /does not deliver what the title promises\. It explains orbits instead\./);
  assert.match(bad.confirm[1]!, /no moment a viewer could not have guessed/);
  assert.match(answerReport(bad), /^LOOK AT THIS FIRST[\s\S]*Payoff:  not kept[\s\S]*Reveal: none found[\s\S]*Nothing clear enough to repeat/);
  assert.equal(parseAnswerCheck('{"payoff": {"rating": "partly kept"}, "reveal": {"found": true}}', "abc", false).confirm.length, 0, "a thinner payoff is a warning, not a stop");
  assert.throws(() => parseAnswerCheck("no json", "abc", false), /could not be read/);
  assert.throws(() => parseAnswerCheck('{"reveal": {"found": true}}', "abc", false), /no verdict on the payoff/);
});

test("the answer check runs only when asked, and then holds approval until a serious finding is accepted", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${server.url}${path}`, { method, headers: { "x-studio": "1", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: (await res.json()) as any };
  };
  try {
    const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
    assert.equal((await call("POST", `/api/projects/${project.slug}/answer`, {})).status, 400, "there is no script to read yet");
    o.startStage(project.id);
    await o.idle();
    for (const stage of ["bible", "foundation", "chapters"]) {
      assert.equal(o.approveStage(project.id).stage, stage);
      await o.idle();
    }
    // Every chapter has its scene list, and nothing was read: the check never starts by itself.
    assert.equal(getAnswerCheck(studio, project.id), undefined, "the check does not run by itself");
    assert.deepEqual((await call("GET", `/api/projects/${project.slug}`)).data.answer, { check: null, current: false, needsConfirm: false });
    assert.equal((await call("POST", `/api/projects/${project.slug}/answer`, {})).status, 200);
    const first = getAnswerCheck(studio, project.id)!;
    assert.equal(first.script, scriptFingerprint(studio, project.id));
    assert.deepEqual([answerStatus(studio, project.id).current, answerStatus(studio, project.id).needsConfirm], [true, false]);
    const snap = (await call("GET", `/api/projects/${project.slug}`)).data;
    assert.deepEqual([snap.answer.current, snap.answer.needsConfirm], [true, false]);

    // A check that found a broken promise holds every approval back until the person accepts it.
    const p = projectPaths(studio, project);
    const serious = { ...first, payoff: { ...first.payoff, rating: "not kept" }, confirm: ["The video does not deliver what the title promises."] };
    fs.writeFileSync(p.at("answer.json"), JSON.stringify(serious));
    const chapter = listChapters(studio, project.id)[0]!;
    assert.throws(() => o.approveChapter(chapter.id), /The answer check found something[\s\S]*does not deliver what the title promises[\s\S]*Build anyway/);
    assert.throws(() => o.approveStage(project.id), /The answer check found something/);
    assert.equal(getProject(studio, project.id).stage, "chapters", "nothing was approved");
    assert.equal((await call("GET", `/api/projects/${project.slug}`)).data.answer.needsConfirm, true);

    const confirmed = await call("POST", `/api/projects/${project.slug}/answer/confirm`, {});
    assert.equal(confirmed.status, 200, JSON.stringify(confirmed.data));
    assert.ok(confirmed.data.confirmedAt);
    assert.equal(answerStatus(studio, project.id).needsConfirm, false);
    assert.equal(o.approveStage(project.id).stage, "scenes");
    await o.idle();

    // Asked for again by hand, it is written fresh and the earlier acceptance is gone.
    const again = await call("POST", `/api/projects/${project.slug}/answer`, {});
    assert.equal(again.status, 200, JSON.stringify(again.data));
    assert.equal(again.data.confirmedAt, null);
  } finally {
    await server.close();
    o.stop();
    studio.close();
  }
});

// ---------- Thumbnail ----------

const THUMB = `import React from "react";
import { useTheme } from "@pipeline/lib";

export default function Thumbnail() {
  const t = useTheme();
  return (
    <div style={{ position: "absolute", inset: 0, background: t.palette.background }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: t.width / 2, height: t.height, background: "#FF0000" }} />
      <div style={{ position: "absolute", left: 80, top: 260, fontSize: 150, fontWeight: 900, color: "#FFFFFF", fontFamily: t.fontFamily }}>WHY?</div>
    </div>
  );
}
`;

test("a thumbnail run designs through its own tool, and only a still picture passes", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
  assert.throws(() => o.designThumbnail(project.id), /Wait until the outline is written/);
  o.startStage(project.id);
  await o.idle();

  // Designing a thumbnail holds no stage back and is not counted as the stage's work.
  const before = o.stageStatus(project.id);
  o.designThumbnail(project.id);
  assert.equal(o.stageStatus(project.id).running, before.running);
  assert.deepEqual(o.stageStatus(project.id).waitingOn, before.waitingOn);
  assert.throws(() => o.designThumbnail(project.id), /already being worked on/);
  await o.idle();
  const run = listRuns(studio, project.id).find((r) => r.targetKind === "thumbnail")!;
  assert.equal(run.status, "done", run.error ?? "");
  assert.equal(run.agent, "thumbnail-designer");
  const first = getThumbnail(studio, project.id)!;
  assert.equal(first.version, 1);
  // By default a video gets its image prompt only: nothing is drawn and no code is kept, even when code is sent.
  assert.deepEqual([first.image, first.source], [null, null]);
  // The prompt is put together by the studio: the canvas, the brief, the freedom the model has, and the rules.
  assert.match(first.imagePrompt!, /^Create a YouTube thumbnail image, 16:9 widescreen, 4K \(3840 by 2160 pixels\), or the largest size you can make in that shape\.\n\nTHE VIDEO\nThe video is about /);
  assert.match(first.imagePrompt!, /\nYOUR JOB\nDesign the thumbnail yourself\. You choose the subject, the words \(or no words\), the colours and the layout\./);
  for (const [i, rule] of IMAGE_PROMPT_RULES.entries()) assert.ok(first.imagePrompt!.includes(`${i + 1}. ${rule}`), rule);
  assert.ok(!first.imagePrompt!.includes("The video's title is"), "no upload title is written yet");
  assert.ok(!fs.existsSync(projectPaths(studio, project).at("thumbnail", "thumbnail.tsx")));

  // Asking for changes makes the next version.
  o.designThumbnail(project.id, "Sound waves");
  await o.idle();
  const second = getThumbnail(studio, project.id)!;
  assert.equal(second.version, 2);

  // The brief is compulsory, says what the video is about, and leaves the design to the image model.
  const fresh = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
  const designer = { studio, projectId: project.id, run, log: () => {} };
  const bare = (await callTool({ ...designer, projectId: fresh.id, run: { ...run, projectId: fresh.id } }, "thumbnail_save", {})).output as any;
  assert.equal(bare.saved, false);
  assert.match(bare.problems.join(" "), /Every thumbnail design comes with its brief/);
  const BRIEF = "The video is about why the farthest planet takes 165 years to circle the sun once. It answers a question most people never ask: why a year is not the same length everywhere, and what sets it. It opens on the planet crawling along a huge orbit while Earth laps it again and again. It is for curious people with no physics background. The thumbnail should leave wonder, and a feeling that something about time is not what they thought.";
  assert.deepEqual(checkImageBrief(BRIEF), []);
  assert.match(checkImageBrief("A planet.").join(" "), /too short.*does not say what the video is about/s);
  assert.match(checkImageBrief(BRIEF.replace("It opens on the planet", "It opens on the attached picture of the planet")).join(" "), /points at "attached", which the image model cannot see/);
  assert.match(checkImageBrief(`${BRIEF} Put the words "165 YEARS" on it.`).join(" "), /dictates the words/);
  assert.match(checkImageBrief(`${BRIEF} Use a yellow (#FFD400) background.`).join(" "), /fixes a colour by its hex value/);
  assert.match(checkImageBrief(`${BRIEF} The words go top-left.`).join(" "), /dictates the layout/);
  const withBrief = (await callTool(designer, "thumbnail_save", { imageBrief: BRIEF, angle: "the number" })).output as any;
  assert.deepEqual([withBrief.saved, withBrief.drawn], [true, false]);
  assert.deepEqual([getThumbnail(studio, project.id)!.imageBrief, getThumbnail(studio, project.id)!.text], [BRIEF, ""]);
  assert.equal(getThumbnail(studio, project.id)!.imagePrompt, composeImagePrompt(BRIEF, null));
  // A Short gets a vertical cover, with rules of its own, and is never asked for in 16:9.
  const shortPrompt = composeImagePrompt(BRIEF, "Why a year lasts 165 years", { aspect: "9:16", short: true });
  assert.match(shortPrompt, /^Create a cover image for a YouTube Short, 9:16 vertical \(portrait, taller than wide\), 4K \(2160 by 3840 pixels\), or the largest size you can make in that shape\./);
  // Both are composed on the rule of thirds: a thumbnail side by side, a cover stacked.
  assert.match(IMAGE_PROMPT_RULES.join("\n"), /Compose on the rule of thirds\. .*The subject sits on the right vertical line, never in the dead centre.*The left two thirds stay open for the words/);
  assert.match(IMAGE_PROMPT_RULES_SHORT.join("\n"), /Compose on the rule of thirds, upright\. .*The words sit on the upper horizontal line .* the lower horizontal line/);
  assert.match(composeImagePrompt(BRIEF, null, { aspect: "1:1", short: false }), /rule of thirds/);
  assert.ok(!/16:9|widescreen|bottom-right corner/.test(shortPrompt), "nothing of a 16:9 thumbnail is left in a Short's prompt");
  for (const [i, rule] of IMAGE_PROMPT_RULES_SHORT.entries()) assert.ok(shortPrompt.includes(`${i + 1}. ${rule}`), rule);
  assert.match(shortPrompt, /The Short's title is "Why a year lasts 165 years"/);
  assert.match(composeImagePrompt(BRIEF, null, { aspect: "1:1", short: false }), /^Create a video thumbnail image, 1:1 square/);
  assert.deepEqual([thumbnailSize({ aspect: "9:16" }), thumbnailSize({ aspect: "16:9" })], [{ width: 1080, height: 1920 }, { width: 1280, height: 720 }]);
  // What is uploaded is the size YouTube recommends.
  assert.deepEqual([thumbnailUploadSize({ aspect: "9:16" }), thumbnailUploadSize({ aspect: "16:9" })], [{ width: 2160, height: 3840 }, { width: 3840, height: 2160 }]);
  const vertical = createProject(studio, { description: DESCRIPTION, targetDurationSec: 30, aspect: "9:16" });
  await saveThumbnail(studio, vertical.id, { imageBrief: BRIEF });
  assert.match(getThumbnail(studio, vertical.id)!.imagePrompt!, /^Create a cover image for a YouTube Short, 9:16 vertical/);
  // Every maker of a Short is given the Shorts guide, and the long-video rules it replaces are gone from the narration rules.
  for (const kind of ["outline", "script", "chapter", "scene", "thumbnail"] as const) assert.ok(systemPrompt(kind, { short: true }).includes(SHORTS_GUIDE), kind);
  assert.ok(!systemPrompt("outline").includes(SHORTS_GUIDE));
  assert.match(systemPrompt("script", { short: true }), /spoken in the first second/);
  assert.ok(!systemPrompt("script", { short: true }).includes("every 30 to 45 seconds (75 to 110 words)"));
  assert.match(systemPrompt("thumbnail", { short: true }), /never mentions 16:9/);
  const shortsGuide = fs.readFileSync(SHORTS_GUIDE, "utf8");
  for (const part of ["## One idea", "## The first second", "## The ending and the loop", "## Length", "## The frame", "## The title", "## The cover", "## Before you hand a Short over", "## Sources"]) assert.ok(shortsGuide.includes(part), part);
  // A later save may leave the brief out and keeps it.
  assert.equal(((await callTool(designer, "thumbnail_save", { angle: "the orbit" })).output as any).saved, true);
  assert.equal(getThumbnail(studio, project.id)!.imageBrief, BRIEF);
  // The run is told what the setting asks for: the brief always, the drawing only when it is switched on.
  for (const rule of ['"imageBrief"', "The video is about", "new, empty chat", 'Give no "code" and no "text"', "It decides those", "You do not design the picture"]) assert.ok(systemPrompt("thumbnail").includes(rule), rule);
  for (const rule of ['"imageBrief"', "The brief is compulsory", "160 by 90", "React component"]) assert.ok(systemPrompt("thumbnail", { drawThumbnail: true }).includes(rule), rule);
  assert.ok(!systemPrompt("thumbnail").includes("React component"));
  const guideText = fs.readFileSync(THUMBNAIL_GUIDE, "utf8");
  for (const part of ["## The image prompt", "### What the evidence says, and the rule that follows", "### What a YouTube packaging expert adds", "Cover the words", "### How to write the brief", "IMAGE_PROMPT_RULES", "## Sources", "https://about.netflix.com/en/news/the-power-of-a-picture", "https://pmc.ncbi.nlm.nih.gov/articles/PMC11704130/"]) assert.ok(guideText.includes(part), part);

  // Switched on for the video, the thumbnail is drawn as well, and then code is required and checked.
  changeSettings(studio, { level: "video", id: project.id }, { set: { "thumbnail.draw": true } });
  assert.equal(getProject(studio, project.id).settings.thumbnail.draw, true);
  assert.match(((await callTool(designer, "thumbnail_save", { imageBrief: BRIEF })).output as any).problems.join(" "), /also drawn\. Give "code"/);
  const drawnSave = (await callTool(designer, "thumbnail_save", { code: THUMB, text: "165 YEARS", imageBrief: BRIEF })).output as any;
  assert.deepEqual([drawnSave.saved, drawnSave.drawn], [true, true]);
  assert.ok(fs.existsSync(projectPaths(studio, project).abs(getThumbnail(studio, project.id)!.source!)));

  // The tool belongs to thumbnail runs, and refuses what cannot be a thumbnail.
  const ctx = { studio, projectId: project.id, run, log: () => {} };
  const other = { ...ctx, run: listRuns(studio, project.id).find((r) => r.targetKind === "outline")! };
  assert.equal((await callTool(other, "thumbnail_save", { code: THUMB })).ok, false);
  const moving = await checkThumbnail(studio, project, THUMB.replace("const t = useTheme();", "const t = useTheme();\n  const f = useCurrentFrame();").replace('import React from "react";', 'import React from "react";\nimport { useCurrentFrame } from "remotion";'));
  assert.match(moving.join(" "), /one still picture, so useCurrentFrame has no place in it/);
  assert.match((await checkThumbnail(studio, project, THUMB.replace('from "@pipeline/lib"', 'from "lodash"'))).join(" "), /lodash/);
  assert.match((await checkThumbnail(studio, project, THUMB.replace("t.palette.background", "t.palette.backdrop"))).join(" "), /backdrop/);
  const wordy = (await callTool(ctx, "thumbnail_save", { code: THUMB, text: "why does this happen to everyone always" })).output as any;
  assert.equal(wordy.saved, false);
  assert.match(wordy.problems.join(" "), /has 7 words\. Three is the most/);
  // Four words are one too many, and a word the title already says is wasted.
  assert.match(((await callTool(ctx, "thumbnail_save", { code: THUMB, text: "why does this happen" })).output as any).problems.join(" "), /has 4 words/);
  assert.deepEqual(checkThumbnailText("IT'S WRONG", "Why your headphones cancel noise"), []);
  assert.deepEqual(checkThumbnailText("1 ≠ 0.999?", null), []);
  assert.match(checkThumbnailText("NOISE GONE", "Why your headphones cancel noise").join(" "), /repeats "noise" from the title/);
  assert.deepEqual(checkThumbnailText("WHY?", "Why the sky is blue"), [], "a small word is not a repeat");
  await writeYouTubeDetails(studio, project.id);
  const title = getYouTubeDetails(studio, project.id)!.title;
  const repeated = title.split(" ").find((w) => w.length > 4)!;
  const echo = (await callTool(ctx, "thumbnail_save", { code: THUMB, text: repeated })).output as any;
  assert.equal(echo.saved, false);
  assert.match(echo.problems.join(" "), /printed right under it/);
  const angled = (await callTool(ctx, "thumbnail_save", { code: THUMB, text: "WHY?", angle: "the paradox", others: ["The real headphone, cut open, with the number 180."] })).output as any;
  assert.equal(angled.saved, true);
  assert.deepEqual([getThumbnail(studio, project.id)!.angle, getThumbnail(studio, project.id)!.others], ["the paradox", ["The real headphone, cut open, with the number 180."]]);
  assert.equal(getThumbnail(studio, project.id)!.version, 6, "a refused design replaces nothing");
  o.stop();
  studio.close();
});

test("with a browser: the thumbnail is drawn at 1280 by 720, small and at upload size, and shown in the studio", needsBrowser, async () => {
  const studio = await tempStudio({ render: { browserExecutable: BROWSER } });
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  try {
    const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 60 });
    const p = projectPaths(studio, project);
    changeSettings(studio, { level: "video", id: project.id }, { set: { "thumbnail.draw": true } });
    o.startStage(project.id);
    await o.idle();
    const outline = listRuns(studio, project.id).find((r) => r.targetKind === "outline")!;
    const run = { ...outline, targetKind: "thumbnail" as const };
      const BRIEF = "The video is about why noise-cancelling headphones can make a sound disappear by adding more sound. It answers how two waves can add up to silence, and it opens on a wave meeting its mirror image. It is for curious people with no physics background, and the thumbnail should leave them puzzled.";
    const result = await callTool({ studio, projectId: project.id, run, log: () => {} }, "thumbnail_save", { code: THUMB, text: "WHY?", imageBrief: BRIEF, idea: "A question with no answer in sight." });
    const saved = result.output as any;
    assert.equal(saved.saved, true, JSON.stringify(saved));
    assert.deepEqual(saved.size, THUMBNAIL_SIZE);
    // Claude is shown both: the full picture, and the size it is judged at.
    const images = result.images!;
    assert.equal(images.length, 3);
    assert.deepEqual(pngSize(images[2]!.file), { width: 160, height: 90 });
    assert.match(images[2]!.caption, /the size a phone shows it at/);
    assert.deepEqual(pngSize(images[0]!.file), { width: 1280, height: 720 });
    assert.deepEqual(pngSize(images[1]!.file), { width: 320, height: 180 });
    // The picture for the upload is drawn again at the size YouTube recommends.
    assert.deepEqual(pngSize(projectPaths(studio, project).abs(getThumbnail(studio, project.id)!.upload!)), { width: 3840, height: 2160 });
    assert.match(images[1]!.caption, /Judge this one with the stamp test/);

    const t = getThumbnail(studio, project.id)!;
    assert.deepEqual([t.version, t.text, t.idea], [1, "WHY?", "A question with no answer in sight."]);
    const snap = (await (await fetch(`${server.url}/api/projects/${project.slug}`, { headers: { "x-studio": "1" } })).json()) as any;
    assert.equal(snap.thumbnail.design.text, "WHY?");
    const picture = await fetch(`${server.url}${snap.thumbnail.design.url}`);
    assert.equal(picture.status, 200);
    assert.equal(picture.headers.get("content-type"), "image/png");

    // A second save replaces the first and removes its pictures.
    const again = (await callTool({ studio, projectId: project.id, run, log: () => {} }, "thumbnail_save", { code: THUMB.replace("WHY?", "HOW?"), text: "HOW?" })).output as any;
    assert.equal(again.version, 2);
    assert.deepEqual(fs.readdirSync(p.at("thumbnail")).sort(), ["thumbnail-v2-phone.png", "thumbnail-v2-small.png", "thumbnail-v2-upload.png", "thumbnail-v2.png", "thumbnail.json", "thumbnail.tsx"]);
    assert.equal(snap.thumbnail.draws, true);

    // Switched off again, the next design is its prompt alone: the code and the pictures go.
    changeSettings(studio, { level: "video", id: project.id }, { set: { "thumbnail.draw": false } });
    const promptOnly = (await callTool({ studio, projectId: project.id, run, log: () => {} }, "thumbnail_save", { text: "HOW?" })).output as any;
    assert.deepEqual([promptOnly.saved, promptOnly.drawn], [true, false]);
    assert.deepEqual(fs.readdirSync(p.at("thumbnail")).sort(), ["thumbnail.json"]);
    assert.equal(getThumbnail(studio, project.id)!.imageBrief, BRIEF);
  } finally {
    await server.close();
    o.stop();
    studio.close();
  }
});
