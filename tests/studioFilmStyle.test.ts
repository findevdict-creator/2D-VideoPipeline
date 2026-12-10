import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer } from "../packages/server/src/server.js";
import { FILM_STYLES, FILM_STYLE_IDS, STUDIO_DEFAULT, filmStyle, filmStyleBrief, filmStyleCards, filmStyleGroups, isFilmStyle } from "../packages/core/src/studio/model/filmStyle.js";
import { FONTS, PALETTE_KEYS, paletteWarnings } from "../packages/core/src/studio/model/project.js";
import { SCENE_TYPES } from "../packages/core/src/studio/model/scene.js";
import { systemPrompt } from "../packages/core/src/studio/runs/prompts.js";
import { changeSettings, describeSettings, setFilmStyle } from "../packages/core/src/studio/settings.js";
import { addChapter } from "../packages/core/src/studio/store/chapters.js";
import { createRun } from "../packages/core/src/studio/store/runs.js";
import { createGroup } from "../packages/core/src/studio/store/groups.js";
import { createProject, getProject } from "../packages/core/src/studio/store/projects.js";
import { addScene, getScene, setSceneStatus } from "../packages/core/src/studio/store/scenes.js";
import { callTool } from "../packages/core/src/studio/tools/index.js";
import { NoRenderOrchestrator } from "./helpers/orchestrator.js";
import { SAMPLE_SPEC, tempStudio } from "./helpers/studio.js";

const DESCRIPTION = "How noise-cancelling headphones erase sound with more sound.";
const CHALK = "chalkboard";

/** A video with one scene that is already drawn, so a change of look can be seen to make it stale. */
async function videoWithScene(studio: Awaited<ReturnType<typeof tempStudio>>) {
  const project = createProject(studio, { description: DESCRIPTION });
  const chapter = addChapter(studio, project.id, { title: "Only chapter" });
  const scene = addScene(studio, chapter.id, { title: "Scene 1", type: "remotion-2d", narration: SAMPLE_SPEC.narration });
  setSceneStatus(studio, scene.id, "approved");
  return { project, scene };
}

