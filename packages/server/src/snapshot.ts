import fs from "node:fs";
import { listRenders, scenesChangedSince } from "@studio/core/studio/assemble";
import type { Studio } from "@studio/core/studio/studio";
import { referenceKeyframes } from "@studio/core/studio/assets/keyframes";
import { type Asset, assetUsage, findAsset, listAssets, listProjectReferences, listSceneReferences } from "@studio/core/studio/store/assets";
import { listChapters } from "@studio/core/studio/store/chapters";
import { chapterStyleId, isShortVideo, MAX_STYLES, sceneStyleId, usedStyles } from "@studio/core/studio/store/styles";
import { listDocuments, readDocument } from "@studio/core/studio/store/documents";
import { filmStyle } from "@studio/core/studio/model/filmStyle";
import { redoLookInfo } from "@studio/core/studio/redoLook";
import { reopenInfo } from "@studio/core/studio/reopen";
import { getResearch, researchHome, researchInfo, researchPending } from "@studio/core/studio/research";
import { getThumbnail } from "@studio/core/studio/thumbnail";
import { PACES, VOICES } from "@studio/core/studio/voices";
import { CLIP_MAX_SEC, CLIP_MIN_SEC, cloneEngines, cloneId, listClones } from "@studio/core/studio/clones";
import { generatedInfo, IMAGE_ASPECTS, imageStatus } from "@studio/core/studio/images";
import { photoInfo, photoStatus } from "@studio/core/studio/photos";
import { soundInfo, soundStatus } from "@studio/core/studio/sound/described";
import { documentInfo, documentUse, pageThumbnail } from "@studio/core/studio/documents";
import { linkInfo } from "@studio/core/studio/links";
import { getYouTubeDetails } from "@studio/core/studio/youtube";
import { getRetentionCheck } from "@studio/core/studio/retention";
import { answerStatus } from "@studio/core/studio/answer";
import { coherenceStatus } from "@studio/core/studio/coherence";
import { approvedScript, changedChapters, pendingScript, scriptFirst, scriptFromScenes } from "@studio/core/studio/script";
import { ownScriptView } from "@studio/core/studio/ownScript";
import { FONTS, PALETTE_USE, PALETTES, paletteWarnings } from "@studio/core/studio/model/project";
import { is3d } from "@studio/core/studio/model/scene";
import { blenderOnly, ENGINE_LABELS, engineSwitch, sceneTypesFor, threeTypeFor } from "@studio/core/studio/settings";
import { sceneSettings } from "@studio/core/studio/store/settingsLayers";
import { getProject, listProjects, longVideoOf, projectPaths, videoStarted, type Project } from "@studio/core/studio/store/projects";
import { listRuns } from "@studio/core/studio/store/runs";
import { continuesFrom, getScene, getVersion, listReviews, listScenes, listVersions, readSource, sceneLabel, sceneLines, sceneNarration, versionByNumber, versionPaths, type Scene, type SceneVersion } from "@studio/core/studio/store/scenes";
import { compareVersions } from "@studio/core/studio/scenes/compare";
import { EXPORT_FORMATS, exportSize, listExports, type ExportFormat } from "@studio/core/studio/export";
import { characterInfo, listShared, listSharedRequests, readShared, sharedVersions, type SharedAsset } from "@studio/core/studio/store/shared";
import { modelBuilding, modelPlan, partsToBuild } from "@studio/core/studio/models3d";
import { castDrawing, castOfTarget, drawnFrom } from "@studio/core/studio/castDraw";
import { characterMade, charactersOpen, listCharacters } from "@studio/core/studio/characters";
import { castPlan } from "@studio/core/studio/scriptCast";
import { getVoiceTrack } from "@studio/core/studio/voice";
import { getLanguageTrack } from "@studio/core/studio/dub";
import { LANGUAGES } from "@studio/core/studio/model/language";
import { listTranslations, textHash } from "@studio/core/studio/translations";
import { cardOf, cardProblems, castSheet, drawingInfo, MOUTH_GUIDE } from "@studio/core/studio/cartoon";
import type { ModelInfo } from "@studio/core/studio/assets/gltf";
import { modelThumbnail } from "@studio/core/studio/renderers/modelPreview";
import { availableSceneTypes, unavailableSceneTypes } from "@studio/core/studio/renderers/registry";
import { SCENE_TYPE_GUIDE } from "@studio/core/studio/tools/index";
import { storyWords, type Orchestrator } from "@studio/core/studio/workflow";
import { assetSources, getGroup, groupLibrary, groupVideos, listGroups, type Group } from "@studio/core/studio/store/groups";
import { bumperAsset, channelGroupIds, channelLibrary, channelVideoIds, findChannelLibrary, getChannel, listChannels, usableAsBumper, type BumperSlot, type Channel } from "@studio/core/studio/store/channels";
import { channelOfVideo, firstChannelId } from "@studio/core/studio/store/settingsLayers";
import { FROM_SCENES_MAX, keptSources, sourceScenes } from "@studio/core/studio/fromScenes";
import { FROM_LONG_VIDEO, holdsLook, lookOf } from "@studio/core/studio/shortLook";
import { SHORT_MAX_SEC, SHORT_MIN_SEC, SHORTS_MAX_COUNT, shortsOf } from "@studio/core/studio/shorts";

/** Turns a path inside a project folder into the URL the GUI loads it from. The time stamp defeats stale caches. */
export function fileUrl(studio: Studio, project: Project, relative: string | null | undefined): string | null {
  if (!relative) return null;
  const abs = projectPaths(studio, project).abs(relative);
  if (!fs.existsSync(abs)) return null;
  return `/files/${encodeURIComponent(project.slug)}/${relative.split("/").map(encodeURIComponent).join("/")}?t=${Math.round(fs.statSync(abs).mtimeMs)}`;
}

