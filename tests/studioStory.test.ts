import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { BLENDER_DIR } from "../packages/core/src/paths.js";
import { approveCard, cardOf, castSheet, drawingInfo, findCast, listCast, mouthCues, saveCard, sceneMouths, wordShapes } from "../packages/core/src/studio/cartoon.js";
import { probe } from "../packages/core/src/studio/media/ffmpeg.js";
import { linesText, parseSpec } from "../packages/core/src/studio/model/scene.js";
import { blenderStatus, eeveeWorks, resolveBlenderPython } from "../packages/core/src/studio/renderers/blender.js";
import { checkScene, renderSceneClip } from "../packages/core/src/studio/scenes/render.js";
import { screenplayLines, screenplaySpoken } from "../packages/core/src/studio/script.js";
import { sceneTypesFor } from "../packages/core/src/studio/settings.js";
import { importAsset } from "../packages/core/src/studio/store/assets.js";
import { listChapters } from "../packages/core/src/studio/store/chapters.js";
import { latestDocument, readDocument } from "../packages/core/src/studio/store/documents.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { currentVersion, listScenes, sceneLines } from "../packages/core/src/studio/store/scenes.js";
import { storyWords } from "../packages/core/src/studio/workflow.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { BROWSER, REPO, SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

// Grease Pencil is drawn by Eevee, so these run where Blender is installed and can draw: after `npm run setup:blender`.
const CONFIG = loadConfig({ rootDir: REPO, runner: "mock" });
const CAN_DRAW = blenderStatus(CONFIG).available && eeveeWorks(CONFIG);
const needsEevee = { skip: !CAN_DRAW && "needs Blender with a working Eevee (npm run setup:blender, and a graphics card or software GL)", timeout: 900_000 } as const;

let sampleDir: string | undefined;
/** The sample cast the repository can draw for itself: two characters and a set. */
function sampleCast(): string {
  if (sampleDir) return sampleDir;
  sampleDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-cast-"));
  execFileSync(resolveBlenderPython(CONFIG), [path.join(BLENDER_DIR, "make_sample_cast.py"), sampleDir], { stdio: "pipe" });
  return sampleDir;
}

test("a video is an explainer unless it is created as a story, and a story is offered cartoon shots", async () => {
  const studio = await tempStudio();
  const explainer = createProject(studio, { description: "How a satellite stays in orbit around a planet", targetDurationSec: 60 });
  const story = createProject(studio, { description: "Pip loses a kite and Bo helps to find it again", targetDurationSec: 60, mode: "story" });
  assert.equal(explainer.mode, "explainer");
  assert.equal(getProject(studio, story.id).mode, "story");
  assert.ok(!sceneTypesFor(studio, explainer).includes("cartoon") || CAN_DRAW);
  assert.ok(sceneTypesFor(studio, story).every((t) => t === "cartoon" || t === "remotion-2d"));
});

test("a screenplay is read as lines with their speakers, and what is in brackets is never spoken", () => {
  const script = `# Kite\n\n## The meadow\n\n(Pip stands under the tree.)\n\nPip: Oh no. Not again.\n\nBo: Again?\n\n**Narrator:** It was the third kite that week.\n`;
  const lines = screenplayLines(script);
  assert.deepEqual(
    lines.filter((l) => l.kind === "line").map((l) => [l.speaker, l.text]),
    [
      ["Pip", "Oh no. Not again."],
      ["Bo", "Again?"],
      ["Narrator", "It was the third kite that week."],
    ],
  );
  assert.ok(lines.some((l) => l.kind === "action"));
  assert.ok(!screenplaySpoken(script).includes("stands under"));
  assert.ok(screenplaySpoken(script).includes("Not again."));
});

