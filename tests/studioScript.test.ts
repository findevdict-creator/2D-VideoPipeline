import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "../packages/server/src/server.js";
import { projectSnapshot } from "../packages/server/src/snapshot.js";
import { coherenceBrief, coherenceReport, coherenceStatus, getCoherenceCheck, parseCoherenceCheck } from "../packages/core/src/studio/coherence.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { approvedScript, chapterScript, scriptKept, scriptProblems, scriptSections, SCRIPT_KEPT_MIN } from "../packages/core/src/studio/script.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { latestDocument } from "../packages/core/src/studio/store/documents.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { createRun, listRuns } from "../packages/core/src/studio/store/runs.js";
import { listScenes, sceneNarration, updatePlan } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import type { Orchestrator } from "../packages/core/src/studio/workflow.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";
const SCRIPT_FIRST = { settings: { script: { fullFirst: true } } };

/**
 * Plan a video up to its script, which an explainer writes straight after the outline, or, for a
 * video without one, up to the stage after its shared parts.
 */
async function pastSharedParts(studio: Studio, o: Orchestrator, seconds: number, settings?: Record<string, unknown>) {
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: seconds, settings });
  o.startStage(project.id);
  await o.idle();
  const first = o.approveStage(project.id).stage;
  await o.idle();
  if (first === "script") return { project, stage: first };
  assert.equal(first, "bible");
  assert.equal(o.approveStage(project.id).stage, "foundation");
  await o.idle();
  const stage = o.approveStage(project.id).stage;
  await o.idle();
  return { project, stage };
}

/** Approve the script, then the style guide and the shared parts written from it: the stage after them. */
async function approveScriptAndLook(o: Orchestrator, projectId: string) {
  assert.equal(o.approveStage(projectId).stage, "bible", "the style guide is written from the approved script");
  await o.idle();
  assert.equal(o.approveStage(projectId).stage, "foundation");
  await o.idle();
  const stage = o.approveStage(projectId).stage;
  await o.idle();
  return stage;
}

const chapterNarration = (studio: Studio, projectId: string, chapterId: string) => listScenes(studio, projectId, chapterId).map((s) => sceneNarration(studio, s)).join(" ");

test("a script is cut at its chapter headings, and must line up with the chapters", () => {
  const markdown = "# The video\n\nA line before any chapter.\n\n## The question\n\nWhy is the cabin quiet?\n\nBecause of a second sound.\n\n## 2. How it works ##\n\nA microphone listens.\n";
  assert.deepEqual(scriptSections(markdown), [
    { title: "The question", text: "Why is the cabin quiet?\n\nBecause of a second sound." },
    { title: "How it works", text: "A microphone listens." },
  ]);
  const chapter = (position: number, title: string) => ({ id: `ch${position}`, projectId: "p", position, title, goal: "", targetDurationSec: 60, status: "planned" as const });
  const long = "## The question\n\nWhy is the cabin of an aeroplane so quiet with these on?\n\n## How it works\n\nA microphone listens to the engine and a speaker answers it.";
  assert.deepEqual(scriptProblems(long, [chapter(1, "The question"), chapter(2, "How it works")]), []);
  assert.match(scriptProblems(long, [chapter(1, "The question")]).join(), /2 chapter heading\(s\) and the video has 1 chapters/);
  assert.match(scriptProblems(long, [chapter(1, "The question"), chapter(2, "Why it matters")]).join(), /headed "How it works" but chapter 2 is called "Why it matters"/);
  assert.match(scriptProblems(markdown, [chapter(1, "The question"), chapter(2, "How it works")]).join(), /"How it works", has no narration/);

  // Splitting a sentence or changing a word keeps the script; rewriting it does not.
  const script = "A microphone on the outside listens to the engine. A speaker inside plays the same sound upside down, and the two cancel.";
  assert.ok(scriptKept(script, "A microphone on the outside listens to the engine. A speaker inside plays that same sound upside down. The two cancel.") >= SCRIPT_KEPT_MIN);
  assert.ok(scriptKept(script, "Tiny microphones hear the noise, and the headphones make an opposite wave that erases it.") < SCRIPT_KEPT_MIN);
  assert.ok(scriptKept(script, `${script} ${script}`) < SCRIPT_KEPT_MIN, "twice as much is not the script either");
});