function versionView(studio: Studio, project: Project, v: SceneVersion) {
  const p = projectPaths(studio, project);
  const paths = versionPaths(studio, project, v);
  const clips = studio.db.all<{ quality: string; path: string }>("SELECT quality, path FROM clips WHERE scene_version_id = ?", [v.id]);
  const track = v.voiceTrackId ? getVoiceTrack(studio, v.voiceTrackId) : undefined;
  return {
    id: v.id,
    version: v.version,
    createdBy: v.createdBy,
    createdAt: v.createdAt,
    summary: v.summary,
    checkProblems: v.checkProblems,
    checkNotes: v.checkNotes,
    durationSec: track?.durationSec ?? null,
    stills: v.stills.map((s) => ({ frame: s.frame, url: fileUrl(studio, project, s.file) })).filter((s) => s.url),
    reviewUrl: fileUrl(studio, project, p.rel(paths.review("preview"))),
    hasClip: clips.length > 0,
  };
}

function startsFromView(studio: Studio, scene: Scene) {
  const before = continuesFrom(studio, scene);
  if (!before) return null;
  // Until the scene before is built, this one waits for its last frame.
  const waiting = (scene.status === "planned" || scene.status === "spec_ready") && (before.status === "planned" || before.status === "spec_ready" || before.status === "in_production");
  return { id: before.id, label: sceneLabel(studio, before), title: before.title, endsOn: before.plan.endsOn ?? "", waiting };
}

export function sceneCard(studio: Studio, project: Project, scene: Scene) {
  const versions = listVersions(studio, scene.id);
  const current = versions.find((v) => v.id === scene.currentVersionId);
  return {
    id: scene.id,
    chapterId: scene.chapterId,
    label: sceneLabel(studio, scene),
    title: scene.title,
    type: scene.type,
    /** The style the scene is made in, and whether that is its own rather than its chapter's. */
    style: sceneStyleId(studio, scene, project),
    ownStyle: scene.filmStyle ?? null,
    status: scene.status,
    reason: scene.staleReason,
    narration: sceneNarration(studio, scene),
    /** For a shot of a story: who says what, in order. */
    lines: sceneLines(studio, scene),
    visualIdea: scene.plan.visualIdea ?? "",
    /** The scene's last frame as planned, and how its picture picks up from the scene before. */
    endsOn: scene.plan.endsOn ?? "",
    transition: scene.plan.transition ?? "cut",
    /** The scene whose last frame this one starts from, when its picture continues or matches. */
    startsFrom: startsFromView(studio, scene),
    purpose: scene.plan.purpose ?? "",
    /** The pages of the project's documents this scene's facts come from. */
    sources: (scene.plan.sources ?? []).map((ref) => {
      const doc = findAsset(studio, project.id, ref.assetId);
      const url = doc ? fileUrl(studio, project, doc.path) : null;
      const link = doc ? linkInfo(doc) : undefined;
      // A linked article is checked where it was published; a PDF opens at the page.
      return { ...ref, label: doc?.label ?? "(removed)", url: link && link.kind !== "pdf" ? link.url : url && doc?.mime === "application/pdf" ? `${url}#page=${ref.page}` : url };
    }),
    version: current?.version ?? null,
    /** The shared parts its code draws, by name. */
    uses: (current?.spec.uses ?? []).map((u) => u.name),
    approvedVersion: versions.find((v) => v.id === scene.approvedVersionId)?.version ?? null,
    current: current ? versionView(studio, project, current) : null,
  };
}

/** A Grease Pencil file as the GUI shows it: its objects and layers, what its card says, and what is wrong with the card. */
export function drawingView(asset: Asset) {
  const info = drawingInfo(asset);
  if (!info) return null;
  const card = cardOf(asset) ?? null;
  return {
    blender: info.savedWith,
    converted: info.converted,
    fps: info.fps,
    objects: info.objects.map((o) => ({ name: o.name, layers: o.layers.map((l) => ({ name: l.name, frames: l.frames })), swaps: o.swaps, size: o.size })),
    actions: info.actions,
    spots: info.spots,
    warnings: info.warnings,
    card,
    problems: card ? cardProblems(card, info) : ["This file has no Grease Pencil object to put on a stage."],
    /** For one Claude drew: which version it is, what it was asked to be, and the shared part it was drawn after. */
    drawn: drawnFrom(asset) ? { version: drawnFrom(asset)!.version, brief: drawnFrom(asset)!.brief, from: drawnFrom(asset)!.from ?? null } : null,
  };
}

/** The pictures a cast member is approved from, each with an address the GUI can show. */
export async function castSheetView(studio: Studio, assetId: string) {
  const asset = listAssetsById(studio, assetId);
  const project = getProject(studio, asset.projectId);
  const p = projectPaths(studio, project);
  const pictures = await castSheet(studio, assetId);
  return { pictures: pictures.map((pic) => ({ url: fileUrl(studio, project, p.rel(pic.file)), caption: pic.caption, layer: pic.layer ?? null, frame: pic.frame ?? null })), mouthGuide: MOUTH_GUIDE };
}

/** The frames of a reference video worth looking at, as the GUI loads them. */
export async function assetKeyframes(studio: Studio, assetId: string, max?: number) {
  const asset = listAssetsById(studio, assetId);
  const project = getProject(studio, asset.projectId);
  const p = projectPaths(studio, project);
  const result = await referenceKeyframes(studio, assetId, { max });
  return {
    durationSec: result.durationSec,
    sheetUrl: result.sheet ? fileUrl(studio, project, p.rel(result.sheet)) : null,
    keyframes: result.keyframes.map((k) => ({ index: k.index, atSec: k.atSec, shotStartSec: k.shotStartSec, shotEndSec: k.shotEndSec, url: fileUrl(studio, project, p.rel(k.file)) })),
  };
}

function listAssetsById(studio: Studio, assetId: string) {
  const row = studio.db.get<{ project_id: string }>("SELECT project_id FROM assets WHERE id = ?", [assetId]);
  const asset = row ? findAsset(studio, row.project_id, assetId) : undefined;
  if (!asset) throw new Error(`No asset with the id "${assetId}"`);
  return asset;
}