test("a shot's lines must say exactly its narration", () => {
  const lines = [
    { speaker: "Pip", text: "A satellite is always falling." },
    { speaker: "Bo", text: "It just keeps missing the ground, which is why your phone always knows where it is." },
  ];
  const narration = linesText(lines);
  const spec = { ...SAMPLE_SPEC, type: "cartoon", cast: ["Pip", "Bo"], narration, lines, cues: [] };
  const ok = parseSpec(spec);
  assert.ok(ok.ok, ok.ok ? "" : ok.problems.join("; "));
  const off = parseSpec({ ...spec, lines: [lines[0]!] });
  assert.ok(!off.ok && off.problems.some((p) => /lines/i.test(p)));
});

test("mouth shapes follow the spelling and the timing of the words", () => {
  assert.equal(wordShapes("mob")[0], "A");
  assert.ok(wordShapes("food").includes("F") || wordShapes("food").includes("G"));
  assert.ok(wordShapes("hello").length >= 2);
  const cues = mouthCues([
    { text: "Hello", startSec: 0.5, endSec: 0.9 },
    { text: "Bo", startSec: 1.0, endSec: 1.3 },
  ]);
  assert.ok(cues.every((c, i) => i === 0 || c.atSec >= cues[i - 1]!.atSec));
  assert.equal(cues.at(-1)!.shape, "X");
  assert.ok(cues.at(-1)!.atSec >= 1.3);
  assert.ok(cues.some((c) => c.shape !== "X" && c.atSec >= 0.5 && c.atSec < 0.9));
  // Each speaker's mouth moves only during their own lines.
  const mouths = sceneMouths(
    [
      { speaker: "Pip", text: "Hello Bo" },
      { speaker: "Bo", text: "Hello" },
    ],
    [
      { text: "Hello", startSec: 0.2, endSec: 0.5, line: 0 },
      { text: "Bo", startSec: 0.5, endSec: 0.8, line: 0 },
      { text: "Hello", startSec: 1.4, endSec: 1.8, line: 1 },
    ],
    24,
  );
  assert.ok(mouths.Pip!.filter((m) => m.shape !== "X").every((m) => m.frame < 24));
  assert.ok(mouths.Bo!.filter((m) => m.shape !== "X").every((m) => m.frame >= 30));
});

test("a story's page says shots and sequences where an explainer says scenes and chapters", () => {
  assert.equal(storyWords('The scene list of chapter 2, "Up the tree", is waiting for your approval.'), 'The shot list of sequence 2, "Up the tree", is waiting for your approval.');
  assert.equal(storyWords("3 of 8 scenes are not approved yet."), "3 of 8 shots are not approved yet.");
});

test("a Grease Pencil file comes in as a cast member with a suggested card, which the person approves", needsEevee, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "Pip loses a kite and Bo helps to find it again", targetDurationSec: 60, mode: "story" });
  const pip = await importAsset(studio, project.id, path.join(sampleCast(), "pip.blend"));
  const meadow = await importAsset(studio, project.id, path.join(sampleCast(), "meadow.blend"));
  assert.equal(pip.kind, "drawing");
  const info = drawingInfo(pip)!;
  assert.ok(info.objects[0]!.layers.some((l) => l.name === "Mouth" && l.frames.length === 9));
  assert.ok(info.actions.some((a) => a.name === "Wave"));
  const card = cardOf(pip)!;
  assert.equal(card.role, "character");
  assert.equal(card.mouth?.layer, "Mouth");
  assert.equal(card.blink?.layer, "Eyes");
  assert.equal(card.approved, false);
  assert.equal(cardOf(meadow)!.role, "set");
  assert.ok(cardOf(meadow)!.spots.some((s) => s.name === "left"));

  // A card that names a drawing the file does not have is refused, with the frames there are.
  const bad = saveCard(studio, pip.id, { ...card, looks: { happy: { Eyes: 99 } } });
  assert.ok(!bad.ok && /frame 99/.test(bad.problems.join(" ")));
  const good = saveCard(studio, pip.id, { ...card, name: "Pip", voice: "am_puck", looks: { happy: { Eyes: info.objects[0]!.swaps.find((s) => s.layer === "Eyes")!.frames[3]! } }, moves: { wave: { action: "Wave" } } });
  assert.ok(good.ok, good.ok ? "" : good.problems.join("; "));
  assert.equal(findCast(studio, project.id, "pip")!.card.voice, "am_puck");
  approveCard(studio, pip.id);
  // Changing what the member can do takes the approval back; saving it unchanged does not.
  const kept = listCast(studio, project.id).find((m) => m.assetId === pip.id)!.card;
  assert.equal(kept.approved, true);
  const same = saveCard(studio, pip.id, kept);
  assert.ok(same.ok && same.card.approved);
  const changed = saveCard(studio, pip.id, { ...kept, moves: {} });
  assert.ok(changed.ok && !changed.card.approved);

  // The sheet: the whole figure, and every drawing of every layer that swaps.
  const sheet = await castSheet(studio, pip.id);
  assert.ok(sheet.length >= 1 + 9 + 5);
  for (const picture of sheet) assert.ok(fs.statSync(picture.file).size > 500, picture.caption);
});

