import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "../packages/server/src/server.js";
import { projectSnapshot } from "../packages/server/src/snapshot.js";
import { acceptFlag, countedFlags, describeOwnScript, hasOwnScript, ownScript, ownScriptProblems, parseOwnScript, removeOwnScript, setOwnScript, titleOwnScript } from "../packages/core/src/studio/ownScript.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { systemPrompt, taskPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { approvedScript, chapterScript } from "../packages/core/src/studio/script.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { latestDocument } from "../packages/core/src/studio/store/documents.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { createRun, listRuns } from "../packages/core/src/studio/store/runs.js";
import { listScenes, sceneNarration } from "../packages/core/src/studio/store/scenes.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

const SCRIPT = `# Why planes are quiet inside

## The quiet cabin

Narrator: Put on a pair of noise-cancelling headphones in a plane, and the engine's roar drops to a whisper.
[Visual: A plane cabin seen from the side. A thick wave fills it, then shrinks to a thin line.]

[music swells]

**Nothing blocked that sound.** Something was added to it, and that is the strange part of this story.
[Visual: A second wave, upside down,
slides over the first.]

## How a sound erases a sound

A tiny microphone on the outside of each cup listens to the engine, many thousands of times every second.

Visual: Close on one ear cup. A small dot pulses.

A speaker inside plays the very same sound upside down. Where a peak meets a dip, the two add up to nothing at all.
[Visual: Live action of a crowd of actors cheering in a stadium.]

So the silence you hear is not an absence. It is two sounds, perfectly opposed, and that is the whole trick.
`;

test("a pasted script is read as narration, visual notes, headings and directions", () => {
  const parsed = parseOwnScript(SCRIPT);
  assert.equal(parsed.paragraphs.length, 5);
  assert.deepEqual(parsed.paragraphs.map((p) => p.heading), ["The quiet cabin", undefined, "How a sound erases a sound", undefined, undefined]);
  // The label, the bold marks and the bracketed lines are not spoken.
  assert.equal(parsed.paragraphs[0]!.text, "Put on a pair of noise-cancelling headphones in a plane, and the engine's roar drops to a whisper.");
  assert.equal(parsed.paragraphs[1]!.text, "Nothing blocked that sound. Something was added to it, and that is the strange part of this story.");
  assert.equal(parsed.paragraphs[0]!.visual, "A plane cabin seen from the side. A thick wave fills it, then shrinks to a thin line.");
  // A note may run over two lines, and may be written "Visual: ..." as a block of its own under its paragraph.
  assert.equal(parsed.paragraphs[1]!.visual, "A second wave, upside down, slides over the first.");
  assert.equal(parsed.paragraphs[2]!.visual, "Close on one ear cup. A small dot pulses.");
  assert.equal(parsed.paragraphs[4]!.visual, undefined);
  assert.equal(parsed.notes, 4);
  assert.deepEqual(parsed.leftOut, ["[music swells]"]);
  assert.doesNotMatch(parsed.paragraphs.map((p) => p.text).join(" "), /Visual|music|\*|Narrator/);

  // A note written before its paragraph, in the same block, belongs to that paragraph. So does one before the first paragraph.
  const before = parseOwnScript("[Visual: A red door.]\n\n[Visual: It opens.]\nThe door has been shut for a hundred years.\n\nToday it opens (Visual: light floods out) for the first time.");
  assert.deepEqual(before.paragraphs.map((p) => [p.text, p.visual]), [
    ["The door has been shut for a hundred years.", "A red door. It opens."],
    ["Today it opens for the first time.", "light floods out"],
  ]);

  assert.match(ownScriptProblems("Too short.").join(), /at least 20 words/);
  assert.match(ownScriptProblems("word ".repeat(9200)).join(), /at most 60 minutes long/);
  assert.deepEqual(ownScriptProblems(SCRIPT), []);
  assert.match(describeOwnScript(SCRIPT), /^Made from my own script, which begins: Put on a pair/);
});