/** The references attached to one scene, each with the picture the person picked. */
async function sceneReferences(studio: Studio, project: Project, sceneId: string) {
  const p = projectPaths(studio, project);
  const out = [];
  for (const ref of listSceneReferences(studio, sceneId)) {
    const asset = findAsset(studio, project.id, ref.assetId);
    let pictureUrl: string | null = null;
    try {
      if (asset?.kind === "image") pictureUrl = fileUrl(studio, project, asset.path);
      else if (asset?.kind === "video") {
        const frames = (await referenceKeyframes(studio, asset.id, { include: ref.atSec != null ? [ref.atSec] : [] })).keyframes;
        const frame = frames.find((k) => k.asked) ?? frames[0];
        if (frame) pictureUrl = fileUrl(studio, project, p.rel(frame.file));
      }
    } catch {
      // A clip that cannot be read still shows as a reference, without its picture.
    }
    out.push({ ...ref, label: asset?.label ?? "(removed)", kind: asset?.kind ?? "other", pictureUrl });
  }
  return out;
}

/** Everything the scene page shows: every version, the spec, the code, and what was said in review. */
export async function sceneDetail(studio: Studio, sceneId: string) {
  const scene = getScene(studio, sceneId);
  const project = getProject(studio, scene.projectId);
  const versions = listVersions(studio, scene.id);
  const current = versions.find((v) => v.id === scene.currentVersionId);
  return {
    ...sceneCard(studio, project, scene),
    spec: current?.spec ?? null,
    code: current ? (readSource(studio, project, current) ?? null) : null,
    versions: versions.map((v) => versionView(studio, project, v)).reverse(),
    reviews: listReviews(studio, "scene", scene.id).reverse(),
    runs: listRuns(studio, project.id, { targetId: scene.id, limit: 20 }),
    references: await sceneReferences(studio, project, scene.id),
    /** For a 3D scene written for the other family of engine than its settings now ask for: the engine to build it again for. */
    engineSwitch: engineSwitch(studio, scene) ? (is3d(scene.type) ? ENGINE_LABELS[sceneSettings(studio, scene.id).three.engine] : "Blender") : null,
    engine: is3d(scene.type) ? ENGINE_LABELS[scene.type === "r3f" ? "three" : sceneSettings(studio, scene.id).three.engine === "blender-eevee" ? "blender-eevee" : "blender-cycles"] : null,
  };
}

/** Two versions of a scene next to each other: what each looks like, and what differs. */
export function sceneComparison(studio: Studio, sceneId: string, a: number, b: number) {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1) throw new Error("Name the two versions to compare by their numbers.");
  const scene = getScene(studio, sceneId);
  const project = getProject(studio, scene.projectId);
  const comparison = compareVersions(studio, sceneId, a, b);
  return {
    ...comparison,
    versions: [versionView(studio, project, versionByNumber(studio, sceneId, comparison.before)), versionView(studio, project, versionByNumber(studio, sceneId, comparison.after))],
  };
}

/** A video as a list shows it, with the Shorts that live inside it, so a list can show them beneath it. */
function videoSummary(studio: Studio, p: Project) {
  return { ...summaryOf(studio, p), shortList: p.shortOf ? [] : shortsOf(studio, p.id).map((s) => summaryOf(studio, s)) };
}

function summaryOf(studio: Studio, p: Project) {
  const scenes = listScenes(studio, p.id);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    stage: p.stage,
    /** "story" for a cartoon told with the person's drawings, "explainer" for every other video. */
    mode: p.mode,
    aspect: p.aspect,
    targetDurationSec: p.targetDurationSec,
    updatedAt: p.updatedAt,
    groupId: p.groupId,
    /** For a Short: the video it was planned from, and the angle it takes. */
    shortOf: p.shortOf,
    shortIdea: p.shortIdea,
    /** How many Shorts live inside this video. */
    shortCount: p.shortOf ? 0 : shortsOf(studio, p.id).length,
    /** For a long video made Short first: "waiting" for its outline, or "held" while only its Shorts are made. */
    shortFirst: p.shortFirst,
    archivedAt: p.archivedAt,
    /** What the backlog keeps: the person's notes, the date they want it out, and its place in the list. */
    notes: p.notes,
    targetDate: p.targetDate,
    planOrder: p.planOrder,
    createdAt: p.createdAt,
    /** Where the video stands, as the backlog says it: an idea, ready to start, in production, or finished. */
    plan: (p.stage === "done" ? "finished" : videoStarted(studio, p) ? "production" : p.planStatus) as "idea" | "ready" | "production" | "finished",
    scenes: scenes.length,
    approved: scenes.filter((s) => s.status === "approved").length,
    /** Scenes rendered and waiting for the person. */
    toReview: scenes.filter((s) => s.status === "needs_review").length,
    /** False while nothing has been written or asked for yet: the video waits for its files and a first start. */
    started: videoStarted(studio, p),
  };
}

/** Where a video stands for the Today page: waiting for the person, being worked on by Claude, or neither. */
export type TodayState = "yours" | "working" | "paused" | "idle" | "done";

/** What each stage hands the person when it is ready, in the words the Today page uses. */
const READY_WORDS: Record<string, string> = {
  outline: "Outline ready to read",
  script: "Script ready to read",
  bible: "Style guide ready to look at",
  models: "3D models ready to look at",
  foundation: "Shared parts ready to look at",
  chapters: "Scene lists ready to read",
  scenes: "Scenes ready to approve",
  assembly: "Final video ready to watch",
};
const WORKING_WORDS: Record<string, string> = {
  outline: "Writing the outline",
  script: "Writing the script",
  bible: "Writing the style guide",
  models: "Building the 3D models",
  foundation: "Building the shared parts",
  chapters: "Writing the scene lists",
  scenes: "Building scenes",
  assembly: "Putting the video together",
};
/** The page of a video that each stage is reviewed on. */
const STAGE_PAGE: Record<string, string> = { outline: "outline", script: "script", bible: "bible", models: "models", foundation: "shared", chapters: "chapters", scenes: "scenes", assembly: "video", done: "publish" };

