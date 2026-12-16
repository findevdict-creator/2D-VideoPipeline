import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { chapterParagraphs, cutOwnScript, FLAG_KINDS, hasOwnScript, ownScript } from "../ownScript.js";
import { listCharacters, notDrawnIn2d, writeCharacters } from "../characters.js";
import { CHARACTER_KINDS, MADE_AS } from "../store/characters.js";
import { LIB_EXAMPLE, LIB_README } from "../../paths.js";
import { checkSceneSource } from "../../render/sceneCheck.js";
import { loadPronunciations } from "../../voice/text.js";
import { clock, referenceKeyframes } from "../assets/keyframes.js";
import { assetPreview } from "../assets/preview.js";
import { ASSET_KINDS } from "../model/asset.js";
import { FILM_STYLE_IDS, FILM_STYLES, filmStyle, filmStyleBrief, isFilmStyle } from "../model/filmStyle.js";
import { contrast, ThemeSchema, type Theme } from "../model/project.js";
import { chapterStyleId, isShortVideo, MAX_STYLES, sceneTheme, styledTheme, usedStyles } from "../store/styles.js";
import { ScenePlanSchema, SceneSpecSchema, SCENE_TYPES, type SceneType } from "../model/scene.js";
import { availableSceneTypes, rendererFor } from "../renderers/registry.js";
import { blenderOnly, sceneTypesFor } from "../settings.js";
import { renderSharedPreview, typecheckScene } from "../renderers/remotion.js";
import { checkScene, renderSceneStills, sceneContext } from "../scenes/render.js";
import { checkNoCredits, checkSpecAssets } from "../scenes/validate.js";
import { SOUND_GUIDE } from "../sound/builtin.js";
import { soundInfo, soundStatus } from "../sound/described.js";
import type { ModelInfo } from "../assets/gltf.js";
import { getAsset, listAssets, listProjectReferences, listSceneReferences, type Asset } from "../store/assets.js";
import { getChapter, listChapters, proposeChapters, setChapterStyleRow } from "../store/chapters.js";
import { latestDocument, listDocuments, readDocument, saveDocument } from "../store/documents.js";
import { getProject, projectPaths, type Project } from "../store/projects.js";
import type { Studio } from "../studio.js";
import { checkImageBrief, checkThumbnail, checkThumbnailText, getThumbnail, saveThumbnail, thumbnailSize } from "../thumbnail.js";
import { packaging } from "../retention.js";
import { countLook, looksTaken, type RunKind } from "../store/runs.js";
import { chapterCast, chapterModels, chapterScript, scriptKept, scriptProblems, scriptSections, spokenSec, SCRIPT_KEPT_MIN } from "../script.js";
import {
  currentVersion,
  getScene,
  listReviews,
  listScenes,
  sayTheSame,
  proposeScenes,
  saveSpec,
  sceneLabel,
  sceneLines,
  sceneNarration,
  setTheme,
  updateVersion,
  versionPaths,
  type Scene,
  CONTINUING_TYPES,
  continuesFrom,
} from "../store/scenes.js";
import { characterInfo, findShared, listShared, sharedVersions, planShared, readShared, requestShared, saveShared, setSharedPreview, SHARED_KINDS, SHARED_NAME, type SharedAsset } from "../store/shared.js";
import { cueFrames, ensureVoice } from "../voice.js";
import { checkCrop, checkSourceRefs, documentInfo, figureFromPage, listSources, pagePicture, readSource, searchSources } from "../documents.js";
import { generatedInfo, generateImage, IMAGE_ASPECTS, imageStatus } from "../images.js";
import { addPhoto, PHOTO_ORIENTATIONS, photoInfo, photoStatus, searchPhotos } from "../photos.js";
import { videoMaterial } from "../material.js";
import { getResearch, lookOnly, ResearchInputSchema, saveResearch } from "../research.js";
import { ASSET_EXAMPLE, ASSETS_README, CARTOON_EXAMPLE, CARTOON_README, CARTOON3D_EXAMPLE, CARTOON3D_README } from "../../paths.js";
import { builtFrom, findModelAsset, modelBuilding, modelOfAsset, modelPlan, saveModel, sceneModels, usableInScenes } from "../models3d.js";
import { modelPictures } from "../renderers/modelPreview.js";
import { castDrawing, drawCastMember, drawnFrom, castOfTarget } from "../castDraw.js";
import { castPlan } from "../scriptCast.js";
import { CastCardSchema, cardOf, castSheetStrips, castSummary, drawingInfo, findCast, lineTimes, listCast, looksOf, mainObject, puppetOf, MOUTH_GUIDE, saveCard, type LineWord } from "../cartoon.js";
import { isNarrator, linesText, NARRATOR } from "../model/scene.js";
import { screenplayLines, screenplaySpoken } from "../script.js";
import { pushSharedDetails } from "../store/groups.js";
import { VOICES } from "../voices.js";
import { defineTool, ToolRefusal, type ToolContext, type ToolDef } from "./types.js";

/** How a scene run puts sound effects in its spec: the studio's own sounds, the project's files, and sounds described in words. */
function soundGuide(studio: Studio, project: Project, asked: { cue: string; at?: string; volume?: number }[] | undefined) {
  if (!project.settings.sfx.enabled) return { howToUse: 'Sound effects are switched off for this video. Leave "sfx" empty.' };
  const status = soundStatus(studio);
  // A sound that was made from words is asked for by those words again, not as a file: that is what finds it in every video.
  const files = listAssets(studio, project.id, "audio_sfx").filter((a) => !soundInfo(a));
  return {
    howToUse:
      'Sound effects go in the spec under "sfx", each on a cue: { "sound": "pop", "at": { "cue": "pin" } }, or { "assetId": "<id>", ... } for one of the project\'s own. Use a few, where something on screen lands, appears or changes. A calm scene needs none.',
    builtIn: SOUND_GUIDE,
    ofTheProject: files.map((a) => ({ assetId: a.id, label: a.label, durationSec: a.durationSec })),
    described: status.ready
      ? {
          available: true,
          howToUse: `For a sound the lists above do not have, and that the thing on screen makes in the world (an engine, rain, a door, footsteps, a crowd), describe it instead: { "describe": "jet airliner passing overhead, distant roar", "durationSec": 6, "at": { "sec": 0 }, "volume": 0.4 }. Say what is heard in plain words, the source first and then how it sounds; no music and no speech. One or two in a scene at most, from 1 to 15 seconds, and quieter than a pop (0.3 to 0.5) when it runs under the narrator. The same words give the same sound in every scene, so repeat them exactly for a sound that comes back.${status.canWatch ? ' With "sync": true the sound is made while watching your finished picture and follows what moves in it; it then runs from the scene\'s start for as long as the scene, up to 12 seconds. Use that for one continuous movement, such as something crossing the screen.' : ""}`,
        }
      : { available: false, note: 'Sounds cannot be made from a description on this machine. Use the built-in sounds and the project\'s files only, and leave "describe" out.' },
    ...(asked?.length
      ? {
          askedFor: asked,
          askedForNote: `The plan asks for these sounds in this scene. Put each in "sfx": as one of the built-in sounds when it plainly is one (a pop, a click, a tick, a ding, a thud, a whoosh), ${status.ready ? 'otherwise as { "describe": "<the cue, in a few plain words of what is heard>" }' : "otherwise leave it out, because sounds cannot be made from a description on this machine"}. "at" there says when: "start" is { "sec": 0 }, a number is seconds, "end" is a few seconds before the scene's end, and words of the narration mean a cue on that phrase, which you add if the scene has none there. Keep the volume it gives.`,
        }
      : {}),
  };
}

export { ToolRefusal, type ToolContext, type ToolDef, type ToolOutput } from "./types.js";

/** What each scene type is good for. Shown to the agents that choose types. */
export const SCENE_TYPE_GUIDE: Record<SceneType, string> = {
  "remotion-2d": "Animated 2D diagram written as code: shapes, icons, labels, charts and motion timed to the narration. The default choice.",
  r3f: "3D scene written as code with react-three-fiber. For depth, rotation and real objects seen from a moving camera.",
  blender: "3D scene written in Python and rendered with Blender. For depth, rotation and real objects seen from a moving camera, with real light, shadow and materials.",
  manim: "Mathematical animation written in Python with Manim: equations, graphs, number lines and geometry that are drawn and transform step by step. For maths; anything else is easier as remotion-2d.",
  illustration: "One or more of the project's images with a slow camera move, labels and arrows on top. Needs an image asset.",
  footage: "A video clip from the project's assets, fitted to the narration, with labels on top. Needs a video asset.",
  cartoon: "A cartoon shot acted by the video's cast (cast_list): drawn in Grease Pencil on a flat stage with a 2D camera, or built in 3D in the cartoon look on a 3D set with a camera that goes round them. Characters are placed, posed and moved, and their mouths follow the spoken lines.",
};

/** What a Blender scene is for in a video made only in Blender: everything. */
const BLENDER_ONLY_TYPE =
  "A scene made in Blender, as every scene of this video is: a 3D set with real light, shadow and materials, or a flat scene (s.flat()) for titles, words, diagrams, arrows, bar, line and pie charts, graphs of functions and LaTeX equations, all drawn and animated in Blender with the flat kit in the Blender guide.";

/** What every run of a video made only in Blender is told. */
const BLENDER_ONLY_NOTE =
  'The person chose to make every scene of this video in Blender. Every scene is a "blender" scene (or a "cartoon" shot, where sceneTypes offers it, for drawn characters). Words, numbers, labels, diagrams, charts, graphs and equations are drawn in Blender itself with the flat kit, not as the spec\'s overlays, so the whole picture has one look; the studio adds only the captions. Nothing is a 2D shared part drawn in code: a thing that recurs is a 3D model built in Blender, or a Grease Pencil cast member, or is described once in the bible and drawn the same way in each scene. Keep one light, one camera style and one set of materials across the scenes. Plan pictures Blender draws well, and keep each scene light, since every frame is rendered.';

/** How a scene list carries the 3D models a script names. */
const CHARACTERS_NOTE =
  'The video\'s Characters list, which the person approved with the script: every character, object and set that comes back, and how each is made. A "2d" one is a shared part (use it from @shared/<name> once it is built); a "3d" one is a 3D model scenes load; a "cast" one is a Grease Pencil cast member cartoon scenes stage. Call each by this name, draw it as described, and never make a second version of it another way.';
const MODELS_IN_PLAN = 'give each scene that says those words the same names in its "models", and make it an r3f or blender scene (whichever this project has). A paragraph cut into several scenes passes its models to the scenes where the model is seen.';

/** What a scene builder needs to know to use a 3D model: its parts by name, its animations, and its size. */
function modelSummary(model: ModelInfo) {
  return {
    howToUse: 'In an r3f scene: list the asset id under "assets" in the spec, then <Model asset="<id>" fit={4} />. Move, hide or recolour parts by name with its "parts" prop; show an animation at a time in seconds with its "animations" prop. In a blender scene: list the asset id under "assets", then root = s.model("<id>") and s.fit(root, height=2); s.part(root, "<name>") gives a part to move, and s.play(root, "<animation>", "<cue id>") plays one of its animations from a cue.',
    sizeInItsOwnUnits: model.size,
    parts: model.parts.map((p) => ({ name: p.name, inside: p.parent, position: p.position })),
    animations: model.animations.map((a) => ({ name: a.name, durationSec: a.durationSec, moves: a.parts })),
    triangles: model.triangles,
    warnings: model.warnings,
  };
}

/** A shared asset as agents see it in a list: what it is and how a scene uses it. */
/** The picture of a shared part's newest version, as its card shows it, when there is one. */
function sharedPreviewFile(ctx: ToolContext, s: SharedAsset): string | undefined {
  const version = sharedVersions(ctx.studio, s.id).at(-1);
  if (!version?.previewPath) return undefined;
  const file = projectPaths(ctx.studio, getProject(ctx.studio, ctx.projectId)).abs(version.previewPath);
  return fs.existsSync(file) ? file : undefined;
}

function sharedSummary(ctx: ToolContext, s: SharedAsset) {
  if (s.kind === "model") {
    const usable = s.approvedVersion !== null && s.assetId !== null;
    return {
      name: s.name,
      kind: s.kind,
      brief: s.brief,
      status: s.status,
      version: s.currentVersion,
      built: s.currentVersion > 0,
      assetId: s.assetId,
      howToUse: usable
        ? `A 3D model built in Blender for this video: the project asset ${s.assetId}. Only a 3D scene (r3f or blender) can show it. Use it like any model: asset_list gives its parts and animations, asset_view shows it, and its id goes under "assets" in the spec.`
        : "A 3D model on the build list. Scenes cannot use it until it is built and the person has approved it.",
    };
  }
  const base = { name: s.name, kind: s.kind, brief: s.brief, status: s.status, version: s.currentVersion, built: s.currentVersion > 0, importFrom: `@shared/${s.name}` };
  if (s.kind !== "character") return base;
  const info = characterInfo(readShared(ctx.studio, ctx.projectId, s.name));
  return {
    ...base,
    ...(info ? { poses: info.poses, expressions: info.expressions } : {}),
    howToUse: `A character. Place it with <${s.name} x={...} y={...} height={...} pose="..." expression="..." facing="left" | "right" progress={...} talking={...} />: x and y are where its feet stand. Its proportions and colours are fixed, so never redraw it, recolour it or stretch it.`,
  };
}

const TAKE = {
  style: "its colours, line quality and overall look",
  layout: "its composition: what is on screen, where each thing sits and how large it is",
  motion: "how things move and in what order",
} as const;

/** What an agent should do with a reference, said for the kind of file it is. */
function referenceGuide(asset: Asset | undefined, role: keyof typeof TAKE, atSec: number | null | undefined, forScene: boolean): string {
  const scope = forScene ? "The person attached this to your scene" : "A reference for the whole video";
  if (asset?.kind !== "video") return `${scope}. Look at it with asset_view and take ${TAKE[role]}. It shows a direction, not a picture to copy.`;
  const moment = atSec != null ? ` The person picked the moment at ${clock(atSec)}; that frame is marked with a star.` : "";
  return `${scope}. Call reference_keyframes to see one frame for each of its shots.${moment} Take ${TAKE[role]}${role === "layout" ? ", and rebuild that arrangement with this video's own theme and content" : ""}. It shows a direction, not a picture to copy.`;
}