test("what can be counted in a script is flagged as advice", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "A video made from a script of my own." });
  const greeting = `Hey guys, welcome back to the channel. In this video we look at why the cabin of a plane is quiet.\n\n${"The engine is loud and the headphones answer it with a sound of their own. ".repeat(20)}\n\nThanks for watching, and don't forget to subscribe.`;
  const parsed = parseOwnScript(greeting);
  const flags = countedFlags(parsed, project, 600);
  assert.deepEqual([...new Set(flags.map((f) => f.kind))].sort(), ["ending", "hook", "length"]);
  assert.match(flags.find((f) => f.kind === "length")!.problem, /you asked for a video of 10:00\. The narration is kept word for word/);
  assert.match(flags.find((f) => f.kind === "hook")!.where, /Opening, paragraph 1/);
  assert.ok(flags.every((f) => f.by === "counted" && !f.accepted));
  // Left to the script, the length is not flagged. A Short that runs over three minutes is.
  assert.equal(countedFlags(parseOwnScript(SCRIPT), project, null).length, 0);
  assert.match(countedFlags(parseOwnScript("The engine hums and the cabin stays quiet all the way. ".repeat(60)), { ...project, aspect: "9:16" }, null)[0]!.problem, /A YouTube Short is at most 3 minutes/);
});

test("a video is planned and built from the person's own script, word for word", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: describeOwnScript(SCRIPT) });
  const parsed = parseOwnScript(SCRIPT);
  // The video is as long as its script, whatever length was asked for.
  assert.equal(setOwnScript(studio, project.id, SCRIPT, { wantedSec: 300 }).targetDurationSec, Math.max(10, parsed.spokenSec));
  assert.equal(hasOwnScript(studio, project.id), true);
  assert.deepEqual(ownScript(studio, project.id)!.flags.map((f) => f.kind), ["length"]);
  assert.equal(projectSnapshot(studio, o, project.slug).ownScript!.cut, false);

  o.startStage(project.id);
  await o.idle();
  // The outline run cut the script at the person's headings. The words are theirs, copied by the studio.
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.title), ["The quiet cabin", "How a sound erases a sound"]);
  const draft = latestDocument(studio, project.id, "script")!;
  assert.deepEqual([draft.status, draft.createdBy], ["needs_review", "person"]);
  assert.deepEqual(o.stageStatus(project.id).waitingOn, []);
  // What the run noticed is added to what was counted.
  const flags = ownScript(studio, project.id)!.flags;
  assert.deepEqual(flags.map((f) => [f.kind, f.by, f.where]), [["length", "counted", "The whole script"], ["visual", "read", "Paragraph 4"]]);
  assert.equal(acceptFlag(studio, project.id, flags[1]!.id).accepted, true);

  // Approving the outline approves the script with it, and no script is written.
  assert.equal(o.approveStage(project.id).stage, "bible");
  await o.idle();
  const script = approvedScript(studio, project.id)!;
  assert.equal(script.sections.map((s) => s.text.replace(/\n\n/g, " ")).join(" "), parsed.paragraphs.map((p) => p.text).join(" "));
  assert.equal(o.approveStage(project.id).stage, "foundation");
  await o.idle();
  assert.equal(o.approveStage(project.id).stage, "chapters", "there is no script stage: the script was there first");
  await o.idle();
  assert.equal(listRuns(studio, project.id).filter((r) => r.targetKind === "script").length, 0);

  // Every scene says the person's words, in their order.
  const said = listChapters(studio, project.id).flatMap((c) => listScenes(studio, project.id, c.id).map((s) => sceneNarration(studio, s)));
  assert.deepEqual(said, parsed.paragraphs.map((p) => p.text));

  // A chapter run is handed its paragraphs with the person's visual notes, and may not change a word.
  const chapter = listChapters(studio, project.id)[1]!;
  const build = { studio, projectId: project.id, run: createRun(studio, { projectId: project.id, kind: "chapter", targetId: chapter.id, agent: "scriptwriter" }), log: () => {} };
  const read = (await callTool(build, "document_read", { kind: "script" })).output;
  assert.equal(read.yourChapter, chapterScript(studio, chapter));
  assert.deepEqual(read.yourParagraphs, parsed.paragraphs.slice(2).map((p) => ({ narration: p.text, ...(p.visual ? { visualNote: p.visual } : {}) })));
  const kept = listScenes(studio, project.id, chapter.id).map((s) => ({ title: s.title, type: s.type, narration: sceneNarration(studio, s), visualIdea: "Two dots and a line" }));
  const reworded = kept.map((s, i) => ({ ...s, narration: i === 0 ? s.narration.replace("many thousands of times every second", "constantly") : s.narration }));
  const refused = (await callTool(build, "scenes_propose", { scenes: reworded })).output;
  assert.equal(refused.saved, false);
  assert.match(JSON.stringify(refused.problems), /person's own script\. It is said word for word/);
  // Splitting a paragraph into two scenes keeps every word, and is fine.
  const split = [{ ...kept[0]!, title: "The microphone", narration: "A tiny microphone on the outside of each cup listens to the engine," }, { ...kept[0]!, title: "How often", narration: "many thousands of times every second." }, ...kept.slice(1)];
  assert.equal((await callTool(build, "scenes_propose", { scenes: split })).output.saved, true);

  // The tools and the prompts say whose words these are.
  assert.match(JSON.stringify((await callTool(build, "project_get", {})).output.ownScript), /kept word for word/);
  const outlineRun = { studio, projectId: project.id, run: createRun(studio, { projectId: project.id, kind: "outline", agent: "planner" }), log: () => {} };
  assert.match(JSON.stringify((await callTool(outlineRun, "chapters_propose", { chapters: [{ title: "One", goal: "x", targetDurationSec: 30 }] })).output), /Use script_chapters/);
  const bad = (await callTool(outlineRun, "script_chapters", { chapters: [{ title: "One", goal: "x", fromParagraph: 2 }, { title: "Two", goal: "y", fromParagraph: 2 }] })).output;
  assert.match(JSON.stringify(bad.problems), /begins with paragraph 1[\s\S]*not after the chapter before it/);
  assert.match(systemPrompt("outline", { ownScript: true }), /You do not rewrite it[\s\S]*script_chapters[\s\S]*"visual"/);
  assert.doesNotMatch(systemPrompt("outline", { ownScript: true }), /chapters_propose/);
  assert.match(systemPrompt("bible", { ownScript: true }), /own_script_read/);
  assert.match(systemPrompt("chapter", { fromScript: true, ownScript: true }), /yourParagraphs[\s\S]*Instead of the note:/);
  assert.doesNotMatch(systemPrompt("chapter", { fromScript: true }), /yourParagraphs/);
  assert.doesNotMatch(systemPrompt("scene", { ownScript: true }), /own script/);
  assert.match(taskPrompt(getProject(studio, project.id), outlineRun.run, { ownScript: true }), /The person wrote its script themselves/);

  // Once the outline is approved the script is what the video is built from.
  assert.throws(() => setOwnScript(studio, project.id, SCRIPT), /until the outline is approved/);
  assert.throws(() => removeOwnScript(studio, project.id), /before the outline is approved/);
  const snap = projectSnapshot(studio, o, project.slug).ownScript!;
  assert.deepEqual([snap.canChange, snap.cut, snap.notes, snap.paragraphs, snap.headings], [false, true, 4, 5, 2]);
  o.stop();
});

