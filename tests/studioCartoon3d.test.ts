import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { BLENDER_DIR, CARTOON3D_EXAMPLE, PUPPET_EXAMPLE } from "../packages/core/src/paths.js";
import { CastCardSchema, cardOf, cardProblems, castSheet, drawingInfo } from "../packages/core/src/studio/cartoon.js";
import { castTarget, drawCastMember } from "../packages/core/src/studio/castDraw.js";
import { systemPrompt, taskPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { blenderStatus, runBlender } from "../packages/core/src/studio/renderers/blender.js";
import { buildableSceneTypes } from "../packages/core/src/studio/settings.js";
import { getAsset } from "../packages/core/src/studio/store/assets.js";
import { createProject, getProject, updateProject } from "../packages/core/src/studio/store/projects.js";
import { REPO, tempStudio } from "./helpers/studio.js";

// 3D cast members need Blender, but not Eevee: their sheets and shots draw with Cycles when Eevee cannot run.
const CONFIG = loadConfig({ rootDir: REPO, runner: "mock" });
const HAS_BLENDER = blenderStatus(CONFIG).available;
const needsBlender = { skip: !HAS_BLENDER && "needs Blender (npm run setup:blender)", timeout: 600_000 } as const;

test("a video's cast is drawn unless its settings say 3D, and 3D cast makes cartoon shots buildable with Blender alone", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "A wolf and a pig at a diner", targetDurationSec: 60, mode: "story" });
  assert.equal(project.settings.cartoon.cast, "drawn");
  const three = updateProject(studio, project.id, { settings: { cartoon: { cast: "3d" } } });
  assert.equal(getProject(studio, three.id).settings.cartoon.cast, "3d");
  if (HAS_BLENDER) assert.ok(buildableSceneTypes(studio, three).includes("cartoon"));
});

test("a run that builds a 3D cast member, or stages a 3D shot, gets the 3D guides", () => {
  const castRun = systemPrompt("foundation", { castDraw: true, cast3d: true, story: true });
  assert.match(castRun, /PUPPETS\.md/);
  assert.doesNotMatch(castRun, /DRAWING\.md/);
  const sceneRun = systemPrompt("scene", { cast3d: true, story: true });
  assert.match(sceneRun, /CARTOON3D\.md/);
  const project = { title: "Diner", mode: "story" } as unknown as Parameters<typeof taskPrompt>[0];
  const run = { targetKind: "foundation", targetId: castTarget("Barry"), task: "build", payload: {} } as unknown as Parameters<typeof taskPrompt>[1];
  assert.match(taskPrompt(project, run, { cast: { name: "Barry", role: "character", brief: "A wolf in a suit.", form: "3d" } }), /3D/);
});

test("a 3D card is checked against its skeleton: a mouth or a pose on a bone the figure lacks is reported", () => {
  const card = CastCardSchema.parse({ name: "Barry", role: "character", object: "Barry", form: "3d", rig: { mouth: { bone: "Jaw", kind: "rotate", amount: 22 }, poses: { happy: { Tail: [1, 0, 0, 0] } } } });
  assert.equal(card.form, "3d");
  const info = { savedWith: "5.3", converted: false, fps: 24, objects: [], actions: [], spots: [], warnings: [], puppets: [{ name: "Barry", armature: null, bones: [], size: [1, 1, 1.8] }] };
  const problems = cardProblems(card, info as never);
  assert.ok(problems.some((p) => p.startsWith("rig.mouth")));
  assert.ok(problems.some((p) => p.startsWith("rig.poses.happy")));
});

test("Claude's 3D character joins the cast with a skeleton, poses, moves, a talking jaw and blinks, and gets a sheet", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "A wolf and a pig at a diner", targetDurationSec: 60, mode: "story" });
  const built = await drawCastMember(studio, project.id, { name: "Barry", role: "character", code: fs.readFileSync(PUPPET_EXAMPLE, "utf8"), brief: "A grey wolf in a dark suit.", form: "3d", createdBy: "test" });
  assert.ok(built.saved, built.saved ? "" : built.problems.join("; "));
  const asset = getAsset(studio, built.asset.id);
  const card = cardOf(asset)!;
  assert.equal(card.form, "3d");
  assert.equal(card.approved, false);
  assert.equal(card.rig?.mouth?.kind, "rotate");
  assert.ok(card.rig?.blink?.bones.length);
  for (const pose of ["point", "shrug", "sit", "fingers-steepled"]) assert.ok(card.rig!.poses[pose], `no pose "${pose}"`);
  for (const move of ["wave", "talk", "walk", "smug-nod"]) assert.ok(card.moves[move], `no move "${move}"`);
  assert.deepEqual(cardProblems(card, drawingInfo(asset)!), []);

  const sheet = await castSheet(studio, asset.id);
  assert.ok(sheet.length >= 4, "the sheet has a turnaround");
  for (const picture of sheet) assert.ok(fs.statSync(picture.file).size > 1000, `${picture.caption} is empty`);
});

