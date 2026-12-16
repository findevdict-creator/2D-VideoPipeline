import type { FilmStyle } from "../../core/src/studio/model/filmStyle";
import type { assetKeyframes, castSheetView, channelList, channelSnapshot, groupList, groupSnapshot, projectList, projectSnapshot, sceneComparison, sceneDetail, sourceList, todayList } from "../../server/src/snapshot";

export type Snapshot = ReturnType<typeof projectSnapshot>;
export type SceneCard = Snapshot["scenes"][number];
/** What the studio would read from a pasted script. */
export interface ScriptPreview {
  format: "json" | "text";
  problems: string[];
  words: number;
  spokenSec: number;
  chapters: number;
  scenes: number;
  notes: number;
  transitions: number;
  sounds: number;
  leftOut: string[];
  ignored: string[];
  warnings: string[];
  opening: string;
}
export type SceneDetail = Awaited<ReturnType<typeof sceneDetail>>;
export type Keyframes = Awaited<ReturnType<typeof assetKeyframes>>;
export type Comparison = ReturnType<typeof sceneComparison>;
/** A video as lists show it. In the code a video is a "project"; what the person calls a project is a "group". */
export type ProjectSummary = ReturnType<typeof projectList>[number];
export type GroupSummary = ReturnType<typeof groupList>[number];
/** A video or Short as the Today page shows it: what it needs next, and from whom. */
export type TodayVideo = ReturnType<typeof todayList>[number];
export type GroupSnapshot = ReturnType<typeof groupSnapshot>;
/** A channel holds projects, and has assets of its own: its logo, its intro and its outro. */
export type ChannelSummary = ReturnType<typeof channelList>[number];
export type ChannelSnapshot = ReturnType<typeof channelSnapshot>;
export type MovePreview = import("../../core/src/studio/moveChannel").MovePreview;
export type AssetSource = ReturnType<typeof sourceList>[number];
export interface NewVideo {
  description: string;
  title?: string;
  targetDurationSec: number;
  aspect: string;
  /** "story" for a cartoon told with the person's Grease Pencil drawings. Left out, an explainer. */
  mode?: "explainer" | "story";
  /** The project to put it in. */
  groupId?: string;
  /** False creates the video without writing its outline, so files can be added first. */
  start?: boolean;
  /** Shorts to plan from the same description. */
  shorts?: { count: number; lengthSec: number };
  /** Hold the long video once its outline is approved, and make only the Shorts until asked for the full video. */
  shortFirst?: boolean;
  /** A script the person wrote themselves. The video is built from it, word for word, and its length follows it. */
  ownScript?: string;
  /** With a script: the length the person asked for, when they chose one. It is only compared with the script's. */
  wantedSec?: number;
  /** The film style the video is made in, by its id. Left out, the studio's own look. */
  filmStyle?: string;
  /** Claude tags each chapter and suggests a style for it when the outline is written. */
  suggestStyles?: boolean;
  /** Make every scene of the video in Blender. */
  blenderOnly?: boolean;
}
/** A video noted in the backlog: a title is enough. */
export interface BacklogEntry {
  title: string;
  description?: string;
  notes?: string;
  targetDurationSec?: number;
  aspect?: string;
  targetDate?: string;
  groupId?: string;
  mode?: "explainer" | "story";
}
export type ResearchItem = NonNullable<Snapshot["research"]["found"]>["items"][number];
export type Run = Snapshot["runs"][number];
export type Asset = Snapshot["assets"][number];
export type Drawing = NonNullable<Asset["drawing"]>;
export type CastCard = NonNullable<Drawing["card"]>;
export type CastSheet = Awaited<ReturnType<typeof castSheetView>>;
export type PhotoSearch = Awaited<ReturnType<typeof import("../../core/src/studio/photos").searchPhotos>>;
export type Photo = PhotoSearch["results"][number];
export type Stage = Snapshot["project"]["stage"];

export interface LogLine {
  at: string;
  kind: "text" | "tool" | "result" | "info" | "error";
  text: string;
}