test("a script without headings is cut by the outline run, and can be replaced until the outline is approved", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const server = await startServer(studio, { port: 0, orchestrator: o });
  const send = (method: string, url: string, body?: unknown) => fetch(`${server.url}${url}`, { method, headers: { "content-type": "application/json", "x-studio": "1" }, body: body === undefined ? undefined : JSON.stringify(body) });
  try {
    const plain = parseOwnScript(SCRIPT).paragraphs.map((p) => p.text).join("\n\n");
    // Too little to be a script: nothing is created.
    assert.equal((await send("POST", "/api/projects", { ownScript: "Just a line.", start: false })).status, 400);
    const made = (await (await send("POST", "/api/projects", { ownScript: plain, title: "Quiet planes", wantedSec: 120, start: false })).json()) as { slug: string };
    const project = getProject(studio, made.slug);
    assert.match(project.description, /^Made from my own script/);
    assert.equal(project.title, "Quiet planes");
    assert.equal(titleOwnScript(SCRIPT), "Why planes are quiet inside");
    assert.equal(titleOwnScript(plain), "Put on a pair of noise-cancelling headphones in a plane,…");
    assert.equal(project.targetDurationSec, parseOwnScript(plain).spokenSec);

    o.startStage(project.id);
    await o.idle();
    assert.deepEqual(listChapters(studio, project.id).map((c) => c.title), ["The question", "How it works"]);
    assert.deepEqual(o.stageStatus(project.id).waitingOn, []);

    // A new text is not the script the outline was cut from: the outline is written again before it can be approved.
    const longer = `${plain}\n\nAnd that is why the quietest seat on the plane is the one with a second sound in it.`;
    assert.equal((await send("PUT", `/api/projects/${made.slug}/own-script`, { script: longer })).status, 200);
    assert.match(o.stageStatus(project.id).waitingOn.join(), /has not been cut into chapters as it stands now/);
    assert.throws(() => o.approveStage(project.id), /not ready to approve/);
    o.startStage(project.id);
    await o.idle();
    assert.deepEqual(o.stageStatus(project.id).waitingOn, []);
    assert.match(approvedScript(studio, project.id)?.markdown ?? "", /^$/);
    assert.equal(o.approveStage(project.id).stage, "bible");
    await o.idle();
    assert.match(approvedScript(studio, project.id)!.markdown, /the quietest seat on the plane/);

    const flag = ownScript(studio, project.id)!.flags[0]!;
    assert.equal((await send("POST", `/api/projects/${made.slug}/own-script/flags/${flag.id}`, { accepted: true })).status, 200);
    assert.equal(ownScript(studio, project.id)!.flags[0]!.accepted, true);
    assert.equal((await send("DELETE", `/api/projects/${made.slug}/own-script`)).status, 400);

    // Taken away before the outline is approved, the video is Claude's to write again.
    const other = (await (await send("POST", "/api/projects", { ownScript: plain, start: false })).json()) as { slug: string };
    assert.equal((await send("DELETE", `/api/projects/${other.slug}/own-script`)).status, 200);
    assert.equal(hasOwnScript(studio, getProject(studio, other.slug).id), false);
    assert.equal(projectSnapshot(studio, o, other.slug).ownScript, null);
  } finally {
    await server.close();
    o.stop();
  }
});

