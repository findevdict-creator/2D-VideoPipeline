import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../packages/core/src/config.js";
import { writeCharacters } from "../packages/core/src/studio/characters.js";
import { ffmpeg } from "../packages/core/src/studio/media/ffmpeg.js";
import { effectiveEngine } from "../packages/core/src/studio/model/project.js";
import { blenderStatus, runBlender } from "../packages/core/src/studio/renderers/blender.js";
import { blenderOnly, changeSettings, engineSwitch, sceneTypesFor } from "../packages/core/src/studio/settings.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { addScene, getScene, saveSpec } from "../packages/core/src/studio/store/scenes.js";
import { sceneSettings } from "../packages/core/src/studio/store/settingsLayers.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { rawPixels } from "./helpers/media.js";
import { REPO, SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

const BLENDER = blenderStatus(loadConfig({ rootDir: REPO, runner: "mock" }));
const needsBlender = { skip: !BLENDER.available && "run npm run setup:blender, or set BLENDER_PYTHON, to run", timeout: 600_000 } as const;
const NO_PYTHON = { blender: { python: path.join(os.tmpdir(), "no-such-python") } };
const LATEX = Boolean(spawnSync(process.platform === "win32" ? "where" : "which", ["latex"]).status === 0 && spawnSync(process.platform === "win32" ? "where" : "which", ["dvisvgm"]).status === 0);

test("without Blender, a video set to be made only in Blender is made the usual way", async () => {
  const studio = await tempStudio({ render: NO_PYTHON });
  const project = createProject(studio, { description: "How a satellite stays in orbit", targetDurationSec: 60 });
  changeSettings(studio, { level: "video", id: project.id }, { set: { blenderOnly: true } });
  const settings = getProject(studio, project.id).settings;
  assert.equal(settings.blenderOnly, true);
  assert.equal(blenderOnly(studio, settings), false);
  assert.ok(sceneTypesFor(studio, getProject(studio, project.id)).includes("remotion-2d"));
  studio.close();
});

test("a video made only in Blender plans every scene in Blender, builds its other scenes again there, and plans no 2D parts", needsBlender, async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: "How a satellite stays in orbit", targetDurationSec: 60 });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  // One scene only planned, one with code written for the 2D engine.
  const planned = addScene(studio, chapter.id, { title: "Planned", type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  const built = addScene(studio, chapter.id, { title: "Built", type: "manim", narration: "A different thing is said here, about the orbit itself." });
  const saved = saveSpec(studio, built.id, { ...SAMPLE_SPEC, type: "manim", title: "Built", narration: "A different thing is said here, about the orbit itself.", cues: [] }, "test");
  assert.ok(saved.ok, saved.ok ? "" : saved.problems.join("; "));

  const result = changeSettings(studio, { level: "video", id: project.id }, { set: { blenderOnly: true } });
  const after = getProject(studio, project.id);
  assert.ok(blenderOnly(studio, after.settings));
  // three.js is no engine for a video made only in Blender: it becomes Eevee.
  assert.equal(after.settings.three.engine, "blender-eevee");
  assert.equal(effectiveEngine({ blenderOnly: true, three: { ...after.settings.three, engine: "three" } }), "blender-eevee");
  // Only Blender's own scene types are offered: Blender scenes, and cartoon shots where Eevee draws.
  assert.ok(sceneTypesFor(studio, after).every((t) => t === "blender" || t === "cartoon"));
  assert.ok(sceneTypesFor(studio, after).includes("blender"));
  // The planned scene simply becomes a Blender scene; the built one is built again.
  assert.equal(getScene(studio, planned.id).type, "blender");
  assert.deepEqual(result.rebuild, [built.id]);
  assert.equal(getScene(studio, built.id).status, "stale");
  assert.match(getScene(studio, built.id).staleReason ?? "", /made only in Blender/);
  assert.equal(engineSwitch(studio, getScene(studio, built.id)), "blender");
  assert.equal(sceneSettings(studio, built.id).blenderOnly, true);

  // Nothing is a 2D part: the Characters list makes each thing in Blender.
  const refused = writeCharacters(studio, project.id, [{ name: "Mia", kind: "character", madeAs: "2d", describe: "A girl with a red scarf who explains things." }]);
  assert.match(refused.refused.join(" "), /Mia: this video is made only in Blender/);
  // And the style guide plans no shared parts drawn in code.
  const run = createRun(studio, { projectId: project.id, kind: "bible", agent: "test" });
  const plan = await callTool({ studio, projectId: project.id, run, log: () => {} }, "shared_plan", { items: [{ name: "Badge", kind: "component", brief: "A rounded badge that names the idea." }] });
  assert.match(String(plan.output.refused), /made only in Blender/);
  // The runs are told.
  const info = (await callTool({ studio, projectId: project.id, run, log: () => {} }, "project_get", {})).output as { blenderOnly?: { howToUse: string }; sceneTypes: Record<string, string> };
  assert.match(info.blenderOnly?.howToUse ?? "", /every scene of this video in Blender/);
  assert.match(info.sceneTypes.blender!, /flat scene/);

  // Turning it off again leaves the 3D engine as it is, and offers the usual types.
  changeSettings(studio, { level: "video", id: project.id }, { set: { blenderOnly: false } });
  assert.ok(sceneTypesFor(studio, getProject(studio, project.id)).includes("remotion-2d"));
  studio.close();
});

