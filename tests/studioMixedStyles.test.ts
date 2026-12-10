import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "../packages/server/src/server.js";
import { filmStyle } from "../packages/core/src/studio/model/filmStyle.js";
import { contrast } from "../packages/core/src/studio/model/project.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { changeSettings, setFilmStyle } from "../packages/core/src/studio/settings.js";
import { addChapter, getChapter, listChapters } from "../packages/core/src/studio/store/chapters.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { addScene, continuesFrom, getScene, setSceneStatus, updatePlan } from "../packages/core/src/studio/store/scenes.js";
import { isMixed, sceneStyleId, sceneTheme, shortTheme, styledTheme, usedStyles } from "../packages/core/src/studio/store/styles.js";
import { setChapterStyle, setSceneStyle } from "../packages/core/src/studio/styles.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { runStyle } from "../packages/core/src/studio/workflow.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "The Mathematics That Could Break Post-Quantum Encryption.";
const BLUEPRINT = "blueprint";
const NEWSREEL = "newsreel";
const DOSSIER = "halftone-dossier";
const SWISS = "swiss-motion";

/** A video in Blueprint with three chapters (maths, history, maths), each with two drawn scenes. */
async function quantumVideo() {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 180 });
  setFilmStyle(studio, { level: "video", id: project.id }, BLUEPRINT);
  const chapters = ["Lattices", "From RSA to NIST", "Learning with errors"].map((title) => addChapter(studio, project.id, { title, targetDurationSec: 60 }));
  const scenes = chapters.map((c) =>
    [1, 2].map((n) => {
      const s = addScene(studio, c.id, { title: `${c.title} ${n}`, type: "remotion-2d", narration: SAMPLE_SPEC.narration });
      setSceneStatus(studio, s.id, "approved");
      return s;
    }),
  );
  return { studio, project, chapters, scenes };
}

test("a chapter's style reaches its scenes, a scene can override it, and the video's own style is the rest", async () => {
  const { studio, project, chapters, scenes } = await quantumVideo();
  assert.equal(isMixed(studio, project.id), false, "one style until a chapter has its own");

  const { stale } = setChapterStyle(studio, chapters[1]!.id, NEWSREEL, "History");
  assert.deepEqual(stale.sort(), scenes[1]!.map((s) => s.id).sort(), "only the drawn scenes of that chapter go out of date");
  assert.equal(getScene(studio, scenes[0]![0]!.id).status, "approved");
  assert.equal(getChapter(studio, chapters[1]!.id).styleTag, "History");
  assert.equal(sceneStyleId(studio, getScene(studio, scenes[1]![0]!.id)), NEWSREEL);
  assert.equal(sceneStyleId(studio, getScene(studio, scenes[0]![0]!.id)), BLUEPRINT);

  setSceneStyle(studio, scenes[2]![1]!.id, DOSSIER);
  assert.equal(sceneStyleId(studio, getScene(studio, scenes[2]![1]!.id)), DOSSIER);
  assert.deepEqual(
    usedStyles(studio, project.id).map((u) => [u.id, u.chapters, u.scenes]),
    [
      [BLUEPRINT, [1, 3], []],
      [NEWSREEL, [2], []],
      [DOSSIER, [], ["3.2"]],
    ],
    "the video's own style first, then the others with where they are used",
  );

  // Choosing the level above's style is the same as following it.
  setChapterStyle(studio, chapters[0]!.id, BLUEPRINT);
  assert.equal(getChapter(studio, chapters[0]!.id).filmStyle, null);
  setSceneStyle(studio, scenes[2]![1]!.id, null);
  assert.equal(sceneStyleId(studio, getScene(studio, scenes[2]![1]!.id)), BLUEPRINT);
});