/**
 * Every video and Short under way, each with the one thing it needs next and the page that
 * does it, so Home can lead with what waits for the person and what Claude is busy with.
 */
export function todayList(studio: Studio, orchestrator: Orchestrator) {
  const videos = listProjects(studio).flatMap((p) => [p, ...shortsOf(studio, p.id)]);
  return videos.map((p) => {
    const scenes = listScenes(studio, p.id);
    const toReview = scenes.filter((s) => s.status === "needs_review").length;
    const started = videoStarted(studio, p);
    const long = p.shortOf ? getProject(studio, p.shortOf) : undefined;
    let state: TodayState = "idle";
    let what = "Not started yet";
    let page = "brief";
    if (p.stage === "done") {
      state = "done";
      what = "Finished";
      page = "publish";
    } else if (started) {
      const status = orchestrator.stageStatus(p.id);
      const listsToApprove = listChapters(studio, p.id).filter((c) => c.status === "script_review").length;
      page = STAGE_PAGE[p.stage] ?? "brief";
      if (toReview > 0) {
        state = "yours";
        what = toReview === 1 ? "1 scene ready to watch" : `${toReview} scenes ready to watch`;
        page = "scenes";
      } else if (listsToApprove > 0 && (p.stage === "scenes" || p.stage === "chapters")) {
        state = "yours";
        what = listsToApprove === 1 ? "A scene list is ready to read" : `${listsToApprove} scene lists are ready to read`;
        page = p.stage === "chapters" ? "chapters" : "scenes";
      } else if (status.running > 0) {
        state = "working";
        what = WORKING_WORDS[p.stage] ?? "Working";
      } else if (!status.waitingOn.length) {
        state = "yours";
        what = READY_WORDS[p.stage] ?? "Ready for you";
      } else if (p.shortFirst === "held") {
        state = "paused";
        what = "On hold while its Shorts are made";
      } else {
        state = "paused";
        what = status.waitingOn[0]!;
      }
      if (p.mode === "story") what = storyWords(what);
    }
    return {
      slug: p.slug,
      title: p.title,
      mode: p.mode,
      aspect: p.aspect,
      stage: p.stage,
      channelId: channelOfVideo(studio, p.id),
      groupId: p.groupId,
      shortOf: long ? { slug: long.slug, title: long.title } : null,
      state,
      what,
      page,
      toReview,
      scenes: scenes.length,
      approved: scenes.filter((s) => s.status === "approved").length,
      updatedAt: p.updatedAt,
    };
  });
}

/** The videos, or with `archived` the ones that were put away. */
export function projectList(studio: Studio, archived = false) {
  return listProjects(studio, { archived }).map((p) => videoSummary(studio, p));
}

function groupSummary(studio: Studio, group: Group) {
  const videos = groupVideos(studio, group.id, { shorts: true });
  const library = studio.db.get<{ id: string }>("SELECT id FROM projects WHERE group_id = ? AND kind = 'library'", [group.id]);
  return {
    ...group,
    /** The long videos. Shorts are counted apart: each lives inside one of these. */
    videos: videos.filter((v) => !v.shortOf).length,
    /** Of those, the stories: a project can hold both kinds, and each mode counts its own. */
    stories: videos.filter((v) => !v.shortOf && v.mode === "story").length,
    shorts: videos.filter((v) => v.shortOf).length,
    sharedAssets: library ? listAssets(studio, library.id).length : 0,
    updatedAt: [group.updatedAt, ...videos.map((v) => v.updatedAt)].sort().at(-1)!,
  };
}

/** The projects, each with how much is in it. */
export function groupList(studio: Studio) {
  return listGroups(studio).map((g) => groupSummary(studio, g));
}

function channelSummary(studio: Studio, channel: Channel) {
  const library = findChannelLibrary(studio, channel.id);
  const assets = library ? listAssets(studio, library.id) : [];
  const bumper = (slot: BumperSlot) => {
    const a = bumperAsset(studio, channel, slot);
    return a && library ? { id: a.id, label: a.label || a.originalName, kind: a.kind, durationSec: a.durationSec, url: fileUrl(studio, library, a.path) } : null;
  };
  return {
    ...channel,
    /** The first channel holds the videos in no project, and cannot be removed. */
    first: channel.id === firstChannelId(studio),
    projects: channelGroupIds(studio, channel.id).length,
    videos: channelVideoIds(studio, channel.id).length,
    assets: assets.length,
    intro: bumper("intro"),
    outro: bumper("outro"),
  };
}

/** The channels, each with how much is in it. */
export function channelList(studio: Studio) {
  return listChannels(studio).map((c) => channelSummary(studio, c));
}

/** One channel: its projects, its assets, and what its intro and outro can be made from. */
export function channelSnapshot(studio: Studio, idOrSlug: string) {
  const channel = getChannel(studio, idOrSlug);
  const library = channelLibrary(studio, channel.id);
  return {
    channel: channelSummary(studio, channel),
    librarySlug: library.slug,
    groups: listGroups(studio).filter((g) => g.channelId === channel.id).map((g) => groupSummary(studio, g)),
    /** The channel's pictures and clips, any of which can open or close its videos. */
    bumperChoices: listAssets(studio, library.id).filter(usableAsBumper).map((a) => ({ id: a.id, label: a.label || a.originalName, kind: a.kind, durationSec: a.durationSec, url: fileUrl(studio, library, a.path) })),
    channels: listChannels(studio).map((c) => ({ id: c.id, slug: c.slug, name: c.name })),
  };
}