test("the script is written and approved as one piece, and each scene list is cut from it", async () => {
  const studio = await tempStudio(SCRIPT_FIRST);
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 3;
  const o = new NoRenderOrchestrator(studio, runner);
  const { project, stage } = await pastSharedParts(studio, o, 360);
  const chapters = listChapters(studio, project.id);
  assert.equal(chapters.length, 3);
  assert.equal(stage, "script", "the whole narration comes before any scene list");

  // One run wrote every chapter's words in one document, and nothing is planned from it until it is approved.
  assert.deepEqual(listRuns(studio, project.id).filter((r) => r.targetKind === "script").map((r) => [r.agent, r.status]), [["scriptwriter", "done"]]);
  const draft = latestDocument(studio, project.id, "script")!;
  assert.equal(draft.status, "needs_review");
  assert.equal(listScenes(studio, project.id).length, 0);
  assert.equal(approvedScript(studio, project.id), undefined);
  assert.deepEqual(o.stageStatus(project.id).waitingOn, []);
  assert.equal(projectSnapshot(studio, o, project.slug).documents.script?.version, 1);
  assert.equal(projectSnapshot(studio, o, project.slug).scriptFirst, true);

  // Asking for a change writes the script again, in the session that wrote it.
  o.startStage(project.id, "Make chapter two pick up the question chapter one ends on.");
  await o.idle();
  const [revision, first] = listRuns(studio, project.id).filter((r) => r.targetKind === "script");
  assert.equal(revision!.task, "revise");
  assert.equal(revision!.payload.resumeFrom, first!.claudeSessionId);
  assert.equal(latestDocument(studio, project.id, "script")!.version, 2);

  assert.equal(await approveScriptAndLook(o, project.id), "chapters");
  const script = approvedScript(studio, project.id)!;
  assert.equal(script.version, 2);
  assert.deepEqual(script.sections.map((s) => s.title), chapters.map((c) => c.title));

  // Every chapter's scenes say its section of the script, in order, and nothing else.
  for (const chapter of chapters) {
    const section = chapterScript(studio, chapter)!;
    assert.equal(listScenes(studio, project.id, chapter.id).length, section.split(/\n\s*\n/).length);
    assert.equal(chapterNarration(studio, project.id, chapter.id), section.split(/\n\s*\n/).join(" "));
  }
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.status), Array(3).fill("script_review"));

  // The run that plans a chapter is told the words are settled; without a script it writes them.
  assert.match(systemPrompt("chapter", { fromScript: true }), /approved script[\s\S]*Do not add, drop, reorder or rewrite sentences/);
  assert.doesNotMatch(systemPrompt("chapter"), /approved script/);
  assert.match(systemPrompt("script"), /as one continuous piece[\s\S]*The joins/);
  assert.match(systemPrompt("outline"), /a section headed "Thread"[\s\S]*"Hands over:"/);
  assert.doesNotMatch(systemPrompt("chapter"), /someone who starts watching there/);
  o.stop();
});