test("a 3D shot stages the cast on a set, seats them, and draws its frames", needsBlender, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cartoon3d-"));
  const build = async (name: string, code: string, role = "character") => {
    const source = path.join(dir, `${name}.py`);
    fs.writeFileSync(source, code);
    const blend = path.join(dir, `${name}.blend`);
    const answer = await runBlender(CONFIG, { mode: "puppet-build", source, name, role, blend, palette: {} }, dir, 300);
    assert.ok(answer.ok, JSON.stringify(answer.problems));
    const b = answer.built as Record<string, unknown>;
    return { file: blend, sha: name, card: { name, role, object: b.object, form: "3d", rig: { mouth: b.mouth, blink: b.blink, poses: b.poses }, moves: b.moves, spots: b.spots, approved: true } };
  };
  const barry = await build("Barry", fs.readFileSync(PUPPET_EXAMPLE, "utf8"));
  const penny = await build("Penny", fs.readFileSync(PUPPET_EXAMPLE, "utf8").replace(/#6B7078/g, "#F4A6B8"));
  const diner = await build(
    "Diner",
    `def build(c):
    c.rig("none", height=3.0)
    c.box("Floor", at=(0, 1.0, -0.05), size=(8, 6, 0.1), colour="#E8DCC4", outline=0)
    c.box("Wall", at=(0, 3.5, 1.5), size=(8, 0.2, 3.0), colour="#F3E3B5", outline=0)
    for name, x in (("Bench.L", -0.95), ("Bench.R", 0.95)):
        c.box(name, at=(x, 1.1, 0.25), size=(0.55, 1.4, 0.5), colour="#B73A2C", bevel=0.05)
    c.box("Table", at=(0, 1.1, 0.76), size=(1.0, 1.2, 0.06), colour="#F5F5F0")
    c.spot("booth-left", -0.9, 1.1, 0.5)
    c.spot("booth-right", 0.9, 1.1, 0.5)
`,
    "set",
  );
  const toast = await build("Toast", `def build(c):\n    c.rig("none", height=0.15)\n    c.box("Bread", at=(0, 0, 0.06), size=(0.13, 0.03, 0.12), colour="#E0A458")\n`, "prop");
  const data = {
    fps: 24,
    durationInFrames: 48,
    durationSec: 2,
    width: 270,
    height: 480,
    title: "t",
    narration: "",
    style: { palette: { background: "#F5EBDD", surface: "#E8D9C0", primary: "#2F6F4F", secondary: "#C8A26B", accent: "#E4572E", text: "#1E1E1E" } },
    captionSafeArea: 0.18,
    cues: [],
    assets: {},
    cast: { Barry: barry, Penny: penny, Diner: diner, Toast: toast },
    lines: [
      { speaker: "Barry", text: "a", startFrame: 2, endFrame: 22 },
      { speaker: "Penny", text: "b", startFrame: 26, endFrame: 46 },
    ],
    mouths: { Barry: [{ frame: 2, shape: "D" }, { frame: 10, shape: "B" }, { frame: 22, shape: "X" }], Penny: [{ frame: 26, shape: "C" }, { frame: 46, shape: "X" }] },
  };
  fs.writeFileSync(path.join(dir, "data.json"), JSON.stringify(data));
  const out = path.join(dir, "out");
  const answer = await runBlender(
    CONFIG,
    { mode: "render", kind: "cartoon", source: CARTOON3D_EXAMPLE, data: path.join(dir, "data.json"), outDir: out, width: 270, height: 480, frames: [4, 30], settings: { engine: "cycles", samples: 4, denoise: false, maxBounces: 2, device: "cpu" } },
    BLENDER_DIR,
    600,
  );
  assert.ok(answer.ok, JSON.stringify(answer.problems));
  const frames = fs.readdirSync(out).filter((f) => f.endsWith(".png"));
  assert.equal(frames.length, 2);
});