/** A built 3D model as the shared-parts tab shows it. */
function modelPlanView(studio: Studio, project: Project) {
  if (project.mode === "story") return { models: [], problems: [], leftOut: [], canChoose: false, beforeParts: false };
  const plan = modelPlan(studio, project.id);
  return {
    models: plan.models.map((m) => ({ name: m.name, describe: m.describe, parts: m.parts, animations: m.animations, reused: plan.reused.find((r) => r.name === m.name)?.label ?? null })),
    problems: plan.problems,
    /** Named by the script and left off the build list by the person. */
    leftOut: plan.leftOut.map((m) => ({ name: m.name, describe: m.describe })),
    /** Until the shared parts are built, models can be left out and put back. */
    canChoose: ["outline", "script", "bible", "models"].includes(project.stage),
    /** At the 3D models stage with shared parts still to build: approving the list starts the builds, and they are approved with the shared parts. */
    beforeParts: partsToBuild(studio, project.id),
  };
}

function builtModelView(studio: Studio, project: Project, part: SharedAsset) {
  const asset = part.assetId ? findAsset(studio, project.id, part.assetId) : undefined;
  const model = asset?.meta.model as ModelInfo | undefined;
  return {
    assetId: asset?.id ?? null,
    parts: model ? model.parts.filter((p) => p.parent !== null).map((p) => p.name) : [],
    animations: model ? model.animations.map((a) => ({ name: a.name, durationSec: a.durationSec })) : [],
    triangles: model?.triangles ?? null,
    size: model?.size ?? null,
    warnings: model?.warnings ?? [],
    /** Where an approved model can go: every video of the project, or of the channel. */
    shareTo: { project: Boolean(project.groupId), channel: channelOfVideo(studio, project.id) !== null },
    /** The scenes that load it. */
    usedBy: asset ? assetUsage(studio, asset.id).length : 0,
  };
}

/** One project: its videos, and where its shared assets are kept. */
export function groupSnapshot(studio: Studio, idOrSlug: string) {
  const group = getGroup(studio, idOrSlug);
  const channel = getChannel(studio, group.channelId);
  return {
    group: groupSummary(studio, group),
    /** The channel the project is in, and the channels it could be moved to. */
    channel: { id: channel.id, slug: channel.slug, name: channel.name },
    channels: listChannels(studio).map((c) => ({ id: c.id, slug: c.slug, name: c.name })),
    /** The slug its shared assets are added under, with the same requests as a video's own files. */
    librarySlug: groupLibrary(studio, group.id).slug,
    videos: groupVideos(studio, group.id).map((v) => videoSummary(studio, v)),
    runner: studio.config.runner,
    shortLimits: { maxCount: SHORTS_MAX_COUNT, minSec: SHORT_MIN_SEC, maxSec: SHORT_MAX_SEC },
  };
}

/** Where a video can take files from, each with the files it does not hold yet. */
export function sourceList(studio: Studio, idOrSlug: string) {
  return assetSources(studio, getProject(studio, idOrSlug).id).map((s) => ({
    slug: s.project.slug,
    name: s.name,
    group: s.group,
    shared: s.project.kind === "library",
    near: s.near,
    assets: s.assets.map((a) => ({ id: a.id, label: a.label, kind: a.kind, url: a.kind === "image" ? fileUrl(studio, s.project, a.path) : null })),
  }));
}

/** One project, whole: what the GUI redraws from whenever something changes. */
function scriptRevision(studio: Studio, project: Project) {
  const approved = approvedScript(studio, project.id);
  const pending = pendingScript(studio, project.id);
  const scenes = listScenes(studio, project.id);
  return {
    // A video made without a script stage can be changed too: its narration is put together as its script first.
    canRevise: (approved !== undefined || (project.mode !== "story" && scenes.some((s) => s.plan.narration?.trim()))) && project.stage !== "script" && project.stage !== "done",
    /** The script is put together from the scene lists when the person first asks for a change. */
    fromScenes: approved === undefined,
    approvedVersion: approved?.version ?? null,
    pending: pending
      ? { version: pending.version, recut: changedChapters(listChapters(studio, project.id), approved!.markdown, pending.markdown).filter((c) => scenes.some((s) => s.chapterId === c.id)).map((c) => c.position) }
      : null,
  };
}

