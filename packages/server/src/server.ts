import { z } from "zod";
/**
 * The studio's local server. It serves the GUI, answers its requests, pushes live updates,
 * and owns the queue of Claude runs and renders. It listens on this computer only.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { build } from "esbuild";
import { REPO_ROOT } from "@studio/core/paths";
import { planRender } from "@studio/core/studio/assemble";
import { serve } from "@studio/core/studio/media/fileServer";
import { REFERENCE_ROLES } from "@studio/core/studio/model/asset";
import { BacklogEntrySchema, NewProjectSchema, ProjectSettingsSchema, type ProjectSettings } from "@studio/core/studio/model/project";
import type { Studio } from "@studio/core/studio/studio";
import { deleteAsset, getAsset, importAsset, setProjectReference, setSceneReference, updateAsset } from "@studio/core/studio/store/assets";
import { approveCard, castSheet, drawingInfo, saveCard } from "@studio/core/studio/cartoon";
import { assetPreview } from "@studio/core/studio/assets/preview";
import type { ModelInfo } from "@studio/core/studio/assets/gltf";
import { getChapter } from "@studio/core/studio/store/chapters";
import { setChapterStyle, setSceneStyle } from "@studio/core/studio/styles";
import { archiveProject, createProject, deleteProject, getProject, orderBacklog, PLAN_STATUSES, setAspect, setShortFirst, shortsOf, updateProject, type PlanStatus } from "@studio/core/studio/store/projects";
import { dismissResearch, importResearch, keepBrief, researchHome, researchInfo, setLookOnly } from "@studio/core/studio/research";
import { scriptMarkdown } from "@studio/core/studio/scriptExport";
import { acceptFlag, describeOwnScript, titleOwnScript, ownScriptProblems, previewOwnScript, removeOwnScript, setOwnScript } from "@studio/core/studio/ownScript";
import { previewVoice, setVoice } from "@studio/core/studio/voices";
import { cloneId, deleteClone, saveClone, setCloneBase } from "@studio/core/studio/clones";
import { generateImage, saveImageKey, setImagesEnabled } from "@studio/core/studio/images";
import { addPhoto, PHOTO_ORIENTATIONS, savePhotoKey, searchPhotos, type PhotoOrientation } from "@studio/core/studio/photos";
import { forgetSound, saveFreesoundKey } from "@studio/core/studio/sound/described";
import { prepareDocument, setDocumentUse } from "@studio/core/studio/documents";
import { addLink } from "@studio/core/studio/links";
import { saveYouTubeDetails, writeYouTubeDetails } from "@studio/core/studio/youtube";
import { writeRetentionCheck } from "@studio/core/studio/retention";
import { writeCoherenceCheck } from "@studio/core/studio/coherence";
import { confirmAnswerCheck, writeAnswerCheck } from "@studio/core/studio/answer";
import { getRun, readRunLog } from "@studio/core/studio/store/runs";
import { usageReport } from "@studio/core/studio/usage";
import { chooseColours, deleteScene, getScene, moveScene, rollbackScene, setTheme, updatePlan } from "@studio/core/studio/store/scenes";
import { closeSharedRequest } from "@studio/core/studio/store/shared";
import { leaveOutScriptModel, putBackScriptModel, shareModel } from "@studio/core/studio/models3d";
import { changeCharacter, dropCharacter, type CharacterInput } from "@studio/core/studio/characters";
import { leaveOutScriptCast, putBackScriptCast } from "@studio/core/studio/scriptCast";
import { Orchestrator } from "@studio/core/studio/workflow";
import { FITS, type Fit, exportFormat, MAX_ZOOM } from "@studio/core/studio/export";
import { recommendLength } from "@studio/core/studio/length";
import { getLanguage } from "@studio/core/studio/model/language";
import { saveTranslation } from "@studio/core/studio/translations";
import { getVersion } from "@studio/core/studio/store/scenes";
import { createChannel, deleteChannel, getChannel, setBumper, updateChannel } from "@studio/core/studio/store/channels";
import { moveToChannel, previewMove } from "@studio/core/studio/moveChannel";
import { assetSources, copyAsset, createGroup, deleteGroup, getGroup, groupLibrary, moveVideo, pushSharedDetails, shareWithGroup, shareWithShorts, syncAllShorts, syncSharedAssets, updateGroup } from "@studio/core/studio/store/groups";
import { createShortFromScenes, suggestScenes } from "@studio/core/studio/fromScenes";
import { checkShortFromPrompt, checkShortsRequest, createShortFromPrompt, createShorts } from "@studio/core/studio/shorts";
import { filmStyleCards, isFilmStyle } from "@studio/core/studio/model/filmStyle";
import { blenderView, changeSettings, describeSettings, promoteSettings, setFilmStyle, LEVELS, type Level, type SettingsChange } from "@studio/core/studio/settings";
import { forgetBlenderStatus } from "@studio/core/studio/renderers/blender";
import { forgetManimStatus } from "@studio/core/studio/renderers/manim";
import { setupCheck } from "./setupCheck.js";
import type { Asset } from "@studio/core/studio/store/assets";
import { channelList, channelSnapshot, castSheetView, assetKeyframes, groupList, groupSnapshot, projectList, projectSnapshot, todayList, sceneComparison, sceneDetail, sourceList } from "./snapshot.js";

const WEB_DIR = path.join(REPO_ROOT, "packages", "web");
const MAX_JSON = 2 * 1024 * 1024;
const MAX_UPLOAD = 2 * 1024 * 1024 * 1024;
const MAX_VOICE_CLIP = 40 * 1024 * 1024;

/** A mistake in the request, as opposed to a fault in the studio. Shown to the person as it is. */
class Refused extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

type Params = Record<string, string>;
type Handler = (ctx: { params: Params; body: any; req: http.IncomingMessage; res: http.ServerResponse; url: URL }) => unknown | Promise<unknown>;

export interface StudioServer {
  url: string;
  port: number;
  orchestrator: Orchestrator;
  close(): Promise<void>;
}