/** A flat scene drawn with the kit: a title, a bar chart, an equation, an arrow and a counter. */
const FLAT = `def build(s):
    s.flat()
    title = s.text("How fast is it?", at=(0.5, 0.12), size=0.09, bold=True)
    s.show(title, 0, how="write", over=0.5)
    chart = s.bar_chart([12, 45, 98, 240], labels=["a", "b", "c", "d"], at=(0.3, 0.58), w=0.42, h=0.55, highlight=3)
    s.grow(chart, "sat")
    eq = s.equation(r"t = \\frac{a}{b}", at=(0.75, 0.4), size=0.09, colour="secondary")
    s.show(eq, "phone", how="write")
    ax = s.axes(at=(0.75, 0.7), w=0.3, h=0.25, x_range=(0, 4), y_range=(0, 16))
    s.show(ax.plot(lambda x: x * x), "phone", how="draw")
    s.show(s.arrow((0.52, 0.3), (0.62, 0.38), bend=0.3), "phone", how="draw")
    s.count(s.text("0", at=(0.9, 0.12)), "sat", s.last, to=240)
`;

test("the flat kit draws words, charts, equations and arrows in Blender, in the video's colours exactly", needsBlender, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "flat-"));
  const source = path.join(dir, "scene.py");
  fs.writeFileSync(source, FLAT);
  const palette = { background: "#0F172A", surface: "#1E293B", primary: "#38BDF8", secondary: "#A78BFA", accent: "#F59E0B", text: "#F8FAFC" };
  const data = path.join(dir, "data.json");
  fs.writeFileSync(
    data,
    JSON.stringify({ title: "t", narration: "n", fps: 30, width: 640, height: 360, durationSec: 2, durationInFrames: 60, captionSafeArea: 0.12, style: { palette, fontFamily: "Inter" }, cues: [{ id: "sat", phrase: "sat", startFrame: 5, endFrame: 10 }, { id: "phone", phrase: "phone", startFrame: 20, endFrame: 25 }], assets: {} }),
  );
  const config = loadConfig({ rootDir: REPO, runner: "mock" });
  const checked = await runBlender(config, { mode: "check", source, data }, dir, 300);
  assert.ok(checked.ok, (checked.problems ?? []).join("; "));
  if (!LATEX) assert.match((checked.warnings ?? []).join(" "), /shown as plain text/);

  const outDir = path.join(dir, "out");
  const rendered = await runBlender(config, { mode: "render", source, data, outDir, width: 640, height: 360, frames: [2, 59], settings: { engine: "cycles", samples: 4, denoise: false, device: "cpu", colour: "standard", maxBounces: 1 } }, dir, 600);
  assert.ok(rendered.ok, (rendered.problems ?? []).join("; "));
  const count = async (frame: number, hex: string) => {
    const raw = await rawPixels(ffmpeg, path.join(outDir, `f${String(frame).padStart(5, "0")}.png`));
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    let hits = 0;
    for (let i = 0; i + 2 < raw.length; i += 3) if (Math.abs(raw[i]! - r!) < 6 && Math.abs(raw[i + 1]! - g!) < 6 && Math.abs(raw[i + 2]! - b!) < 6) hits++;
    return hits / (raw.length / 3);
  };
  // Before its cue the chart has not grown; by the end its bars are there, in the primary colour and one in the accent.
  assert.ok((await count(2, palette.primary)) < 0.002, "no bars before the cue");
  assert.ok((await count(59, palette.primary)) > 0.01, "the bars in the primary colour");
  assert.ok((await count(59, palette.accent)) > 0.01, "the highlighted bar in the accent colour");
  // The equation is written on in the secondary colour.
  assert.ok((await count(59, palette.secondary)) > 0.0003, "the equation");
  // The background is the video's own, unlit and unchanged.
  assert.ok((await count(59, palette.background)) > 0.5, "the background");
  fs.rmSync(dir, { recursive: true, force: true });
});