export function projectSnapshot(studio: Studio, orchestrator: Orchestrator, idOrSlug: string) {
  const project = getProject(studio, idOrSlug);
  const refs = new Map(listProjectReferences(studio, project.id).map((r) => [r.assetId, r]));
  const documents = listDocuments(studio, project.id);
  const latest = (kind: string) => {
    const doc = documents.filter((d) => d.kind === kind).at(-1);
    if (!doc) return null;
    return { id: doc.id, version: doc.version, status: doc.status, markdown: readDocument(studio, doc), notes: listReviews(studio, "document", doc.id).map((r) => r.notes).filter(Boolean) };
  };
  const scenes = listScenes(studio, project.id);
  const renders = listRenders(studio, project.id);
  const shared = new Set(
    studio.db
      .all<{ asset_id: string | null }>("SELECT c.asset_id FROM asset_copies c JOIN assets a ON a.id = c.source_asset_id JOIN projects p ON p.id = a.project_id WHERE c.project_id = ? AND p.kind = 'library'", [project.id])
      .map((r) => r.asset_id),
  );
  const group = project.groupId ? getGroup(studio, project.groupId) : null;
  const shortOf = longVideoOf(studio, project);
  const channelId = project.kind === "video" ? channelOfVideo(studio, project.id) : null;
  const channel = channelId ? getChannel(studio, channelId) : null;
  return {
    project,
    /** The channel the video is in: its project's, or the first channel for a video in no project. */
    channel: channel ? { id: channel.id, slug: channel.slug, name: channel.name } : null,
    /** The project this video is grouped under, and the projects it could be moved to. */
    group: group ? { id: group.id, slug: group.slug, name: group.name } : null,
    groups: listGroups(studio).map((g) => ({ id: g.id, slug: g.slug, name: g.name })),
    /** For a Short: the video it was planned from. */
    shortOf: shortOf ? { slug: shortOf.slug, title: shortOf.title, archived: Boolean(shortOf.archivedAt) } : null,
    /** The Shorts planned from this video. */
    shorts: shortsOf(studio, project.id).map((p) => videoSummary(studio, p)),
    /** For a long video: what its Shorts can take of its look. For a Short that uses that look: whether it has it yet. */
    look: shortOf ? { ready: lookOf(studio, shortOf.id).ready, parts: lookOf(studio, shortOf.id).parts, held: holdsLook(studio, project.id) } : { ...lookOf(studio, project.id), held: false },
    /** For a long video: its built scenes, which a Short can be built from. For a Short built that way: the scenes it came from. */
    sceneSources: shortOf ? [] : sourceScenes(studio, project.id).map((s) => ({ ...s, stillUrl: fileUrl(studio, project, s.still) })),
    fromScenes: keptSources(studio, project.id).map((s) => ({ n: s.n, label: s.label, title: s.title })),
    fromScenesMax: FROM_SCENES_MAX,
    shortLimits: { maxCount: SHORTS_MAX_COUNT, minSec: SHORT_MIN_SEC, maxSec: SHORT_MAX_SEC },
    /** False while nothing has been written or asked for yet. */
    started: videoSummary(studio, project).started,
    stage: orchestrator.stageStatus(project.id),
    /** Whether the outline can be reopened, or is, and what approving a new one would have written again. */
    reopen: reopenInfo(studio, project.id),
    /** Whether the style guide and shared parts can be made again in the video's style, keeping the script, and what that redoes. */
    redoLook: { ...redoLookInfo(studio, project.id), style: filmStyle(project.settings.theme.filmStyle).name },
    /** Set while work is on hold for Claude's usage limit. */
    usage: orchestrator.usagePause(),
    /** "mock" when the studio runs with the stand-in runner. */
    runner: studio.config.runner,
    /** What research proposed for this video, and whether Claude is searching now. */
    research: researchView(studio, project),
    /** The film styles the video is made in, its own first, and whether chapters and scenes may have their own (a Short is made in one). */
    filmStyles: {
      video: project.settings.theme.filmStyle,
      used: usedStyles(studio, project.id),
      max: MAX_STYLES,
      mixable: !isShortVideo(project),
      suggest: project.settings.styles.suggestPerChapter,
    },
    /** The designed thumbnail, when there is one, and whether one is being designed now. */
    thumbnail: thumbnailView(studio, project),
    /** The title, description and tags for uploading, once written. */
    youtube: getYouTubeDetails(studio, project.id) ?? null,
    /** Narration in more languages: which are chosen, and every scene's line in each. */
    languages: languagesView(studio, project, scenes),
    /** The script read against the retention guide: what would make a viewer leave, once checked. */
    retention: getRetentionCheck(studio, project.id) ?? null,
    /** The script read for whether its answer is good, once the person asked for it: whether it is out of date, or waits for the person's confirmation. */
    answer: answerStatus(studio, project.id),
    /** The whole narration read for how the chapters hang together, once every scene list was written, and whether the narration has changed since. */
    coherence: coherenceStatus(studio, project.id),
    /** AI-generated images: whether this video allows them, and whether one can be made now. Never the key itself. */
    images: { ...imageStatus(studio, project.id), aspects: IMAGE_ASPECTS },
    /** Photographs from Unsplash: whether they can be searched for now. Never the key itself. */
    photos: photoStatus(studio),
    /** Sound effects described in words: which model makes them here, and whether Freesound can be searched. Never the key itself. */
    sounds: soundStatus(studio),
    /** Who can narrate. */
    voices: {
      list: VOICES,
      paces: PACES,
      silent: studio.config.voice.engine === "mock",
      /** Voices the person cloned from a recording of themselves, each with the id that narrates through either engine. */
      clones: listClones(studio).map((c) => ({ ...c, id: cloneId(c.slug), chatterboxId: cloneId(c.slug, "chatterbox") })),
      /** Which cloning engines are installed here. */
      engines: cloneEngines(studio),
      clip: { minSec: CLIP_MIN_SEC, maxSec: CLIP_MAX_SEC },
    },
    /** What the look editor offers: ready-made colour schemes, fonts, and what each colour is for. */
    colours: { schemes: PALETTES, fonts: FONTS, use: PALETTE_USE, warnings: paletteWarnings(project.settings.theme.palette) },
    // 3D is one choice: which of its two types is offered follows the video's 3D engine.
    sceneTypes: (blenderOnly(studio, project.settings) ? sceneTypesFor(studio, project) : availableSceneTypes(studio).filter((t) => !is3d(t) || t === threeTypeFor(studio, project.settings.three.engine))).map((t) => ({ type: t, about: SCENE_TYPE_GUIDE[t] })),
    /** Every scene is made in Blender: asked for, and whether this computer can, with why not. */
    blenderOnly: project.settings.blenderOnly ? { on: blenderOnly(studio, project.settings), why: blenderOnly(studio, project.settings) ? null : "This video is set to be made only in Blender, but Blender is not set up on this computer, so it is made the usual way. Run: npm run setup:blender" } : null,
    /** Scene types this machine cannot build until something is installed. */
    missingSceneTypes: unavailableSceneTypes(studio).filter((t) => t.type !== "blender" || project.settings.three.engine !== "three").map((t) => ({ ...t, about: SCENE_TYPE_GUIDE[t.type] })),
    documents: { outline: latest("outline"), bible: latest("bible"), script: latest("script") },
    /** Whether this video writes its whole script before its scene lists: switched on, and more than one chapter. */
    scriptFirst: scriptFirst(studio, project),
    /** The script after its stage: whether it can still be changed, and a revision waiting for approval with the chapters it would have cut again. */
    scriptRevision: scriptRevision(studio, project),
    /** The script the person wrote themselves, when the video is built from one: its length, its visual notes and what the checks flagged. Null when Claude writes the script. */
    ownScript: ownScriptView(studio, project.id),
    chapters: listChapters(studio, project.id).map((c) => {
      // The newest video made of this chapter alone, and whether its scenes have changed since.
      const preview = renders.find((r) => r.scope === c.id);
      const current = preview !== undefined && scenesChangedSince(studio, preview) === 0;
      /** The style the chapter is made in: its own, else the video's. */
      return { ...c, style: chapterStyleId(studio, c, project), preview: preview ? { url: fileUrl(studio, project, preview.path), durationSec: preview.durationSec, createdAt: preview.createdAt, scenes: preview.sceneVersions.length, current } : null };
    }),
    scenes: scenes.map((s) => sceneCard(studio, project, s)),
    shared: listShared(studio, project.id).map((s) => ({
      ...s,
      code: readShared(studio, project.id, s.name) ?? null,
      /** For a character: the poses and expressions scenes can choose from. */
      character: s.kind === "character" ? characterInfo(readShared(studio, project.id, s.name)) : null,
      versions: sharedVersions(studio, s.id).map((v) => ({ version: v.version, notes: v.notes, createdAt: v.createdAt, previewUrl: fileUrl(studio, project, v.previewPath) })),
      /** In a Short that uses its long video's look: true for a part that is that video's and follows it. */
      fromLongVideo: s.fromAssetId !== null && sharedVersions(studio, s.id).at(-1)?.createdBy === FROM_LONG_VIDEO,
      /** Claude is changing it right now. */
      changing: listRuns(studio, project.id, { active: true }).some((r) => r.targetKind === "foundation" && (!r.targetId || r.targetId === s.id)),
      /** For a 3D model built in Blender: the asset scenes load, what it has, and where it can be shared. */
      model: s.kind === "model" ? builtModelView(studio, project, s) : null,
    })),
    /** Whether Claude can build 3D models in Blender here, and if not, why. */
    modelBuilding: modelBuilding(studio),
    /** Whether Claude can draw Grease Pencil cast members here, the cast members it is drawing now, and whether this video's scenes may be cartoon shots. */
    castDrawing: {
      ...castDrawing(studio),
      drawing: listRuns(studio, project.id, { active: true }).flatMap((r) => (r.targetKind === "foundation" && castOfTarget(r.targetId) ? [{ name: castOfTarget(r.targetId)!, runId: r.id, status: r.status, change: r.task === "revise" }] : [])),
      cartoonShots: project.mode === "story" || sceneTypesFor(studio, project).includes("cartoon"),
      /** The cast the script names for its cartoon scenes, set against the cast the video has; those left out; and what the script leaves unclear. */
      script: project.mode === "story" ? { members: [], leftOut: [], problems: [] } : castPlan(studio, project.id),
    },
    /** The Characters list: every recurring character, object and set, how each is made, and whether it is made already. */
    characters: {
      list:
        project.mode === "story"
          ? []
          : listCharacters(studio, project.id).map((c) => ({ ...c, made: characterMade(studio, project.id, c) })),
      ...charactersOpen(studio, project.id),
      /** The ways a thing can be made here: 3D needs Blender and a 3D scene type, cast needs Blender and cartoon shots. */
      canMake: {
        /** A video made only in Blender draws nothing with the 2D engine. */
        "2d": !blenderOnly(studio, project.settings),
        "3d": modelBuilding(studio).ready && sceneTypesFor(studio, project).some((t) => t === "r3f" || t === "blender"),
        cast: castDrawing(studio).ready && sceneTypesFor(studio, project).includes("cartoon"),
      },
    },
    /** The 3D models the script names: which the video already has, which are built, and what the script leaves unsaid. */
    modelPlan: modelPlanView(studio, project),
    sharedRequests: listSharedRequests(studio, project.id, "open"),
    assets: listAssets(studio, project.id).map((a) => {
      const thumb = a.kind === "model" ? modelThumbnail(studio, project, a) : a.kind === "document" ? pageThumbnail(studio, a) : null;
      return {
        ...a,
        url: fileUrl(studio, project, a.path),
        /** A picture of a 3D model, once it has been drawn. */
        previewUrl: thumb ? fileUrl(studio, project, projectPaths(studio, project).rel(thumb)) : null,
        model: (a.meta.model as ModelInfo | undefined) ?? null,
        /** For a Grease Pencil file: what is in it, and its cast card. */
        drawing: drawingView(a),
        reference: refs.get(a.id) ?? null,
        /** True for a copy of one of the project's shared assets. */
        fromShared: shared.has(a.id),
        /** For a report or other document: how long it is and whether its text can be read. */
        document: documentInfo(a) ?? null,
        /** For a document: whether the video is about it ("source") or should be like it ("model"). */
        use: a.kind === "document" ? documentUse(a) : null,
        /** For a document added by its address: where it came from. */
        link: linkInfo(a) ?? null,
        /** For an image cut from a document: which one, and the page. */
        fromDocument: (a.meta.fromDocument as { assetId: string; page: number } | undefined) ?? null,
        /** For an image an AI model made: what it was asked for. */
        generated: generatedInfo(a) ?? null,
        /** For a photograph from Unsplash: who took it, with the links its terms ask for. */
        unsplash: photoInfo(a) ?? null,
        /** For a sound effect made or found from a description: the words, where it came from and what may be done with it. */
        sound: soundInfo(a) ?? null,
        /** For something research found: where it came from, and for a picture whether it is for looking at only. */
        research: researchInfo(a) ?? null,
      };
    }),
    runs: listRuns(studio, project.id, { limit: 60 }),
    /** `detail` says more about what a job does: for a render or an export, where each scene is. */
    jobs: studio.db
      .all<{ id: string; kind: string; targetId: string | null; status: string; progress: number; error: string | null; queuedAt: string; finishedAt: string | null; result_json: string | null }>("SELECT id, kind, target_id AS targetId, status, progress, error, queued_at AS queuedAt, finished_at AS finishedAt, result_json FROM jobs WHERE project_id = ? ORDER BY queued_at DESC, id DESC LIMIT 30", [project.id])
      .map(({ result_json, ...job }) => ({ ...job, detail: result_json ? JSON.parse(result_json) : null })),
    /** `changed` counts the scenes that are different now from the ones in the video. */
    renders: renders.map((r) => ({ ...r, url: fileUrl(studio, project, r.path), srtUrl: fileUrl(studio, project, r.srtPath), changed: scenesChangedSince(studio, r) })),
    /** The shapes the video can be exported in, each with the frame it would get. */
    exportFormats: (Object.keys(EXPORT_FORMATS) as ExportFormat[]).map((format) => ({
      format,
      ...EXPORT_FORMATS[format],
      ...exportSize(project, format),
      /** True for the shape the scenes were built in, which needs no extra rendering. */
      asBuilt: EXPORT_FORMATS[format].aspect === project.aspect,
    })),
    exports: listExports(studio, project.id).map((e) => ({
      ...e,
      folderPath: projectPaths(studio, project).abs(e.folder),
      url: fileUrl(studio, project, e.files.video),
      subtitlesUrl: fileUrl(studio, project, e.files.subtitles),
      thumbnailUrl: fileUrl(studio, project, e.files.thumbnail),
      descriptionUrl: fileUrl(studio, project, e.files.description),
      youtubeUrl: fileUrl(studio, project, e.files.youtube),
      languages: (e.files.languages ?? []).map((l) => ({ ...l, audioUrl: fileUrl(studio, project, l.audio), subtitlesUrl: fileUrl(studio, project, l.subtitles), youtubeUrl: fileUrl(studio, project, l.youtube) })),
    })),
  };
}

