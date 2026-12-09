import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { projectSnapshot } from "../packages/server/src/snapshot.js";
import { ownScript, parseOwnScript, previewOwnScript, readJsonScript, setOwnScript } from "../packages/core/src/studio/ownScript.js";
import { MockStudioRunner } from "../packages/core/src/studio/runs/mock.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { sceneContext } from "../packages/core/src/studio/scenes/render.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { createProject } from "../packages/core/src/studio/store/projects.js";
import { createRun, listRuns } from "../packages/core/src/studio/store/runs.js";
import { continuesFrom, getScene, listScenes, sceneNarration, updatePlan } from "../packages/core/src/studio/store/scenes.js";
import type { Studio } from "../packages/core/src/studio/studio.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import type { Orchestrator } from "../packages/core/src/studio/workflow.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { tempStudio } from "./helpers/studio.js";

/** What a tool answered, for a test to pick from. */
const answer = async (ctx: Parameters<typeof callTool>[0], name: string, input: Record<string, unknown>): Promise<Record<string, any>> => (await callTool(ctx, name, input)).output;

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";

/** Wait for something that background work brings about. */
async function until(what: string, condition: () => boolean, timeoutMs = 20_000) {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeoutMs) assert.fail(`Timed out waiting until ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** Plan a video until every chapter has its scene list. */
async function withSceneLists(studio: Studio, o: Orchestrator, seconds = 120) {
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: seconds });
  o.startStage(project.id);
  await o.idle();
  o.approveStage(project.id);
  await o.idle();
  o.approveStage(project.id);
  await o.idle();
  o.approveStage(project.id);
  await o.idle();
  return project;
}

const PASTED = `Sure! Here is your script:

\`\`\`json
{
  "format": "studio-script/1",
  "title": "How GPS finds you",
  "page": 1,
  "chapters": [
    {
      "title": "1. Three satellites",
      "pageNumber": 2,
      "scenes": [
        { "narration": "Three satellites agree on one “point” in space, and that point is exactly where you are standing right now.", "visual": "Three satellites [top left], f(x) beside them.", "endsOn": "Three rings crossing at one dot.", "transition": "continue", "page": 3 },
        { "narration": "But three are not enough. A fourth is needed.", "visual": "A fourth satellite enters.", "endsOn": "Four rings, one sharp dot.", "transition": "Continuous", },
        { "visual": "Nothing is said here." },
      ]
    },
    { "title": "Clocks", "scenes": [ { "audio": "Each satellite carries an atomic clock that loses one second in millions of years.", "transition": "MATCH CUT" } ] }
  ]
}
\`\`\`

Let me know if you want any changes!`;

test("a script pasted as JSON is read by its named fields, whatever surrounds it", () => {
  const read = readJsonScript(PASTED);
  assert.ok(read?.ok);
  assert.equal(read.title, "How GPS finds you");
  assert.equal(read.chapters, 2);
  assert.equal(read.scenes, 3);
  assert.deepEqual(read.ignored, ["page (2 times)", "pageNumber"]);
  assert.match(read.warnings.join("\n"), /Chapter 1, scene 3 has no narration and was left out/);
  assert.match(read.warnings.join("\n"), /The first scene cannot continue from anything/);

  // What the studio keeps is the plain text, and reading that gives the same scenes.
  const parsed = parseOwnScript(PASTED);
  assert.deepEqual(parsed.leftOut, []);
  assert.deepEqual(
    parsed.paragraphs.map((p) => [p.heading, p.visual, p.endsOn, p.transition]),
    [
      ["Three satellites", "Three satellites (top left), f(x) beside them.", "Three rings crossing at one dot.", undefined],
      [undefined, "A fourth satellite enters.", "Four rings, one sharp dot.", "continue"],
      ["Clocks", undefined, undefined, "match"],
    ],
  );
  // Not a word of the chat, the fields or the page numbers is narration.
  const said = parsed.paragraphs.map((p) => p.text).join(" ");
  assert.doesNotMatch(said, /Sure|Let me know|page|format|json|studio-script/i);
  assert.match(said, /^Three satellites agree on one “point” in space/);
  assert.deepEqual(parseOwnScript(read.text), parsed);

  const preview = previewOwnScript(PASTED);
  assert.deepEqual([preview.format, preview.problems, preview.chapters, preview.scenes, preview.notes, preview.transitions], ["json", [], 2, 3, 2, 2]);

  // Scenes without chapters, as a bare list: Claude chooses the chapters.
  const bare = readJsonScript('[{"narration": "A microphone listens to the engine."}, {"text": "A speaker answers it.", "join": "morph"}]');
  assert.ok(bare?.ok);
  assert.equal(bare.chapters, 0);
  assert.equal(bare.text, "A microphone listens to the engine.\n\nA speaker answers it.\n[Transition: match]\n");

  // JSON that cannot be read is refused, never read as narration.
  const cut = previewOwnScript('{"chapters": [ {"title": "One", "scenes": [ {"narration": "A microphone listens');
  assert.equal(cut.format, "json");
  assert.match(cut.problems.join(), /the JSON cannot be read/);
  assert.equal(cut.scenes, 0);
  assert.match(previewOwnScript('{"chapters": [{"title": "One", "scenes": [{"visual": "A dot"}]}]}').problems.join(), /no scenes with narration/);
  assert.equal(readJsonScript("A plain script.\n\nWith two paragraphs."), null);
});

test("plain text loses its page numbers and repeated headers, and takes ends and transitions", () => {
  const parsed = parseOwnScript(
    "GPS Script Draft v2\n\nThree satellites agree on a point.\n[Visual: Three rings.]\n[Ends on: three rings crossing (at the receiver)]\n\n3\n\nGPS Script Draft v2\n\nBut a fourth is needed.\n[Transition: continue]\n\nPage 2 of 9\n\nGPS Script Draft v2\n\n[music]\n\nThat fourth one sets the clock.\n\n[Transition: match cut]",
  );
  assert.deepEqual(
    parsed.paragraphs.map((p) => [p.text, p.endsOn, p.transition]),
    [
      ["Three satellites agree on a point.", "three rings crossing (at the receiver)", undefined],
      ["But a fourth is needed.", undefined, "continue"],
      ["That fourth one sets the clock.", undefined, "match"],
    ],
  );
  assert.deepEqual(parsed.leftOut, ["GPS Script Draft v2", "3", "GPS Script Draft v2", "Page 2 of 9", "GPS Script Draft v2", "[music]"]);
  // A number inside a sentence, and a short line said once, stay narration.
  assert.deepEqual(parseOwnScript("It takes 4 of them.\n\nFour\n\nNot three.").leftOut, []);
});

test("a video made from a JSON script keeps it as plain text and hands the notes to the chapter run", async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio, new MockStudioRunner());
  const project = createProject(studio, { description: "Made from my own script." });
  setOwnScript(studio, project.id, PASTED);
  const own = ownScript(studio, project.id)!;
  assert.match(own.raw, /^# How GPS finds you\n\n## Three satellites\n\nThree satellites agree/);
  assert.equal(projectSnapshot(studio, o, project.id).ownScript?.transitions, 2);
  const read = { output: await answer({ studio, projectId: project.id, log: () => {} }, "own_script_read", {}) };
  assert.deepEqual(
    (read.output.paragraphs as { endsOn?: string; transition?: string }[]).map((p) => [p.endsOn, p.transition]),
    [["Three rings crossing at one dot.", undefined], ["Four rings, one sharp dot.", "continue"], [undefined, "match"]],
  );
  assert.match(systemPrompt("chapter", { fromScript: true, ownScript: true }), /A paragraph may also carry the person's "endsOn" and "transition": copy them to its scene/);
  o.stop();
  studio.close();
});

test("a scene list says how each picture joins the one before, and one that cannot is refused", async () => {
  const studio = await tempStudio();
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 2;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = await withSceneLists(studio, o);
  const [first, second] = listChapters(studio, project.id);
  const plans = (chapterId: string) => listScenes(studio, project.id, chapterId).map((s) => ({ title: s.title, type: s.type, narration: sceneNarration(studio, s), visualIdea: s.plan.visualIdea }));
  const propose = async (chapterId: string, scenes: unknown[]) => answer({ studio, projectId: project.id, run: createRun(studio, { projectId: project.id, kind: "chapter", targetId: chapterId, agent: "scriptwriter" }), log: () => {} }, "scenes_propose", { scenes });

  // Who plans and who builds are told.
  assert.match(systemPrompt("chapter"), /"endsOn": the scene's last frame[\s\S]*"transition": how its picture picks up from the scene before/);
  assert.match(systemPrompt("scene"), /scene_previous_frame[\s\S]*your frame 0 shows the same things in the same places/);

  // The first scene of the video has nothing to carry on from.
  const [a, b] = plans(first!.id);
  let out = await propose(first!.id, [{ ...a, transition: "continue" }, b]);
  assert.equal(out.saved, false);
  assert.match(out.problems.join(), /it is the first scene of the video and nothing comes before it/);
  // The scene before has to say what it ends on, and be drawn the same way.
  out = await propose(first!.id, [a, { ...b, transition: "continue" }]);
  assert.match(out.problems.join(), /starts from the last frame of ".*", which gives no "endsOn"/);
  out = await propose(first!.id, [{ ...a, endsOn: "A badge in the centre with three rings around it." }, { ...b, type: "manim", transition: "match" }]);
  assert.match(out.problems.join(), /its type is "manim" and the scene before it, ".*", is "remotion-2d"/);
  out = await propose(first!.id, [{ ...a, endsOn: "A badge in the centre with three rings around it." }, { ...b, type: "illustration", transition: "continue" }]);
  assert.match(out.problems.join(), /a scene of type "illustration" always begins on its own picture/);

  out = await propose(first!.id, [{ ...a, endsOn: "A badge in the centre with three rings around it." }, { ...b, transition: "continue", endsOn: "The badge on the left, a line growing to a dot on the right." }]);
  assert.equal(out.saved, true, JSON.stringify(out.problems));
  // The next chapter may carry on from the last scene of this one.
  const [c, d] = plans(second!.id);
  out = await propose(second!.id, [{ ...c, transition: "match" }, d]);
  assert.equal(out.saved, true, JSON.stringify(out.problems));

  const scenes = listScenes(studio, project.id);
  assert.deepEqual(scenes.slice(0, 4).map((s) => continuesFrom(studio, s)?.id), [undefined, scenes[0]!.id, scenes[1]!.id, undefined]);
  // A later chapter's run sees the pictures before it, not only the words.
  const listed = (await answer({ studio, projectId: project.id, log: () => {} }, "scene_list", {})).scenes;
  assert.deepEqual(listed.slice(0, 3).map((s: { transition: string }) => s.transition), ["cut", "continue", "match"]);
  assert.equal(listed[1].endsOn, "The badge on the left, a line growing to a dot on the right.");
  assert.ok(listed[0].whatTheViewerSees);

  // A scene edited by hand to another kind of picture starts afresh, whatever its plan says.
  updatePlan(studio, scenes[1]!.id, { type: "manim" });
  assert.equal(continuesFrom(studio, getScene(studio, scenes[1]!.id)), undefined);
  o.stop();
  studio.close();
});

test("a scene that continues is built after the one before, from its last frame, and opens without a fade", async () => {
  const studio = await tempStudio();
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 2;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = await withSceneLists(studio, o);
  const [chapter] = listChapters(studio, project.id);
  const [one, two] = listScenes(studio, project.id, chapter!.id);
  updatePlan(studio, one!.id, { endsOn: "A badge in the centre with three rings around it." });
  updatePlan(studio, two!.id, { transition: "continue" });

  o.approveChapter(chapter!.id);
  // The first is being built; the second waits for it and says so.
  await until("a scene is being built", () => listRuns(studio, project.id, { active: true }).some((r) => r.targetKind === "scene"));
  assert.deepEqual(listRuns(studio, project.id, { active: true }).filter((r) => r.targetKind === "scene").map((r) => r.targetId), [one!.id]);
  const card = projectSnapshot(studio, o, project.id).scenes.find((s) => s.id === two!.id)!;
  assert.deepEqual([card.transition, card.startsFrom?.id, card.startsFrom?.waiting], ["continue", one!.id, true]);
  await o.idle();

  const runs = listRuns(studio, project.id).filter((r) => r.targetKind === "scene");
  const runOf = (id: string) => runs.find((r) => r.targetId === id)!;
  assert.equal(runOf(one!.id).status, "done");
  assert.equal(runOf(two!.id).status, "done");
  assert.ok(runOf(two!.id).queuedAt >= runOf(one!.id).finishedAt!, "the second was started only once the first was built");
  assert.deepEqual(listScenes(studio, project.id, chapter!.id).map((s) => s.status), ["needs_review", "needs_review"]);

  // What the builder of the second scene is handed: the scene it starts from, with its code.
  const ctx = { studio, projectId: project.id, run: createRun(studio, { projectId: project.id, kind: "scene", targetId: two!.id, agent: "scene-builder" }), log: () => {} };
  const got = await answer(ctx, "scene_get", {});
  assert.equal(got.startsFrom.transition, "continue");
  assert.equal(got.startsFrom.endsOn, "A badge in the centre with three rings around it.");
  assert.equal(got.startsFrom.built, true);
  assert.ok(fs.existsSync(got.startsFrom.codeFile));
  assert.match(got.startsFrom.howToUse, /Your first frame is its last frame[\s\S]*scene_previous_frame/);
  assert.equal(got.previous.endsOn, "A badge in the centre with three rings around it.");
  // And the builder of the first is told to leave its last frame standing.
  const first = await answer({ ...ctx, run: createRun(studio, { projectId: project.id, kind: "scene", targetId: one!.id, agent: "scene-builder" }) }, "scene_get", {});
  assert.equal(first.startsFrom, null);
  assert.match(first.handsOver, /starts from your last frame[\s\S]*the screen not cleared/);
  assert.equal((await callTool({ ...ctx, run: createRun(studio, { projectId: project.id, kind: "scene", targetId: one!.id, agent: "scene-builder" }) }, "scene_previous_frame", {})).output.exists, false);

  // The clip of the second has no entrance; the first keeps the one its spec asks for.
  assert.equal((await sceneContext(studio, two!.id)).data.scenes[0]!.transitionIn, "cut");
  assert.equal((await sceneContext(studio, one!.id)).data.scenes[0]!.transitionIn, "fade");
  o.stop();
  studio.close();
});

test("scenes that cut are built side by side, and a scene the person stops leaves the one after it waiting", async () => {
  const studio = await tempStudio();
  const runner = new MockStudioRunner();
  runner.scenesPerChapter = 2;
  const o = new NoRenderOrchestrator(studio, runner);
  const project = await withSceneLists(studio, o);
  const [chapter, other] = listChapters(studio, project.id);
  const [one, two] = listScenes(studio, project.id, chapter!.id);
  updatePlan(studio, one!.id, { endsOn: "A badge in the centre with three rings around it." });
  updatePlan(studio, two!.id, { transition: "match" });

  // Scenes that start a new picture do not wait for each other.
  o.approveChapter(other!.id);
  await until("scenes are being built", () => listRuns(studio, project.id, { active: true }).some((r) => r.targetKind === "scene"));
  assert.equal(listRuns(studio, project.id, { active: true }).filter((r) => r.targetKind === "scene").length, 2);
  await o.idle();

  o.approveChapter(chapter!.id);
  await until("the first scene is being built", () => listRuns(studio, project.id, { active: true }).some((r) => r.targetId === one!.id));
  const first = listRuns(studio, project.id, { active: true }).find((r) => r.targetId === one!.id)!;
  o.cancel(first.id);
  await o.idle();
  // Stopped by the person: the scene after it stays where it was, and nothing is started behind their back.
  assert.deepEqual(listScenes(studio, project.id, chapter!.id).map((s) => s.status), ["failed", "planned"]);

  // Built again, the pair goes through in order.
  o.buildChapter(chapter!.id);
  await o.idle();
  assert.deepEqual(listScenes(studio, project.id, chapter!.id).map((s) => s.status), ["needs_review", "needs_review"]);
  o.stop();
  studio.close();
});