test("a video is made in at most three styles, and a Short in one", async () => {
  const { studio, project, chapters, scenes } = await quantumVideo();
  setChapterStyle(studio, chapters[1]!.id, NEWSREEL);
  setChapterStyle(studio, chapters[2]!.id, DOSSIER);
  assert.throws(() => setSceneStyle(studio, scenes[0]![0]!.id, SWISS), /at most 3 styles/);
  assert.equal(getScene(studio, scenes[0]![0]!.id).filmStyle ?? null, null, "a refused change leaves nothing behind");
  assert.equal(getScene(studio, scenes[0]![0]!.id).status, "approved");
  // Moving chapter 1 to a style already in use is fine: Blueprint then is used by no chapter and drops out.
  setChapterStyle(studio, chapters[0]!.id, NEWSREEL);
  assert.deepEqual(usedStyles(studio, project.id).map((u) => u.id), [NEWSREEL, DOSSIER]);
  assert.throws(() => setChapterStyle(studio, chapters[0]!.id, "no-such-style"), /no style called/);

  const short = createProject(studio, { description: "A Short about lattices.", aspect: "9:16", targetDurationSec: 30 });
  const chapter = addChapter(studio, short.id, { title: "Only" });
  assert.throws(() => setChapterStyle(studio, chapter.id, NEWSREEL), /Short is made in one style/);
});

test("a part in another style keeps that style's ground and shares the video's accent and font, unless switched off", async () => {
  const { studio, project, chapters, scenes } = await quantumVideo();
  setChapterStyle(studio, chapters[1]!.id, NEWSREEL);
  const video = getProject(studio, project.id).settings.theme;
  const newsreel = filmStyle(NEWSREEL);
  const theme = sceneTheme(studio, getScene(studio, scenes[1]![0]!.id));
  assert.equal(theme.filmStyle, NEWSREEL);
  assert.equal(theme.palette.background, newsreel.palette.background, "the style keeps its own ground");
  assert.equal(theme.palette.text, newsreel.palette.text);
  assert.equal(theme.palette.accent, video.palette.accent, "and shares the video's accent");
  assert.equal(theme.fontFamily, video.fontFamily, "and its font");
  assert.equal(theme.look, newsreel.look);
  assert.deepEqual(sceneTheme(studio, getScene(studio, scenes[0]![0]!.id)), video, "a scene in the video's own style is drawn as before");

  // An accent that cannot be seen on the style's ground is not forced on it.
  const dark = { ...video, palette: { ...video.palette, accent: "#1E1E1E" } };
  assert.ok(contrast("#1E1E1E", filmStyle("chalkboard").palette.background) < 2);
  assert.equal(styledTheme(dark, "chalkboard", true).palette.accent, filmStyle("chalkboard").palette.accent);

  // Switching the sharing off gives the style all its own colours and font, and only the scenes in another style go out of date.
  for (const s of scenes.flat()) setSceneStatus(studio, s.id, "approved");
  const change = changeSettings(studio, { level: "video", id: project.id }, { set: { "styles.shareAccentAndFont": false } });
  assert.deepEqual(change.stale.sort(), scenes[1]!.map((s) => s.id).sort());
  const own = sceneTheme(studio, getScene(studio, scenes[1]![0]!.id));
  assert.equal(own.palette.accent, newsreel.palette.accent);
  assert.equal(own.fontFamily, newsreel.fontFamily);
});

test("a picture is never continued across a change of style", async () => {
  const { studio, chapters, scenes } = await quantumVideo();
  const second = scenes[0]![1]!;
  updatePlan(studio, second.id, { transition: "continue" });
  assert.equal(continuesFrom(studio, getScene(studio, second.id))?.id, scenes[0]![0]!.id);
  const { stale } = setSceneStyle(studio, scenes[0]![0]!.id, NEWSREEL);
  assert.equal(continuesFrom(studio, getScene(studio, second.id)), undefined, "the scene after a change of style starts a picture of its own");
  assert.ok(stale.includes(second.id), "and if it was drawn continuing the old picture, it is built again");
  void chapters;
});