test("a scene list that strays from the approved script is refused, unless the person asked for the change", async () => {
  const studio = await tempStudio(SCRIPT_FIRST);
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const { project } = await pastSharedParts(studio, o, 240);
  await approveScriptAndLook(o, project.id);
  const chapter = listChapters(studio, project.id)[1]!;
  const kept = listScenes(studio, project.id, chapter.id).map((s) => ({ title: s.title, type: s.type, narration: sceneNarration(studio, s), visualIdea: "Two dots and a line" }));
  const strayed = kept.map((s, i) => ({ ...s, narration: i === 0 ? "Glass is made by melting sand in a furnace until it flows like thick honey down a slope." : s.narration }));

  const build = { studio, projectId: project.id, run: createRun(studio, { projectId: project.id, kind: "chapter", targetId: chapter.id, agent: "scriptwriter" }), log: () => {} };
  const read = await callTool(build, "document_read", { kind: "script" });
  assert.equal(read.output.yourChapter, chapterScript(studio, chapter));
  const refused = await callTool(build, "scenes_propose", { scenes: strayed });
  assert.equal(refused.output.saved, false);
  assert.match(JSON.stringify(refused.output.problems), /keeps only \d+% of this chapter's approved script/);
  assert.equal((await callTool(build, "scenes_propose", { scenes: kept })).output.saved, true);

  // A change the person asked for comes first: their notes may change the wording.
  const revise = { ...build, run: createRun(studio, { projectId: project.id, kind: "chapter", targetId: chapter.id, agent: "scriptwriter", task: "revise", notes: "Open this chapter on the glass furnace." }) };
  assert.equal((await callTool(revise, "scenes_propose", { scenes: strayed })).output.saved, true);

  // Only a script run saves the script, and only one that lines up with the chapters.
  assert.match(String((await callTool(build, "document_save", { kind: "script", markdown: "## One\n\nSome words that are long enough to be saved as a document." })).output.refused), /not yours to call/);
  const writer = { ...build, run: createRun(studio, { projectId: project.id, kind: "script", agent: "scriptwriter" }) };
  const lopsided = await callTool(writer, "document_save", { kind: "script", markdown: "## Only one chapter\n\nSome words that are long enough to be saved as a document." });
  assert.equal(lopsided.output.saved, false);
  assert.match(JSON.stringify(lopsided.output.problems), /1 chapter heading\(s\) and the video has 2 chapters/);
  assert.match(String((await callTool(writer, "document_save", { kind: "outline", markdown: "A new outline that replaces the approved one entirely." })).output.refused), /saves script, not the outline/);
  o.stop();
});

test("a video skips the script when that is switched off or when the person skips it, and one chapter still has one", async () => {
  // Switched off: straight to the scene lists, each chapter writing its own words.
  const quick = await tempStudio();
  const qo = new NoRenderOrchestrator(quick, new MockStudioRunner());
  const off = await pastSharedParts(quick, qo, 240);
  assert.equal(off.stage, "chapters");
  assert.equal(latestDocument(quick, off.project.id, "script"), undefined);
  assert.equal(projectSnapshot(quick, qo, off.project.slug).scriptFirst, false);
  assert.ok(listScenes(quick, off.project.id).length > 0);
  // The same switch, set for one video.
  const own = await pastSharedParts(quick, qo, 240, { script: { fullFirst: true } });
  assert.equal(own.stage, "script");
  assert.throws(() => qo.skipScript(off.project.id), /only be skipped while it is the stage/);
  qo.stop();

  const studio = await tempStudio(SCRIPT_FIRST);
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  // One chapter still has its script written first: the characters, the style guide and the 3D models are made from it.
  const short = await pastSharedParts(studio, o, 60);
  assert.equal(listChapters(studio, short.project.id).length, 1);
  assert.equal(short.stage, "script");
  assert.equal(projectSnapshot(studio, o, short.project.slug).scriptFirst, true);

  // Skipped once the stage is reached: the draft stays unapproved and nothing is cut from it.
  const skipped = await pastSharedParts(studio, o, 240);
  assert.equal(skipped.stage, "script");
  // Skipped before the look: the style guide and the shared parts are made, then the scene lists, which write their own words.
  assert.equal(o.skipScript(skipped.project.id).stage, "bible");
  await o.idle();
  assert.equal(o.approveStage(skipped.project.id).stage, "foundation");
  await o.idle();
  assert.equal(o.approveStage(skipped.project.id).stage, "chapters");
  await o.idle();
  assert.equal(approvedScript(studio, skipped.project.id), undefined);
  assert.equal(listChapters(studio, skipped.project.id).every((c) => c.status === "script_review"), true);
  assert.match(sceneNarration(studio, listScenes(studio, skipped.project.id)[0]!), /Here is a question worth asking/);
  o.stop();
});

test("the narration is read for coherence by itself once every scene list is written, and goes out of date when it changes", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const { project } = await pastSharedParts(studio, o, 360);
  const chapters = listChapters(studio, project.id);
  const check = getCoherenceCheck(studio, project.id)!;
  assert.ok(check, "nobody asked for it");
  assert.deepEqual(check.joins.map((j) => [j.from, j.to]), [
    [`1. ${chapters[0]!.title}`, `2. ${chapters[1]!.title}`],
    [`2. ${chapters[1]!.title}`, `3. ${chapters[2]!.title}`],
  ]);
  assert.equal(check.againstScript, false);
  assert.equal(coherenceStatus(studio, project.id).current, true);
  assert.equal(projectSnapshot(studio, o, project.slug).coherence.current, true);

  // The reviewer is given every word in order, chapter by chapter, and told there is no script to compare with.
  const brief = coherenceBrief(studio, project.id);
  assert.match(brief, new RegExp(`=== Chapter 1\\. ${chapters[0]!.title} ===[\\s\\S]*=== Chapter 2\\. ${chapters[1]!.title} ===`));
  assert.match(brief, /Approved script: none/);

  // Changed narration makes the check out of date, and writing a chapter again has it read again.
  const scene = listScenes(studio, project.id, chapters[1]!.id)[0]!;
  updatePlan(studio, scene.id, { narration: "So where does the second sound come from? A microphone no bigger than a grain of rice." });
  assert.equal(coherenceStatus(studio, project.id).current, false);
  o.reviseChapter(chapters[2]!.id, "Pick up the question chapter two ends on.");
  await o.idle();
  assert.notEqual(getCoherenceCheck(studio, project.id)!.script, check.script);
  assert.equal(coherenceStatus(studio, project.id).current, true);

  // Asked for over the API as well.
  const server = await startServer(studio, { port: 0, orchestrator: o });
  try {
    const res = await fetch(`${server.url}/api/projects/${project.slug}/coherence`, { method: "POST", headers: { "content-type": "application/json", "x-studio": "1" }, body: "{}" });
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { verdict: string }).verdict, "one-piece");
  } finally {
    await server.close();
  }

  // Switched off, nothing is read until someone asks.
  const quiet = await pastSharedParts(studio, o, 240, { checks: { coherence: false } });
  assert.ok(listScenes(studio, quiet.project.id).length > 0);
  assert.equal(getCoherenceCheck(studio, quiet.project.id), undefined);
  assert.equal(getProject(studio, quiet.project.id).settings.checks.coherence, false);
  o.stop();
});