/**
 * The theme the caller draws with: for a scene run, its scene's; for a chapter run, its
 * chapter's; for every other run, the video's. They differ only in a video that mixes styles.
 */
function runTheme(ctx: ToolContext, project: Project): Theme {
  if (ctx.run?.targetKind === "scene" && ctx.run.targetId) return sceneTheme(ctx.studio, getScene(ctx.studio, ctx.run.targetId));
  if (ctx.run?.targetKind === "chapter" && ctx.run.targetId) {
    const id = chapterStyleId(ctx.studio, getChapter(ctx.studio, ctx.run.targetId), project);
    return styledTheme(project.settings.theme, id, project.settings.styles.shareAccentAndFont);
  }
  return project.settings.theme;
}

function scopeOf(ctx: ToolContext, writers: RunKind[]) {
  if (!ctx.run) throw new ToolRefusal("This tool changes the project, and this session is not part of a run. Only reading is allowed here.");
  if (!writers.includes(ctx.run.targetKind)) {
    throw new ToolRefusal(`This tool belongs to ${writers.join(" and ")} runs. You are in a ${ctx.run.targetKind} run, so it is not yours to call.`);
  }
  return ctx.run;
}

/** The scene a call is about. Scene runs may only touch their own scene. */
function sceneOf(ctx: ToolContext, sceneId: string | undefined, write: boolean): Scene {
  const own = ctx.run?.targetKind === "scene" ? ctx.run.targetId : undefined;
  const id = sceneId ?? own;
  if (!id) throw new ToolRefusal("Say which scene: pass sceneId.");
  if (write && id !== own) {
    throw new ToolRefusal(`You are working on scene ${own ?? "(none)"} and may not change scene ${id}. Another run owns that scene.`);
  }
  const scene = getScene(ctx.studio, id);
  if (scene.projectId !== ctx.projectId) throw new ToolRefusal(`Scene ${id} is not part of this project.`);
  return scene;
}

/** Whether a run may make images for this video, and how, as project_get tells it. */
function imageGuide(studio: ToolContext["studio"], projectId: string) {
  const s = imageStatus(studio, projectId);
  if (!s.enabled) return { allowed: false, note: "The person has not allowed AI-generated images for this video. Do not plan scenes that need a picture nobody has; use the project's own images, or draw in code." };
  if (!s.ready) return { allowed: false, note: "Generated images are allowed for this video, but no key is set up yet, so none can be made." };
  const left = Math.max(0, s.limit - s.madeByClaude);
  return {
    allowed: left > 0,
    left,
    note:
      left > 0
        ? `The person allowed AI-generated images for this video. image_generate makes one and puts it under the assets; ${left} more can be made. Each costs the person money, so make one only where a picture does what drawing in code cannot: a photograph, a painting, a place, a texture.`
        : "The limit on generated images for this video is reached. Use the images there are.",
  };
}

/** Whether the script can name 3D models for Claude to build in Blender, as project_get tells it. */
function modelGuide(studio: ToolContext["studio"]) {
  const can = modelBuilding(studio);
  return can.ready
    ? {
        canBuild: true,
        note: 'Blender is set up, so a real object the 3D scenes show can be built as a 3D model. The script names it under the paragraph that shows it, with a line such as [3D: HardDisk | what it is and looks like | parts: Case, Platter | animations: Spin]. After the script is approved, the person approves the list, each model is built in Blender, and r3f and blender scenes load it like any model. A model asset_list already has is used as it is.',
      }
    : { canBuild: false, note: `No 3D model can be built: ${can.why} 3D scenes use the models in asset_list, or build objects inside the scene.` };
}

/** Whether the script can name Grease Pencil cast members for Claude to draw, as project_get tells it, with those it names so far. */
function castGuide(studio: ToolContext["studio"], projectId: string) {
  const can = castDrawing(studio);
  const plan = castPlan(studio, projectId);
  const form = getProject(studio, projectId).settings.cartoon.cast;
  return {
    canDraw: can.ready,
    form,
    formNote: form === "3d" ? "New cast members are built in 3D: figures of simple shapes with a skeleton, in the cartoon look, acted on a 3D set. Describe a character's build, colours and clothes in shapes that read in 3D." : "New cast members are drawn flat in Grease Pencil and acted on a flat stage.",
    note: can.ready
      ? 'Cartoon scenes stage the video\'s Grease Pencil cast, which Claude can draw. The script names each character, set or prop a cartoon scene shows on its own line under the paragraph, such as [Cast: Pip | character | how it looks and what it is like], or [Cast: BoneNeedle | character | after: BoneNeedle] to draw it after a shared 2D part. After the script is approved, each one the video does not have is drawn and waits for the person\'s approval before the cartoon scenes are built. cast_list has those it already has.'
      : `No cast member can be drawn: ${can.why} Cartoon scenes can only use the cast cast_list gives.`,
    ...(plan.members.length ? { namedByTheScript: plan.members.map((m) => ({ name: m.name, role: m.role, state: m.state })) } : {}),
  };
}

/** Whether a run can look for photographs on Unsplash, as project_get tells it. */
function photoGuide(studio: ToolContext["studio"]) {
  return photoStatus(studio).ready
    ? {
        available: true,
        note: "Real photographs can be found on Unsplash, free of charge. photo_search looks for them and photo_add puts one under the assets as an image, for an illustration scene. Prefer a photograph where the viewer should see the real thing: a place, an animal, an object, a material, weather. Each search and each photo added counts against a limit of about 50 an hour, so search with care and add only what a scene will show.",
      }
    : { available: false, note: "No Unsplash access key is set up, so photographs cannot be searched for. Use the project's own images, or draw in code." };
}

const sceneId = z.string().optional().describe("Leave out in a scene run: it means your own scene");

/** A scene list cut from the person's own script says its words: nothing but a split sentence's joining word may differ. */
const OWN_SCRIPT_KEPT_MIN = 0.97;

/** A scene's picture as planned, or as built once it is: what the viewer sees, what its last frame shows, and how it picks up from the scene before. */
function picturePlan(studio: ToolContext["studio"], s: Scene) {
  const seen = currentVersion(studio, s)?.spec.visual.description ?? s.plan.visualIdea;
  return { ...(seen ? { whatTheViewerSees: seen } : {}), ...(s.plan.endsOn ? { endsOn: s.plan.endsOn } : {}), transition: s.plan.transition ?? "cut" };
}

const TRANSITION_GUIDE: Record<string, string> = {
  continue:
    "Your scene carries on in the picture the scene before ended on. Your first frame is its last frame: the same things in the same places, at the same sizes and in the same colours, already there at frame 0 with no entrance. Then go on from there: add, move, highlight or change what your narration talks about, and leave the rest where it is.",
  match:
    "Your scene starts on the last frame of the scene before and reshapes it into your own picture. Your first frame is its last frame, already there at frame 0 with no entrance. On your first cue, move, grow, shrink or fade those same things into your picture in one smooth step, so the viewer sees one picture become the other and never an empty frame.",
};

/** What a scene that continues or matches is told about the scene it starts from. */
function startsFrom(ctx: ToolContext, scene: Scene) {
  const { studio } = ctx;
  const before = continuesFrom(studio, scene);
  if (!before) return null;
  const project = getProject(studio, scene.projectId);
  const version = currentVersion(studio, before);
  const source = version ? versionPaths(studio, project, version).source : null;
  const built = Boolean(version && source && fs.existsSync(source));
  return {
    transition: scene.plan.transition,
    scene: `${sceneLabel(studio, before)} ${before.title}`,
    endsOn: before.plan.endsOn || null,
    built,
    ...(built ? { codeFile: source, whatItShows: version!.spec.visual.description, layout: version!.spec.visual.layout, elements: version!.spec.visual.elements } : {}),
    howToUse: `${TRANSITION_GUIDE[scene.plan.transition] ?? ""} ${
      built
        ? "Call scene_previous_frame to see that last frame, and read the code file named here to see how each thing in it is drawn and where: draw the same things the same way, with the positions, sizes and colours its code ends on. Put visual.transitionIn \"cut\" in your spec."
        : "The scene before is not built, so there is no frame to look at: start from what \"endsOn\" says, and put visual.transitionIn \"cut\" in your spec."
    }`,
  };
}