test("each run is told the style it works in, the one before it, and the bible every style of the video", async () => {
  const { studio, project, chapters, scenes } = await quantumVideo();
  setChapterStyle(studio, chapters[1]!.id, NEWSREEL, "History");
  const p = getProject(studio, project.id);
  const run = (kind: "outline" | "bible" | "foundation" | "chapter" | "scene", targetId?: string) => createRun(studio, { projectId: project.id, kind, agent: "x", targetId });

  const chapter = runStyle(studio, p, run("chapter", chapters[1]!.id));
  assert.equal(chapter.filmStyle, NEWSREEL);
  const chapterPrompt = systemPrompt("chapter", chapter);
  assert.ok(chapterPrompt.includes("1920s Newsreel") && chapterPrompt.includes("not in the video's own Blueprint"));
  assert.match(chapterPrompt, /chapter before is made in Blueprint/);
  assert.match(chapterPrompt, /wipe/);

  // The first scene of the next chapter is back in Blueprint after Newsreel, so it opens on a wipe; the second does not.
  const first = systemPrompt("scene", runStyle(studio, p, run("scene", scenes[2]![0]!.id)));
  assert.match(first, /scene before is in 1920s Newsreel/);
  assert.doesNotMatch(systemPrompt("scene", runStyle(studio, p, run("scene", scenes[2]![1]!.id))), /scene before is in/);
  assert.match(systemPrompt("scene", runStyle(studio, p, run("scene", scenes[1]![0]!.id))), /Your scene is made in 1920s Newsreel, not in the video's own Blueprint/);

  const bible = systemPrompt("bible", runStyle(studio, p, run("bible")));
  assert.match(bible, /Other styles/);
  assert.ok(bible.includes(filmStyle(NEWSREEL).guide.surfaceAndLine), "the bible gets the other style's whole guide");
  assert.match(systemPrompt("foundation", runStyle(studio, p, run("foundation"))), /useTheme\(\)/);

  // A scene run reads its own style's theme and guide from project_get.
  const sceneRun = run("scene", scenes[1]![0]!.id);
  const seen = (await callTool({ studio, projectId: project.id, run: sceneRun, log: () => {} }, "project_get", {})).output as unknown as {
    theme: { filmStyle: string; palette: { background: string } };
    filmStyle: { name: string };
    mixedStyles: { id: string; chapters: number[] }[];
    chapters: { tag?: string; style?: string }[];
  };
  assert.equal(seen.theme.filmStyle, NEWSREEL);
  assert.equal(seen.theme.palette.background, filmStyle(NEWSREEL).palette.background);
  assert.equal(seen.filmStyle.name, "1920s Newsreel");
  assert.deepEqual(seen.mixedStyles.map((m) => m.id), [BLUEPRINT, NEWSREEL]);
  assert.equal(seen.chapters[1]!.tag, "History");
});

test("the outline suggests a style and a tag per chapter only when asked, at most three styles", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION, targetDurationSec: 240 });
  setFilmStyle(studio, { level: "video", id: project.id }, BLUEPRINT);
  const outline = createRun(studio, { projectId: project.id, kind: "outline", agent: "planner" });
  const ctx = { studio, projectId: project.id, run: outline, log: () => {} };
  const plan = (styles: (string | undefined)[]) => ({
    chapters: styles.map((style, i) => ({ title: `Part ${i + 1}`, goal: "Something understood", targetDurationSec: 60, tag: ["Maths", "History", "Mystery", "Future"][i], ...(style ? { style } : {}) })),
  });

  assert.equal(systemPrompt("outline", runStyle(studio, getProject(studio, project.id), outline)).includes("film_styles_list"), false, "not asked, nothing is said");
  const refused = await callTool(ctx, "chapters_propose", plan([undefined, NEWSREEL, undefined, undefined]));
  assert.equal(refused.ok, false, "a video in one style gets no chapter styles");

  changeSettings(studio, { level: "video", id: project.id }, { set: { "styles.suggestPerChapter": true } });
  assert.match(systemPrompt("outline", runStyle(studio, getProject(studio, project.id), outline)), /film_styles_list[\s\S]*at most 3 styles/);
  const list = (await callTool(ctx, "film_styles_list", {})).output as unknown as { styles: { id: string; ground: string }[] };
  assert.equal(list.styles.find((s) => s.id === BLUEPRINT)?.ground, "dark");
  assert.equal(list.styles.find((s) => s.id === SWISS)?.ground, "light");

  const tooMany = await callTool(ctx, "chapters_propose", plan([undefined, NEWSREEL, DOSSIER, SWISS]));
  assert.equal(tooMany.ok, false);
  assert.match(JSON.stringify(tooMany), /at most 3/);

  const saved = await callTool(ctx, "chapters_propose", plan([BLUEPRINT, NEWSREEL, DOSSIER, undefined]));
  assert.equal(saved.ok, true);
  const chapters = listChapters(studio, project.id);
  assert.deepEqual(chapters.map((c) => c.filmStyle ?? null), [null, NEWSREEL, DOSSIER, null], "the video's own style is stored as following it");
  assert.deepEqual(chapters.map((c) => c.styleTag), ["Maths", "History", "Mystery", "Future"]);
});