test("Claude's reading of the joins is brought into shape", () => {
  const answer = `Here it is:\n${JSON.stringify({
    summary: "Chapter two starts over.",
    thread: "The quiet aeroplane cabin.",
    joins: [
      { from: "1. The question", to: "2. How it works", holds: false, note: "Chapter 2 greets the viewer again." },
      { from: "2. How it works", to: "3. Limits", holds: "true", note: "" },
      { from: "", to: "nowhere", holds: true },
    ],
    findings: [
      { where: "3.1 Limits: opening", kind: "term", problem: "Phase is used before it is explained.", fix: "Say 'timing' here.", severity: "low" },
      { where: "2.1 How it works: opening", kind: "join", problem: "Opens as if the video were starting.", fix: "Open on: So where does the second sound come from?", severity: "high" },
      { where: "2.2 The idea", kind: "drift", problem: "Says something the script does not.", fix: "Restore the line.", severity: "medium" },
      { where: "1.2", kind: "something else", problem: "", fix: "" },
    ],
  })}`;
  const check = parseCoherenceCheck(answer, "abc", true);
  assert.equal(check.verdict, "seams");
  assert.deepEqual(check.joins.map((j) => j.holds), [false, true]);
  assert.deepEqual(check.findings.map((f) => [f.kind, f.severity]), [["join", "high"], ["drift", "medium"], ["term", "low"]]);
  // With no approved script there is nothing to have strayed from.
  assert.deepEqual(parseCoherenceCheck(answer, "abc", false).findings.map((f) => f.kind), ["join", "term"]);
  assert.match(coherenceReport(check), /SEAMS[\s\S]*BREAKS: 1\. The question -> 2\. How it works[\s\S]*\[high\] \[join\] 2\.1 How it works: opening/);
  const fine = parseCoherenceCheck('{"summary": "Reads as one.", "joins": [{"from": "1. A", "to": "2. B", "holds": true}], "findings": [{"where": "1.1 A", "kind": "repeat", "problem": "A small echo.", "fix": "Cut it.", "severity": "low"}]}', "abc", false);
  assert.equal(fine.verdict, "one-piece");
  assert.throws(() => parseCoherenceCheck("I could not read it.", "abc", false), /could not be read/);
});

