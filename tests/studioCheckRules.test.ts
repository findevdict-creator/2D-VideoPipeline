import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CHECK_NOTE_PREFIX, CHECK_RULES, keepChecksNote } from "../packages/core/src/studio/checkRules.js";
import { withOtherChecks } from "../packages/core/src/studio/checkHarmony.js";
import { createProject, getProject, projectPaths } from "../packages/core/src/studio/store/projects.js";
import { describeSettings } from "../packages/core/src/studio/settings.js";
import { tempStudio } from "./helpers/studio.js";

test("each script check is told what the other two protect and last asked for, and a fix keeps all three", async () => {
  const studio = await tempStudio();
  try {
    const project = createProject(studio, { description: "How noise-cancelling headphones erase sound with more sound." });
    const prompt = "You review the script.\n\nEverything between the lines below is material about the video.\n---\n";
    const bare = withOtherChecks(prompt, studio, project.id, "retention");
    assert.ok(bare.includes(CHECK_RULES.coherence.rule) && bare.includes(CHECK_RULES.answer.rule));
    assert.ok(!bare.includes(CHECK_RULES.retention.rule), "a check is not told its own rule twice");
    assert.ok(bare.indexOf(CHECK_RULES.answer.rule) < bare.indexOf("Everything between the lines below"), "the other checks come before the material, as instructions");

    // What the chapters check last asked for reaches the retention check, so it does not ask to undo it.
    const file = projectPaths(studio, getProject(studio, project.id)).at("coherence.json");
    fs.writeFileSync(file, JSON.stringify({ verdict: "seams", summary: "", thread: "", joins: [], findings: [{ where: "2.1 The wave", kind: "term", problem: "Phase is used before it is explained.", fix: "Say what phase means in one line.", severity: "high" }], againstScript: false, script: "x", createdAt: "" }));
    assert.ok(withOtherChecks(prompt, studio, project.id, "retention").includes("Say what phase means in one line."));

    const note = keepChecksNote();
    for (const c of Object.values(CHECK_RULES)) assert.ok(note.includes(c.rule));
    assert.ok(CHECK_NOTE_PREFIX.length > 0);
  } finally {
    studio.close();
  }
});

test("every setting has a short cue, the narrator and font are dropdowns, and how many Shorts is gone", async () => {
  const studio = await tempStudio();
  try {
    const view = describeSettings(studio, { level: "studio" });
    assert.deepEqual(view.settings.filter((s) => !s.cue).map((s) => s.key), [], "every setting has a cue");
    const by = (key: string) => view.settings.find((s) => s.key === key);
    assert.ok(by("voice.kokoroVoice")?.options?.some((o) => o.value === "af_heart"));
    assert.ok(by("theme.fontFamily")?.options?.some((o) => o.value === "Inter"));
    assert.ok(by("claude.scene.model")?.options?.some((o) => o.value === "opus"));
    assert.equal(by("shorts.count"), undefined);
    assert.ok(view.tabs.find((t) => t.id === "output")?.sections.includes("Shorts"));
    assert.ok(by("sceneTypes")?.choices?.every((c) => c.hint), "every scene engine is explained");
  } finally {
    studio.close();
  }
});