test("a Short of a mixed video is made in the style most of its scenes are in", async () => {
  const { studio, project, chapters, scenes } = await quantumVideo();
  setChapterStyle(studio, chapters[1]!.id, NEWSREEL);
  const p = getProject(studio, project.id);
  assert.equal(shortTheme(studio, p, [scenes[1]![0]!.id, scenes[1]![1]!.id, scenes[0]![0]!.id]).filmStyle, NEWSREEL);
  assert.equal(shortTheme(studio, p, [scenes[1]![0]!.id, scenes[0]![0]!.id]).filmStyle, BLUEPRINT, "the video's own wins a tie");
  assert.equal(shortTheme(studio, p).filmStyle, BLUEPRINT);
});

test("the studio sets chapter and scene styles, shows them, and can turn suggestions on for a new video", async () => {
  const { studio, project, chapters, scenes } = await quantumVideo();
  const server = await startServer(studio, { port: 0, orchestrator: new NoRenderOrchestrator(studio) });
  const put = (url: string, body: unknown) => fetch(`${server.url}${url}`, { method: "PUT", headers: { "content-type": "application/json", "x-studio": "1" }, body: JSON.stringify(body) });
  try {
    const set = await put(`/api/chapters/${chapters[1]!.id}/style`, { style: NEWSREEL, tag: "History" });
    assert.equal(set.status, 200);
    assert.deepEqual(await set.json(), { style: NEWSREEL, tag: "History", stale: 2 });
    await put(`/api/chapters/${chapters[2]!.id}/style`, { style: DOSSIER });
    const refused = await put(`/api/scenes/${scenes[0]![0]!.id}/style`, { style: SWISS });
    assert.equal(refused.status, 400);

    const snap = (await (await fetch(`${server.url}/api/projects/${project.slug}`)).json()) as {
      filmStyles: { used: { id: string }[]; max: number; mixable: boolean };
      chapters: { style: string; styleTag: string | null }[];
      scenes: { style: string; ownStyle: string | null }[];
    };
    assert.deepEqual(snap.filmStyles.used.map((u) => u.id), [BLUEPRINT, NEWSREEL, DOSSIER]);
    assert.equal(snap.filmStyles.mixable, true);
    assert.deepEqual(snap.chapters.map((c) => c.style), [BLUEPRINT, NEWSREEL, DOSSIER]);
    assert.equal(snap.chapters[1]!.styleTag, "History");
    assert.equal(snap.scenes[2]!.style, NEWSREEL);

    const made = (await (
      await fetch(`${server.url}/api/projects`, { method: "POST", headers: { "content-type": "application/json", "x-studio": "1" }, body: JSON.stringify({ description: DESCRIPTION, suggestStyles: true, start: false }) })
    ).json()) as { slug: string };
    assert.equal(getProject(studio, made.slug).settings.styles.suggestPerChapter, true);
  } finally {
    await server.close();
  }
});