test("an approved script can still be changed: the new version waits, and only the chapters it changes are cut again", async () => {
  const studio = await tempStudio(SCRIPT_FIRST);
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const { project } = await pastSharedParts(studio, o, 360);
  // Asking for changes at the Script stage rewrites the script and stays there.
  o.reviseScript(project.id, "Open on the aeroplane cabin.");
  await o.idle();
  assert.equal(getProject(studio, project.id).stage, "script");
  assert.equal(latestDocument(studio, project.id, "script")!.version, 2);
  assert.equal(listScenes(studio, project.id).length, 0);
  assert.throws(() => o.approveScript(project.id), /Approve the script with the stage/);

  assert.equal(await approveScriptAndLook(o, project.id), "chapters");
  await o.idle();
  assert.equal(o.approveStage(project.id).stage, "scenes");
  await o.idle();
  const chapters = listChapters(studio, project.id);
  const built = new Map(listScenes(studio, project.id).map((s) => [s.id, s.currentVersionId]));
  assert.ok([...built.values()].every(Boolean), "every scene is built");
  assert.equal(projectSnapshot(studio, o, project.slug).scriptRevision.canRevise, true);
  assert.throws(() => o.approveScript(project.id), /no revised script waiting/);

  // A change asked for after approval: a new version is written, and nothing else moves.
  o.reviseScript(project.id, "End on the quiet cabin.");
  await o.idle();
  assert.equal(getProject(studio, project.id).stage, "scenes");
  assert.equal(approvedScript(studio, project.id)!.version, 2, "the scenes still follow the approved version");
  assert.deepEqual(projectSnapshot(studio, o, project.slug).scriptRevision, { canRevise: true, approvedVersion: 2, pending: { version: 3, recut: [3] } });
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.status), Array(3).fill("in_production"));

  // Approved: only the chapter whose words changed is cut again, and it comes back for approval.
  const { version, recut } = o.approveScript(project.id);
  assert.equal(version, 3);
  assert.deepEqual(recut.map((c) => c.position), [3]);
  await o.idle();
  assert.deepEqual(listChapters(studio, project.id).map((c) => c.status), ["in_production", "in_production", "script_review"]);
  assert.equal(chapterNarration(studio, project.id, chapters[2]!.id), chapterScript(studio, chapters[2]!)!.split(/\n\s*\n/).join(" "));
  assert.match(chapterNarration(studio, project.id, chapters[2]!.id), /End on the quiet cabin/);
  // What was built stays for every scene whose words did not change. The one scene the revision reworded is made again.
  const after = listScenes(studio, project.id);
  assert.equal(after.length, built.size);
  const kept = after.filter((s) => built.has(s.id));
  assert.equal(kept.length, built.size - 1);
  for (const s of kept) assert.equal(s.currentVersionId, built.get(s.id));
  const remade = after.filter((s) => !built.has(s.id));
  assert.deepEqual(remade.map((s) => [s.chapterId, s.status, s.currentVersionId]), [[chapters[2]!.id, "planned", null]]);
  assert.match(remade[0]!.plan.narration, /End on the quiet cabin/);
  assert.equal(projectSnapshot(studio, o, project.slug).scriptRevision.pending, null);

  // A built scene whose words the script changed is not kept under its old words.
  const first = listScenes(studio, project.id, chapters[0]!.id)[0]!;
  const run = createRun(studio, { projectId: project.id, kind: "chapter", targetId: chapters[0]!.id, agent: "scriptwriter", task: "revise", notes: "Reword the opening." });
  const list = listScenes(studio, project.id, chapters[0]!.id).map((s) => ({ title: s.title, type: s.type, narration: sceneNarration(studio, s), visualIdea: "Two dots" }));
  list[0]!.narration = "Why is an aeroplane cabin so quiet with these on? The engines have not stopped.";
  assert.equal((await callTool({ studio, projectId: project.id, run, log: () => {} }, "scenes_propose", { scenes: list })).output.saved, true);
  assert.equal(sceneNarration(studio, listScenes(studio, project.id, chapters[0]!.id)[0]!), sceneNarration(studio, first), "a list changed on notes keeps a built scene as it was, as before");

  // A video without a script has nothing of the kind to change.
  const plain = await tempStudio();
  const po = new NoRenderOrchestrator(plain, new MockStudioRunner());
  const quick = await pastSharedParts(plain, po, 240);
  assert.throws(() => po.reviseScript(quick.project.id, "Change it."), /no approved script to change/);
  assert.equal(projectSnapshot(plain, po, quick.project.slug).scriptRevision.canRevise, false);
  po.stop();
  o.stop();
});