export async function startServer(studio: Studio, opts: { port?: number; orchestrator?: Orchestrator } = {}): Promise<StudioServer> {
  const o = opts.orchestrator ?? new Orchestrator(studio);
  const projectsDir = path.join(studio.workspaceDir, "projects");
  const routes: { method: string; pattern: RegExp; keys: string[]; handler: Handler }[] = [];
  const route = (method: string, pattern: string, handler: Handler) => {
    const keys: string[] = [];
    const source = pattern.replace(/:(\w+)/g, (_, key: string) => (keys.push(key), "([^/]+)"));
    routes.push({ method, pattern: new RegExp(`^${source}$`), keys, handler });
  };
  /** Start background work whose failure is reported through the scene or job it belongs to. */
  const background = (work: Promise<unknown>) => void work.catch(() => undefined);
  const notes = (body: any) => (typeof body?.notes === "string" ? body.notes.trim() : "");

  /**
   * What follows an asset arriving in a video, however it got there: a model's pictures and a
   * document's text are made ready in the background.
   */
  const prepare = (asset: Asset) => {
    // A cast member's sheet is drawn ahead, so its card opens with pictures.
    if (asset.kind === "drawing") {
      background(
        o.lanes
          .run("renders", () => castSheet(studio, asset.id))
          .then(() => studio.emit("asset.changed", { projectId: asset.projectId, targetId: asset.id })),
      );
    }
    // A model's pictures take a browser to draw. The stand-in runner goes without unless a browser is set.
    if (asset.kind === "model" && (studio.config.runner !== "mock" || studio.config.render.browserExecutable)) {
      background(
        o.lanes
          .run("renders", () => assetPreview(studio, asset.id))
          .then(() => studio.emit("asset.changed", { projectId: asset.projectId, targetId: asset.id })),
      );
    }
    if (asset.kind === "document") {
      background(
        o.lanes
          .run("light", () => prepareDocument(studio, asset))
          .then(() => studio.emit("asset.changed", { projectId: asset.projectId, targetId: asset.id })),
      );
    }
  };
  /** After something was added to a project's shared assets: every video of the project gets its copy. */
  const share = async (projectId: string) => {
    for (const copy of await shareWithGroup(studio, projectId)) prepare(copy);
    // What a long video is given, its Shorts are given too.
    for (const copy of await shareWithShorts(studio, projectId)) prepare(copy);
  };
  // Shorts made before they took their long video's assets this way are caught up when the studio starts.
  background(syncAllShorts(studio).then((copies) => copies.forEach(prepare)));
  const refuse = async <T>(work: () => T | Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  };

  /** A length the person chose for a video built from their own script. Anything that is not a length means they left it to the script. */
  const wantedLength = (value: unknown): number | null => (typeof value === "number" && NewProjectSchema.shape.targetDurationSec.safeParse(value).success ? value : null);

  // ---------- Settings: global (the studio), then a project, a video, a scene ----------
  const level = (name: string): Level => {
    if (!(LEVELS as readonly string[]).includes(name)) throw new Error(`Settings are kept for: ${LEVELS.join(", ")}.`);
    return name as Level;
  };
  const changes = (body: any): SettingsChange => ({
    set: body?.set && typeof body.set === "object" && !Array.isArray(body.set) ? body.set : undefined,
    clear: Array.isArray(body?.clear) ? body.clear.filter((k: unknown): k is string => typeof k === "string") : undefined,
  });
  // Every style a video can be made in, by group, for the style picker. The guides themselves are for the makers of a video, not for the page.
  route("GET", "/api/setup", () => setupCheck(studio));
  // Look again after something was installed: what was learned about Python is forgotten.
  route("POST", "/api/setup/recheck", () => (forgetBlenderStatus(), forgetManimStatus(), setupCheck(studio)));
  route("GET", "/api/film-styles", () => ({ groups: filmStyleCards() }));
  route("GET", "/api/settings/studio", () => describeSettings(studio, { level: "studio" }));
  route("PUT", "/api/settings/studio", ({ body }) => refuse(() => changeSettings(studio, { level: "studio" }, changes(body))));
  route("GET", "/api/settings/:level/:id", ({ params }) => refuse(() => describeSettings(studio, { level: level(params.level!), id: params.id })));
  route("PUT", "/api/settings/:level/:id", ({ params, body }) => refuse(() => changeSettings(studio, { level: level(params.level!), id: params.id }, changes(body))));
  // Values set for one project, video or scene become the global ones.
  route("POST", "/api/settings/:level/:id/promote", ({ params, body }) =>
    refuse(() => promoteSettings(studio, { level: level(params.level!), id: params.id }, Array.isArray(body?.keys) ? body.keys.filter((k: unknown): k is string => typeof k === "string") : [])),
  );
  // Asked again after Blender was installed while the studio was open.
  route("POST", "/api/blender/recheck", () => {
    forgetBlenderStatus();
    return blenderView(studio);
  });

  // ---------- Projects, which group videos ----------
  route("GET", "/api/projects", () => ({ workspace: studio.workspaceDir, runner: studio.config.runner, channels: channelList(studio), groups: groupList(studio), projects: projectList(studio), archived: projectList(studio, true) }));
  // What waits for the person and what Claude is working on, across every channel, for Home.
  route("GET", "/api/today", () => ({ videos: todayList(studio, o) }));
  route("POST", "/api/groups", ({ body }) =>
    refuse(() => ({ slug: createGroup(studio, { name: String(body?.name ?? ""), description: typeof body?.description === "string" ? body.description : undefined, channelId: typeof body?.channel === "string" && body.channel ? body.channel : undefined }).slug })),
  );
  route("GET", "/api/groups/:group", ({ params }) => groupSnapshot(studio, params.group!));
  route("PATCH", "/api/groups/:group", ({ params, body }) =>
    refuse(() => ({ slug: updateGroup(studio, params.group!, { name: typeof body?.name === "string" ? body.name : undefined, description: typeof body?.description === "string" ? body.description : undefined }).slug })),
  );
  route("DELETE", "/api/groups/:group", ({ params }) => {
    deleteGroup(studio, params.group!);
    return { ok: true };
  });
  // A project moves to another channel with its videos, which are given that channel's assets.
  // With dropUnused, the old channel's files that no scene uses are taken out of the videos.
  route("POST", "/api/groups/:group/channel", ({ params, body }) =>
    refuse(async () => {
      const channel = getChannel(studio, String(body?.channel ?? ""));
      const { added, removed } = await moveToChannel(studio, params.group!, channel.id, { dropUnused: body?.dropUnused === true });
      for (const copy of added) prepare(copy);
      return { channel: channel.slug, added: added.length, removed };
    }),
  );
  // What moving the project to a channel would change, before the person confirms it.
  route("GET", "/api/groups/:group/channel/:channel", ({ params }) => refuse(() => previewMove(studio, params.group!, params.channel!)));

  // ---------- Channels, which hold projects ----------
  route("POST", "/api/channels", ({ body }) => refuse(() => ({ slug: createChannel(studio, { name: String(body?.name ?? ""), description: typeof body?.description === "string" ? body.description : undefined }).slug })));
  route("GET", "/api/channels/:channel", ({ params }) => refuse(() => channelSnapshot(studio, params.channel!)));
  route("PATCH", "/api/channels/:channel", ({ params, body }) =>
    refuse(() => ({ slug: updateChannel(studio, params.channel!, { name: typeof body?.name === "string" ? body.name : undefined, description: typeof body?.description === "string" ? body.description : undefined }).slug })),
  );
  route("DELETE", "/api/channels/:channel", ({ params }) => refuse(() => (deleteChannel(studio, params.channel!), { ok: true })));
  // The picture or clip that opens (intro) or closes (outro) every video of the channel. An empty asset takes it away.
  route("PUT", "/api/channels/:channel/:slot", ({ params, body }) =>
    refuse(() => {
      const slot = params.slot === "intro" || params.slot === "outro" ? params.slot : undefined;
      if (!slot) throw new Error("Choose the intro or the outro.");
      return setBumper(studio, params.channel!, slot, typeof body?.asset === "string" && body.asset ? body.asset : null);
    }),
  );

  route("POST", "/api/projects/:project/move", ({ params, body }) =>
    refuse(async () => {
      const group = body?.group ? getGroup(studio, String(body.group)) : null;
      for (const copy of await moveVideo(studio, getProject(studio, params.project!).id, group?.id ?? null)) prepare(copy);
      return { group: group?.slug ?? null };
    }),
  );

  // ---------- Videos ----------
  // Archiving puts a video away whole and can be undone. Deleting removes it and its files for good.
  route("POST", "/api/projects/:project/archive", ({ params, body }) => refuse(() => ({ archived: Boolean(archiveProject(studio, getProject(studio, params.project!).id, body?.archived !== false).archivedAt) })));
  route("DELETE", "/api/projects/:project", ({ params }) =>
    refuse(() => {
      deleteProject(studio, getProject(studio, params.project!).id);
      return { ok: true };
    }),
  );
  // Every rendered scene of the video that waits for review, approved in one go.
  route("POST", "/api/projects/:project/approve-scenes", ({ params }) => refuse(() => ({ approved: o.approveWaitingScenes(getProject(studio, params.project!).id).length })));
  // A finding of a script check, sent to the scene or chapter it names as a review note.
  route("POST", "/api/projects/:project/findings/send", ({ params, body }) =>
    refuse(() => {
      const project = getProject(studio, params.project!);
      const sceneId = typeof body?.sceneId === "string" ? body.sceneId : undefined;
      const chapterId = typeof body?.chapterId === "string" ? body.chapterId : undefined;
      if (sceneId && getScene(studio, sceneId).projectId !== project.id) throw new Error("That scene is not part of this video.");
      if (chapterId && getChapter(studio, chapterId).projectId !== project.id) throw new Error("That chapter is not part of this video.");
      const { run, sent } = o.sendFinding({ sceneId, chapterId }, notes(body));
      return { run: run.id, sent };
    }),
  );
  route("POST", "/api/projects", async ({ body }) => {
    // The person's own script: the video is built from it, and its length is the script's.
    const ownScript = typeof body?.ownScript === "string" && body.ownScript.trim() ? (body.ownScript as string) : undefined;
    if (ownScript) {
      const problems = ownScriptProblems(ownScript);
      if (problems.length) throw new Refused(problems.join(" "));
      // A script says what the video is about, so the description may be left empty.
      if (typeof body.description !== "string" || body.description.trim().length < 10) body.description = describeOwnScript(ownScript);
      if (typeof body.title !== "string" || body.title.trim().length < 2) body.title = titleOwnScript(ownScript);
    }
    const parsed = NewProjectSchema.safeParse(ownScript ? { ...body, targetDurationSec: undefined } : body);
    if (!parsed.success) throw new Refused(parsed.error.issues.map((i) => i.message).join(". "));
    // Shorts asked for with the video are checked first, so a mistake there does not leave a video behind.
    const shorts = body?.shorts ? await refuse(() => checkShortsRequest(body.shorts)) : undefined;
    // Short first: the outline is written for the long video, and once it is approved only the Shorts are made.
    const shortFirst = body?.shortFirst === true;
    if (shortFirst && parsed.data.aspect === "9:16") throw new Refused("Short first is for a long video that gets Shorts. A vertical video is made as it is.");
    const project = await refuse(() => createProject(studio, parsed.data, { shortFirst }));
    // The style the video is made in, chosen on the form: it brings its own colours, font and line style.
    if (typeof body?.filmStyle === "string" && isFilmStyle(body.filmStyle)) await refuse(() => setFilmStyle(studio, { level: "video", id: project.id }, body.filmStyle as string));
    // Claude suggests a style for each chapter when the outline is written, which the person confirms.
    if (body?.suggestStyles === true && parsed.data.aspect !== "9:16") await refuse(() => changeSettings(studio, { level: "video", id: project.id }, { set: { "styles.suggestPerChapter": true } }));
    // Every scene made in Blender, chosen on the form.
    if (body?.blenderOnly === true) await refuse(() => changeSettings(studio, { level: "video", id: project.id }, { set: { blenderOnly: true } }));
    if (shortFirst && shorts) updateProject(studio, project.id, { settings: { shorts } });
    if (ownScript) await refuse(() => setOwnScript(studio, project.id, ownScript, { wantedSec: wantedLength(body?.wantedSec) }));
    for (const copy of await syncSharedAssets(studio, project.id)) prepare(copy);
    // "start: false" leaves the outline unwritten, so files and links can be added first.
    const start = body?.start !== false;
    if (start) o.startStage(project.id);
    let made: string[] = [];
    let shortsError: string | undefined;
    if (shorts && !shortFirst) {
      try {
        made = await makeShorts(project.id, shorts, start);
      } catch (err) {
        // The video itself exists and is under way. The Shorts can be asked for again from its page.
        shortsError = (err as Error).message;
      }
    }
    return { slug: project.slug, shorts: made, ...(shortsError ? { shortsError } : {}) };
  });
  // ---------- The backlog: videos noted before any of them is started ----------
  route("POST", "/api/backlog", async ({ body }) => {
    const given: unknown[] = Array.isArray(body?.entries) ? body.entries : [body];
    if (!given.length || given.length > 100) throw new Refused("Add between 1 and 100 videos at a time.");
    // Every entry is checked before any is made, so a mistake in one line leaves nothing half-added.
    const entries = given.map((entry, i) => {
      const parsed = BacklogEntrySchema.safeParse(entry);
      if (!parsed.success) throw new Refused(`${given.length > 1 ? `Line ${i + 1}: ` : ""}${parsed.error.issues.map((issue) => issue.message).join(". ")}`);
      const e = (entry ?? {}) as Record<string, unknown>;
      const status = (PLAN_STATUSES as readonly string[]).includes(String(e.planStatus)) ? (e.planStatus as PlanStatus) : parsed.data.description.trim().length >= 10 ? "ready" : "idea";
      return { input: parsed.data, notes: typeof e.notes === "string" ? e.notes : "", targetDate: typeof e.targetDate === "string" ? e.targetDate : null, planStatus: status };
    });
    const slugs: string[] = [];
    for (const entry of entries) {
      const project = await refuse(() => createProject(studio, entry.input, { notes: entry.notes, targetDate: entry.targetDate, planStatus: entry.planStatus }));
      for (const copy of await syncSharedAssets(studio, project.id)) prepare(copy);
      slugs.push(project.slug);
    }
    return { slugs };
  });
  route("POST", "/api/backlog/order", ({ body }) => {
    const ids = Array.isArray(body?.ids) ? body.ids.filter((id: unknown): id is string => typeof id === "string") : [];
    orderBacklog(studio, ids.map((id: string) => getProject(studio, id).id));
    return { ok: true };
  });
  /** A video's shape can still be changed while nothing of it has been drawn. */
  route("POST", "/api/projects/:project/shape", ({ params, body }) =>
    refuse(() => {
      setAspect(studio, getProject(studio, params.project!).id, String(body?.aspect ?? ""));
      return { ok: true };
    }),
  );

  // ---------- Research: Claude proposes, the person picks what is fetched ----------
  route("POST", "/api/projects/:project/research", ({ params, body }) => refuse(() => ({ run: o.research(getProject(studio, params.project!).id, typeof body?.focus === "string" ? body.focus : undefined).id })));
  const itemIds = (body: any): string[] => (Array.isArray(body?.items) ? body.items.filter((id: unknown): id is string => typeof id === "string") : []);
  route("POST", "/api/projects/:project/research/import", async ({ params, body }) => {
    const project = getProject(studio, params.project!);
    const ids = itemIds(body);
    if (!ids.length) throw new Refused("Tick what you want to import first.");
    const done = await refuse(() => importResearch(studio, project.id, ids, { allowLocal: studio.config.runner === "mock" }));
    for (const asset of done.added) prepare(asset);
    // From a Short, it was fetched into its long video, and reaches the Short from there.
    await share(researchHome(studio, project.id).id);
    return { added: done.added.map((a) => a.id), failed: done.failed };
  });
  route("POST", "/api/projects/:project/research/dismiss", ({ params, body }) =>
    refuse(() => {
      dismissResearch(studio, getProject(studio, params.project!).id, itemIds(body), body?.dismissed !== false);
      return { ok: true };
    }),
  );
  route("POST", "/api/projects/:project/research/brief", async ({ params }) => {
    const project = getProject(studio, params.project!);
    const asset = await refuse(() => keepBrief(studio, project.id));
    prepare(asset);
    await share(asset.projectId);
    return { id: asset.id };
  });
  route("POST", "/api/assets/:asset/look-only", ({ params, body }) => refuse(() => ({ lookOnly: researchInfo(setLookOnly(studio, params.asset!, body?.lookOnly !== false))?.lookOnly === true })));

  // ---------- The script as a file, for review outside the studio ----------
  route("GET", "/api/projects/:project/script.md", async ({ params, res }) => {
    const { fileName, markdown } = await refuse(() => scriptMarkdown(studio, getProject(studio, params.project!).id));
    res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(markdown) });
    res.end(markdown);
  });

  /** Plan Shorts from a video and make each inside that video. With `start`, their outlines are written straight away. Unless `sharesLook` is off, each uses the video's look and shared parts. */
  const makeShorts = async (projectId: string, request: { count: number; lengthSec: number }, start: boolean, sharesLook = true) => {
    const shorts = await createShorts(studio, projectId, request, undefined, { sharesLook });
    for (const short of shorts) if (start) o.startStage(short.id);
    return shorts.map((s) => s.slug);
  };
  route("POST", "/api/projects/:project/shorts", ({ params, body }) =>
    refuse(async () => ({ shorts: await makeShorts(getProject(studio, params.project!).id, checkShortsRequest(body ?? {}), body?.start !== false, body?.sharesLook !== false) })),
  );
  // One Short from the person's own words, written around the long video's look and shared parts unless switched off.
  route("POST", "/api/projects/:project/shorts/write", ({ params, body }) =>
    refuse(async () => {
      const short = await createShortFromPrompt(studio, getProject(studio, params.project!).id, checkShortFromPrompt(body ?? {}));
      if (body?.start !== false) o.startStage(short.id);
      return { short: short.slug, sharesLook: Boolean(short.sharesLook) };
    }),
  );
  // A Short from scenes the long video already has: Claude suggests which could tell the title, and the person settles the pick.
  route("POST", "/api/projects/:project/shorts/suggest-scenes", ({ params, body }) => refuse(() => suggestScenes(studio, getProject(studio, params.project!).id, body ?? {})));
  route("POST", "/api/projects/:project/shorts/from-scenes", ({ params, body }) =>
    refuse(async () => {
      const short = await createShortFromScenes(studio, getProject(studio, params.project!).id, body ?? {});
      if (body?.start !== false) o.startStage(short.id);
      return { short: short.slug };
    }),
  );
  // Have a Short use its long video's look and shared parts, or get its own after all.
  route("POST", "/api/projects/:project/look", ({ params, body }) => refuse(() => ({ sharesLook: Boolean(o.useLongVideoLook(getProject(studio, params.project!).id, body?.on !== false).sharesLook) })));
  // Change a shared part that is already built: the scenes that draw it are rendered again with the new version.
  route("POST", "/api/projects/:project/shared/:name/revise", ({ params, body }) => refuse(() => ({ run: o.reviseShared(getProject(studio, params.project!).id, params.name!, notes(body)).id })));
  route("POST", "/api/projects/:project/shared/:name/approve", ({ params, body }) => refuse(() => (o.approveSharedPart(getProject(studio, params.project!).id, params.name!, notes(body)), { ok: true })));
  // Have Claude build a 3D model in Blender for this video. It comes back for review like any shared part.
  route("POST", "/api/projects/:project/models", ({ params, body }) =>
    refuse(() => ({ run: o.buildModel(getProject(studio, params.project!).id, String(body?.name ?? ""), String(body?.brief ?? "")).id })),
  );
  // Share an approved 3D model with every video of the project, or of the channel.
  // The Characters list: the person changes an entry or adds one, or takes one off, until the shared parts are built.
  route("POST", "/api/projects/:project/characters", ({ params, body }) =>
    refuse(() => {
      const b = (body ?? {}) as Record<string, unknown>;
      const words = (k: string) => (typeof b[k] === "string" ? (b[k] as string) : undefined);
      const names = (k: string) => (Array.isArray(b[k]) ? (b[k] as unknown[]).map(String).map((x) => x.trim()).filter(Boolean) : undefined);
      return changeCharacter(studio, getProject(studio, params.project!).id, {
        name: String(b.name ?? "").trim(),
        ...(words("kind") ? { kind: words("kind") as CharacterInput["kind"] } : {}),
        ...(words("madeAs") ? { madeAs: words("madeAs") as CharacterInput["madeAs"] } : {}),
        ...(words("describe") !== undefined ? { describe: words("describe") } : {}),
        ...(words("look") !== undefined ? { look: words("look") } : {}),
        ...(words("personality") !== undefined ? { personality: words("personality") } : {}),
        ...(names("parts") ? { parts: names("parts") } : {}),
        ...(names("animations") ? { animations: names("animations") } : {}),
        ...(words("after") !== undefined ? { after: words("after") || null } : {}),
      });
    }),
  );
  route("POST", "/api/projects/:project/characters/:name/remove", ({ params }) => refuse(() => (dropCharacter(studio, getProject(studio, params.project!).id, params.name!), { ok: true })));
  // The 3D models the script names: one can be left off the build list, and put back, until the shared parts are built.
  route("POST", "/api/projects/:project/models/:name/leave-out", ({ params }) => refuse(() => (leaveOutScriptModel(studio, getProject(studio, params.project!).id, params.name!), { ok: true })));
  route("POST", "/api/projects/:project/models/:name/put-back", ({ params }) => refuse(() => (putBackScriptModel(studio, getProject(studio, params.project!).id, params.name!), { ok: true })));
  route("POST", "/api/projects/:project/shared/:name/share", async ({ params, body }) => {
    if (body?.to !== "project" && body?.to !== "channel") throw new Refused('Say where to: to is "project" or "channel".');
    const to = body.to as "project" | "channel";
    return refuse(() => shareModel(studio, getProject(studio, params.project!).id, params.name!, to));
  });
  // Asked before a project exists: Claude suggests a length, and the person accepts or changes it in the form.
  route("POST", "/api/recommend-length", async ({ body }) => {
    try {
      return await recommendLength(studio, typeof body?.description === "string" ? body.description : "");
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("GET", "/api/projects/:project", ({ params }) => projectSnapshot(studio, o, params.project!));
  route("PATCH", "/api/projects/:project", async ({ params, body }) => {
    const project = getProject(studio, params.project!);
    // Only what the request names is changed. A group such as the theme or the music may be sent in part, and the rest of it stays.
    const given: Record<string, unknown> | undefined = body.settings && typeof body.settings === "object" ? body.settings : undefined;
    let patch: Partial<ProjectSettings> = {};
    if (given) {
      const current = project.settings as Record<string, unknown>;
      const group = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
      const merged = Object.fromEntries(Object.entries(given).map(([key, value]) => [key, group(value) && group(current[key]) ? { ...current[key], ...value } : value]));
      const parsed = ProjectSettingsSchema.safeParse({ ...current, ...merged });
      if (!parsed.success) throw new Refused(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(". "));
      patch = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => key in given)) as Partial<ProjectSettings>;
    }
    // A new look puts the scenes already drawn out of date, so it goes through the call that marks them.
    const { theme, ...rest } = patch;
    // The brief: what the backlog keeps with a video. The date is cleared with null or an empty string.
    const planStatus = body.planStatus === undefined ? undefined : (PLAN_STATUSES as readonly string[]).includes(body.planStatus) ? (body.planStatus as PlanStatus) : undefined;
    if (body.planStatus !== undefined && !planStatus) throw new Refused(`A video in the backlog is one of: ${PLAN_STATUSES.join(", ")}.`);
    if (typeof body.title === "string" && body.title.trim().length < 2) throw new Refused("Give the video a title.");
    if (typeof body.targetDurationSec === "number" && !NewProjectSchema.shape.targetDurationSec.safeParse(body.targetDurationSec).success) throw new Refused("A video is between 10 seconds and 60 minutes long.");
    await refuse(() =>
      updateProject(studio, project.id, {
        title: typeof body.title === "string" ? body.title.trim() : undefined,
        description: typeof body.description === "string" ? body.description.trim() : undefined,
        targetDurationSec: body.targetDurationSec,
        settings: given ? rest : undefined,
        notes: typeof body.notes === "string" ? body.notes : undefined,
        targetDate: body.targetDate === undefined ? undefined : body.targetDate || null,
        planStatus,
      }),
    );
    const stale = theme ? setTheme(studio, project.id, theme) : [];
    return { ok: true, scenesNowStale: stale.length };
  });
  // The person's own colours and font. Kept by Claude from then on, until they hand the choice back.
  route("POST", "/api/projects/:project/colours", ({ params, body }) => {
    const project = getProject(studio, params.project!);
    const text = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);
    try {
      const done = chooseColours(studio, project.id, {
        scheme: text(body.scheme),
        palette: body.palette && typeof body.palette === "object" ? body.palette : undefined,
        fontFamily: text(body.fontFamily),
        locked: typeof body.locked === "boolean" ? body.locked : undefined,
      });
      return { ok: true, theme: done.theme, scenesNowStale: done.stale.length, warnings: done.warnings };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  // ---------- Thumbnail, upload details, voice ----------
  route("POST", "/api/projects/:project/thumbnail", ({ params, body }) => {
    try {
      const run = o.designThumbnail(getProject(studio, params.project!).id, notes(body) || undefined);
      return { started: true, runId: run.id };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/youtube", async ({ params, body }) => {
    try {
      return await writeYouTubeDetails(studio, getProject(studio, params.project!).id, { notes: notes(body) || undefined });
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/retention", async ({ params, body }) => {
    try {
      return await writeRetentionCheck(studio, getProject(studio, params.project!).id, { notes: notes(body) || undefined });
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/coherence", async ({ params }) => {
    try {
      return await writeCoherenceCheck(studio, getProject(studio, params.project!).id);
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/answer", async ({ params }) => {
    try {
      return await writeAnswerCheck(studio, getProject(studio, params.project!).id);
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/answer/confirm", ({ params }) => {
    try {
      return confirmAnswerCheck(studio, getProject(studio, params.project!).id);
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("PATCH", "/api/projects/:project/youtube", ({ params, body }) => {
    const text = (v: unknown) => (typeof v === "string" ? v : undefined);
    const words = (v: unknown) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(",") : undefined);
    try {
      return saveYouTubeDetails(studio, getProject(studio, params.project!).id, { title: text(body?.title), description: text(body?.description), tags: words(body?.tags), hashtags: words(body?.hashtags) });
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/voice", ({ params, body }) => {
    try {
      const project = setVoice(studio, getProject(studio, params.project!).id, { voice: typeof body?.voice === "string" ? body.voice : undefined, pace: typeof body?.pace === "string" ? body.pace : undefined });
      return { ok: true, voice: project.settings.voice };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/voice/preview", async ({ params, body }) => {
    const project = getProject(studio, params.project!);
    try {
      const text = (v: unknown) => (typeof v === "string" ? v : undefined);
      const sample = await previewVoice(studio, project.id, { voice: text(body?.voice), pace: text(body?.pace), text: text(body?.text) });
      return { url: `/files/${project.slug}/${sample.file}`, voice: sample.voice, pace: sample.pace, silent: sample.silent };
    } catch (err) {
      throw new Refused((err as Error).message.split("\n")[0]!);
    }
  });
  // Your own voices belong to the workspace, not to one project. The clip arrives as a WAV file the page made.
  route("POST", "/api/voices", async ({ req }) => {
    const header = (name: string) => decodeURIComponent(String(req.headers[name] ?? ""));
    const wav = await readBytes(req, MAX_VOICE_CLIP, "That recording is too large. A clip of 10 to 30 seconds is enough.");
    try {
      const { voice, warnings } = saveClone(studio, { name: header("x-voice-name"), wav, baseVoice: header("x-base-voice") || undefined });
      return { id: cloneId(voice.slug), voice, warnings };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("PATCH", "/api/voices/:slug", ({ params, body }) => {
    try {
      return { voice: setCloneBase(studio, params.slug!, String(body?.baseVoice ?? "")) };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("DELETE", "/api/voices/:slug", ({ params }) => {
    try {
      deleteClone(studio, params.slug!);
      return { ok: true };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/stage/start", ({ params, body }) => {
    const runs = o.startStage(getProject(studio, params.project!).id, notes(body) || undefined, { skipResearch: body?.skipResearch === true });
    return { started: runs.length };
  });
  route("POST", "/api/projects/:project/stage/approve", async ({ params, body }) => {
    const before = getProject(studio, params.project!);
    const project = o.approveStage(before.id, notes(body));
    // Short first: with the outline approved, the Shorts are planned from it and started. The long video makes its
    // bible and shared parts, which the Shorts are drawn with, and then waits.
    if (before.stage !== "outline" || !project.shortFirst || shortsOf(studio, project.id).length) return { stage: project.stage };
    try {
      return { stage: project.stage, shorts: await makeShorts(project.id, checkShortsRequest(project.settings.shorts), true) };
    } catch (err) {
      return { stage: project.stage, shorts: [], shortsError: (err as Error).message };
    }
  });
  // Hold a video at its outline so only its Shorts are made first, or carry on with the full video.
  route("POST", "/api/projects/:project/short-first", ({ params, body }) =>
    refuse(() => {
      const project = getProject(studio, params.project!);
      if (body?.on === false) return { shortFirst: o.makeFullVideo(project.id).shortFirst };
      const shorts = body?.shorts ? checkShortsRequest(body.shorts) : undefined;
      const held = setShortFirst(studio, project.id, true);
      if (shorts) updateProject(studio, project.id, { settings: { shorts } });
      return { shortFirst: held.shortFirst };
    }),
  );
  // Go back to the outline of a video whose scenes are not built yet, or take that back while the outline is untouched.
  route("POST", "/api/projects/:project/look/redo", ({ params }) => refuse(() => o.redoLook(getProject(studio, params.project!).id)));
  route("POST", "/api/projects/:project/outline/reopen", ({ params }) => refuse(() => ({ stage: o.reopenOutline(getProject(studio, params.project!).id).stage })));
  route("POST", "/api/projects/:project/outline/keep", ({ params }) => refuse(() => ({ stage: o.keepOutline(getProject(studio, params.project!).id).stage })));
  // ---------- The person's own script: given before the outline, kept word for word after it ----------
  // What a pasted script would become, before a video is made from it. Nothing is saved.
  route("POST", "/api/own-script/preview", ({ body }) => previewOwnScript(String(body?.script ?? "").slice(0, 400_000)));
  route("PUT", "/api/projects/:project/own-script", ({ params, body }) =>
    refuse(() => {
      const project = setOwnScript(studio, getProject(studio, params.project!).id, String(body?.script ?? ""), body?.wantedSec === undefined ? {} : { wantedSec: wantedLength(body.wantedSec) });
      return { targetDurationSec: project.targetDurationSec };
    }),
  );
  route("DELETE", "/api/projects/:project/own-script", ({ params }) => refuse(() => ({ stage: removeOwnScript(studio, getProject(studio, params.project!).id).stage })));
  route("POST", "/api/projects/:project/own-script/flags/:flag", ({ params, body }) => refuse(() => ({ accepted: acceptFlag(studio, getProject(studio, params.project!).id, params.flag!, body?.accepted !== false).accepted })));
  route("POST", "/api/projects/:project/script/revise", ({ params, body }) => {
    try {
      return { run: o.reviseScript(getProject(studio, params.project!).id, notes(body)).id };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/script/approve", ({ params }) => {
    try {
      const { version, recut } = o.approveScript(getProject(studio, params.project!).id);
      return { version, recut: recut.map((c) => c.position) };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/assemble", ({ params, body }) => {
    const project = getProject(studio, params.project!);
    background(o.assemble(project.id, { quality: body?.quality === "final" ? "final" : "preview" }).catch((err) => {
      studio.emit("notice", { projectId: project.id, data: { level: "error", message: (err as Error).message } });
    }));
    return { started: true };
  });

  route("POST", "/api/projects/:project/export", ({ params, body }) => {
    const project = getProject(studio, params.project!);
    const format = exportFormat(String(body?.format ?? "landscape"));
    const zoom = body?.zoom === undefined ? 1 : Number(body.zoom);
    if (!(zoom >= 1 && zoom <= MAX_ZOOM)) throw new Error(`The zoom is a number from 1 to ${MAX_ZOOM}.`);
    const chapterId = body?.chapterId ? getChapter(studio, String(body.chapterId)).id : undefined;
    const fit = body?.fit === undefined ? undefined : (String(body.fit) as Fit);
    if (fit && !(FITS as readonly string[]).includes(fit)) throw new Error(`The fit is one of: ${FITS.join(", ")}.`);
    const captions = typeof body?.captions === "boolean" ? body.captions : undefined;
    // A zoom only means something for a whole picture; left out, the export decides how to frame.
    background(o.export(project.id, { format, zoom: body?.zoom === undefined ? undefined : zoom, fit, captions, chapterId }).catch((err) => {
      studio.emit("notice", { projectId: project.id, data: { level: "error", message: (err as Error).message } });
    }));
    return { started: true };
  });

  // Narration in more languages: made from the latest export, without rendering anything.
  route("POST", "/api/projects/:project/languages", ({ params, body }) => {
    const project = getProject(studio, params.project!);
    let languages: string[] | undefined;
    try {
      languages = Array.isArray(body?.languages) ? body.languages.map((c: unknown) => getLanguage(String(c)).code) : undefined;
    } catch (err) {
      throw new Refused((err as Error).message);
    }
    background(o.languages(project.id, { languages, exportId: typeof body?.exportId === "string" ? body.exportId : undefined }).catch((err) => {
      studio.emit("notice", { projectId: project.id, data: { level: "error", message: (err as Error).message } });
    }));
    return { started: true };
  });
  // A person's own wording of a scene's line in a language. An empty text gives the line back to Claude.
  route("PUT", "/api/scenes/:scene/translations/:language", ({ params, body }) =>
    refuse(() => {
      const scene = getScene(studio, params.scene!);
      const versionId = scene.approvedVersionId ?? scene.currentVersionId;
      const english = (versionId ? getVersion(studio, versionId).spec.narration : scene.plan.narration).replace(/\s+/g, " ").trim();
      return { translation: saveTranslation(studio, scene.id, params.language!, typeof body?.text === "string" ? body.text : "", english) ?? null };
    }),
  );

  route("POST", "/api/projects/:project/stale/rebuild", ({ params }) => ({ scenes: o.rebuildStale(getProject(studio, params.project!).id).length }));
  route("POST", "/api/usage/resume", () => {
    o.resumeNow();
    return { ok: true };
  });

  // ---------- Chapters and scenes ----------
  route("POST", "/api/chapters/:chapter/revise", ({ params, body }) => {
    if (!notes(body)) throw new Refused("Say what should change.");
    getChapter(studio, params.chapter!);
    return { run: o.reviseChapter(params.chapter!, notes(body)).id };
  });
  route("POST", "/api/chapters/:chapter/approve", ({ params }) => {
    const chapter = o.approveChapter(params.chapter!);
    return { status: chapter.status, stage: getProject(studio, chapter.projectId).stage };
  });
  // Every rendered scene of the chapter that waits for review, approved in one go.
  route("POST", "/api/chapters/:chapter/approve-scenes", ({ params }) => refuse(() => ({ approved: o.approveChapterScenes(getChapter(studio, params.chapter!).id).length })));
  route("POST", "/api/chapters/:chapter/build", ({ params }) => {
    o.buildChapter(params.chapter!);
    return { started: true };
  });
  route("POST", "/api/chapters/:chapter/preview", ({ params }) => {
    const chapter = getChapter(studio, params.chapter!);
    background(o.previewChapter(chapter.id).catch((err) => {
      studio.emit("notice", { projectId: chapter.projectId, data: { level: "error", message: (err as Error).message } });
    }));
    return { started: true };
  });
  route("GET", "/api/scenes/:scene", ({ params }) => sceneDetail(studio, params.scene!));
  // A chapter or a scene made in another film style than the video's. A null style follows the level above.
  route("PUT", "/api/chapters/:chapter/style", ({ params, body }) => {
    const style = body?.style ?? null;
    if (style !== null && typeof style !== "string") throw new Refused("Say which style: style, or null to follow the video's.");
    const tag = typeof body?.tag === "string" || body?.tag === null ? (body.tag as string | null) : undefined;
    return refuse(() => {
      const { chapter, stale } = setChapterStyle(studio, getChapter(studio, params.chapter!).id, style, tag);
      return { style: chapter.filmStyle ?? null, tag: chapter.styleTag ?? null, stale: stale.length };
    });
  });
  route("PUT", "/api/scenes/:scene/style", ({ params, body }) => {
    const style = body?.style ?? null;
    if (style !== null && typeof style !== "string") throw new Refused("Say which style: style, or null to follow its chapter's.");
    return refuse(() => {
      const { scene, stale } = setSceneStyle(studio, getScene(studio, params.scene!).id, style);
      return { style: scene.filmStyle ?? null, stale: stale.length };
    });
  });
  route("PATCH", "/api/scenes/:scene/plan", ({ params, body }) => {
    const scene = getScene(studio, params.scene!);
    if (scene.currentVersionId) throw new Refused("This scene has already been built. Ask for changes instead, so the scene is rebuilt to match.");
    updatePlan(studio, scene.id, { title: body.title, narration: body.narration, visualIdea: body.visualIdea, type: body.type, endsOn: body.endsOn, transition: body.transition });
    return { ok: true };
  });
  route("PUT", "/api/scenes/:scene/references", ({ params, body }) => {
    const scene = getScene(studio, params.scene!);
    const role = body?.role ?? null;
    if (typeof body?.assetId !== "string") throw new Refused("Say which file: assetId.");
    if (role !== null && !(REFERENCE_ROLES as readonly string[]).includes(role)) throw new Refused(`A reference is one of: ${REFERENCE_ROLES.join(", ")}.`);
    const atSec = body.atSec === null || body.atSec === undefined ? null : Number(body.atSec);
    if (atSec !== null && !(atSec >= 0)) throw new Refused("atSec is a time in seconds.");
    setSceneReference(studio, scene.id, role === null ? { assetId: body.assetId, role: null } : { assetId: body.assetId, role, note: String(body.note ?? ""), atSec });
    return { ok: true };
  });
  route("POST", "/api/scenes/:scene/approve", ({ params, body }) => ({ status: o.approveScene(params.scene!, notes(body)).status }));
  route("POST", "/api/scenes/:scene/revise", ({ params, body }) => ({ run: o.reviseScene(params.scene!, notes(body)).id }));
  route("POST", "/api/scenes/:scene/build", ({ params }) => ({ run: o.buildScene(params.scene!).id }));
  // A 3D scene whose engine changed family: written again for the engine its settings now ask for.
  route("POST", "/api/scenes/:scene/switch-engine", ({ params }) => refuse(() => ({ run: o.switchSceneEngine(params.scene!).id })));
  route("POST", "/api/scenes/:scene/render", ({ params }) => {
    getScene(studio, params.scene!);
    background(o.renderScene(params.scene!));
    return { started: true };
  });
  route("GET", "/api/scenes/:scene/compare", ({ params, url }) => sceneComparison(studio, params.scene!, Number(url.searchParams.get("a")), Number(url.searchParams.get("b"))));
  route("POST", "/api/scenes/:scene/rollback", ({ params, body }) => ({ status: rollbackScene(studio, params.scene!, Number(body.version)).status }));
  // Changing the order or removing a scene builds nothing: clips and narration belong to each scene. Joined videos show as out of date.
  route("POST", "/api/scenes/:scene/move", ({ params, body }) => {
    if (body?.direction !== "earlier" && body?.direction !== "later") throw new Refused('Say which way: direction is "earlier" or "later".');
    const scene = moveScene(studio, params.scene!, body.direction);
    return { chapterId: scene.chapterId, position: scene.position };
  });
  route("DELETE", "/api/scenes/:scene", ({ params }) => {
    deleteScene(studio, params.scene!);
    return { ok: true };
  });
  // Build the 3D model a scene asked for.
  route("POST", "/api/shared-requests/:id/build", ({ params }) => refuse(() => ({ run: o.buildRequestedModel(params.id!).id })));
  route("POST", "/api/shared-requests/:id/close", ({ params, body }) => {
    closeSharedRequest(studio, params.id!, body?.status === "done" ? "done" : "declined");
    return { ok: true };
  });

  // ---------- Assets ----------
  route("POST", "/api/projects/:project/assets", async ({ params, req }) => {
    const project = getProject(studio, params.project!);
    const name = path.basename(decodeURIComponent(String(req.headers["x-file-name"] ?? "")));
    if (!name) throw new Refused("The upload has no file name.");
    // Streamed to a temporary file, so a large clip never sits in memory.
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-upload-"));
    const tmp = path.join(tmpDir, name);
    try {
      await new Promise<void>((resolve, reject) => {
        let size = 0;
        const out = fs.createWriteStream(tmp);
        req.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_UPLOAD) req.destroy(new Refused("That file is larger than 2 GB."));
        });
        req.on("error", reject);
        out.on("error", reject);
        out.on("finish", resolve);
        req.pipe(out);
      });
      const asset = await importAsset(studio, project.id, tmp, { originalName: name });
      prepare(asset);
      await share(project.id);
      return { id: asset.id, kind: asset.kind, warnings: (asset.meta.model as ModelInfo | undefined)?.warnings ?? drawingInfo(asset)?.warnings ?? [] };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
  route("POST", "/api/projects/:project/links", async ({ params, body }) => {
    const project = getProject(studio, params.project!);
    const use = body?.use === "source" || body?.use === "model" ? body.use : undefined;
    try {
      const added = await addLink(studio, project.id, { url: String(body?.url ?? ""), use, note: typeof body?.note === "string" ? body.note : undefined });
      await share(project.id);
      return { id: added.asset.id, label: added.asset.label, thumbnailId: added.thumbnail?.id ?? null, warnings: added.warnings };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("PATCH", "/api/assets/:asset", ({ params, body }) => {
    const asset = getAsset(studio, params.asset!);
    if (body.label !== undefined || body.sourceNote !== undefined) updateAsset(studio, asset.id, { label: body.label, sourceNote: body.sourceNote });
    if (body.use !== undefined) {
      try {
        setDocumentUse(studio, asset.projectId, asset.id, String(body.use));
      } catch (err) {
        throw new Refused((err as Error).message);
      }
    }
    if (body.reference !== undefined) {
      const role = body.reference?.role ?? null;
      if (role !== null && !(REFERENCE_ROLES as readonly string[]).includes(role)) throw new Refused(`A reference is one of: ${REFERENCE_ROLES.join(", ")}.`);
      setProjectReference(studio, asset.projectId, role === null ? { assetId: asset.id, role: null } : { assetId: asset.id, role, note: String(body.reference.note ?? "") });
      studio.emit("asset.changed", { projectId: asset.projectId, targetId: asset.id });
    }
    // What is said about a shared asset is said in every video that holds a copy of it.
    pushSharedDetails(studio, asset.id);
    return { ok: true };
  });
  // ---------- The cast of a story: Grease Pencil files and their cards ----------
  route("GET", "/api/assets/:asset/sheet", ({ params }) => refuse(() => o.lanes.run("renders", () => castSheetView(studio, params.asset!))));
  route("PUT", "/api/assets/:asset/card", ({ params, body }) =>
    refuse(() => {
      const saved = saveCard(studio, params.asset!, body?.card ?? {}, body?.approve === true ? { approve: true } : {});
      if (!saved.ok) throw new Error(saved.problems.join(" "));
      pushSharedDetails(studio, params.asset!);
      o.afterCastChange(getAsset(studio, params.asset!).projectId);
      return { card: saved.card };
    }),
  );
  // Claude draws a cast member with Grease Pencil: from a description, or after one of the video's shared 2D parts.
  route("POST", "/api/projects/:project/cast/draw", ({ params, body }) =>
    refuse(() => ({ run: o.drawCast(getProject(studio, params.project!).id, { name: String(body?.name ?? ""), role: String(body?.role ?? "character"), brief: String(body?.brief ?? ""), ...(body?.from ? { from: String(body.from) } : {}) }).id })),
  );
  // Draw a cast member Claude drew again, with a change. Its card waits for approval again.
  route("POST", "/api/assets/:asset/redraw", ({ params, body }) =>
    refuse(() => {
      const asset = getAsset(studio, params.asset!);
      return { run: o.redrawCast(asset.projectId, asset.id, notes(body)).id };
    }),
  );
  // The cast the script names for its cartoon scenes: one can be left off the list to draw, and put back.
  route("POST", "/api/projects/:project/cast/:name/leave-out", ({ params }) =>
    refuse(() => {
      const id = getProject(studio, params.project!).id;
      leaveOutScriptCast(studio, id, params.name!);
      o.afterCastChange(id);
      return { ok: true };
    }),
  );
  route("POST", "/api/projects/:project/cast/:name/put-back", ({ params }) =>
    refuse(() => {
      const id = getProject(studio, params.project!).id;
      putBackScriptCast(studio, id, params.name!);
      return { runs: o.drawScriptCast(id).map((r) => r.id) };
    }),
  );
  route("POST", "/api/assets/:asset/card/approve", ({ params, body }) =>
    refuse(() => {
      const card = approveCard(studio, params.asset!, body?.approved !== false);
      pushSharedDetails(studio, params.asset!);
      o.afterCastChange(getAsset(studio, params.asset!).projectId);
      return { card };
    }),
  );
  // Files this video can take from the project's shared assets, from other projects and from other videos.
  // What the video's runs cost, by stage and by scene.
  // Before a render: which scenes would reuse a clip they have and which would render again, and why.
  route("GET", "/api/projects/:project/render-plan", ({ params, url }) => {
    const project = getProject(studio, params.project!);
    const chapterId = url.searchParams.get("chapter") ? getChapter(studio, url.searchParams.get("chapter")!).id : undefined;
    return planRender(studio, project.id, { quality: url.searchParams.get("quality") === "preview" ? "preview" : "final", chapterId });
  });
  route("GET", "/api/projects/:project/usage", ({ params }) => refuse(() => usageReport(studio, getProject(studio, params.project!).id)));
  route("GET", "/api/projects/:project/sources", ({ params }) => ({ sources: sourceList(studio, params.project!) }));
  route("POST", "/api/projects/:project/assets/copy", ({ params, body }) =>
    refuse(async () => {
      const project = getProject(studio, params.project!);
      const ids: string[] = Array.isArray(body?.assetIds) ? body.assetIds.map(String) : [];
      if (!ids.length) throw new Error("Say which files: assetIds.");
      const copies = [];
      for (const id of ids) copies.push(await copyAsset(studio, getAsset(studio, id).id, project.id));
      for (const copy of copies) prepare(copy);
      await share(project.id);
      return { added: copies.map((c) => c.id) };
    }),
  );
  // ---------- Generated images ----------
  route("POST", "/api/projects/:project/images", ({ params, body }) => {
    if (typeof body?.enabled !== "boolean") throw new Refused("Say whether generated images are allowed: enabled true or false.");
    setImagesEnabled(studio, getProject(studio, params.project!).id, body.enabled);
    return { ok: true, enabled: body.enabled };
  });
  route("POST", "/api/projects/:project/images/generate", async ({ params, body }) => {
    const project = getProject(studio, params.project!);
    try {
      const { asset } = await generateImage(studio, project.id, { prompt: String(body?.prompt ?? ""), label: typeof body?.label === "string" ? body.label : undefined, aspect: typeof body?.aspect === "string" ? body.aspect : undefined, by: "you" });
      await share(project.id);
      return { id: asset.id };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/assets/:asset/regenerate", async ({ params, body }) => {
    const asset = getAsset(studio, params.asset!);
    const before = asset.meta.generated as { prompt?: string; aspect?: string } | undefined;
    try {
      const made = await generateImage(studio, asset.projectId, { prompt: String(body?.prompt ?? before?.prompt ?? ""), aspect: before?.aspect, replaceAssetId: asset.id, by: "you" });
      return { id: made.asset.id, scenesNowStale: made.stale.length };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  /** The key is written to the workspace and never sent back. */
  route("POST", "/api/image-key", ({ body }) => {
    try {
      saveImageKey(studio, String(body?.key ?? ""));
      return { ok: true };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  // ---------- Photos from Unsplash ----------
  route("GET", "/api/projects/:project/photos", async ({ params, url }) => {
    const project = getProject(studio, params.project!);
    const orientation = url.searchParams.get("orientation") ?? "";
    try {
      return await searchPhotos(
        studio,
        { query: url.searchParams.get("query") ?? "", page: Number(url.searchParams.get("page")) || 1, orientation: (PHOTO_ORIENTATIONS as readonly string[]).includes(orientation) ? (orientation as PhotoOrientation) : undefined },
        project.id,
      );
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("POST", "/api/projects/:project/photos", async ({ params, body }) => {
    const project = getProject(studio, params.project!);
    try {
      const { asset, added } = await addPhoto(studio, project.id, { photoId: String(body?.photoId ?? ""), label: typeof body?.label === "string" ? body.label : undefined, by: "you" });
      if (added) await share(project.id);
      return { id: asset.id, added };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  /** The key is written to the workspace and never sent back. */
  route("POST", "/api/photo-key", ({ body }) => {
    try {
      savePhotoKey(studio, String(body?.key ?? ""));
      return { ok: true };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  // ---------- Sound effects described in words ----------
  /** The Freesound key is written to the workspace and never sent back. */
  route("POST", "/api/sound-key", ({ body }) => {
    try {
      saveFreesoundKey(studio, String(body?.key ?? ""));
      return { ok: true };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  /** Throw a kept sound away. The next preview or video makes or finds another one for the same words. */
  route("POST", "/api/sounds/:key/again", ({ params }) => {
    try {
      forgetSound(studio, params.key!);
      return { ok: true };
    } catch (err) {
      throw new Refused((err as Error).message);
    }
  });
  route("GET", "/api/assets/:asset/keyframes", ({ params, url }) => assetKeyframes(studio, params.asset!, Number(url.searchParams.get("max")) || undefined));
  route("DELETE", "/api/assets/:asset", ({ params }) => {
    deleteAsset(studio, params.asset!);
    return { ok: true };
  });

  // ---------- Runs ----------
  route("GET", "/api/runs/:run/log", ({ params, url }) => {
    const run = getRun(studio, params.run!);
    return { status: run.status, error: run.error, ...readRunLog(studio, run.id, Number(url.searchParams.get("after") ?? 0)) };
  });
  route("POST", "/api/runs/:run/cancel", ({ params }) => {
    o.cancel(params.run!);
    return { ok: true };
  });

  // ---------- Live updates ----------
  const streams = new Set<http.ServerResponse>();
  let lastEvent = studio.lastEventId();
  const pump = setInterval(() => {
    if (!streams.size) {
      lastEvent = studio.lastEventId();
      return;
    }
    // Runs change the database from their own processes, so new rows are the one place every change shows up.
    const events = studio.eventsAfter(lastEvent);
    if (!events.length) return;
    lastEvent = events.at(-1)!.id;
    const data = events.map((e) => `id: ${e.id}\ndata: ${JSON.stringify({ kind: e.kind, projectId: e.projectId, targetId: e.targetId, data: e.data })}\n\n`).join("");
    for (const res of streams) res.write(data);
  }, 400);
  pump.unref();
  const beat = setInterval(() => {
    for (const res of streams) res.write(": still here\n\n");
  }, 20_000);
  beat.unref();

  // ---------- The GUI itself ----------
  let bundle: { js: string; at: number } | undefined;
  const appJs = async () => {
    const dev = Boolean(process.env.STUDIO_DEV);
    if (bundle && !dev) return bundle.js;
    const result = await build({
      entryPoints: [path.join(WEB_DIR, "src", "main.tsx")],
      bundle: true,
      write: false,
      format: "esm",
      target: "es2022",
      jsx: "automatic",
      minify: !dev,
      sourcemap: dev ? "inline" : false,
      define: { "process.env.NODE_ENV": dev ? '"development"' : '"production"' },
      absWorkingDir: REPO_ROOT,
      logLevel: "silent",
    });
    bundle = { js: result.outputFiles[0]!.text, at: Date.now() };
    return bundle.js;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      // Only pages served from this server may talk to it: another site open in the browser must not.
      const host = (req.headers.host ?? "").replace(/:\d+$/, "");
      if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) throw new Refused("This server only answers on localhost.", 403);
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw new Refused("Requests from other sites are not allowed.", 403);
      if (req.method !== "GET" && req.method !== "HEAD" && req.headers["x-studio"] !== "1") throw new Refused("Requests from other sites are not allowed.", 403);

      if (url.pathname === "/api/events") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
        res.write(": connected\n\n");
        streams.add(res);
        req.on("close", () => streams.delete(res));
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        for (const r of routes) {
          const match = r.method === req.method ? r.pattern.exec(url.pathname) : null;
          if (!match) continue;
          const params = Object.fromEntries(r.keys.map((key, i) => [key, decodeURIComponent(match[i + 1]!)]));
          const isJson = (req.headers["content-type"] ?? "").includes("application/json");
          const body = isJson ? await readJson(req) : {};
          const result = await r.handler({ params, body, req, res, url });
          // A handler that sends a file answers for itself.
          if (res.headersSent) return;
          return json(res, 200, result ?? { ok: true });
        }
        throw new Refused("There is nothing at this address.", 404);
      }
      if (url.pathname.startsWith("/files/")) return serve(projectsDir, req, res, url.pathname.slice("/files".length), false);
      if (url.pathname === "/app.js") {
        const js = await appJs();
        res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" });
        return void res.end(js);
      }
      if (url.pathname === "/app.css") return serve(path.join(WEB_DIR, "src"), req, res, "/styles.css", false);
      // Every other address is a page of the app, which finds its own way from the URL.
      return serve(WEB_DIR, req, res, "/index.html", false);
    } catch (err) {
      const refused = err instanceof Refused;
      // Problems a person can fix, such as approving too early, are thrown as plain errors by the studio.
      const message = err instanceof z.ZodError ? err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") : err instanceof Error ? err.message : String(err);
      if (!res.headersSent) json(res, refused ? err.status : /^No (project|video|scene|chapter|run|asset)\b/.test(message) ? 404 : 400, { error: message });
      else res.end();
    }
  });

  const wanted = opts.port ?? studio.config.studio.port;
  const port = await new Promise<number>((resolve, reject) => {
    server.once("error", (err: NodeJS.ErrnoException) =>
      reject(err.code === "EADDRINUSE" ? new Error(`Port ${wanted} is in use. Is the studio already running? Otherwise pass --port or set STUDIO_PORT.`) : err),
    );
    server.listen(wanted, "127.0.0.1", () => resolve((server.address() as { port: number }).port));
  });
  return {
    url: `http://localhost:${port}`,
    port,
    orchestrator: o,
    close: async () => {
      clearInterval(pump);
      clearInterval(beat);
      for (const res of streams) res.end();
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(text) });
  res.end(text);
}

function readBytes(req: http.IncomingMessage, limit: number, tooLarge: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Refused(tooLarge));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("error", reject);
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function readJson(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_JSON) {
        reject(new Refused("That request is too large."));
        req.destroy();
      } else chunks.push(chunk);
    });
    req.on("error", reject);
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text.trim()) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new Refused("The request is not valid JSON."));
      }
    });
  });
}