test("a story goes from its cast to staged shots: cards, a screenplay with speakers, and shots that pass the check and render", needsEevee, async () => {
  const studio = await tempStudio();
  const o = new NoRenderOrchestrator(studio);
  const project = createProject(studio, { description: "Pip loses a kite and Bo helps to find it again", targetDurationSec: 30, mode: "story" });
  // No cast, no cast stage.
  for (const file of ["pip.blend", "bo.blend", "meadow.blend"]) await importAsset(studio, project.id, path.join(sampleCast(), file));

  o.startStage(project.id);
  await o.idle();
  assert.equal(o.stageStatus(project.id).stage, "outline");
  assert.match(o.stageStatus(project.id).about, /story outline/i);
  assert.equal(o.approveStage(project.id).stage, "bible");
  await o.idle();
  // A story always stops at its cast.
  assert.equal(o.approveStage(project.id).stage, "foundation");
  await o.idle();
  const cast = listCast(studio, project.id);
  assert.equal(cast.length, 3);
  assert.ok(cast.every((m) => m.card.description));
  assert.ok(cast.every((m) => !m.card.approved));
  // Approving the stage approves every card.
  assert.equal(o.approveStage(project.id).stage, "script");
  assert.ok(listCast(studio, project.id).every((m) => m.card.approved));
  await o.idle();
  const script = readDocument(studio, latestDocument(studio, project.id, "script")!);
  const spoken = screenplayLines(script).filter((l) => l.kind === "line");
  assert.ok(spoken.length >= 2);
  const names = new Set(["narrator", ...cast.filter((m) => m.card.role === "character").map((m) => m.card.name.toLowerCase())]);
  assert.ok(spoken.every((l) => names.has(l.speaker!.toLowerCase())));

  assert.equal(o.approveStage(project.id).stage, "chapters");
  await o.idle();
  const scenes = listScenes(studio, project.id);
  assert.ok(scenes.length >= listChapters(studio, project.id).length);
  assert.ok(scenes.every((s) => s.type === "cartoon"));
  assert.ok(scenes.every((s) => sceneLines(studio, s).length > 0));
  assert.equal(o.approveStage(project.id).stage, "scenes");
  await o.idle();

  // The first shot, for real: Blender builds the stage, the check passes, and the clip has the frames of its sound.
  const first = listScenes(studio, project.id)[0]!;
  assert.ok(currentVersion(studio, first)?.spec, "the shot has a spec");
  assert.deepEqual(await checkScene(studio, first.id), []);
  // The clip's captions and labels are laid over Blender's frames in a browser.
  if (!BROWSER) return;
  const clip = await renderSceneClip(studio, first.id, "preview");
  const file = projectPaths(studio, getProject(studio, project.id)).abs(clip.clip.path);
  const info = await probe(file);
  assert.ok((info.durationSec ?? 0) > 1);
  assert.equal(info.width! > 0, true);
});