/** The languages a video can also be narrated in, and for each one in use, every scene's line next to its English. */
function languagesView(studio: Studio, project: Project, scenes: Scene[]) {
  const all = listTranslations(studio, project.id);
  const chosen = project.settings.languages.codes;
  const codes = LANGUAGES.map((l) => l.code).filter((c) => chosen.includes(c) || all.some((t) => t.language === c));
  return {
    available: LANGUAGES.map((l) => ({ code: l.code, name: l.name, voices: l.voices, needs: l.needs ?? null })),
    chosen,
    maxSpeedUp: project.settings.languages.maxSpeedUp,
    silent: studio.config.voice.engine === "mock",
    made: codes.map((code) => ({
      code,
      name: LANGUAGES.find((l) => l.code === code)!.name,
      lines: scenes.map((scene) => {
        const versionId = scene.approvedVersionId ?? scene.currentVersionId;
        const english = (versionId ? getVersion(studio, versionId).spec.narration : undefined) ?? scene.plan.narration;
        const t = all.find((x) => x.sceneId === scene.id && x.language === code);
        const track = t?.trackId ? getLanguageTrack(studio, t.trackId) : undefined;
        return {
          sceneId: scene.id,
          label: sceneLabel(studio, scene),
          title: scene.title,
          english,
          text: t?.text ?? "",
          edited: Boolean(t?.edited),
          /** True when the English narration changed after the line was written. */
          outdated: Boolean(t && t.sourceHash !== textHash(english.replace(/\s+/g, " ").trim())),
          status: t?.status ?? null,
          note: t?.note ?? null,
          speedUp: track?.speedUp ?? null,
          audioUrl: track ? fileUrl(studio, project, track.audioPath) : null,
        };
      }),
    })),
  };
}