test("every style is complete, its palette is readable, and its look, font and scene types are ones the studio has", () => {
  assert.equal(FILM_STYLES.length, 100, "the studio's own look and the 99 adapted styles");
  assert.equal(new Set(FILM_STYLE_IDS).size, FILM_STYLES.length, "the ids are unique");
  assert.equal(FILM_STYLES[0]!.id, STUDIO_DEFAULT, "the studio's own look is first");
  for (const style of FILM_STYLES) {
    const where = `style ${style.id}`;
    assert.match(style.id, /^[a-z0-9-]+$/, where);
    assert.ok(style.name.length >= 3 && style.logline.length >= 20 && style.logline.length <= 140, `${where}: name and logline`);
    assert.ok(style.suits.length >= 1, `${where}: says what it suits`);
    assert.ok(["clean", "hand-drawn"].includes(style.look), `${where}: look`);
    assert.ok(FONTS.includes(style.fontFamily), `${where}: font ${style.fontFamily} is not one the studio offers`);
    assert.ok(style.sceneTypes.length >= 1, `${where}: scene types`);
    for (const type of style.sceneTypes) assert.ok(SCENE_TYPES.includes(type), `${where}: scene type ${type}`);
    for (const key of PALETTE_KEYS) assert.match(style.palette[key], /^#[0-9A-F]{6}$/, `${where}: colour ${key}`);
    assert.deepEqual(paletteWarnings(style.palette), [], `${where}: its colours are hard to read`);
    // The guide is what a scene builder is told, so every part of it has to say something.
    for (const [field, text] of Object.entries(style.guide)) {
      assert.ok(text && text.length >= 20, `${where}: guide.${field} is too short`);
      assert.ok(!text.includes("\n"), `${where}: guide.${field} is one piece of prose`);
    }
    assert.ok(filmStyleBrief(style).includes(style.guide.motion), `${where}: the brief carries its motion`);
  }
});

test("the styles are grouped for the picker, the studio's own look first, and the cards carry no guide", () => {
  const groups = filmStyleGroups();
  assert.equal(groups[0]!.group, "Studio");
  assert.equal(groups[0]!.styles[0]!.id, STUDIO_DEFAULT);
  assert.equal(
    groups.reduce((n, g) => n + g.styles.length, 0),
    FILM_STYLES.length,
  );
  assert.deepEqual(
    groups.map((g) => g.group).slice(1),
    groups
      .map((g) => g.group)
      .slice(1)
      .sort((a, b) => a.localeCompare(b)),
    "the families are in alphabetical order",
  );
  const card = filmStyleCards()
    .flatMap((g) => g.styles)
    .find((s) => s.id === CHALK)!;
  assert.equal("guide" in card, false, "the picker is not given the guides");
  assert.equal(card.name, "Chalkboard");
  // An unknown id never stops a video: it falls back to the studio's own look.
  assert.equal(filmStyle("no-such-style").id, STUDIO_DEFAULT);
  assert.equal(isFilmStyle(STUDIO_DEFAULT), false);
  assert.equal(isFilmStyle(CHALK), true);
});

test("choosing a style brings its colours, font and line style, and going back to the studio's look lets Claude choose again", async () => {
  const studio = await tempStudio();
  const { project, scene } = await videoWithScene(studio);
  const style = filmStyle(CHALK);
  assert.equal(getProject(studio, project.id).settings.theme.filmStyle, STUDIO_DEFAULT, "a new video is made in the studio's own look");

  const result = setFilmStyle(studio, { level: "video", id: project.id }, CHALK);
  const theme = getProject(studio, project.id).settings.theme;
  assert.equal(theme.filmStyle, CHALK);
  assert.deepEqual(theme.palette, style.palette);
  assert.equal(theme.fontFamily, style.fontFamily);
  assert.equal(theme.look, style.look);
  assert.equal(theme.locked, false, "the style's colours are the style's, not the person's own");
  assert.deepEqual(result.stale, [scene.id], "a scene that was already drawn is out of date");
  assert.equal(getScene(studio, scene.id).status, "stale");

  // Back to the studio's own look: nothing of the style is left set on the video.
  setSceneStatus(studio, scene.id, "approved");
  const back = setFilmStyle(studio, { level: "video", id: project.id }, STUDIO_DEFAULT);
  const after = getProject(studio, project.id).settings.theme;
  assert.equal(after.filmStyle, STUDIO_DEFAULT);
  assert.notDeepEqual(after.palette, style.palette);
  const view = describeSettings(studio, { level: "video", id: project.id });
  assert.equal(view.settings.find((s) => s.key === "theme.fontFamily")!.own, false, "the font follows the studio again");
  assert.deepEqual(back.stale, [scene.id]);

  assert.throws(() => setFilmStyle(studio, { level: "video", id: project.id }, "not-a-style"), /no style called/i);
});

test("colours the person chose themselves outrank a style, and a style set for a project reaches its videos", async () => {
  const studio = await tempStudio();
  const group = createGroup(studio, { name: "Maths channel" });
  const project = createProject(studio, { description: DESCRIPTION, groupId: group.id });

  // The project is made in one style, so every video of it is.
  setFilmStyle(studio, { level: "project", id: group.slug }, CHALK);
  assert.equal(getProject(studio, project.id).settings.theme.filmStyle, CHALK);
  assert.deepEqual(getProject(studio, project.id).settings.theme.palette, filmStyle(CHALK).palette);

  // The person then picks their own background for this video, which locks their colours.
  changeSettings(studio, { level: "video", id: project.id }, { set: { "theme.palette.background": "#101010" } });
  const theirs = getProject(studio, project.id).settings.theme;
  assert.equal(theirs.locked, true);
  assert.equal(theirs.palette.background, "#101010");

  // Another style for this video changes its line style but leaves their colours alone.
  setFilmStyle(studio, { level: "video", id: project.id }, "woodcut");
  const kept = getProject(studio, project.id).settings.theme;
  assert.equal(kept.filmStyle, "woodcut");
  assert.equal(kept.palette.background, "#101010", "their own colour stays");
  assert.equal(kept.look, filmStyle("woodcut").look);
});

test("the makers of a video are told the style, and nothing is said when it is the studio's own look", () => {
  const style = filmStyle(CHALK);
  for (const kind of ["bible", "foundation", "chapter", "scene", "thumbnail", "outline"] as const) {
    const withStyle = systemPrompt(kind, { filmStyle: CHALK });
    assert.ok(withStyle.includes(style.name), `the ${kind} run is told the style's name`);
    assert.equal(systemPrompt(kind, { filmStyle: STUDIO_DEFAULT }).includes(style.name), false, `the ${kind} run is told nothing when no style is chosen`);
    assert.equal(systemPrompt(kind).includes(style.name), false);
  }
  // The stages that draw get the whole guide; the outline only needs to know what it is planning for.
  assert.ok(systemPrompt("scene", { filmStyle: CHALK }).includes(style.guide.surfaceAndLine));
  assert.ok(systemPrompt("bible", { filmStyle: CHALK }).includes(style.guide.colour));
  assert.ok(systemPrompt("chapter", { filmStyle: CHALK }).includes(style.guide.transitions));
  assert.ok(systemPrompt("outline", { filmStyle: CHALK }).includes(style.guide.essence));
  // A story is made in a style too, and a Short keeps its own rules as well as the style's.
  assert.ok(systemPrompt("scene", { filmStyle: CHALK, story: true }).includes(style.name));
  const short = systemPrompt("chapter", { filmStyle: CHALK, short: true });
  assert.ok(short.includes(style.name) && short.includes("YouTube Short"));
  // The narration is never the style's business.
  assert.match(systemPrompt("chapter", { filmStyle: CHALK }), /a style changes pictures, never words/i);
});

test("the bible is given the style and keeps its colours, and project_get hands the guide to every run", async () => {
  const studio = await tempStudio();
  const { project } = await videoWithScene(studio);
  setFilmStyle(studio, { level: "video", id: project.id }, CHALK);
  const style = filmStyle(CHALK);

  const run = createRun(studio, { projectId: project.id, kind: "bible", agent: "art-director" });
  const ctx = { studio, projectId: project.id, run, log: () => {} };
  const seen = (await callTool(ctx, "project_get", {})).output as unknown as { theme: { filmStyle: string }; filmStyle?: { name: string; guide: string } };
  assert.equal(seen.theme.filmStyle, CHALK);
  assert.equal(seen.filmStyle?.name, style.name);
  assert.ok(seen.filmStyle?.guide.includes(style.guide.essence));

  // The bible tries colours of its own: the style's are kept, and it is told why.
  const answer = (
    await callTool(ctx, "theme_set", {
      theme: { visualStyle: "Chalk on a dark slate", iconStyle: "Chalk strokes", fontFamily: "Impact", look: "clean", palette: { background: "#FFFFFF", surface: "#EEEEEE", primary: "#111111", secondary: "#222222", accent: "#333333", text: "#000000" } },
    })
  ).output as unknown as { saved: boolean; note?: string };
  const after = getProject(studio, project.id).settings.theme;
  assert.equal(answer.saved, true);
  assert.match(answer.note ?? "", /film style/i);
  assert.deepEqual(after.palette, style.palette, "the style's colours are kept");
  assert.equal(after.fontFamily, style.fontFamily);
  assert.equal(after.look, style.look);
  assert.equal(after.filmStyle, CHALK);
  assert.equal(after.visualStyle, "Chalk on a dark slate", "what the bible writes about the look is kept");
});

test("a Short is made in the style of the video it comes from", async () => {
  const studio = await tempStudio();
  const project = createProject(studio, { description: DESCRIPTION });
  setFilmStyle(studio, { level: "video", id: project.id }, CHALK);
  const { createShortFromPrompt } = await import("../packages/core/src/studio/shorts.js");
  const short = await createShortFromPrompt(studio, project.id, { prompt: "The one second of silence that gives the trick away.", lengthSec: 30, sharesLook: false });
  const theme = getProject(studio, short.id).settings.theme;
  assert.equal(theme.filmStyle, CHALK, "the Short is made in the long video's style");
  assert.deepEqual(theme.palette, filmStyle(CHALK).palette);
});

test("the studio serves the styles to the picker, and a video can be created in one", async () => {
  const studio = await tempStudio();
  const orchestrator = new NoRenderOrchestrator(studio);
  const server = await startServer(studio, { port: 0, orchestrator });
  try {
    const listed = (await (await fetch(`${server.url}/api/film-styles`)).json()) as { groups: { group: string; styles: { id: string; palette: Record<string, string> }[] }[] };
    assert.equal(
      listed.groups.reduce((n, g) => n + g.styles.length, 0),
      FILM_STYLES.length,
    );
    assert.ok(listed.groups.flatMap((g) => g.styles).some((s) => s.id === CHALK && s.palette.background));

    const made = (await (
      await fetch(`${server.url}/api/projects`, { method: "POST", headers: { "content-type": "application/json", "x-studio": "1" }, body: JSON.stringify({ description: DESCRIPTION, filmStyle: CHALK, start: false }) })
    ).json()) as { slug: string };
    assert.deepEqual(getProject(studio, made.slug).settings.theme.palette, filmStyle(CHALK).palette);
    assert.equal(getProject(studio, made.slug).settings.theme.filmStyle, CHALK);
  } finally {
    await server.close();
  }
});