async function request<T>(method: string, url: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const isFile = body instanceof Blob;
  const res = await fetch(url, {
    method,
    headers: { "x-studio": "1", ...(body !== undefined && !isFile ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : isFile ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: `The studio answered with ${res.status}.` }));
  if (!res.ok) throw new Error(data.error ?? `The studio answered with ${res.status}.`);
  return data as T;
}

export interface SetupCheck {
  items: { id: string; name: string; state: "ready" | "stand-in" | "missing"; detail: string; unlocks: string; how: string; needed: boolean }[];
  ready: number;
  total: number;
}

export const api = {
  today: () => request<{ videos: TodayVideo[] }>("GET", "/api/today"),
  projects: () => request<{ workspace: string; runner: string; channels: ChannelSummary[]; groups: GroupSummary[]; projects: ProjectSummary[]; archived: ProjectSummary[] }>("GET", "/api/projects"),
  group: (slug: string) => request<GroupSnapshot>("GET", `/api/groups/${encodeURIComponent(slug)}`),
  channel: (slug: string) => request<ChannelSnapshot>("GET", `/api/channels/${encodeURIComponent(slug)}`),
  createChannel: (input: { name: string; description?: string }) => request<{ slug: string }>("POST", "/api/channels", input),
  updateChannel: (slug: string, patch: { name?: string; description?: string }) => request<{ slug: string }>("PATCH", `/api/channels/${encodeURIComponent(slug)}`, patch),
  deleteChannel: (slug: string) => request("DELETE", `/api/channels/${encodeURIComponent(slug)}`),
  setBumper: (slug: string, slot: "intro" | "outro", asset: string | null) => request("PUT", `/api/channels/${encodeURIComponent(slug)}/${slot}`, { asset }),
  moveGroup: (slug: string, channel: string, dropUnused = false) => request<{ channel: string; added: number; removed: number }>("POST", `/api/groups/${encodeURIComponent(slug)}/channel`, { channel, dropUnused }),
  /** What moving a project to a channel would change. Changes nothing. */
  setupCheck: () => request<SetupCheck>("GET", "/api/setup"),
  recheckSetup: () => request<SetupCheck>("POST", "/api/setup/recheck"),
  previewMove: (slug: string, channel: string) => request<MovePreview>("GET", `/api/groups/${encodeURIComponent(slug)}/channel/${encodeURIComponent(channel)}`),
  createGroup: (input: { name: string; description?: string; channel?: string }) => request<{ slug: string }>("POST", "/api/groups", input),
  updateGroup: (slug: string, patch: { name?: string; description?: string }) => request<{ slug: string }>("PATCH", `/api/groups/${encodeURIComponent(slug)}`, patch),
  deleteGroup: (slug: string) => request("DELETE", `/api/groups/${encodeURIComponent(slug)}`),
  archiveVideo: (slug: string, archived: boolean) => request("POST", `/api/projects/${encodeURIComponent(slug)}/archive`, { archived }),
  deleteVideo: (slug: string) => request("DELETE", `/api/projects/${encodeURIComponent(slug)}`),
  approveWaitingScenes: (slug: string) => request<{ approved: number }>("POST", `/api/projects/${encodeURIComponent(slug)}/approve-scenes`, {}),
  sendFinding: (slug: string, finding: { sceneId?: string; chapterId?: string; notes: string }) => request<{ sent: "scene" | "chapter" }>("POST", `/api/projects/${encodeURIComponent(slug)}/findings/send`, finding),
  moveVideo: (slug: string, group: string | null) => request("POST", `/api/projects/${encodeURIComponent(slug)}/move`, { group }),
  /** One Short from the person's own words, made inside the long video and written around its look and shared parts. */
  writeShort: (slug: string, input: { prompt: string; lengthSec: number; title?: string; sharesLook?: boolean; start?: boolean }) => request<{ short: string; sharesLook: boolean }>("POST", `/api/projects/${encodeURIComponent(slug)}/shorts/write`, input),
  /** Which of the long video's built scenes could tell a Short with this title. Nothing is made. */
  suggestScenes: (slug: string, input: { title: string; about?: string; lengthSec: number }) => request<{ sceneIds: string[]; why: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/shorts/suggest-scenes`, input),
  /** One Short built from scenes the long video already has, with new narration. */
  shortFromScenes: (slug: string, input: { title: string; about?: string; lengthSec: number; sceneIds: string[]; start?: boolean }) => request<{ short: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/shorts/from-scenes`, input),
  /** Have a Short use its long video's look and shared parts, or get its own. */
  useLongVideoLook: (slug: string, on: boolean) => request<{ sharesLook: boolean }>("POST", `/api/projects/${encodeURIComponent(slug)}/look`, { on }),
  /** Change a shared part that is already built. */
  reviseShared: (slug: string, name: string, notes: string) => request<{ run: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/shared/${encodeURIComponent(name)}/revise`, { notes }),
  /** Have Claude build a 3D model in Blender for this video. */
  buildModel: (slug: string, name: string, brief: string) => request<{ run: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/models`, { name, brief }),
  /** Share an approved 3D model with every video of the project, or of the channel. */
  saveCharacter: (slug: string, entry: Record<string, unknown>) => request("POST", `/api/projects/${encodeURIComponent(slug)}/characters`, entry),
  removeCharacter: (slug: string, name: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/characters/${encodeURIComponent(name)}/remove`, {}),
  leaveOutModel: (slug: string, name: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/models/${encodeURIComponent(name)}/leave-out`, {}),
  putBackModel: (slug: string, name: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/models/${encodeURIComponent(name)}/put-back`, {}),
  shareModel: (slug: string, name: string, to: "project" | "channel") => request<{ library: string; videos: number }>("POST", `/api/projects/${encodeURIComponent(slug)}/shared/${encodeURIComponent(name)}/share`, { to }),
  /** Build the 3D model a scene asked for. */
  buildRequestedModel: (id: string) => request<{ run: string }>("POST", `/api/shared-requests/${id}/build`, {}),
  approveShared: (slug: string, name: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/shared/${encodeURIComponent(name)}/approve`, {}),
  planShorts: (slug: string, input: { count: number; lengthSec: number; start?: boolean; sharesLook?: boolean }) => request<{ shorts: string[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/shorts`, input),
  assetSources: (slug: string) => request<{ sources: AssetSource[] }>("GET", `/api/projects/${encodeURIComponent(slug)}/sources`),
  copyAssets: (slug: string, assetIds: string[]) => request<{ added: string[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/assets/copy`, { assetIds }),
  approveChapterScenes: (id: string) => request<{ approved: number }>("POST", `/api/chapters/${id}/approve-scenes`, {}),
  recommendLength: (description: string) => request<{ seconds: number; reason: string }>("POST", "/api/recommend-length", { description }),
  createProject: (input: NewVideo) => request<{ slug: string; shorts: string[]; shortsError?: string }>("POST", "/api/projects", input),
  /** Note videos in the backlog. Nothing is started. */
  addToBacklog: (entries: BacklogEntry[]) => request<{ slugs: string[] }>("POST", "/api/backlog", { entries }),
  orderBacklog: (ids: string[]) => request("POST", "/api/backlog/order", { ids }),
  /** A video's brief: what it is called and about, and what the backlog keeps with it. An empty date clears it. */
  saveBrief: (slug: string, brief: { title?: string; description?: string; notes?: string; targetDurationSec?: number; targetDate?: string; planStatus?: "idea" | "ready" }) => request("PATCH", `/api/projects/${encodeURIComponent(slug)}`, brief),
  setShape: (slug: string, aspect: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/shape`, { aspect }),
  research: (slug: string, focus?: string) => request<{ run: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/research`, { focus }),
  importResearch: (slug: string, items: string[]) => request<{ added: string[]; failed: { title: string; problem: string }[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/research/import`, { items }),
  dismissResearch: (slug: string, items: string[], dismissed = true) => request("POST", `/api/projects/${encodeURIComponent(slug)}/research/dismiss`, { items, dismissed }),
  keepResearchBrief: (slug: string) => request<{ id: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/research/brief`, {}),
  setLookOnly: (assetId: string, lookOnly: boolean) => request("POST", `/api/assets/${assetId}/look-only`, { lookOnly }),
  /** Where the script is downloaded from, as Markdown. */
  scriptUrl: (slug: string) => `/api/projects/${encodeURIComponent(slug)}/script.md`,
  /** The pictures a cast member is approved from. Drawn the first time they are asked for. */
  castSheet: (assetId: string) => request<CastSheet>("GET", `/api/assets/${assetId}/sheet`),
  saveCard: (assetId: string, card: unknown, approve = false) => request<{ card: CastCard }>("PUT", `/api/assets/${assetId}/card`, { card, approve }),
  /** Have Claude draw a cast member with Grease Pencil, from a description or after a shared 2D part. */
  drawCast: (slug: string, input: { name: string; role: string; brief: string; from?: string }) => request<{ run: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/cast/draw`, input),
  /** Leave a cast member the script names off the list to draw, or put it back. */
  leaveOutCast: (slug: string, name: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/cast/${encodeURIComponent(name)}/leave-out`, {}),
  putBackCast: (slug: string, name: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/cast/${encodeURIComponent(name)}/put-back`, {}),
  /** Have Claude draw a cast member it drew again, with a change. */
  redrawCast: (assetId: string, notes: string) => request<{ run: string }>("POST", `/api/assets/${assetId}/redraw`, { notes }),
  approveCard: (assetId: string, approved = true) => request<{ card: CastCard }>("POST", `/api/assets/${assetId}/card/approve`, { approved }),
  project: (slug: string) => request<Snapshot>("GET", `/api/projects/${encodeURIComponent(slug)}`),
  chooseColours: (slug: string, choice: { scheme?: string; palette?: Record<string, string>; fontFamily?: string; locked?: boolean }) =>
    request<{ scenesNowStale: number; warnings: string[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/colours`, choice),
  designThumbnail: (slug: string, notes?: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/thumbnail`, { notes }),
  writeYouTube: (slug: string, notes?: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/youtube`, { notes }),
  checkRetention: (slug: string, notes?: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/retention`, { notes }),
  /** Give a video the person's own script, or replace it, before its outline is approved. */
  previewScript: (script: string) => request<ScriptPreview>("POST", "/api/own-script/preview", { script }),
  setOwnScript: (slug: string, script: string) => request<{ targetDurationSec: number }>("PUT", `/api/projects/${encodeURIComponent(slug)}/own-script`, { script }),
  removeOwnScript: (slug: string) => request("DELETE", `/api/projects/${encodeURIComponent(slug)}/own-script`),
  /** Keep the script as written where a flag points, or show the flag as open again. */
  acceptScriptFlag: (slug: string, flag: string, accepted: boolean) => request("POST", `/api/projects/${encodeURIComponent(slug)}/own-script/flags/${encodeURIComponent(flag)}`, { accepted }),
  reviseScript: (slug: string, notes: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/script/revise`, { notes }),
  approveScript: (slug: string) => request<{ version: number; recut: number[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/script/approve`, {}),
  /** Send a video whose scenes are not built yet back to its outline. Nothing is removed until a new outline is approved. */
  /** Write the style guide again in the video's style and build the shared parts again, keeping the script. */
  redoLook: (slug: string) => request<{ stage: Stage; redo: string[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/look/redo`, {}),
  reopenOutline: (slug: string) => request<{ stage: Stage }>("POST", `/api/projects/${encodeURIComponent(slug)}/outline/reopen`, {}),
  /** Take the reopening back: the outline is approved as it was, and the video is where it stood. */
  keepOutline: (slug: string) => request<{ stage: Stage }>("POST", `/api/projects/${encodeURIComponent(slug)}/outline/keep`, {}),
  checkCoherence: (slug: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/coherence`, {}),
  checkAnswer: (slug: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/answer`, {}),
  confirmAnswer: (slug: string) => request("POST", `/api/projects/${encodeURIComponent(slug)}/answer/confirm`, {}),
  saveYouTube: (slug: string, edits: { title?: string; description?: string; tags?: string; hashtags?: string }) => request("PATCH", `/api/projects/${encodeURIComponent(slug)}/youtube`, edits),
  addLink: (slug: string, input: { url: string; use?: string; note?: string }) => request<{ id: string; label: string; warnings: string[] }>("POST", `/api/projects/${encodeURIComponent(slug)}/links`, input),
  allowImages: (slug: string, enabled: boolean) => request("POST", `/api/projects/${encodeURIComponent(slug)}/images`, { enabled }),
  generateImage: (slug: string, input: { prompt: string; label?: string; aspect?: string }) => request<{ id: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/images/generate`, input),
  regenerateImage: (assetId: string, prompt: string) => request<{ scenesNowStale: number }>("POST", `/api/assets/${assetId}/regenerate`, { prompt }),
  saveImageKey: (key: string) => request("POST", "/api/image-key", { key }),
  searchPhotos: (slug: string, search: { query: string; page?: number; orientation?: string }) =>
    request<PhotoSearch>("GET", `/api/projects/${encodeURIComponent(slug)}/photos?${new URLSearchParams({ query: search.query, page: String(search.page ?? 1), ...(search.orientation ? { orientation: search.orientation } : {}) })}`),
  addPhoto: (slug: string, photoId: string) => request<{ id: string; added: boolean }>("POST", `/api/projects/${encodeURIComponent(slug)}/photos`, { photoId }),
  savePhotoKey: (key: string) => request("POST", "/api/photo-key", { key }),
  saveSoundKey: (key: string) => request("POST", "/api/sound-key", { key }),
  soundAgain: (key: string) => request("POST", `/api/sounds/${encodeURIComponent(key)}/again`),
  setVoice: (slug: string, choice: { voice?: string; pace?: string }) => request("POST", `/api/projects/${encodeURIComponent(slug)}/voice`, choice),
  saveVoice: (name: string, wav: Blob, baseVoice?: string) =>
    request<{ id: string; warnings: string[] }>("POST", "/api/voices", wav, { "x-voice-name": encodeURIComponent(name), ...(baseVoice ? { "x-base-voice": baseVoice } : {}), "content-type": "audio/wav" }),
  setVoiceBase: (voiceSlug: string, baseVoice: string) => request("PATCH", `/api/voices/${encodeURIComponent(voiceSlug)}`, { baseVoice }),
  deleteVoice: (voiceSlug: string) => request("DELETE", `/api/voices/${encodeURIComponent(voiceSlug)}`),
  previewVoice: (slug: string, choice: { voice?: string; pace?: string; text?: string }) => request<{ url: string; silent: boolean }>("POST", `/api/projects/${encodeURIComponent(slug)}/voice/preview`, choice),
  updateSettings: (slug: string, settings: { sceneTypes?: string[]; captions?: boolean; theme?: { look?: string }; voice?: Record<string, unknown>; music?: Record<string, unknown>; sfx?: Record<string, unknown> }) => request("PATCH", `/api/projects/${encodeURIComponent(slug)}`, { settings }),
  startStage: (slug: string, notes?: string, skipResearch = false) => request("POST", `/api/projects/${encodeURIComponent(slug)}/stage/start`, { notes, skipResearch }),
  approveStage: (slug: string) => request<{ stage: Stage; shorts?: string[]; shortsError?: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/stage/approve`, {}),
  /** Hold a video at its outline so only its Shorts are made first, or with `on: false` carry on with the full video. */
  shortFirst: (slug: string, input: { on: boolean; shorts?: { count: number; lengthSec: number } }) => request<{ shortFirst: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/short-first`, input),
  renderPlan: (slug: string) => request<RenderPlan>("GET", `/api/projects/${encodeURIComponent(slug)}/render-plan?quality=final`),
  assemble: (slug: string, quality: "preview" | "final") => request("POST", `/api/projects/${encodeURIComponent(slug)}/assemble`, { quality }),
  rebuildStale: (slug: string) => request<{ scenes: number }>("POST", `/api/projects/${encodeURIComponent(slug)}/stale/rebuild`, {}),
  resumeUsage: () => request("POST", "/api/usage/resume", {}),
  reviseChapter: (id: string, notes: string) => request("POST", `/api/chapters/${id}/revise`, { notes }),
  approveChapter: (id: string) => request<{ status: string; stage: Stage }>("POST", `/api/chapters/${id}/approve`, {}),
  /** The film style a chapter is made in, or null to follow the video's. `tag` says what kind of part it is. */
  setChapterStyle: (id: string, style: string | null, tag?: string | null) => request<{ style: string | null; tag: string | null; stale: number }>("PUT", `/api/chapters/${id}/style`, { style, ...(tag !== undefined ? { tag } : {}) }),
  /** The film style one scene is made in, or null to follow its chapter's. */
  setSceneStyle: (id: string, style: string | null) => request<{ style: string | null; stale: number }>("PUT", `/api/scenes/${id}/style`, { style }),
  buildChapter: (id: string) => request("POST", `/api/chapters/${id}/build`, {}),
  previewChapter: (id: string) => request("POST", `/api/chapters/${id}/preview`, {}),
  scene: (id: string) => request<SceneDetail>("GET", `/api/scenes/${id}`),
  editPlan: (id: string, plan: { title?: string; narration?: string; visualIdea?: string; type?: string; endsOn?: string; transition?: string }) => request("PATCH", `/api/scenes/${id}/plan`, plan),
  approveScene: (id: string) => request("POST", `/api/scenes/${id}/approve`, {}),
  reviseScene: (id: string, notes: string) => request("POST", `/api/scenes/${id}/revise`, { notes }),
  buildScene: (id: string) => request("POST", `/api/scenes/${id}/build`, {}),
  renderScene: (id: string) => request("POST", `/api/scenes/${id}/render`, {}),
  compare: (id: string, a: number, b: number) => request<Comparison>("GET", `/api/scenes/${id}/compare?a=${a}&b=${b}`),
  exportVideo: (slug: string, options: { format: string; zoom?: number; fit?: string; captions?: boolean; chapterId?: string }) => request("POST", `/api/projects/${encodeURIComponent(slug)}/export`, options),
  makeLanguages: (slug: string, languages?: string[]) => request("POST", `/api/projects/${encodeURIComponent(slug)}/languages`, { languages }),
  saveTranslation: (sceneId: string, language: string, text: string) => request("PUT", `/api/scenes/${sceneId}/translations/${language}`, { text }),
  moveScene: (id: string, direction: "earlier" | "later") => request("POST", `/api/scenes/${id}/move`, { direction }),
  deleteScene: (id: string) => request("DELETE", `/api/scenes/${id}`),
  rollbackScene: (id: string, version: number) => request("POST", `/api/scenes/${id}/rollback`, { version }),
  closeSharedRequest: (id: string, status: "done" | "declined") => request("POST", `/api/shared-requests/${id}/close`, { status }),
  upload: (slug: string, file: File) => request<{ id: string }>("POST", `/api/projects/${encodeURIComponent(slug)}/assets`, file, { "x-file-name": encodeURIComponent(file.name), "content-type": "application/octet-stream" }),
  editAsset: (id: string, patch: { label?: string; sourceNote?: string; use?: string; reference?: { role: string | null; note?: string } }) => request("PATCH", `/api/assets/${id}`, patch),
  keyframes: (id: string) => request<Keyframes>("GET", `/api/assets/${id}/keyframes`),
  setSceneReference: (sceneId: string, ref: { assetId: string; role: string | null; note?: string; atSec?: number | null }) => request("PUT", `/api/scenes/${sceneId}/references`, ref),
  deleteAsset: (id: string) => request("DELETE", `/api/assets/${id}`),
  runLog: (id: string, after: number) => request<{ status: string; error: string | null; lines: LogLine[]; next: number }>("GET", `/api/runs/${id}/log?after=${after}`),
  cancelRun: (id: string) => request("POST", `/api/runs/${id}/cancel`, {}),
};

export type { SettingsView, SettingValue } from "../../core/src/studio/settings";
import type { ChangeResult, SettingsView } from "../../core/src/studio/settings";
export type SettingsLevel = SettingsView["level"];
const settingsUrl = (level: SettingsLevel, id?: string) => (level === "studio" ? "/api/settings/studio" : `/api/settings/${level}/${encodeURIComponent(id ?? "")}`);
export type { UsageReport } from "../../core/src/studio/usage";
import type { UsageReport } from "../../core/src/studio/usage";
/** What a video's Claude runs cost, by stage and by scene. */
export const usageApi = { get: (videoId: string) => request<UsageReport>("GET", `/api/projects/${encodeURIComponent(videoId)}/usage`) };

/** A film style as the picker shows it: everything but its guide, which only the makers of a video read. */
export type FilmStyleCard = Omit<FilmStyle, "guide">;

/** Every look a video can be made in, by family. */
export const filmStylesApi = { list: () => request<{ groups: { group: string; styles: FilmStyleCard[] }[] }>("GET", "/api/film-styles") };

/** Settings at one level: the studio, a project, a video or a scene. */
export const settingsApi = {
  get: (level: SettingsLevel, id?: string) => request<SettingsView>("GET", settingsUrl(level, id)),
  change: (level: SettingsLevel, id: string | undefined, change: { set?: Record<string, unknown>; clear?: string[] }) => request<ChangeResult>("PUT", settingsUrl(level, id), change),
  /** Make values set at this level the global ones, and stop setting them here. */
  promote: (level: SettingsLevel, id: string | undefined, keys: string[]) => request<ChangeResult>("POST", `${settingsUrl(level, id)}/promote`, { keys }),
  recheckBlender: () => request<SettingsView["blender"]>("POST", "/api/blender/recheck", {}),
  switchEngine: (sceneId: string) => request("POST", `/api/scenes/${sceneId}/switch-engine`, {}),
};

export interface StudioEvent {
  kind: string;
  projectId: string | null;
  targetId: string | null;
  data: Record<string, unknown>;
}

/** Listen to the studio's live updates. Returns a function that stops listening. */
export function listen(onEvent: (event: StudioEvent) => void): () => void {
  const source = new EventSource("/api/events");
  source.onmessage = (message) => {
    try {
      onEvent(JSON.parse(message.data));
    } catch {
      // A line that is not an event is not worth stopping for.
    }
  };
  return () => source.close();
}

/** What a final render would do now: which scenes reuse a clip and which render again, and why. */
export interface RenderPlan {
  scenes: { sceneId: string; label: string; title: string; reuse: boolean; reason?: string }[];
  blocked: { sceneId: string; label: string; title: string; reason: string }[];
  reused: number;
  rendered: number;
  summary: string;
}