test("the outline of a script with nothing to decide is approved by itself", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const plain = parseOwnScript(SCRIPT).paragraphs.map((p) => p.text).join("\n\n");
  const project = createProject(studio, { description: describeOwnScript(plain) });
  setOwnScript(studio, project.id, plain);
  assert.deepEqual(ownScript(studio, project.id)!.flags, [], "nothing in this script is flagged");
  o.startStage(project.id);
  await o.idle();
  // The outline only marks where the chapters begin, so the video goes straight on to its style guide.
  assert.equal(latestDocument(studio, project.id, "outline")!.status, "approved");
  assert.equal(approvedScript(studio, project.id)!.markdown.length > 0, true);
  assert.notEqual(getProject(studio, project.id).stage, "outline");
  o.stop();
});

test("the outline of a script with points to look at waits for the person", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: describeOwnScript(SCRIPT) });
  setOwnScript(studio, project.id, SCRIPT, { wantedSec: 300 });
  o.startStage(project.id);
  await o.idle();
  assert.equal(getProject(studio, project.id).stage, "outline");
  assert.equal(latestDocument(studio, project.id, "outline")!.status, "needs_review");
  o.stop();
});

test("a script of the person's own has a style suggested for each chapter with the style guide, from the script", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: "Why planes are quiet inside.", settings: { styles: { suggestPerChapter: true } } });
  setOwnScript(studio, project.id, SCRIPT);
  o.startStage(project.id);
  await o.idle();
  // The outline of an own script comes from the script, and suggests no styles; the style guide does.
  if (getProject(studio, project.id).stage === "outline") {
    o.approveStage(project.id);
    await o.idle();
  }
  assert.equal(getProject(studio, project.id).stage, "bible");
  const chapters = listChapters(studio, project.id);
  assert.ok(chapters.length > 1);
  assert.equal(chapters[0]!.styleTag, "Question");
  assert.ok(chapters.slice(1).every((c) => c.styleTag && c.filmStyle), "every later chapter has a suggested style");
  assert.match(systemPrompt("bible", { mixed: { suggest: { max: 3 } } }), /read the script[\s\S]*chapter_styles/);
  o.stop();
});