const tools: ToolDef<any>[] = [
  // ---------- Reading ----------
  defineTool({
    name: "project_get",
    description: "The video being made: its description, length, look, chapters, documents and the references the person gave. Start here.",
    input: z.object({}),
    handler: (ctx) => {
      const { studio } = ctx;
      const project = getProject(studio, ctx.projectId);
      const assets = new Map(listAssets(studio, project.id).map((a) => [a.id, a]));
      const types = sceneTypesFor(studio, project);
      const material = videoMaterial(studio, project.id);
      return {
        title: project.title,
        description: project.description,
        /** The person's own notes on the video from the backlog: its angle, its hook, who it is for. */
        ...(project.notes ? { notes: project.notes } : {}),
        targetDurationSec: project.targetDurationSec,
        frame: { aspect: project.aspect, width: project.width, height: project.height, fps: project.fps },
        /** "story": a cartoon acted by the person's Grease Pencil cast. "explainer": every other video. */
        mode: project.mode,
        ...(listCast(studio, project.id).length
          ? { cast: { members: listCast(studio, project.id).map((m) => ({ name: m.card.name, role: m.card.role, approved: m.card.approved })), howToUse: "The person's own Grease Pencil drawings: characters, sets and props. cast_list says what each can do; asset_view shows it. A cartoon shot puts them on a stage." } }
          : {}),
        stage: project.stage,
        tone: project.settings.tone,
        audience: project.settings.audience,
        // A chapter or scene run of a video that mixes styles is given its own part's theme and style.
        theme: runTheme(ctx, project),
        ...(isFilmStyle(runTheme(ctx, project).filmStyle)
          ? {
              filmStyle: {
                name: filmStyle(runTheme(ctx, project).filmStyle).name,
                suits: filmStyle(runTheme(ctx, project).filmStyle).sceneTypes,
                guide: filmStyleBrief(filmStyle(runTheme(ctx, project).filmStyle)),
                howToUse:
                  runTheme(ctx, project).filmStyle === project.settings.theme.filmStyle
                    ? "The look this video is made in. The theme's colours, font and line style are this style's own and are kept: build every picture in it, and follow the bible where it says what the style means for this video's subject. It never changes the narration."
                    : `The look this ${ctx.run?.targetKind === "scene" ? "scene" : "chapter"} is made in, which is not the video's own (${filmStyle(project.settings.theme.filmStyle).name}). The theme above is already this style's: build every picture in it, and follow the bible's section on this style. It never changes the narration.`,
              },
            }
          : {}),
        ...(usedStyles(studio, project.id).length > 1
          ? { mixedStyles: usedStyles(studio, project.id).map((u, i) => ({ style: filmStyle(u.id).name, id: u.id, videosOwn: i === 0, chapters: u.chapters, ...(u.scenes.length ? { scenes: u.scenes } : {}) })) }
          : {}),
        sceneTypes: Object.fromEntries(types.map((t) => [t, blenderOnly(studio, project.settings) && t === "blender" ? BLENDER_ONLY_TYPE : SCENE_TYPE_GUIDE[t]])),
        ...(blenderOnly(studio, project.settings) ? { blenderOnly: { on: true, howToUse: BLENDER_ONLY_NOTE } } : {}),
        ...(types.includes("r3f") || types.includes("blender") ? { buildingModels: modelGuide(studio) } : {}),
        ...(types.includes("cartoon") && project.mode !== "story" ? { drawingCast: castGuide(studio, project.id) } : {}),
        ...(listCharacters(studio, project.id).length
          ? {
              characters: listCharacters(studio, project.id).map((c) => ({ name: c.name, kind: c.kind, madeAs: c.madeAs, describe: c.describe, ...(c.look ? { look: c.look } : {}), ...(c.personality ? { personality: c.personality } : {}), ...(c.parts.length ? { parts: c.parts } : {}), ...(c.animations.length ? { animations: c.animations } : {}), ...(c.after ? { after: c.after } : {}) })),
              charactersNote: CHARACTERS_NOTE,
            }
          : {}),
        generatedImages: imageGuide(studio, project.id),
        /** Whether the thumbnail is also drawn in code. Its image prompt is written either way. */
        thumbnail: { draw: project.settings.thumbnail.draw },
        photos: photoGuide(studio),
        ...(getResearch(studio, project.id)
          ? { research: { proposed: getResearch(studio, project.id)!.items.map((i) => ({ kind: i.kind, title: i.title, url: i.url, status: i.status })), note: "What research proposed to the person so far. Only what they imported is in the video, under its assets and sources." } }
          : {}),
        packaging: packaging(studio, project.id),
        ...(hasOwnScript(studio, project.id)
          ? { ownScript: { note: "The person wrote this video's script themselves. Its narration is kept word for word at every step: nobody rewrites, shortens or adds to it. own_script_read gives it paragraph by paragraph, with the person's notes on what the viewer should see." } }
          : {}),
        ...(material.images + material.clips + material.sounds + material.models3d
          ? {
              assets: {
                images: material.images,
                ...(material.lookOnly ? { imagesForLookingAtOnly: material.lookOnly } : {}),
                videoClips: material.clips,
                sounds: material.sounds,
                models3d: material.models3d,
                howToUse: "Files the person added to this video, some of them picked from research. asset_list gives each with its id and the person's note; look at an image with asset_view and at a clip with reference_keyframes. They are there to be used: plan and build around the ones that fit.",
              },
            }
          : {}),
        ...(listSources(studio, project.id).length
          ? {
              sources: {
                documents: listSources(studio, project.id),
                howToUse:
                  "These are documents the person gave for this video: reports, articles they linked, transcripts of videos. Each says how it is to be used. One with use \"source\" is what the video is about; one with use \"model\" is a piece the person wants this video to be like, whose structure, pacing and tone you follow without taking facts or sentences from it. Read them before you write anything: source_read gives the text page by page, source_search finds a figure or a name, and source_page_view shows a page of a PDF, which is how a chart, a table or a scanned page is read. Build the video's case from the sources. Every number, name, date and quotation the narration states must be in a source document as you state it; do not round a figure into a different claim, and do not add facts from memory as if the document said them.",
              },
            }
          : {}),
        references: listProjectReferences(studio, project.id).map((r) => ({
          ...r,
          label: assets.get(r.assetId)?.label,
          kind: assets.get(r.assetId)?.kind,
          howToUse: referenceGuide(assets.get(r.assetId), r.role, null, false),
        })),
        chapters: listChapters(studio, project.id).map((c) => ({
          id: c.id,
          position: c.position,
          title: c.title,
          goal: c.goal,
          targetDurationSec: c.targetDurationSec,
          scenes: listScenes(studio, project.id, c.id).length,
          ...(c.filmStyle ? { style: c.filmStyle } : {}),
          ...(c.styleTag ? { tag: c.styleTag } : {}),
        })),
        documents: listDocuments(studio, project.id)
          .filter((d) => d.status !== "superseded")
          .map((d) => ({ kind: d.kind, version: d.version, status: d.status, chapterId: d.chapterId })),
        sharedAssets: listShared(studio, project.id).map((s) => ({ name: s.name, kind: s.kind, brief: s.brief, status: s.status, version: s.currentVersion })),
      };
    },
  }),
  defineTool({
    name: "document_read",
    description: 'Read the newest version of the outline, the bible, the research notes or the script. The script is the whole narration, a section per chapter; a chapter run also gets its own chapter\'s text under "yourChapter".',
    input: z.object({ kind: z.enum(["outline", "bible", "research", "script"]) }),
    handler: (ctx, { kind }) => {
      // A scene list is cut from the script the person approved, not from a newer one still waiting for them.
      const cutting = kind === "script" && ctx.run?.targetKind === "chapter";
      const doc = latestDocument(ctx.studio, ctx.projectId, kind, { approvedOnly: cutting });
      if (!doc) return { exists: false, note: kind === "script" ? "This video has no script: the narration is written with each chapter's scene list." : `There is no ${kind} yet.` };
      const notes = listReviews(ctx.studio, "document", doc.id).filter((r) => r.decision === "revise").map((r) => r.notes);
      const own = cutting ? chapterScript(ctx.studio, getChapter(ctx.studio, ctx.run!.targetId!)) : undefined;
      // The person's own script: the chapter's paragraphs come with the person's notes on what to show.
      const paragraphs = own ? chapterParagraphs(ctx.studio, getChapter(ctx.studio, ctx.run!.targetId!), own) : [];
      // Claude's own script names the 3D models of a paragraph in "[3D: ...]" lines; the scenes of those words load them.
      const models = cutting && !paragraphs.length ? chapterModels(ctx.studio, getChapter(ctx.studio, ctx.run!.targetId!)) : [];
      // Either script names the Grease Pencil cast of a paragraph in "[Cast: ...]" lines; those paragraphs are cartoon scenes.
      const cast = cutting ? (paragraphs.length ? paragraphs.filter((p) => p.cast?.length).map((p) => ({ narration: p.narration, cast: p.cast! })) : chapterCast(ctx.studio, getChapter(ctx.studio, ctx.run!.targetId!))) : [];
      return {
        exists: true,
        version: doc.version,
        status: doc.status,
        markdown: readDocument(ctx.studio, doc),
        reviewNotes: notes,
        ...(own ? { yourChapter: own } : {}),
        ...(paragraphs.length ? { yourParagraphs: paragraphs, paragraphsNote: `The person wrote this script. "yourParagraphs" is your chapter as they wrote it; a "visualNote" is what they want the viewer to see while that paragraph is said, an "endsOn" is the last frame they want for it, a "transition" is how they want its picture to pick up from the paragraph before, and "sounds" are sound effects they want heard in it.${paragraphs.some((p) => p.models?.length) ? ` "models" are the 3D models the paragraph shows: ${MODELS_IN_PLAN}` : ""}` } : {}),
        ...(cast.length ? { castByParagraph: cast, castNote: 'The script names the Grease Pencil cast these paragraphs show: plan each of them as a "cartoon" scene that stages them, by those names. Claude draws the ones the video does not have yet, and the person approves them before the cartoon scenes are built.' } : {}),
        ...(models.length ? { modelsByParagraph: models, modelsNote: `The script names 3D models for these paragraphs. ${MODELS_IN_PLAN}` } : {}),
      };
    },
  }),
  defineTool({
    name: "scene_list",
    description:
      "Every scene in order, with its narration, its picture and its status: what the viewer sees in it, what its last frame shows (endsOn) and how its picture picks up from the scene before (transition). Use it to see what comes before and after a scene, in words and in pictures.",
    input: z.object({ chapterId: z.string().optional() }),
    handler: (ctx, { chapterId }) => ({
      scenes: listScenes(ctx.studio, ctx.projectId, chapterId).map((s) => ({
        id: s.id,
        label: sceneLabel(ctx.studio, s),
        title: s.title,
        type: s.type,
        status: s.status,
        narration: sceneNarration(ctx.studio, s),
        ...(sceneLines(ctx.studio, s).some((l) => !isNarrator(l.speaker)) ? { lines: sceneLines(ctx.studio, s) } : {}),
        ...picturePlan(ctx.studio, s),
      })),
    }),
  }),
  defineTool({
    name: "scene_get",
    description:
      "Everything about one scene: its plan, its spec, the person's review notes, where its code file is, the exact timing of the recorded narration (each word, and each cue once the spec has cues), the scenes before and after it with their pictures, and under \"startsFrom\" the scene whose last frame yours begins on, when your plan's transition is continue or match.",
    input: z.object({ sceneId }),
    handler: async (ctx, input) => {
      const { studio } = ctx;
      const scene = sceneOf(ctx, input.sceneId, false);
      const project = getProject(studio, scene.projectId);
      const version = currentVersion(studio, scene);
      const track = (await ensureVoice(studio, [scene.id], ctx.log)).get(scene.id)!;
      const fps = project.fps;
      const all = listScenes(studio, project.id);
      const at = all.findIndex((s) => s.id === scene.id);
      const neighbour = (s?: Scene) => (s ? { label: sceneLabel(studio, s), title: s.title, type: s.type, narration: sceneNarration(studio, s), ...(s.type === "cartoon" ? { lines: sceneLines(studio, s) } : {}), ...picturePlan(studio, s) } : null);
      const after = all[at + 1];
      const handsOver = after && continuesFrom(studio, after)?.id === scene.id;
      const paths = version ? versionPaths(studio, project, version) : undefined;
      const cues = version ? cueFrames(version.spec.cues, track, fps, await loadPronunciations(studio.config)) : [];
      return {
        id: scene.id,
        label: sceneLabel(studio, scene),
        status: scene.status,
        type: scene.type,
        plan: scene.plan,
        ...(scene.plan.sources?.length
          ? { sourcesNote: "plan.sources names the pages of the project's documents this scene's facts come from. Read those pages with source_read (or source_page_view for a chart) before you build, and show figures exactly as the document gives them." }
          : {}),
        spec: version?.spec ?? null,
        version: version?.version ?? null,
        reviewNotes: listReviews(studio, "scene", scene.id).filter((r) => r.decision === "revise").map((r) => ({ onVersion: r.targetVersion, notes: r.notes })),
        checkProblems: version?.checkProblems ?? [],
        codeFile: paths?.source ?? null,
        codeExists: Boolean(paths?.source && fs.existsSync(paths.source)),
        libraryGuide: LIB_README,
        exampleScene: LIB_EXAMPLE,
        timing: {
          fps,
          durationSec: track.durationSec,
          durationFrames: Math.max(1, Math.round(track.durationSec * fps)),
          words: track.words.map((w) => ({ text: w.text, startSec: w.startSec })),
          ...(scene.type === "cartoon" || sceneLines(studio, scene).length > 1
            ? { lines: lineTimes(sceneLines(studio, scene), track.words as LineWord[], track).map((l, i) => ({ line: i, speaker: l.speaker, text: l.text, ...(l.mood ? { mood: l.mood } : {}), startFrame: Math.round(l.startSec * fps), endFrame: Math.round(l.endSec * fps) })) }
            : {}),
          cues: cues.map((c) => ({ id: c.id, phrase: c.phrase, startSec: Math.round(c.startSec * 100) / 100, startFrame: c.startFrame, match: c.match })),
        },
        references: listSceneReferences(studio, scene.id).map((r) => {
          const asset = listAssets(studio, project.id).find((a) => a.id === r.assetId);
          return { assetId: r.assetId, label: asset?.label, kind: asset?.kind, role: r.role, note: r.note, ...(r.atSec != null ? { atSec: r.atSec } : {}), howToUse: referenceGuide(asset, r.role, r.atSec, true) };
        }),
        sounds: soundGuide(studio, project, scene.plan.sounds),
        ...(scene.plan.models?.length
          ? {
              scriptModels: sceneModels(studio, project.id, scene.plan.models).map((m) => {
                const info = m.assetId ? listAssets(studio, project.id, "model").find((a) => a.id === m.assetId)?.meta.model : undefined;
                return { name: m.name, assetId: m.assetId, ready: m.ready, ...(info ? modelSummary(info as ModelInfo) : {}) };
              }),
              scriptModelsNote: 'The script names these 3D models for this scene. Load each one: put its assetId under "assets" in the spec and show it. Leaving one out is flagged when the scene is checked.',
            }
          : {}),
        ...(scene.type === "cartoon"
          ? {
              ...(listCast(studio, project.id).some((m) => m.card.approved && m.card.form === "3d")
                ? { stageGuide: CARTOON3D_README, exampleShot: CARTOON3D_EXAMPLE, stage: "3d" }
                : { stageGuide: CARTOON_README, exampleShot: CARTOON_EXAMPLE }),
              cast: listCast(studio, project.id).filter((m) => m.card.approved).map(castSummary),
              castNote: `Everyone and everything this shot may show. Name the ones you use under "cast" in the spec. A line's speaker is a character by name, or "${NARRATOR}".`,
            }
          : {}),
        previous: neighbour(all[at - 1]),
        next: neighbour(after),
        startsFrom: startsFrom(ctx, scene),
        ...(handsOver
          ? {
              handsOver: `The next scene, "${after!.title}", starts from your last frame (transition "${after!.plan.transition}"). End on exactly what your plan's "endsOn" says${scene.plan.endsOn ? "" : ", or where it says nothing, on a finished, settled picture"}: everything in place and still for the last second, nothing fading out or leaving, and the screen not cleared.`,
            }
          : {}),
        sharedAssets: listShared(studio, project.id)
          .filter((s) => s.currentVersion > 0)
          .map((s) => sharedSummary(ctx, s)),
      };
    },
  }),
  defineTool({
    name: "asset_list",
    description: "The project's files: images, video clips, sounds and models, with their ids.",
    input: z.object({ kind: z.enum(ASSET_KINDS).optional() }),
    handler: (ctx, { kind }) => {
      const refs = new Map(listProjectReferences(ctx.studio, ctx.projectId).map((r) => [r.assetId, r]));
      // A 3D model still being built for this video is not for scenes until the person approves it.
      const forScenes = ctx.run?.targetKind === "scene" || ctx.run?.targetKind === "chapter";
      const shown = listAssets(ctx.studio, ctx.projectId, kind).filter((a) => !forScenes || usableInScenes(ctx.studio, ctx.projectId, a));
      return {
        assets: shown.map((a) => ({
          id: a.id,
          kind: a.kind,
          label: a.label,
          width: a.width,
          height: a.height,
          durationSec: a.durationSec,
          note: a.sourceNote,
          ...(documentInfo(a) ? { document: documentInfo(a) } : {}),
          // What a generated picture was asked to show helps to choose it. It is never something to put on screen.
          ...(generatedInfo(a) ? { generated: { prompt: generatedInfo(a)!.prompt, by: generatedInfo(a)!.by } } : {}),
          ...(photoInfo(a) ? { photograph: true } : {}),
          ...(lookOnly(a) ? { lookOnly: "Found on the web without a licence that clearly allows showing it. Look at it to learn what the thing looks like; never put it in a scene." } : {}),
          ...((a.kind === "image" || a.kind === "video") && !lookOnly(a) ? { showAsItIs: "Show this file as it is: no credit, source line, watermark or \"AI-generated\" tag on it, and no filter or recolouring." } : {}),
          reference: refs.get(a.id) ? { role: refs.get(a.id)!.role, note: refs.get(a.id)!.note } : null,
          ...(a.meta.model ? { model: modelSummary(a.meta.model as ModelInfo) } : {}),
          ...(builtFrom(a) ? { builtInBlender: { name: builtFrom(a)!.name, version: builtFrom(a)!.version, ...(modelOfAsset(ctx.studio, ctx.projectId, a.id) ? { approved: usableInScenes(ctx.studio, ctx.projectId, a) } : { from: "another video, project or channel" }) } } : {}),
          ...(a.kind === "drawing" ? { greasePencil: cardOf(a) ? { castName: cardOf(a)!.name, role: cardOf(a)!.role, approved: cardOf(a)!.approved } : true, note: "One of the person's Grease Pencil drawings, for cartoon shots. cast_list says what it can do." } : {}),
        })),
      };
    },
  }),
  defineTool({
    name: "cast_list",
    description:
      "The video's cast: Grease Pencil drawings and 3D cast members, as characters, sets and props, each with the name shots use and what it can do. In a foundation run it also gives each file's layers, the drawings on each layer by frame number and its saved animations, which is what a card is written from.",
    input: z.object({}),
    handler: (ctx) => {
      const building = ctx.run?.targetKind === "foundation";
      const cast = listCast(ctx.studio, ctx.projectId);
      return {
        cast: cast.map((m) => {
          const obj = mainObject(m.info, m.card.object);
          const drawn = drawnFrom(getAsset(ctx.studio, m.assetId));
          return {
            ...castSummary(m),
            file: m.label,
            ...(drawn ? { drawnByClaude: { version: drawn.version, brief: drawn.brief, ...(drawn.from ? { drawnAfter: drawn.from } : {}), ...(building ? { code: drawn.code } : {}) } } : {}),
            ...(building && m.card.form === "3d"
              ? { card: m.card, inTheFile: { figure: puppetOf(m.info, m.card), moves: m.info.actions.map((a) => a.name) } }
              : building
              ? {
                  card: m.card,
                  inTheFile: {
                    object: obj?.name,
                    otherObjects: m.info.objects.filter((o) => o.name !== obj?.name).map((o) => o.name),
                    layers: obj?.layers.map((l) => ({ name: l.name, drawingsOnFrames: l.frames, ...(l.group ? { group: l.group } : {}), ...(l.hidden ? { hidden: true } : {}) })),
                    savedAnimations: m.info.actions.map((a) => ({ name: a.name, frames: a.frames, moves: a.moves })),
                    bones: m.info.armatures.flatMap((a) => a.bones).slice(0, 60),
                    spots: m.info.spots,
                    sizeM: obj?.size,
                    warnings: m.info.warnings,
                  },
                }
              : {}),
          };
        }),
        ...(cast.length ? {} : { note: "This video has no Grease Pencil files yet, so there is no cast. The person adds .blend files under Assets, or has Claude draw a cast member under Cast." }),
        ...(building ? { mouthShapes: MOUTH_GUIDE, voices: { note: "A character's voice is a Kokoro voice or one the person cloned (clone.<name>). Empty means the narrator's.", kokoro: VOICES.map((v) => v.id) } } : {}),
      };
    },
  }),
  defineTool({
    name: "source_read",
    description:
      "Read a document the person gave as material for the video, page by page. A long document comes in steps: the answer says which page to carry on from. Read all of a document you build on, not only its first pages.",
    input: z.object({ assetId: z.string(), fromPage: z.number().int().min(1).default(1), toPage: z.number().int().min(1).optional() }),
    handler: async (ctx, { assetId, fromPage, toPage }) => {
      try {
        const got = await readSource(ctx.studio, ctx.projectId, assetId, fromPage, toPage);
        return { ...got, ...(got.hasText ? {} : { note: "This PDF holds pictures of pages and no text, as a scan does. Look at its pages with source_page_view instead." }) };
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
    },
  }),
  defineTool({
    name: "source_search",
    description: "Find the pages of the project's documents that hold given words, such as a figure, a name or a term, each with the text around the match. Use it to check a fact before the narration states it.",
    input: z.object({ query: z.string().min(2).max(200), assetId: z.string().optional().describe("Left out: every document") }),
    handler: async (ctx, { query, assetId }) => {
      try {
        return await searchSources(ctx.studio, ctx.projectId, query, assetId);
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
    },
  }),
  defineTool({
    name: "source_page_view",
    description:
      "Look at one page of a PDF as a picture, or at a part of it. This is how a chart, a table, a diagram or a scanned page is read. With a crop you see the part you would cut out, before you make it an image with source_figure.",
    input: z.object({
      assetId: z.string(),
      page: z.number().int().min(1),
      crop: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional().describe("A part of the page, as fractions of its width and height from the top left corner: { x: 0.1, y: 0.3, width: 0.8, height: 0.4 }"),
    }),
    handler: async (ctx, { assetId, page, crop }) => {
      try {
        const picture = await pagePicture(ctx.studio, ctx.projectId, assetId, page, { crop: checkCrop(crop) });
        return { page, width: picture.width, height: picture.height, images: [{ file: picture.file, caption: crop ? `Page ${page}, the part from ${Math.round(crop.x * 100)}% across and ${Math.round(crop.y * 100)}% down.` : `Page ${page}, whole.` }] };
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
    },
  }),
  defineTool({
    name: "source_figure",
    description:
      "Make an image asset from a page of a PDF, or from a part of it such as one chart or table, so an illustration scene can show the real thing with labels on top. Look at the crop with source_page_view first, and cut close: the figure and its caption, not the text around it. Returns the new image's asset id.",
    writers: ["chapter", "scene"],
    input: z.object({
      assetId: z.string(),
      page: z.number().int().min(1),
      crop: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional(),
      label: z.string().min(2).max(60).describe("A short name for it under Assets, such as: Figure 1, oxygen by year"),
    }),
    handler: async (ctx, input) => {
      scopeOf(ctx, ["chapter", "scene"]);
      try {
        const image = await figureFromPage(ctx.studio, ctx.projectId, { ...input, crop: checkCrop(input.crop) });
        const file = projectPaths(ctx.studio, getProject(ctx.studio, ctx.projectId)).abs(image.path);
        return { assetId: image.id, label: image.label, width: image.width, height: image.height, images: [{ file, caption: `${image.label}: the image as scenes will show it.` }] };
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
    },
  }),
  defineTool({
    name: "asset_view",
    description: "Look at an image, at evenly spaced frames of a video clip, or at a 3D model from four sides and at the end of each of its animations. Use it on references and on any asset before you put it in a scene.",
    input: z.object({ assetId: z.string(), frames: z.number().int().min(1).max(12).default(4).describe("For video: how many frames to show") }),
    handler: async (ctx, { assetId, frames }) => {
      const asset = listAssets(ctx.studio, ctx.projectId).find((a) => a.id === assetId);
      if (!asset) throw new ToolRefusal(`There is no asset with the id "${assetId}" in this project. Use asset_list to see what exists.`);
      if (asset.kind === "document") throw new ToolRefusal(`"${asset.label}" is a document. Read it with source_read, and look at a page of it with source_page_view.`);
      if (asset.kind === "drawing") {
        const info = drawingInfo(asset);
        const card = cardOf(asset);
        return {
          label: asset.label,
          kind: asset.kind,
          ...(card ? { castName: card.name, role: card.role } : {}),
          ...(info?.warnings.length ? { warnings: info.warnings } : {}),
          note: "The first picture is the whole drawing. Each one after it is a layer that swaps between drawings, shown close up; its caption gives the frame number of each drawing, in order.",
          images: await castSheetStrips(ctx.studio, assetId),
        };
      }
      const previews = await assetPreview(ctx.studio, assetId, { frames });
      return {
        label: asset.label,
        kind: asset.kind,
        width: asset.width,
        height: asset.height,
        durationSec: asset.durationSec,
        ...(asset.meta.model ? { model: modelSummary(asset.meta.model as ModelInfo) } : {}),
        ...(asset.kind === "video" ? { note: "These frames are evenly spaced. For one frame of each shot and a contact sheet, call reference_keyframes." } : {}),
        images: previews.map((p) => ({ file: p.file, caption: p.caption ?? (p.atSec !== undefined ? `${asset.label} at ${p.atSec}s` : asset.label) })),
      };
    },
  }),
  defineTool({
    name: "reference_keyframes",
    description:
      "For a reference video: one frame for each of its shots, found by comparing its frames, and a contact sheet that shows them all with their numbers and times. Use it instead of asset_view when you need to see how a reference is composed, shot by shot. For an image you get the image.",
    input: z.object({
      assetId: z.string(),
      max: z.number().int().min(1).max(16).default(8).describe("The most frames to return. Shots that look alike are merged to stay under it"),
      frames: z.enum(["all", "sheet"]).default("all").describe('"sheet" returns only the contact sheet, which is enough to choose a frame from'),
    }),
    handler: async (ctx, { assetId, max, frames }) => {
      const asset = listAssets(ctx.studio, ctx.projectId).find((a) => a.id === assetId);
      if (!asset) throw new ToolRefusal(`There is no asset with the id "${assetId}" in this project. Use asset_list to see what exists.`);
      if (asset.kind !== "image" && asset.kind !== "video") throw new ToolRefusal(`"${asset.label}" is ${asset.kind}, which has no frames to show.`);
      // In a scene run, the moment the person picked for this scene is always among the frames.
      const own = ctx.run?.targetKind === "scene" && ctx.run.targetId ? listSceneReferences(ctx.studio, ctx.run.targetId).find((r) => r.assetId === assetId) : undefined;
      const result = await referenceKeyframes(ctx.studio, assetId, { max, include: own?.atSec != null ? [own.atSec] : [] });
      const shown = frames === "sheet" && result.sheet ? [] : result.keyframes;
      return {
        label: asset.label,
        kind: asset.kind,
        durationSec: asset.durationSec,
        keyframes: result.keyframes.map((k) => ({
          number: k.index,
          atSec: k.atSec,
          ...(asset.kind === "video" ? { shot: `${clock(k.shotStartSec)} to ${clock(k.shotEndSec)}` } : {}),
          ...(k.asked ? { pickedByThePerson: true } : {}),
        })),
        contactSheet: result.sheet,
        images: [
          ...(result.sheet ? [{ file: result.sheet, caption: `${asset.label}: every keyframe, numbered, with its time. A star marks the moment the person picked.` }] : []),
          ...shown.map((k) => ({ file: k.file, caption: asset.kind === "video" ? `${asset.label}, keyframe ${k.index} at ${clock(k.atSec)}${k.asked ? " (picked by the person)" : ""}` : asset.label })),
        ],
      };
    },
  }),
  defineTool({
    name: "shared_list",
    description: "The shared components and characters every scene can build on, so recurring things look the same everywhere.",
    input: z.object({}),
    handler: (ctx) => ({ shared: listShared(ctx.studio, ctx.projectId).map((s) => sharedSummary(ctx, s)) }),
  }),
  defineTool({
    name: "shared_get",
    description: "The source of one shared component or character, to see its props before using it.",
    input: z.object({ name: z.string() }),
    handler: (ctx, { name }) => {
      const asset = findShared(ctx.studio, ctx.projectId, name);
      if (!asset) throw new ToolRefusal(`There is no shared asset called "${name}". Use shared_list to see what exists.`);
      // A run that draws a cast member after this part looks at it as the 2D scenes show it.
      const drawing = ctx.run?.targetKind === "foundation" && castOfTarget(ctx.run.targetId) !== undefined;
      const preview = drawing ? sharedPreviewFile(ctx, asset) : undefined;
      return {
        ...sharedSummary(ctx, asset),
        code: readShared(ctx.studio, ctx.projectId, name) ?? null,
        ...(asset.kind === "model" ? { language: "python", savedWith: "model_save" } : {}),
        ...(preview ? { images: [{ file: preview, caption: `${asset.name} as the 2D scenes draw it.` }] } : {}),
      };
    },
  }),

  // ---------- Planning ----------
  defineTool({
    name: "document_save",
    description: "Save a new version of a planning document as Markdown. The person reviews it before work continues.",
    writers: ["outline", "bible", "script"],
    input: z.object({ kind: z.enum(["outline", "bible", "research", "script"]), markdown: z.string().min(40) }),
    handler: (ctx, { kind, markdown }) => {
      const run = scopeOf(ctx, ["outline", "bible", "script"]);
      const allowed = run.targetKind === "outline" ? ["outline", "research"] : [run.targetKind];
      if (!allowed.includes(kind)) throw new ToolRefusal(`A ${run.targetKind} run saves ${allowed.join(" or ")}, not the ${kind}.`);
      if (kind !== "script") {
        const doc = saveDocument(ctx.studio, ctx.projectId, kind, markdown, { createdBy: run.agent });
        return { saved: true, kind, version: doc.version };
      }
      // Each scene list is cut from its chapter's section, so a script that does not line up with the chapters is no use.
      const chapters = listChapters(ctx.studio, ctx.projectId);
      const problems = scriptProblems(markdown, chapters);
      const story = getProject(ctx.studio, ctx.projectId).mode === "story";
      if (story && !problems.length) {
        // A screenplay's lines are said by the cast, by name. A name nobody has would have no voice and no mouth.
        const characters = listCast(ctx.studio, ctx.projectId).filter((m) => m.card.role === "character");
        const unknown = new Set<string>();
        for (const section of scriptSections(markdown)) {
          for (const line of screenplayLines(section.text)) {
            if (line.kind === "line" && !isNarrator(line.speaker!) && !characters.some((m) => m.card.name.toLowerCase() === line.speaker!.toLowerCase())) unknown.add(line.speaker!);
          }
        }
        if (unknown.size) problems.push(`These speakers are not characters of the cast: ${[...unknown].join(", ")}. A line is said by ${characters.map((m) => m.card.name).join(", ") || "(no characters yet)"} or by "${NARRATOR}". Write each spoken line as "Name: the words" and each action in parentheses.`);
      }
      if (problems.length) return { saved: false, problems };
      const doc = saveDocument(ctx.studio, ctx.projectId, kind, markdown, { createdBy: run.agent });
      // Only what is said takes time to say: a screenplay's names and actions are not counted.
      const sections = story ? scriptSections(markdown).map((s) => ({ ...s, text: screenplaySpoken(s.text) })) : scriptSections(markdown);
      if (story) {
        const perMin = 110;
        const sec = (text: string) => Math.round((text.split(/\s+/).filter(Boolean).length / perMin) * 60);
        return {
          saved: true,
          kind,
          version: doc.version,
          chapters: chapters.map((c, i) => ({ sequence: c.position, title: c.title, estimatedSec: sec(sections[i]!.text), targetSec: c.targetDurationSec })),
          estimatedSec: sec(sections.map((s) => s.text).join(" ")),
          videoTargetSec: getProject(ctx.studio, ctx.projectId).targetDurationSec,
          note: "Lengths are estimated at about 110 spoken words a minute, which leaves room for pauses and actions. Where a sequence is far from its target, adjust it and save the whole screenplay again.",
        };
      }
      return {
        saved: true,
        kind,
        version: doc.version,
        chapters: chapters.map((c, i) => ({ chapter: c.position, title: c.title, estimatedSec: spokenSec(sections[i]!.text), targetSec: c.targetDurationSec })),
        estimatedSec: spokenSec(sections.map((s) => s.text).join(" ")),
        videoTargetSec: getProject(ctx.studio, ctx.projectId).targetDurationSec,
        note: "Where a chapter is far from its target, adjust it and save the whole script again.",
      };
    },
  }),
  defineTool({
    name: "characters_save",
    description:
      'Save the video\'s Characters list: every character, object and set that comes back in more than one scene, once, with how it is made. "2d": a shared part drawn in code, the usual way. "3d": a model built in Blender, for a real object made of simple shapes that is better understood in 3D. "cast": a Grease Pencil cast member, for cartoon scenes acted on a flat stage. The list replaces the one saved before; the person approves it with the script and may change how each is made.',
    writers: ["script", "outline"],
    input: z.object({
      characters: z
        .array(
          z.object({
            name: z.string().describe("PascalCase, such as RobotArm or OldTree. Keep the name of one the video already has"),
            kind: z.enum(CHARACTER_KINDS).describe('"character" for a person, animal, mascot or anything that acts; "prop" for an object; "set" for a place'),
            madeAs: z.enum(MADE_AS),
            describe: z.string().describe("Who or what it is, and what it does in the video, in a sentence or two"),
            look: z.string().optional().describe("How it looks: build or shape, colours, clothes, size"),
            personality: z.string().optional().describe("For a character: how it behaves and comes across"),
            parts: z.array(z.string()).optional().describe('For "3d": the pieces scenes move by name, PascalCase'),
            animations: z.array(z.string()).optional().describe('For "3d": the movements scenes play, such as Open or Spin'),
            after: z.string().optional().describe('For "cast": a shared 2D part of the video to draw it after'),
          }),
        )
        .max(30),
    }),
    handler: (ctx, { characters }) => {
      const run = scopeOf(ctx, ["script", "outline"]);
      const project = getProject(ctx.studio, ctx.projectId);
      if (project.mode === "story") throw new ToolRefusal("A story's cast is chosen on its Cast page, not on a Characters list.");
      if (run.targetKind === "outline" && !hasOwnScript(ctx.studio, project.id)) throw new ToolRefusal("The Characters list is written with the script, from its words.");
      const { saved, refused } = writeCharacters(ctx.studio, project.id, characters);
      if (refused.length) throw new ToolRefusal(`Nothing was saved:\n- ${refused.join("\n- ")}`);
      return { saved: saved.map((c) => ({ name: c.name, kind: c.kind, madeAs: c.madeAs })), note: "Saved. Under each paragraph that shows a 3D model, its name stands on a line of its own: [3D: Name]. Under each paragraph that is a cartoon scene, the cast it shows: [Cast: Name, Name]." };
    },
  }),
  defineTool({
    name: "chapter_styles",
    description:
      "Only when asked to suggest styles, in the style guide run: give each chapter a tag, what kind of part it is in a word or two, and the film style it is made in. A chapter left without a style keeps the video's own. The person confirms or changes every style before anything is drawn.",
    writers: ["bible"],
    input: z.object({
      chapters: z
        .array(
          z.object({
            position: z.number().int().min(1).describe("The chapter's number, as project_get gives it"),
            tag: z.string().min(1).max(40).describe("What kind of part this chapter is, such as Maths or History"),
            style: z.string().optional().describe("The id of the film style, from film_styles_list. Left out, the chapter keeps the video's own style"),
          }),
        )
        .min(1)
        .max(40),
    }),
    handler: (ctx, { chapters }) => {
      scopeOf(ctx, ["bible"]);
      const project = getProject(ctx.studio, ctx.projectId);
      if (!project.settings.styles.suggestPerChapter || isShortVideo(project) || project.mode === "story") throw new ToolRefusal("This video is made in one style, so there is nothing to suggest.");
      const own = project.settings.theme.filmStyle;
      const unknown = chapters.find((c) => c.style !== undefined && !FILM_STYLE_IDS.includes(c.style));
      if (unknown) throw new ToolRefusal(`There is no style "${unknown.style}". Take the ids from film_styles_list.`);
      const all = listChapters(ctx.studio, project.id);
      const missing = chapters.find((c) => !all.some((x) => x.position === c.position));
      if (missing) throw new ToolRefusal(`There is no chapter ${missing.position}. project_get lists the chapters.`);
      const styles = new Set(all.map((x) => chapters.find((c) => c.position === x.position)?.style ?? own));
      if (styles.size > MAX_STYLES) throw new ToolRefusal(`That is ${styles.size} styles, and a video is made in at most ${MAX_STYLES}, the video's own counting when a chapter keeps it. Give chapters of the same kind the same style.`);
      for (const c of chapters) {
        const chapter = all.find((x) => x.position === c.position)!;
        setChapterStyleRow(ctx.studio, chapter.id, c.style === undefined || c.style === own ? null : c.style, c.tag);
      }
      ctx.studio.emit("chapter.changed", { projectId: project.id });
      return { chapters: listChapters(ctx.studio, project.id).map((c) => ({ position: c.position, title: c.title, tag: c.styleTag ?? null, style: filmStyle(chapterStyleId(ctx.studio, c, project)).name })) };
    },
  }),
  defineTool({
    name: "film_styles_list",
    description: "Every film style a chapter can be made in: its id, name, family, one line on the look, what it suits and the scene types it works with, and whether it is drawn on a dark or a light ground.",
    input: z.object({}),
    handler: () => ({
      styles: FILM_STYLES.map((f) => ({ id: f.id, name: f.name, group: f.group, look: f.logline, suits: f.suits, sceneTypes: f.sceneTypes, ground: contrast(f.palette.background, "#000000") > contrast(f.palette.background, "#FFFFFF") ? "light" : "dark" })),
    }),
  }),
  defineTool({
    name: "chapters_propose",
    description: "Set the chapter plan: the video's parts in order. Replaces the earlier plan; chapters that already have scenes are kept when their title is unchanged.",
    writers: ["outline"],
    input: z.object({
      chapters: z
        .array(
          z.object({
            title: z.string().min(2).max(120),
            goal: z.string().describe("What the viewer understands by the end of it"),
            targetDurationSec: z.number().int().min(5).max(3600),
            tag: z.string().max(40).optional().describe("Only when asked to suggest styles: what kind of part this chapter is, in a word or two, such as Maths or History"),
            style: z.string().optional().describe("Only when asked to suggest styles: the id of the film style this chapter is made in, from film_styles_list. Left out, the chapter keeps the video's own style"),
          }),
        )
        .min(1)
        .max(40),
    }),
    handler: (ctx, { chapters }) => {
      scopeOf(ctx, ["outline"]);
      const project = getProject(ctx.studio, ctx.projectId);
      if (hasOwnScript(ctx.studio, project.id)) throw new ToolRefusal("This video is built from the person's own script, so its chapters are cut from that script. Use script_chapters, which takes the paragraph each chapter begins with.");
      const total = chapters.reduce((n, c) => n + c.targetDurationSec, 0);
      if (Math.abs(total - project.targetDurationSec) > project.targetDurationSec * 0.2) {
        throw new ToolRefusal(`The chapters add up to ${total}s but the video should be about ${project.targetDurationSec}s. Adjust the chapter lengths to within 20%.`);
      }
      const suggesting = project.settings.styles.suggestPerChapter && !isShortVideo(project) && project.mode !== "story";
      const own = project.settings.theme.filmStyle;
      if (chapters.some((c) => c.style !== undefined || c.tag !== undefined)) {
        if (!suggesting) throw new ToolRefusal('This video is made in one style, so leave "style" and "tag" out.');
        const unknown = chapters.find((c) => c.style !== undefined && !FILM_STYLE_IDS.includes(c.style));
        if (unknown) throw new ToolRefusal(`There is no style "${unknown.style}". Take the ids from film_styles_list.`);
        const styles = new Set(chapters.map((c) => c.style ?? own));
        if (styles.size > MAX_STYLES) throw new ToolRefusal(`That is ${styles.size} styles (${[...styles].map((id) => filmStyle(id).name).join(", ")}), and a video is made in at most ${MAX_STYLES}, the video's own counting when a chapter keeps it. Give chapters of the same kind the same style.`);
      }
      // A reopened outline plans the chapters afresh: no scene is built, so a chapter it leaves out is not kept for its scene list.
      const saved = proposeChapters(
        ctx.studio,
        ctx.projectId,
        chapters.map(({ style, tag, ...c }) => (suggesting ? { ...c, filmStyle: style === undefined || style === own ? "" : style, styleTag: tag ?? "" } : c)),
        { dropUnmatched: project.reopened !== null },
      );
      return { chapters: saved.map((c) => ({ id: c.id, position: c.position, title: c.title, ...(c.filmStyle ? { style: filmStyle(c.filmStyle).name } : {}), ...(c.styleTag ? { tag: c.styleTag } : {}) })) };
    },
  }),
  defineTool({
    name: "own_script_read",
    description: "The script the person wrote for this video themselves, paragraph by paragraph: each with its number, its narration exactly as it will be said, the person's notes on what the viewer should see, on the last frame and on the transition when they left any, and a heading where they put one.",
    input: z.object({}),
    handler: (ctx) => {
      const own = ownScript(ctx.studio, ctx.projectId);
      if (!own) return { exists: false, note: "The person gave this video no script of their own. Claude writes it." };
      return {
        exists: true,
        words: own.words,
        estimatedSec: own.spokenSec,
        paragraphs: own.paragraphs.map((p) => ({ n: p.n, ...(p.heading ? { underHeading: p.heading } : {}), narration: p.text, ...(p.visual ? { visualNote: p.visual } : {}), ...(p.endsOn ? { endsOn: p.endsOn } : {}), ...(p.transition ? { transition: p.transition } : {}), ...(p.sounds?.length ? { sounds: p.sounds } : {}), ...(p.models?.length ? { models: p.models } : {}) })),
        howToUse:
          "The narration is settled: it is said word for word, in this order. A visualNote is the person's own idea of the picture for that paragraph; follow it wherever the studio can draw it, and where it cannot be built as described, plan the nearest picture that can and say so. An endsOn is the person's note on that picture's last frame, and a transition says how the picture picks up from the paragraph before: \"continue\" for the same picture carrying on, \"match\" for the last frame reshaping into the new picture, \"cut\" for a new picture. \"sounds\" are sound effects the person wants heard while the paragraph is said. A heading marks where the person wants a chapter to begin.",
      };
    },
  }),
  defineTool({
    name: "script_chapters",
    description:
      "For a video built from the person's own script: set the chapter plan by saying which paragraph each chapter begins with. The studio cuts the person's text there and saves it as the video's script, word for word. Replaces chapters_propose for such a video. Also hands over what you noticed in the script as flags, which are advice to the person and change nothing.",
    writers: ["outline"],
    input: z.object({
      chapters: z
        .array(z.object({ title: z.string().min(2).max(120), goal: z.string().describe("What the viewer understands by the end of it"), fromParagraph: z.number().int().min(1).describe("The number of the paragraph this chapter begins with, from own_script_read") }))
        .min(1)
        .max(40),
      flags: z
        .array(
          z.object({
            kind: z.enum(FLAG_KINDS).describe('"hook" for the opening, "ending" for how it ends, "stall" for filler, "visual" for a picture that is hard to build, "pacing" for a long stretch with nothing new, "length", or "other"'),
            paragraph: z.number().int().min(1).optional().describe("The paragraph it is about. Leave out for the script as a whole."),
            problem: z.string().min(10).max(500).describe("What a viewer would notice, in a sentence or two, to the person"),
            suggestion: z.string().min(5).max(500).describe("What the person could change in their script"),
          }),
        )
        .max(12)
        .default([]),
    }),
    handler: (ctx, { chapters, flags }) => {
      scopeOf(ctx, ["outline"]);
      if (!hasOwnScript(ctx.studio, ctx.projectId)) throw new ToolRefusal("This video has no script of the person's own. Set its chapters with chapters_propose.");
      const result = cutOwnScript(
        ctx.studio,
        ctx.projectId,
        chapters,
        flags.map((f) => ({ kind: f.kind, where: f.paragraph ? `Paragraph ${f.paragraph}` : "The whole script", problem: f.problem, suggestion: f.suggestion })),
      );
      if (!result.saved) return result;
      return {
        saved: true,
        scriptVersion: result.version,
        chapters: result.chapters.map((c) => ({ id: c.id, position: c.position, title: c.title, paragraphs: c.paragraphs, estimatedSec: c.estimatedSec })),
        estimatedSec: result.estimatedSec,
        flags: flags.length,
        note: "The script is saved as the person wrote it, cut at these chapters. The video's length follows from it.",
      };
    },
  }),
  defineTool({
    name: "theme_set",
    description:
      'Set the look every scene shares: colours, font, style words, and whether lines are "clean" or "hand-drawn". When the person has chosen the colours and font themselves, those are kept and the answer says what they are.',
    writers: ["bible"],
    input: z.object({ theme: ThemeSchema }),
    handler: (ctx, { theme }) => {
      scopeOf(ctx, ["bible"]);
      const current = getProject(ctx.studio, ctx.projectId).settings.theme;
      // The person's own colours and font outrank Claude's. Only they can lock or unlock them.
      // A film style's colours, font and line style are kept the same way: they are the style.
      const style = isFilmStyle(current.filmStyle) ? filmStyle(current.filmStyle) : undefined;
      const kept = current.locked
        ? { palette: current.palette, fontFamily: current.fontFamily }
        : style
          ? { palette: current.palette, fontFamily: current.fontFamily, look: current.look }
          : undefined;
      const stale = setTheme(ctx.studio, ctx.projectId, { ...theme, ...kept, filmStyle: current.filmStyle, locked: current.locked });
      return {
        saved: true,
        ...(kept && current.locked ? { kept, note: "The person chose these colours and this font themselves, so they were kept instead of yours. Write the bible, the visual style and everything else around them." } : {}),
        ...(kept && !current.locked && style ? { kept, note: `This video is made in the film style "${style.name}", so its colours, font and line style are the style's own and were kept instead of yours. Write the bible around them.` }: {}),
        ...(stale.length ? { scenesNowStale: stale.length } : {}),
      };
    },
  }),
  defineTool({
    name: "shared_plan",
    description:
      'List what to build before any scene starts: things that appear in more than one scene and must look the same each time. A recurring object or diagram is a "component". A person, animal or mascot is a "character", which gets fixed proportions and colours and a set of poses and expressions. 3D models are not planned here: the script names them.',
    writers: ["bible"],
    input: z.object({
      items: z
        .array(
          z.object({
            name: z.string().regex(SHARED_NAME, "PascalCase letters and digits, such as CameraBody"),
            kind: z.enum(SHARED_KINDS).default("component"),
            brief: z.string().min(10).describe("What it shows, its props, and how scenes use it. For a character: who it is, what it looks like, and the poses and expressions the video needs"),
          }),
        )
        .max(20),
    }),
    handler: (ctx, { items }) => {
      scopeOf(ctx, ["bible"]);
      // Made only in Blender: no scene could draw a part made in code.
      if (blenderOnly(ctx.studio, getProject(ctx.studio, ctx.projectId).settings) && items.length) throw new ToolRefusal(`This video is made only in Blender, and shared parts are drawn in code by the 2D engine, which no scene of it uses. Plan nothing here. Describe each recurring thing in the bible's "Recurring things" so every Blender scene draws it the same way; a recurring object is a 3D model, named in the script or the Characters list.`);
      // 3D models come from the script, scene by scene, and are put on the list when it is approved.
      const models = items.filter((i) => i.kind === "model").map((i) => i.name);
      if (models.length) throw new ToolRefusal(`${models.join(", ")}: 3D models are named in the script, under the paragraphs that show them, and are built after the script is approved. Plan only components and characters here.`);
      // Something the script or the Characters list makes as a 3D model or a cast member is made once, that way: a 2D version of it would be drawn twice.
      const in3d = new Set([...modelPlan(ctx.studio, ctx.projectId).models.map((m) => m.name.toLowerCase()), ...notDrawnIn2d(ctx.studio, ctx.projectId).map((c) => c.name.toLowerCase())]);
      const twice = items.filter((i) => in3d.has(i.name.toLowerCase())).map((i) => i.name);
      if (twice.length) throw new ToolRefusal(`${twice.join(", ")}: the script names ${twice.length === 1 ? "this as a 3D model or a cast member" : "these as 3D models or cast members"}, made once that way, and scenes use ${twice.length === 1 ? "it" : "them"}. Leave ${twice.length === 1 ? "it" : "them"} off this list.`);
      return { shared: planShared(ctx.studio, ctx.projectId, items).map((s) => ({ name: s.name, kind: s.kind, status: s.status })) };
    },
  }),
  defineTool({
    name: "shared_save",
    description:
      'Save a shared component or character: a .tsx file with named exports that scenes import from "@shared/<name>". A component also exports a Demo showing it in typical use. A character is made with defineCharacter and needs no Demo: the studio draws its sheet, every pose and expression. The code is checked before it is saved, and you get the picture back; fix what the check reports or what looks wrong, and save again.',
    writers: ["foundation"],
    input: z.object({
      name: z.string().regex(SHARED_NAME),
      code: z.string().min(20),
      kind: z.enum(["component", "character"]).optional().describe("Only for something that is not on the build list yet. Listed things keep the kind they were planned with"),
      brief: z.string().optional(),
      notes: z.string().optional().describe("What changed in this version"),
    }),
    handler: async (ctx, input) => {
      const run = scopeOf(ctx, ["foundation"]);
      const { studio } = ctx;
      const p = projectPaths(studio, getProject(studio, ctx.projectId));
      const kind = findShared(studio, ctx.projectId, input.name)?.kind ?? input.kind ?? "component";
      if (kind === "model") throw new ToolRefusal(`${input.name} is a 3D model. Build it in Blender with model_save, which takes its Python.`);
      const problems = checkSceneSource(input.code, { allowedPrefixes: ["@shared/"], defaultExport: false });
      if (kind === "character") {
        if (!new RegExp(`export\\s+const\\s+${input.name}\\s*=\\s*defineCharacter\\s*\\(`).test(input.code)) {
          problems.push(`${input.name} is a character, so the file must make it with the library: export const ${input.name} = defineCharacter({ width, height, poses, expressions, colors, draw }). That is what keeps its proportions and colours the same in every scene.`);
        } else {
          const info = characterInfo(input.code);
          if (!info?.poses.length) problems.push('Give the character its poses as a list of names written out in the file, such as poses: ["stand", "point", "wave"].');
          if (!info?.expressions.length) problems.push('Give the character its expressions as a list of names written out in the file, such as expressions: ["calm", "happy", "surprised"].');
        }
      } else {
        if (!new RegExp(`export\\s+(?:const|function)\\s+${input.name}\\b`).test(input.code)) {
          problems.push(`The file must export a component named ${input.name} (export const ${input.name} = ... or export function ${input.name}).`);
        }
        if (!/export\s+(?:const|function)\s+Demo\b/.test(input.code)) {
          problems.push(`The file must also export a component named Demo that shows ${input.name} in typical use, with fixed props and nothing else on screen. It is what the person sees when approving.`);
        }
      }
      if (!problems.length) {
        const probe = path.join(p.work, "shared-check", run.id, `${input.name}.tsx`);
        fs.mkdirSync(path.dirname(probe), { recursive: true });
        fs.writeFileSync(probe, input.code);
        problems.push(...(await typecheckScene(probe, path.dirname(probe), p.sharedComponents)));
        fs.rmSync(path.dirname(probe), { recursive: true, force: true });
      }
      if (problems.length) return { saved: false, problems };
      const result = saveShared(studio, ctx.projectId, { name: input.name, code: input.code, brief: input.brief, notes: input.notes, createdBy: run.agent, kind });
      const saved = { saved: true, name: input.name, kind, version: result.version.version, scenesNowStale: result.staleScenes.length, ...(kind === "character" ? characterInfo(input.code) : {}) };
      // The stand-in runner is for trying the flow without a browser, so it goes without pictures unless one is set.
      if (studio.config.runner === "mock" && !studio.config.render.browserExecutable) return saved;
      const preview = path.join(p.shared, "previews", `${input.name}-v${result.version.version}.png`);
      try {
        await renderSharedPreview(studio, getProject(studio, ctx.projectId), input.name, p.abs(result.version.path), preview, kind);
      } catch (err) {
        return { ...saved, previewProblem: `${kind === "character" ? "The character's sheet" : "The Demo"} could not be drawn: ${(err as Error).message.split("\n")[0]}. If that is a fault in the code, fix it and save again.` };
      }
      setSharedPreview(studio, result.version.id, p.rel(preview));
      studio.emit("shared.changed", { projectId: ctx.projectId, data: { name: input.name } });
      const caption =
        kind === "character"
          ? `${input.name}: every pose and every expression. Check that each one reads clearly, that they are plainly the same character, and that it matches the brief.`
          : `${input.name}: its Demo, two seconds in. Check that it is drawn as the brief says.`;
      return { ...saved, images: [{ file: preview, caption }] };
    },
  }),
  defineTool({
    name: "model_save",
    description: `Build a 3D model on the build list in Blender from Python, and save it as one of the video's assets that 3D scenes load. The code is a file that defines build(a), as the guide at ${ASSETS_README} describes. It is run in Blender; when it is refused or fails you get the problems and nothing is saved. When it works you get its parts, animations and size, and pictures of it from four sides and at the end of each animation: look at them, and if anything is wrong, fix the code and save again.`,
    writers: ["foundation"],
    input: z.object({
      name: z.string().regex(SHARED_NAME),
      code: z.string().min(20).describe("The whole Python file, with def build(a):"),
      brief: z.string().optional().describe("Only for a model that is not on the build list yet"),
      notes: z.string().optional().describe("What changed in this version"),
    }),
    handler: async (ctx, input) => {
      const run = scopeOf(ctx, ["foundation"]);
      const { studio } = ctx;
      const listed = findShared(studio, ctx.projectId, input.name);
      if (listed && listed.kind !== "model") throw new ToolRefusal(`${input.name} is a ${listed.kind}, not a 3D model. Save it with shared_save.`);
      const can = modelBuilding(studio);
      if (!can.ready) throw new ToolRefusal(can.why ?? "Blender is not set up.");
      const result = await saveModel(studio, ctx.projectId, { ...input, createdBy: run.agent });
      if (!result.saved) return { saved: false, problems: result.problems };
      const saved = {
        saved: true,
        name: input.name,
        version: result.version.version,
        assetId: result.asset.id,
        parts: result.built.parts,
        animations: result.built.animations,
        sizeInMetres: result.built.size,
        triangles: result.built.triangles,
        ...(result.built.warnings.length ? { warnings: result.built.warnings } : {}),
        ...(result.staleScenes.length ? { scenesNowStale: result.staleScenes.length } : {}),
      };
      // The stand-in runner is for trying the flow without a browser, so it goes without pictures unless one is set.
      if (studio.config.runner === "mock" && !studio.config.render.browserExecutable) return saved;
      try {
        const project = getProject(studio, ctx.projectId);
        const pictures = await modelPictures(studio, project, result.asset);
        const p = projectPaths(studio, project);
        const preview = path.join(p.shared, "previews", `${input.name}-v${result.version.version}.png`);
        fs.mkdirSync(path.dirname(preview), { recursive: true });
        if (pictures[0]) {
          fs.copyFileSync(pictures[0].file, preview);
          setSharedPreview(studio, result.version.id, p.rel(preview));
          studio.emit("shared.changed", { projectId: ctx.projectId, data: { name: input.name } });
        }
        return { ...saved, images: pictures.map((pic) => ({ file: pic.file, caption: `${pic.caption}. Check it against the brief: its shape, its colours, and that each named part and animation is what scenes need.` })) };
      } catch (err) {
        return { ...saved, previewProblem: `The model was saved, but no pictures of it could be drawn: ${(err as Error).message.split("\n")[0]}` };
      }
    },
  }),
  defineTool({
    name: "image_generate",
    description:
      "Make a picture with an AI image model and add it to the project's assets, for an illustration scene. Only works when project_get says generatedImages.allowed. Returns the new asset's id and the picture: look at it, and if it is wrong, make it again with replaceAssetId and a better prompt instead of making a second one.",
    writers: ["chapter", "scene"],
    input: z.object({
      prompt: z
        .string()
        .min(20)
        .max(2000)
        .describe("What the picture shows, as a full description: the subject, the setting, the style (take it from the bible, so the images of one video match), the light and the framing. Ask for no text, letters or labels in the picture: the scene adds those on top"),
      label: z.string().min(2).max(60).describe("A short name for it under Assets"),
      aspect: z.enum(IMAGE_ASPECTS).optional().describe("Its shape. Left out: the video's own"),
      referenceAssetIds: z.array(z.string()).max(3).optional().describe("Up to three image assets to keep it in line with, for example an earlier generated image whose style it should share"),
      replaceAssetId: z.string().optional().describe("A generated image to make again. It keeps its id, so scenes that use it follow"),
    }),
    handler: async (ctx, input) => {
      scopeOf(ctx, ["chapter", "scene"]);
      const guide = imageGuide(ctx.studio, ctx.projectId);
      if (!guide.allowed) throw new ToolRefusal(guide.note);
      let made: Awaited<ReturnType<typeof generateImage>>;
      try {
        made = await generateImage(ctx.studio, ctx.projectId, { ...input, by: "claude" });
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
      const { asset } = made;
      const file = projectPaths(ctx.studio, getProject(ctx.studio, ctx.projectId)).abs(asset.path);
      return {
        assetId: asset.id,
        label: asset.label,
        width: asset.width,
        height: asset.height,
        left: imageGuide(ctx.studio, ctx.projectId).left ?? 0,
        images: [{ file, caption: `${asset.label}, as generated. Check that it shows what the scene needs and holds no garbled text.` }],
      };
    },
  }),
  defineTool({
    name: "photo_search",
    description:
      "Search Unsplash for real photographs. Only works when project_get says photos.available. Returns up to nine photos with their ids and what each shows, in words; add the one that fits with photo_add, which shows it to you. Search for what is in the picture in two to four plain English words (\"lighthouse storm\", \"honeybee on flower\"), not for an idea.",
    input: z.object({
      query: z.string().min(2).max(120).describe("What the photo shows, in a few plain words"),
      orientation: z.enum(PHOTO_ORIENTATIONS).optional().describe("Its shape. Left out: the video's own (landscape for 16:9, portrait for 9:16)"),
      page: z.number().int().min(1).max(20).optional().describe("A later page of the same search"),
    }),
    handler: async (ctx, input) => {
      const guide = photoGuide(ctx.studio);
      if (!guide.available) throw new ToolRefusal(guide.note);
      const project = getProject(ctx.studio, ctx.projectId);
      const [w, h] = project.aspect.split(":").map(Number) as [number, number];
      const orientation = input.orientation ?? (w > h ? "landscape" : w < h ? "portrait" : "squarish");
      let found: Awaited<ReturnType<typeof searchPhotos>>;
      try {
        found = await searchPhotos(ctx.studio, { ...input, orientation, perPage: 9 }, ctx.projectId);
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
      return {
        total: found.total,
        page: found.page,
        pages: found.pages,
        photos: found.results.map((r) => ({ id: r.id, shows: r.description, width: r.width, height: r.height, ...(r.assetId ? { alreadyAssetId: r.assetId } : {}) })),
        note: found.results.length ? "Add the one that fits with photo_add, then look at it with asset_view before you use it: the description is all you can judge by here." : "Nothing was found. Try fewer or plainer words.",
      };
    },
  }),
  defineTool({
    name: "photo_add",
    description:
      "Add one Unsplash photo to the project's assets as an image, by its id from photo_search. Returns the new asset's id and the picture: look at it, and use it only if it shows what the scene needs. Like every image, it is shown as it is, with no credit on screen: the studio credits the photographer under Assets and in the video's description.",
    writers: ["chapter", "scene"],
    input: z.object({
      photoId: z.string().min(3).max(60).describe("The photo's id, from photo_search"),
      label: z.string().min(2).max(60).describe("A short name for it under Assets, saying what it shows"),
    }),
    handler: async (ctx, input) => {
      scopeOf(ctx, ["chapter", "scene"]);
      const guide = photoGuide(ctx.studio);
      if (!guide.available) throw new ToolRefusal(guide.note);
      let asset: Asset;
      try {
        asset = (await addPhoto(ctx.studio, ctx.projectId, { ...input, by: "claude" })).asset;
      } catch (err) {
        throw new ToolRefusal((err as Error).message);
      }
      const file = projectPaths(ctx.studio, getProject(ctx.studio, ctx.projectId)).abs(asset.path);
      return { assetId: asset.id, label: asset.label, width: asset.width, height: asset.height, images: [{ file, caption: `${asset.label}, the photograph as scenes will show it. Check that it shows what the scene needs.` }] };
    },
  }),
  defineTool({
    name: "thumbnail_save",
    description:
      "Save the video's thumbnail design. It always carries \"imageBrief\": what the video is about, for the image model that designs the thumbnail. The studio adds its design rules to it and gives the person the whole prompt to paste. When project_get says thumbnail.draw, it also carries \"code\": a .tsx file that default-exports a React component, drawn once as a still in a frame of 1280 by 720, and the tool returns the picture at full size and at the sizes it is seen at in a list of videos. Each save replaces the design.",
    writers: ["thumbnail"],
    input: z.object({
      code: z.string().min(20).optional().describe("Only when project_get says thumbnail.draw: the thumbnail as a React component"),
      text: z.string().max(60).optional().describe("Only for a drawn thumbnail: the words on it, exactly as drawn, three at most, none of them a word in the upload title. Leave it out when the thumbnail is not drawn, because the image model chooses the words"),
      idea: z.string().max(400).optional().describe("The promise the thumbnail makes and why someone would click, in one or two sentences"),
      angle: z.string().max(40).optional().describe("The angle this thumbnail takes on the video's promise, in one or two words: the paradox, the result, the object, the number"),
      others: z.array(z.string().max(300)).max(3).optional().describe("The concepts you considered and did not draw, a sentence each"),
      imageBrief: z.string().max(1500).optional().describe("Required: the brief for an image model such as Nano Banana, 60 to 150 words. What the video is about, the question it answers, what its first seconds show, who it is for and the feeling the thumbnail should leave. It does not fix the words, the colours or the layout: the image model decides those, under design rules the studio adds"),
    }),
    handler: async (ctx, input) => {
      scopeOf(ctx, ["thumbnail"]);
      const { studio } = ctx;
      const project = getProject(studio, ctx.projectId);
      const draw = project.settings.thumbnail.draw;
      if (draw && !input.code) return { saved: false, problems: ["This video's thumbnail is also drawn. Give \"code\" as well as the image prompt."] };
      const problems = draw ? await checkThumbnail(studio, project, input.code!) : [];
      problems.push(...checkThumbnailText(input.text ?? "", packaging(studio, ctx.projectId).title, project.settings.checks));
      // The brief is compulsory. A save without one keeps the brief the design already had.
      const before = getThumbnail(studio, ctx.projectId);
      problems.push(...checkImageBrief(input.imageBrief?.trim() || before?.imageBrief || ""));
      if (problems.length) return { saved: false, problems };
      const saved = await saveThumbnail(studio, ctx.projectId, { ...input, code: draw ? input.code : undefined });
      const result = { saved: true, version: saved.thumbnail.version, size: thumbnailSize(project), drawn: draw };
      if (saved.drawProblem) return { ...result, drawProblem: `The thumbnail could not be drawn: ${saved.drawProblem}. If that is a fault in the code, fix it and save again.` };
      if (!saved.image || !saved.small) return result;
      return {
        ...result,
        images: [
          { file: saved.image, caption: `The thumbnail at full size, ${thumbnailSize(project).width} by ${thumbnailSize(project).height}.` },
          { file: saved.small, caption: `The same thumbnail at ${thumbnailSize(project).width / 4} by ${thumbnailSize(project).height / 4}, the size most people see it at. Judge this one with the stamp test in the thumbnail guide.` },
          ...(saved.phone ? [{ file: saved.phone, caption: `The same thumbnail at ${thumbnailSize(project).width / 8} by ${thumbnailSize(project).height / 8}, the size a phone shows it at. If you cannot say what it is about in one second, simplify it.` }] : []),
        ],
      };
    },
  }),
  defineTool({
    name: "scenes_propose",
    description:
      "Set the scene list of your chapter: each scene's title, type, exact narration, a sentence on what the viewer sees, what its last frame shows (endsOn), how its picture picks up from the scene before (transition), and any sound effects heard in it (sounds). Replaces the earlier list of this chapter: a scene you leave out is removed, even if it was already built, and a scene you keep (same title, or the same narration under a new title) keeps what was built for it. Two scenes that say the same thing are refused.",
    writers: ["chapter"],
    input: z.object({ scenes: z.array(ScenePlanSchema).min(1).max(60) }),
    handler: (ctx, { scenes }) => {
      const run = scopeOf(ctx, ["chapter"]);
      const { studio } = ctx;
      const project = getProject(studio, ctx.projectId);
      const chapter = getChapter(studio, run.targetId!);
      const allowed = sceneTypesFor(studio, project);
      const problems: string[] = [];
      scenes.forEach((s, i) => {
        if (!allowed.includes(s.type)) problems.push(`scenes.${i}: type "${s.type}" is not available in this project. Choose from: ${allowed.join(", ")}.`);
      });
      const titles = scenes.map((s) => s.title.trim().toLowerCase());
      titles.forEach((t, i) => {
        if (titles.indexOf(t) !== i) problems.push(`scenes.${i}: the title "${scenes[i]!.title}" is used twice. Titles must differ.`);
      });
      // The same thing said twice is the commonest fault of a scene list: within the chapter, or again in a later chapter.
      const story = project.mode === "story";
      if (story) {
        const characters = listCast(studio, project.id).filter((m) => m.card.role === "character");
        scenes.forEach((s, i) => {
          if (s.lines?.length && linesText(s.lines).replace(/\s+/g, " ").trim() !== s.narration.replace(/\s+/g, " ").trim()) problems.push(`scenes.${i}: "narration" must be the lines' words one after another, exactly.`);
          for (const line of s.lines ?? []) {
            if (!isNarrator(line.speaker) && !characters.some((m) => m.card.name.toLowerCase() === line.speaker.toLowerCase())) problems.push(`scenes.${i}: "${line.speaker}" is not a character of the cast. A line is said by ${characters.map((m) => m.card.name).join(", ") || "(no characters yet)"} or by "${NARRATOR}".`);
          }
          if (s.type === "cartoon" && !s.lines?.length) problems.push(`scenes.${i}: a cartoon shot gives its "lines", each with who says it.`);
        });
      }
      // The person's own script is kept word for word, so what it repeats stays repeated: that is theirs to decide.
      const own = !story && hasOwnScript(studio, project.id) && !run.payload.notes && chapterScript(studio, chapter) !== undefined;
      // In a story a short line may well be said twice; in an explainer the same thing said twice is the commonest fault.
      if (!story && !own) scenes.forEach((s, i) => {
        const twin = scenes.findIndex((other, j) => j < i && sayTheSame(other.narration, s.narration));
        if (twin >= 0) problems.push(`scenes.${i}: "${s.title}" says the same as scenes.${twin}, "${scenes[twin]!.title}". Each scene must tell the viewer something new. Remove one, or make it a different point.`);
      });
      const elsewhere = listScenes(studio, project.id).filter((s) => s.chapterId !== chapter.id);
      if (!story && !own) scenes.forEach((s, i) => {
        const twin = elsewhere.find((other) => sayTheSame(sceneNarration(studio, other), s.narration));
        if (twin) problems.push(`scenes.${i}: "${s.title}" says the same as scene ${sceneLabel(studio, twin)}, "${twin.title}", in another chapter. Do not repeat it: leave it out, or say what is new here.`);
      });
      scenes.forEach((s, i) => problems.push(...checkSourceRefs(studio, project.id, s.sources, `scenes.${i}`)));
      // A 3D model named on a scene must be one the video has, and only a 3D scene can show it.
      scenes.forEach((s, i) => {
        if (!s.models?.length) return;
        if (s.type !== "r3f" && s.type !== "blender") problems.push(`scenes.${i}: "${s.title}" shows the 3D model${s.models.length > 1 ? "s" : ""} ${s.models.join(", ")}, so its type must be "r3f" or "blender", whichever of the two this project has.`);
        for (const name of s.models) if (!findModelAsset(studio, project.id, name)) problems.push(`scenes.${i}: there is no 3D model called ${name} in this video. Name only models from the script that asset_list shows as built, or leave "models" out.`);
      });
      // A picture can only carry on from one that is there, drawn the same way, and whose last frame is known.
      const earlier = listScenes(studio, project.id).filter((other) => getChapter(studio, other.chapterId).position < chapter.position).pop();
      scenes.forEach((s, i) => {
        if (s.transition === "cut") return;
        const at = `scenes.${i}: "${s.title}" has transition "${s.transition}"`;
        const before = i > 0 ? { title: scenes[i - 1]!.title, type: scenes[i - 1]!.type, endsOn: scenes[i - 1]!.endsOn } : earlier ? { title: earlier.title, type: earlier.type, endsOn: undefined } : undefined;
        if (!before) problems.push(`${at}, but it is the first scene of the video and nothing comes before it. Set its transition to "cut".`);
        else if (!CONTINUING_TYPES.includes(s.type)) problems.push(`${at}, but a scene of type "${s.type}" always begins on its own picture. Set its transition to "cut", or choose one of the types ${CONTINUING_TYPES.join(", ")}.`);
        else if (before.type !== s.type) problems.push(`${at}, but its type is "${s.type}" and the scene before it, "${before.title}", is "${before.type}". A picture can only carry on in the type it was drawn in: give both the same type, or set the transition to "cut".`);
        else if (before.endsOn !== undefined && before.endsOn.trim().length < 10) problems.push(`${at}, so it starts from the last frame of "${before.title}", which gives no "endsOn". Say there what is on screen when that scene ends, and where each thing sits.`);
      });
      // With an approved script, the list is that script cut into scenes. Notes from the person may change the wording; nothing else does.
      const script = run.payload.notes ? undefined : chapterScript(studio, chapter);
      if (script) {
        const kept = scriptKept(story ? screenplaySpoken(script) : script, scenes.map((s) => s.narration).join(" "));
        if (own && kept < OWN_SCRIPT_KEPT_MIN) {
          problems.push(`The narration of these scenes keeps only ${Math.round(kept * 100)}% of this chapter of the person's own script. It is said word for word: cut it into scenes without changing, adding or dropping a word. Read it under "yourParagraphs" with document_read (kind "script").`);
        } else if (kept < SCRIPT_KEPT_MIN) {

          problems.push(`The narration of these scenes keeps only ${Math.round(kept * 100)}% of this chapter's approved script. The person approved that wording: cut it into scenes sentence by sentence, in order, without adding, dropping or rewriting sentences. Read it under "yourChapter" with document_read (kind "script").`);
        }
      }
      // A cartoon shot only places and directs the video's Grease Pencil cast. Without one, it cannot be built at all.
      if (!story && scenes.some((s) => s.type === "cartoon") && !listCast(studio, project.id).length && !castPlan(studio, project.id).members.length) {
        problems.push('A "cartoon" scene acts the video\'s Grease Pencil cast, and this video has none: cast_list is empty, and a shared 2D part is not a cast member. Use "remotion-2d" for these scenes. The person can have Claude draw a cast member under Cast, after which cartoon scenes can be planned.');
      }
      const hasKind = (kind: string) => listAssets(studio, project.id).some((a) => a.kind === kind);
      if (scenes.some((s) => s.type === "illustration") && !hasKind("image")) problems.push("An illustration scene needs an image, and this project has none. Use another type, or add a photograph with photo_add first when project_get says photos.available.");
      if (scenes.some((s) => s.type === "footage") && !hasKind("video")) problems.push("A footage scene needs a video clip, and this project has none. Use another type.");
      if (problems.length) return { saved: false, problems };
      const saved = proposeScenes(studio, chapter.id, scenes, { sameWords: script !== undefined });
      const words = scenes.reduce((n, s) => n + s.narration.split(/\s+/).filter(Boolean).length, 0);
      // A shot's length is its sound: the words, and the breath between two speakers.
      if (story) return { saved: true, scenes: saved.map((s) => ({ id: s.id, label: sceneLabel(studio, s), title: s.title, type: s.type })), estimatedSec: Math.round((words / 150) * 60 + scenes.reduce((n, s) => n + 0.6 + Math.max(0, (s.lines?.length ?? 1) - 1) * 0.28, 0)), chapterTargetSec: chapter.targetDurationSec };
      return {
        saved: true,
        scenes: saved.map((s) => ({ id: s.id, label: sceneLabel(studio, s), title: s.title, type: s.type })),
        ...(saved.removed?.length ? { removedBuiltScenes: saved.removed.map((s) => s.title), note: "Scenes of the earlier list that are not in this one were removed, including the built ones named here." } : {}),
        estimatedSec: Math.round((words / 150) * 60),
        chapterTargetSec: chapter.targetDurationSec,
      };
    },
  }),

  // ---------- A story's cast ----------
  defineTool({
    name: "cast_save",
    description: `Save the card of one of the story's cast: one of the person's Grease Pencil files, by its asset id. The card gives its name, its role, which drawing is which mouth shape, its blink, and the looks and animations shots may ask for. The mouth shapes: ${Object.entries(MOUTH_GUIDE).map(([k, v]) => `${k}: ${v}`).join("; ")}. A drawing is named by its layer and the frame number it is on. Saving a changed card takes the person's approval of it back.`,
    writers: ["foundation"],
    input: z.object({ assetId: z.string(), card: CastCardSchema.omit({ approved: true }) }),
    handler: (ctx, { assetId, card }) => {
      scopeOf(ctx, ["foundation"]);
      const asset = listAssets(ctx.studio, ctx.projectId, "drawing").find((a) => a.id === assetId);
      if (!asset) throw new ToolRefusal(`There is no Grease Pencil file with the id "${assetId}" in this video. cast_list gives the ids.`);
      const before = cardOf(asset);
      // The person chooses voices; a run may fill in an empty one and nothing more.
      const voice = before?.voice || card.voice;
      const saved = saveCard(ctx.studio, assetId, { ...card, voice });
      if (!saved.ok) return { saved: false, problems: saved.problems };
      pushSharedDetails(ctx.studio, assetId);
      return { saved: true, name: saved.card.name, role: saved.card.role, looks: looksOf(saved.card), animations: Object.keys(saved.card.moves), mouthShapes: saved.card.mouth ? Object.keys(saved.card.mouth.shapes) : [], note: "The person looks at the sheet and approves the card." };
    },
  }),

  defineTool({
    name: "cast_draw",
    description:
      "Draw the cast member your run is drawing: a Python file whose build(d) draws it with Grease Pencil, as the drawing guide says; or, when the task says to build it in 3D, whose build(c) builds it with the 3D cast kit, as the 3D cast guide says. The studio runs it in Blender and keeps it in the video's cast, with a card filled in from the drawing that waits for the person's approval. Answers with problems to fix, or with pictures of the whole figure and of every drawing of every layer that swaps. Saving again draws a new version.",
    writers: ["foundation"],
    input: z.object({
      name: z.string().describe("The name the task gives"),
      code: z.string().min(40).describe("The whole Python file, defining build(d)"),
      description: z.string().max(600).optional().describe("For the card: who this is and how they talk, or what it is, in two sentences"),
    }),
    handler: async (ctx, { name, code, description }) => {
      const run = scopeOf(ctx, ["foundation"]);
      const own = castOfTarget(run.targetId);
      if (!own) throw new ToolRefusal("This run is not drawing a cast member. Only a run the person started to draw one may call cast_draw.");
      if (own.toLowerCase() !== name.trim().toLowerCase()) throw new ToolRefusal(`This run draws "${own}" and nothing else. Save it under that name.`);
      const request = run.payload.cast;
      const result = await drawCastMember(ctx.studio, ctx.projectId, { name: own, role: request?.role ?? "character", code, description, brief: request?.brief, from: request?.from, ...(request?.form === "3d" ? { form: "3d" as const } : {}), createdBy: run.agent });
      if (!result.saved) return { saved: false, problems: result.problems, ...(result.warnings?.length ? { warnings: result.warnings } : {}) };
      let images: { file: string; caption: string }[] = [];
      let note = "Look at every picture. Fix what is wrong and save again; when it is right, you are done. The person approves the card.";
      try {
        images = await castSheetStrips(ctx.studio, result.asset.id);
      } catch (err) {
        note = `It is saved, but its pictures could not be drawn here: ${(err as Error).message} Check the code against the guide once more instead.`;
      }
      return {
        saved: true,
        version: result.version,
        name: result.card.name,
        role: result.card.role,
        ...(result.card.form === "3d"
          ? { form: "3d", sizeM: puppetOf(drawingInfo(result.asset)!, result.card)?.size, looks: looksOf(result.card), moves: Object.keys(result.card.moves), canLipSync: Boolean(result.card.rig?.mouth), blinks: Boolean(result.card.rig?.blink), ...(result.card.role === "set" ? { spots: result.card.spots } : {}) }
          : { heightM: mainObject(drawingInfo(result.asset)!, result.card.object)?.size[1], looks: Object.keys(result.card.looks), canLipSync: Boolean(result.card.mouth), blinks: Boolean(result.card.blink) }),
        ...(result.warnings.length ? { warnings: result.warnings } : {}),
        ...(result.staleScenes.length ? { shotsToRenderAgain: result.staleScenes.length } : {}),
        note,
        images,
      };
    },
  }),

  // ---------- Research ----------
  defineTool({
    name: "research_save",
    description:
      "Hand over what research found: the brief, and the things you propose the person adds to the video. Nothing is added by this call. The person sees each proposal with its address and your reason, and picks what is fetched. Saving again replaces the proposals they have not acted on.",
    writers: ["research"],
    input: ResearchInputSchema,
    handler: (ctx, input) => {
      const run = scopeOf(ctx, ["research"]);
      // The stand-in runner proposes addresses on this computer, where the tests keep their stand-in for the web.
      const { research, dropped } = saveResearch(ctx.studio, ctx.projectId, input, run.payload.notes ?? "", { allowLocal: ctx.studio.config.runner === "mock" });
      const open = research.items.filter((i) => i.status === "proposed");
      return {
        saved: true,
        version: research.version,
        proposed: open.length,
        ...(dropped.length ? { dropped, note: "The proposals named under \"dropped\" were not kept, for the reason given with each." } : {}),
        ...(open.some((i) => i.kind === "image" && !i.canShow) ? { lookOnly: open.filter((i) => i.kind === "image" && !i.canShow).map((i) => i.title), lookOnlyNote: "These pictures state no licence that allows showing them, so the person is told they are for looking at only." } : {}),
      };
    },
  }),

  // ---------- Building one scene ----------
  defineTool({
    name: "scene_save_spec",
    description:
      "Save your scene's spec: what the viewer sees, the things on screen, and the cues that tie motion to phrases of the narration. Returns the problems to fix, or the timing of every cue.",
    writers: ["scene"],
    input: z.object({ spec: SceneSpecSchema }),
    handler: async (ctx, { spec }) => {
      const run = scopeOf(ctx, ["scene"]);
      const { studio } = ctx;
      const scene = sceneOf(ctx, undefined, true);
      const approved = sceneNarration(studio, scene);
      const result = saveSpec(studio, scene.id, spec, run.agent, (s) => {
        const problems = [...checkSpecAssets(studio, ctx.projectId, s), ...checkNoCredits(s, run.payload.notes ?? "")];
        if (s.type !== scene.type) problems.push(`type: this scene is planned as "${scene.type}". You may not change its type.`);
        if (run.task !== "revise" && s.narration.trim() !== approved.trim()) {
          problems.push("narration: the person approved this scene's narration. Use it word for word; do not rewrite it.");
        }
        const planned = scene.plan.lines;
        if (run.task !== "revise" && planned?.length && JSON.stringify((s.lines ?? []).map((l) => [l.speaker.toLowerCase(), l.text])) !== JSON.stringify(planned.map((l) => [l.speaker.toLowerCase(), l.text]))) {
          problems.push('lines: keep the plan\'s lines as they are: the same speakers saying the same words, in the same order. Copy "lines" from the plan.');
        }
        for (const use of s.uses) {
          const shared = findShared(studio, ctx.projectId, use.name);
          if (!shared || !shared.currentVersion) problems.push(`uses: there is no shared component called "${use.name}". Use shared_list to see what exists.`);
        }
        return problems;
      });
      if (!result.ok) return { saved: false, problems: result.problems };
      const track = (await ensureVoice(studio, [scene.id], ctx.log)).get(scene.id)!;
      const fps = getProject(studio, ctx.projectId).fps;
      const cues = cueFrames(result.version.spec.cues, track, fps, await loadPronunciations(studio.config));
      const loose = cues.filter((c) => c.match !== "exact").map((c) => c.id);
      return {
        saved: true,
        version: result.version.version,
        codeFile: versionPaths(studio, getProject(studio, ctx.projectId), result.version).source,
        durationFrames: Math.max(1, Math.round(track.durationSec * fps)),
        cues: cues.map((c) => ({ id: c.id, startFrame: c.startFrame, startSec: Math.round(c.startSec * 100) / 100, match: c.match })),
        ...(loose.length ? { warning: `These cues could not be found word for word in the recording, so their timing is estimated: ${loose.join(", ")}. Use shorter phrases copied from the narration.` } : {}),
      };
    },
  }),
  defineTool({
    name: "scene_check",
    description:
      "Check your scene: its code is scanned for things that break renders and checked for errors (a Manim scene is run once without drawing, which also finds animations that miss their cue). Returns the problems, or none, and sometimes notes that do not need fixing.",
    writers: ["scene"],
    input: z.object({}),
    handler: async (ctx) => {
      scopeOf(ctx, ["scene"]);
      const scene = sceneOf(ctx, undefined, true);
      if (!scene.currentVersionId) throw new ToolRefusal("Save a spec with scene_save_spec first.");
      const problems = await checkScene(ctx.studio, scene.id, ctx.log);
      const notes = currentVersion(ctx.studio, getScene(ctx.studio, scene.id))?.checkNotes ?? [];
      return { ok: problems.length === 0, ...(problems.length ? { problems } : {}), ...(notes.length ? { notes } : {}) };
    },
  }),
  defineTool({
    name: "scene_stills",
    description:
      "Render still frames of your scene and look at them. Without arguments you get a moment after each cue and the end of the scene. A run gets a limited number of looks, and each answer says how many are left under \"looksLeft\". Look for overlap, text that is cut off or too small, things outside the frame, and motion that has not happened by its cue.",
    writers: ["scene"],
    input: z.object({
      frames: z.array(z.number().int().min(0)).max(8).optional(),
      cues: z.array(z.string()).max(8).optional().describe("Cue ids: a frame shortly after each"),
    }),
    handler: async (ctx, input) => {
      const run = scopeOf(ctx, ["scene"]);
      const { studio } = ctx;
      const scene = sceneOf(ctx, undefined, true);
      if (!scene.currentVersionId) throw new ToolRefusal("Save a spec with scene_save_spec first.");
      // The first look is part of building; each one after it is a fix round, and those are limited.
      const allowed = 1 + studio.config.studio.maxFixRounds;
      if (looksTaken(studio, run) >= allowed) {
        ctx.log(`The scene has had its ${allowed} looks at still frames, so no more are rendered in this run.`);
        return {
          rendered: false,
          looksLeft: 0,
          note: `You have looked at this scene ${allowed} times, which is every look a run gets. No more frames are rendered. Make only the fixes you are sure of, run scene_check, and hand the scene over with scene_submit. If something is still not right, say what in the summary so the person knows.`,
        };
      }
      const problems = await checkScene(studio, scene.id, ctx.log);
      if (problems.length) return { rendered: false, problems, note: "Fix these first; a scene that fails its check cannot be drawn. This did not use up a look." };
      const stills = await renderSceneStills(studio, scene.id, { frames: input.frames, cues: input.cues }, ctx.log);
      const p = projectPaths(studio, getProject(studio, ctx.projectId));
      const fps = getProject(studio, ctx.projectId).fps;
      const looksLeft = allowed - countLook(studio, run);
      return {
        rendered: true,
        looksLeft,
        ...(looksLeft === 0 ? { note: "This was your last look. Fix what you see here, run scene_check, and hand over with scene_submit without looking again." } : {}),
        images: stills.map((s) => ({ file: p.abs(s.file), caption: `frame ${s.frame} (${(s.frame / fps).toFixed(1)}s)` })),
      };
    },
  }),
  defineTool({
    name: "scene_previous_frame",
    description:
      "Look at the last frame of the scene before yours, when your scene continues or matches its picture (scene_get says so under \"startsFrom\"). It is the frame your scene begins on. Does not use up a look.",
    writers: ["scene"],
    input: z.object({}),
    handler: async (ctx) => {
      scopeOf(ctx, ["scene"]);
      const { studio } = ctx;
      const scene = sceneOf(ctx, undefined, true);
      const from = startsFrom(ctx, scene);
      const before = continuesFrom(studio, scene);
      if (!from || !before) return { exists: false, note: "Your scene starts a new picture (transition \"cut\"), so there is no frame to begin on." };
      if (!from.built) return { exists: false, endsOn: from.endsOn, note: "The scene before yours is not built yet, so there is no frame to look at. Start from what its \"endsOn\" says." };
      try {
        const prior = await sceneContext(studio, before.id, ctx.log);
        const project = getProject(studio, ctx.projectId);
        const last = prior.data.scenes[0]!.durationInFrames - 1;
        const out = path.join(projectPaths(studio, project).work, scene.id, "previous-frame");
        const data = { ...prior.data, assetBase: await studio.assetBase(project.slug) };
        const files = await rendererFor(prior.version.spec.type).stills({ ...prior, data }, [last], out, project.settings.quality.stillScale);
        return { exists: true, scene: from.scene, endsOn: from.endsOn, codeFile: from.codeFile, images: [{ file: files[0]!, caption: `The last frame of ${from.scene}: your first frame` }] };
      } catch (err) {
        return { exists: false, endsOn: from.endsOn, codeFile: from.codeFile, note: `The last frame of the scene before could not be drawn: ${(err as Error).message.split("\n")[0]} Start from its code and from what "endsOn" says.` };
      }
    },
  }),
  defineTool({
    name: "scene_submit",
    description:
      "Hand your scene over for rendering and the person's review. Call it once the check passes and the stills look right. The scene is checked again; if anything fails you get the problems back instead.",
    writers: ["scene"],
    input: z.object({ summary: z.string().min(10).max(600).describe("What you built or changed, in a sentence or two, for the person reviewing it") }),
    handler: async (ctx, { summary }) => {
      scopeOf(ctx, ["scene"]);
      const { studio } = ctx;
      const scene = sceneOf(ctx, undefined, true);
      const version = currentVersion(studio, scene);
      if (!version) throw new ToolRefusal("Save a spec with scene_save_spec first.");
      const problems = await checkScene(studio, scene.id, ctx.log);
      if (problems.length) return { submitted: false, problems };
      updateVersion(studio, version.id, { summary });
      studio.emit("scene.submitted", { projectId: ctx.projectId, targetId: scene.id });
      return { submitted: true, note: "The scene will now be rendered and shown to the person. You are done." };
    },
  }),
  defineTool({
    name: "shared_request",
    description:
      'Ask for a shared component that does not exist yet, when your scene needs something that other scenes will need too. In a 3D scene, ask for a 3D model to be built in Blender with kind "model", saying in "why" what the object is, its parts and its animations. The person decides. Carry on by drawing it inside your own scene for now.',
    writers: ["scene"],
    input: z.object({ name: z.string().regex(SHARED_NAME), why: z.string().min(10), kind: z.enum(["component", "model"]).default("component") }),
    handler: (ctx, { name, why, kind }) => {
      scopeOf(ctx, ["scene"]);
      const scene = sceneOf(ctx, undefined, true);
      if (kind === "model" && !modelBuilding(ctx.studio).ready) throw new ToolRefusal("No 3D model can be built on this computer. Build the object inside your own scene.");
      requestShared(ctx.studio, ctx.projectId, scene.id, name, why, kind);
      return { recorded: true };
    },
  }),
];

export const TOOLS: readonly ToolDef[] = tools;
export const SCENE_TYPE_LIST = SCENE_TYPES;

/** Call a tool by name, the way the MCP server and the mock runner both do. Refusals come back as data. */
export async function callTool(ctx: ToolContext, name: string, rawInput: unknown): Promise<{ ok: boolean; output: Record<string, unknown>; images: { file: string; caption: string }[] }> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return { ok: false, output: { error: `There is no tool called "${name}".` }, images: [] };
  const parsed = tool.input.safeParse(rawInput ?? {});
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i: { path: PropertyKey[]; message: string }) => `${i.path.join(".") || "(input)"}: ${i.message}`);
    return { ok: false, output: { error: "The input is not valid.", problems: issues }, images: [] };
  }
  try {
    if (tool.writers) scopeOf(ctx, tool.writers);
    const { images, ...output } = await tool.handler(ctx, parsed.data);
    return { ok: true, output, images: images ?? [] };
  } catch (err) {
    if (err instanceof ToolRefusal) return { ok: false, output: { refused: err.message }, images: [] };
    return { ok: false, output: { error: (err as Error).message }, images: [] };
  }
}