function researchView(studio: Studio, project: Project) {
  // A Short shows the research of its long video: it is done once, there, for all of them.
  const home = researchHome(studio, project.id);
  const research = getResearch(studio, home.id);
  const run = listRuns(studio, home.id, { limit: 60 }).find((r) => r.targetKind === "research");
  const own = listAssets(studio, project.id);
  const assets = new Set(own.map((a) => a.id));
  // In a Short, what was imported is its own copy of the long video's asset, known by the address it came from.
  const copies = home.id === project.id ? undefined : new Map(own.filter((a) => researchInfo(a)?.url).map((a) => [researchInfo(a)!.url, a.id]));
  const briefCopy = copies ? own.find((a) => a.label === "Research brief" && researchInfo(a)?.from === "Research")?.id : undefined;
  return {
    searching: run?.status === "queued" || run?.status === "running",
    runId: run?.id ?? null,
    failed: run?.status === "failed" ? (run.error ?? "The run failed.") : null,
    /** For a Short: the long video the research belongs to. */
    from: home.id === project.id ? null : { slug: home.slug, title: home.title },
    /** What the outline waits for: proposals not yet imported or dismissed, and a brief not yet kept or left out. */
    pending: researchPending(studio, project.id),
    found: research
      ? {
          version: research.version,
          at: research.at,
          focus: research.focus,
          brief: research.brief,
          /** True while the brief is under the video's assets as a document. */
          briefKept: copies ? Boolean(briefCopy) : Boolean(research.briefAssetId && assets.has(research.briefAssetId)),
          /** True once the person started the outline without the brief. */
          briefSkipped: research.briefSkipped === true,
          // Something imported and later removed from the assets can be imported again.
          items: research.items.map((i) => {
            if (i.status !== "imported") return i;
            const assetId = copies ? copies.get(i.url) : i.assetId && assets.has(i.assetId) ? i.assetId : undefined;
            return assetId ? { ...i, assetId } : { ...i, status: "proposed" as const, assetId: undefined };
          }),
        }
      : null,
  };
}

function thumbnailView(studio: Studio, project: Project) {
  const t = getThumbnail(studio, project.id);
  const run = listRuns(studio, project.id, { limit: 60 }).find((r) => r.targetKind === "thumbnail");
  return {
    /** Whether the thumbnail is also drawn in code. Its image prompt is written either way. */
    draws: project.settings.thumbnail.draw,
    designing: run?.status === "queued" || run?.status === "running",
    failed: run?.status === "failed" ? (run.error ?? "The run failed.") : null,
    design: t ? { version: t.version, text: t.text, idea: t.idea, angle: t.angle ?? "", imagePrompt: t.imagePrompt ?? "", others: t.others ?? [], updatedAt: t.updatedAt, drawn: t.source !== null, url: fileUrl(studio, project, t.image), smallUrl: fileUrl(studio, project, t.small) } : null,
  };
}
