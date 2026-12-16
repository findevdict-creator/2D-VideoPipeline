import fs from "node:fs";
import path from "node:path";
import { assemble, listRenders, scenesChangedSince, summarizeScenes, type AssembleOptions, type AssembleResult, type SceneProgress } from "./assemble.js";
import { addLanguages, exportVideo, type AddLanguagesOptions, type ExportOptions, type ExportResult } from "./export.js";
import { newId, nowIso } from "./ids.js";
import { ffmpeg } from "./media/ffmpeg.js";
import { Lanes } from "./runs/lanes.js";
import { describeTime, UsageLimitError } from "./runs/limits.js";
import { MockStudioRunner } from "./runs/mock.js";
import { claudeFor, describeUse } from "./runs/claudeOptions.js";
import { sceneBriefing } from "./runs/briefing.js";
import { agentFor, systemPrompt, taskPrompt, type MixedStyleOpts } from "./runs/prompts.js";
import { chapterStyleId, isShortVideo, MAX_STYLES, sceneStyleId, usedStyles } from "./store/styles.js";
import { answerGate } from "./answer.js";
import { approveCard, cardOf, cardProblems, findCast, listCast } from "./cartoon.js";
import { castDrawing, castOfTarget, castTarget, drawnFrom, redrawRequest } from "./castDraw.js";
import { getAsset } from "./store/assets.js";
import { castBrief } from "./castLines.js";
import { castOpen, castToDraw, castWaiting } from "./scriptCast.js";
import { coherenceStatus, writeCoherenceCheck } from "./coherence.js";
import { CHECK_NOTE_PREFIX } from "./checkRules.js";
import { approvedScript, changedChapters, pendingScript, scriptFirst, scriptFromScenes } from "./script.js";
import { hasOwnScript, ownScript, ownScriptCut } from "./ownScript.js";
import { remotionBrowser } from "../render/browser.js";
import { ClaudeCliStudioRunner, type StudioRunner } from "./runs/runner.js";
import { renderSceneClip } from "./scenes/render.js";
import { buildSoundtrack, mixArgs } from "./sound/mix.js";
import type { Studio } from "./studio.js";
import { getChapter, listChapters, syncChapterStatus, updateChapter, type Chapter, type ChapterStatus } from "./store/chapters.js";
import type { Clip, ClipQuality } from "./store/clips.js";
import { approveDocument, latestDocument, saveDocument } from "./store/documents.js";
import { getProject, holdForShorts, longVideoOf, projectPaths, setSharesLook, setShortFirst, updateProject, type Project } from "./store/projects.js";
import { syncFromLongVideo } from "./store/groups.js";
import { prepareDocument } from "./documents.js";
import { describeMaterial, videoMaterial } from "./material.js";
import { researchHome, researchPending, skipPendingResearch } from "./research.js";
import { redoLook } from "./redoLook.js";
import { keepOutline, redoAfterOutline, reopenOutline } from "./reopen.js";
import { appendRunLog, CLOSED_MID_RUN, closedMidRun, createRun, failInterruptedRuns, getRun, lastSessionFor, listRuns, updateRun, type AgentRun, type CastDrawRequest, type RunKind } from "./store/runs.js";
import { addReview, approveScene, beginVersion, continuesFrom, currentVersion, getScene, getVersion, listScenes, reviseScene, sceneLabel, setSceneStatus, updatePlan, updateVersion, versionPaths, type Scene } from "./store/scenes.js";
import { is3d, type SceneSpec } from "./model/scene.js";
import { ENGINE_LABELS, engineSwitch } from "./settings.js";
import { sceneSettings } from "./store/settingsLayers.js";
import { approveShared, closeSharedRequest, findShared, getShared, getSharedRequest, listShared, planShared, SHARED_NAME } from "./store/shared.js";
import { leaveOutModel, modelBuilding, modelPlan, modelsOpen, needsModelStage, partsToBuild, planScriptModels } from "./models3d.js";
import { describeSources, keptSources } from "./fromScenes.js";
import { holdsLook, shortsSharingLook, takeLook, waitsForLook } from "./shortLook.js";
import { ensureVoice, getVoiceTrack } from "./voice.js";

export interface StageStatus {
  stage: Project["stage"];
  /** What this stage is for, in a sentence. */
  about: string;
  /** Runs working on this stage right now. */
  running: number;
  /** What still has to happen before you can approve the stage. Empty means it is ready for you. */
  waitingOn: string[];
}

/** Work is on hold because Claude's usage limit was reached. It continues by itself. */
export interface UsagePause {
  since: string;
  /** When the studio tries again. */
  until: string;
  /** True when Claude said when the limit lifts. False when the studio is simply trying again after a wait. */
  known: boolean;
  /** "limit" is the plan's usage limit; "busy" is a short overload on Claude's side. */
  cause: "limit" | "busy";
  /** Runs waiting for it. */
  waiting: number;
}

const CONTINUE = `You were stopped part-way through this task by a usage limit, and can now carry on. Everything you saved through the studio tools, and every file you wrote, is still there: look at what exists first, and do not redo finished work.

The task was:

`;

const CLOSED_WHILE_BUILDING = "The studio was closed while Claude was building this scene. Continue building to pick up where it stopped.";

const AFTER_CLOSE = `You were stopped part-way through this task because the studio was closed, and it has now been started again. Everything you saved through the studio tools, and every file you wrote, is still there: look at what exists first, and do not redo finished work.

The task was:

`;

const ABOUT: Record<Project["stage"], string> = {
  outline: "The outline: what the video explains, and its chapters.",
  bible: "The style guide: the voice, the look, the colours, and the things that recur, designed from the script.",
  foundation: "Shared parts: the components and characters that recur, built once before any scene.",
  script: "The script: every word of the narration, written as one piece before any scene is planned.",
  models: "3D models: the characters and objects the script suggests, settled before the shared parts so they are built once, in Blender, and not drawn again in 2D.",
  chapters: "The scene list: every scene's narration and what it shows.",
  scenes: "The scenes: each one built, rendered and reviewed on its own.",
  assembly: "The video: every approved scene joined together.",
  done: "The video is finished.",
};

/** The same stages as a story's page names them. */
const ABOUT_STORY: Record<Project["stage"], string> = {
  outline: "The story outline: who wants what, what is in the way, and its sequences.",
  bible: "The story bible: the characters, the world and the tone.",
  foundation: "The cast: your drawings, and what Claude noted each one is and can do. Look at each card, then approve.",
  script: "The screenplay: every line and who says it, written as one piece before any shot is planned.",
  models: "The 3D models the screenplay names. Stories are drawn, so this stage is passed by.",
  chapters: "The shot list: every shot's lines and what it shows.",
  scenes: "The shots: each one staged, drawn and reviewed on its own.",
  assembly: "The video: every approved shot joined together.",
  done: "The story is finished.",
};

/** The points the checks found in the person's own script that they have neither fixed nor kept as written. */
export function ownScriptWaitsForYou(studio: Studio, projectId: string): number {
  return ownScript(studio, projectId)?.flags.filter((f) => !f.accepted).length ?? 0;
}

/** What a stage waits on, said in a story's words. */
export const storyWords = (text: string): string =>
  text
    .replace(/\bscene lists\b/g, "shot lists")
    .replace(/\bscene list\b/g, "shot list")
    .replace(/\bscenes\b/g, "shots")
    .replace(/\bscene\b/g, "shot")
    .replace(/\bChapter\b/g, "Sequence")
    .replace(/\bchapters\b/g, "sequences")
    .replace(/\bchapter\b/g, "sequence")
    .replace(/\bThe script\b/g, "The screenplay")
    .replace(/\bThe style guide\b/g, "The story bible")
    .replace(/\bthe style guide\b/g, "the story bible");

/**
 * Starts and follows the work: Claude runs, renders and assembly, each in a lane that
 * limits how much happens at once. One Orchestrator lives in the GUI server or the CLI.
 */
export class Orchestrator {
  readonly lanes: Lanes<"agents" | "renders" | "light">;
  readonly runner: StudioRunner;
  private readonly aborts = new Map<string, AbortController>();
  private readonly background = new Set<Promise<unknown>>();
  private pause?: { since: number; until: number; known: boolean; cause: "limit" | "busy"; wait: Promise<void>; open: () => void; timer?: ReturnType<typeof setTimeout> };
  /** Pauses in a row with no run finishing in between: each one waits longer. */
  private limitStreak = 0;
  private waitingRuns = 0;
  private stopped = false;
  /** Waited on top of the time Claude names, because two clocks never quite agree. */
  limitMarginMs = 20_000;

  constructor(
    readonly studio: Studio,
    runner?: StudioRunner,
  ) {
    this.lanes = new Lanes(studio.config.studio.lanes);
    this.runner = runner ?? (studio.config.runner === "mock" ? new MockStudioRunner() : new ClaudeCliStudioRunner(studio.config.claudeBin, remotionBrowser));
    // Another studio process may be at work in this workspace, such as the GUI while a terminal command runs. Its runs are not ours to tidy up.
    if (claimWorkspace(studio)) {
      failInterruptedRuns(studio);
      this.settleInterrupted();
    }
  }

  /** Stop everything this orchestrator started: for closing the studio. What was saved stays. */
  stop() {
    this.stopped = true;
    for (const abort of this.aborts.values()) abort.abort();
    this.endPause();
    releaseWorkspace(this.studio);
  }

  /**
   * After the studio was closed in the middle of work: nothing is left looking as if it were
   * still being worked on, and each thing says how to pick it up again.
   */
  private settleInterrupted() {
    const { studio } = this;
    studio.db.run(
      `UPDATE chapters SET status = CASE WHEN EXISTS (SELECT 1 FROM scenes WHERE scenes.chapter_id = chapters.id) THEN 'script_review' ELSE 'planned' END
       WHERE status = 'scripting'`,
    );
    // Renders and joins have no session to continue; what they finished is on disk and the rest is simply done again.
    const jobs = studio.db.all<{ id: string; project_id: string; kind: string; target_id: string | null }>("SELECT id, project_id, kind, target_id FROM jobs WHERE status IN ('queued', 'running')");
    for (const job of jobs) {
      studio.db.run("UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?", [`${CLOSED_MID_RUN} Start it again.`, nowIso(), job.id]);
      studio.emit("job.changed", { projectId: job.project_id, targetId: job.id, data: { kind: job.kind, target: job.target_id, status: "failed" } });
    }
    for (const scene of studio.db.all<{ id: string }>("SELECT id FROM scenes WHERE status = 'in_production'").map((s) => getScene(studio, s.id))) {
      // Claude had handed the scene over and only its render was cut short: it needs rendering, not building.
      if (currentVersion(studio, scene)?.summary) setSceneStatus(studio, scene.id, "stale", "The studio was closed while this scene was being rendered. Render it again.");
      else setSceneStatus(studio, scene.id, "failed", CLOSED_WHILE_BUILDING);
    }
  }

  /** Resolves when everything started so far, and everything that work started in turn, has finished. */
  async idle() {
    while (this.background.size) await Promise.allSettled([...this.background]);
  }

  private track<T>(work: Promise<T>): Promise<T> {
    const settled = work.catch(() => undefined);
    this.background.add(settled);
    void settled.finally(() => this.background.delete(settled));
    return work;
  }

  /** Run something in the background. A failure is shown to the person instead of stopping the studio. */
  private detach(projectId: string, work: Promise<unknown>) {
    void this.track(work).catch((err) => this.studio.emit("notice", { projectId, data: { level: "error", message: (err as Error).message } }));
  }

  // ---------- Runs ----------

  private startRun(input: { projectId: string; kind: RunKind; targetId?: string; notes?: string; task?: "build" | "revise"; cast?: CastDrawRequest }, after?: (run: AgentRun) => Promise<void> | void): AgentRun {
    const { studio } = this;
    const busy = listRuns(studio, input.projectId, { active: true }).find((r) => r.targetKind === input.kind && (r.targetId ?? "") === (input.targetId ?? ""));
    if (busy) throw new Error("That is already being worked on. Wait for it to finish, or cancel it first.");
    // Started again with nothing new to say, after the studio closed part-way through: the same task continues in the same session.
    const cut = input.notes ? undefined : closedMidRun(studio, input.kind, input.targetId ?? null, input.projectId);
    const task = cut?.task ?? input.task ?? (input.notes ? "revise" : "build");
    const run = createRun(studio, {
      projectId: input.projectId,
      kind: input.kind,
      targetId: input.targetId,
      agent: agentFor(input.kind),
      task,
      notes: cut ? cut.payload.notes : input.notes,
      // A revision continues the conversation that made the thing, so Claude remembers why it is the way it is.
      resumeFrom: cut ? cut.claudeSessionId! : task === "revise" ? lastSessionFor(studio, input.kind, input.targetId ?? null, input.projectId) : undefined,
      continued: Boolean(cut),
      cast: cut ? cut.payload.cast : input.cast,
    });
    const abort = new AbortController();
    this.aborts.set(run.id, abort);
    void this.track(
      this.lanes
        .run("agents", () => this.executeRun(run.id, abort.signal))
        .then(async (finished) => {
          this.aborts.delete(run.id);
          await after?.(finished);
        }),
    ).catch((err) => appendRunLog(studio, run, "error", (err as Error).message));
    return run;
  }

  private async executeRun(runId: string, signal: AbortSignal): Promise<AgentRun> {
    const { studio } = this;
    // A run that comes up while a usage limit is in force waits its turn here instead of running into the limit itself.
    await this.clearToRun(signal);
    if (signal.aborted) return updateRun(studio, runId, this.stopped ? { status: "failed", error: CLOSED_MID_RUN, finishedAt: nowIso() } : { status: "cancelled", finishedAt: nowIso() });
    let run = updateRun(studio, runId, { status: "running", startedAt: nowIso() });
    const project = getProject(studio, run.projectId);
    // A Short works from what its long video has, so anything added there since is brought over before the run reads the video.
    if (project.shortOf) {
      for (const copy of await syncFromLongVideo(studio, project.id).catch(() => [])) if (copy.kind === "document") await prepareDocument(studio, copy).catch(() => {});
      // One that shares the long video's look also gets its shared components as they are now.
      try {
        takeLook(studio, project.id);
      } catch (err) {
        appendRunLog(studio, run, "info", `The long video's look could not be brought up to date: ${(err as Error).message}`);
      }
    }
    const p = projectPaths(studio, project);
    const log = (kind: Parameters<typeof appendRunLog>[2], text: string) => appendRunLog(studio, run, kind, text);

    let target: { label?: string; title?: string } = {};
    // The folder stays the same for every run on one target, which is what lets a session be resumed.
    let cwd = path.join(p.work, "agents", run.targetKind);
    if (run.targetKind === "scene") {
      const scene = getScene(studio, run.targetId!);
      target = { label: sceneLabel(studio, scene), title: scene.title };
      cwd = p.sceneDir(scene.id);
      const version = currentVersion(studio, scene);
      // Cleared so that a hand-over at the end is known to come from this run.
      if (version) updateVersion(studio, version.id, { summary: null });
    } else if (run.targetKind === "chapter") {
      const chapter = getChapter(studio, run.targetId!);
      target = { label: String(chapter.position), title: chapter.title };
      cwd = path.join(p.work, "agents", `chapter-${chapter.id}`);
    }
    fs.mkdirSync(cwd, { recursive: true });

    // The outline is told what there is to plan around. With no documents and no files it is told nothing, and plans from the description.
    const material = run.targetKind === "outline" ? describeMaterial(videoMaterial(studio, project.id)) : "";
    // A video built from the person's own script: the runs that plan are told so, and keep its words.
    const own = hasOwnScript(studio, project.id);
    const look = project.sharesLook && holdsLook(studio, project.id) ? longVideoOf(studio, project)?.title : undefined;
    const own3d = run.targetKind === "foundation" && run.targetId ? listShared(studio, project.id).find((s) => s.id === run.targetId) : undefined;
    const part = own3d?.name;
    // The run that builds the shared components is told the 3D models, which are built by runs of their own, so it does not draw them again in 2D.
    const models3d = run.targetKind === "foundation" && !run.targetId ? listShared(studio, project.id).filter((s) => s.kind === "model").map((s) => s.name) : [];
    // A Short built from scenes of its long video: the runs that plan it are told the scenes, and a scene run which one it redraws.
    const sources = run.targetKind === "outline" || run.targetKind === "chapter" || run.targetKind === "scene" ? keptSources(studio, project.id) : [];
    const from = run.targetKind === "scene" ? sources.find((s) => s.n === getScene(studio, run.targetId!).plan.from)?.n : undefined;
    // A run that draws one Grease Pencil cast member: what it is to be, and the shared part it is drawn after.
    const castName = run.targetKind === "foundation" ? castOfTarget(run.targetId) : undefined;
    const castRequest = castName ? (run.payload.cast ?? redrawRequest(studio, project.id, castName)) : undefined;
    const task = taskPrompt(project, run, { ...target, ...(castRequest ? { cast: castRequest } : {}), ...(material ? { material } : {}), ...(look ? { look } : {}), ...(part ? { part, partKind: own3d!.kind, partBuilt: own3d!.currentVersion > 0 } : {}), ...(own ? { ownScript: true } : {}), ...(models3d.length ? { models: models3d } : {}), ...(sources.length && run.targetKind !== "scene" ? { fromScenes: describeSources(sources) } : {}), ...(from ? { from } : {}) });
    // A scene run is handed what it would otherwise fetch piece by piece. If that cannot be put together, the run fetches it itself.
    const briefing = run.targetKind === "scene" ? await sceneBriefing(studio, run, (message) => log("info", message)).catch(() => "") : "";
    // A scene may set its own model and effort; every other run follows its video.
    const use = claudeFor(studio, run.targetKind, run.targetKind === "scene" ? { sceneId: run.targetId! } : { projectId: project.id });
    const request = {
      run,
      project,
      systemPrompt: systemPrompt(run.targetKind, { ...(castRequest ? { castDraw: true, ...(castRequest.form === "3d" ? { cast3d: true } : {}) } : project.settings.cartoon.cast === "3d" && (run.targetKind === "scene" || run.targetKind === "chapter") ? { cast3d: true } : {}), story: project.mode === "story", fromScript: run.targetKind === "chapter" && approvedScript(studio, project.id) !== undefined, drawThumbnail: project.settings.thumbnail.draw, short: project.aspect === "9:16" || Boolean(project.shortOf), ownScript: own && project.mode !== "story", ...runStyle(studio, project, run) }),
      // A run the studio's closing cut short is told so, and looks at what it already saved before going on.
      prompt: (run.payload.continued ? AFTER_CLOSE : "") + task + briefing,
      cwd,
      writesFiles: run.targetKind === "scene",
      webAccess: run.targetKind === "research",
      model: use.model,
      effort: use.effort,
      onLog: log,
      onSession: (sessionId: string) => {
        run = updateRun(studio, runId, { claudeSessionId: sessionId });
      },
      signal,
    };
    log("info", run.payload.continued ? `${run.agent} continues where it stopped when the studio closed${run.payload.notes ? `, on your notes: ${run.payload.notes}` : ""}` : `${run.agent} started${run.payload.notes ? ` on your notes: ${run.payload.notes}` : ""}`);
    // The stand-in runner calls no model, so there is nothing to report.
    if (this.runner.kind !== "mock") log("info", `Running on ${describeUse(use)}.`);
    const started = Date.now();
    const once = async (attempt: typeof request & { resumeSessionId?: string }) => {
      try {
        return await this.runner.run(studio, attempt);
      } catch (err) {
        // A session from another computer, or one Claude Code has cleaned up, cannot be resumed. Start fresh.
        if (!attempt.resumeSessionId || signal.aborted || err instanceof UsageLimitError || !/conversation|session|resume/i.test((err as Error).message)) throw err;
        log("info", "The earlier session could not be continued, so this run starts fresh.");
        return await this.runner.run(studio, request);
      }
    };
    try {
      let attempt: typeof request & { resumeSessionId?: string } = { ...request, resumeSessionId: run.payload.resumeFrom };
      for (let tries = 1; ; tries++) {
        try {
          const result = await once(attempt);
          this.limitStreak = 0;
          return updateRun(studio, runId, {
            status: "done",
            resultText: result.text,
            claudeSessionId: result.sessionId ?? run.claudeSessionId,
            costUsd: result.costUsd ?? null,
            durationMs: result.durationMs ?? Date.now() - started,
            finishedAt: nowIso(),
          });
        } catch (err) {
          if (!(err instanceof UsageLimitError) || signal.aborted) throw err;
          if (tries >= studio.config.studio.usageLimit.maxTries) throw new Error(`${err.message}\nThe limit was still in place after ${tries} tries, so this run stopped. Start it again later.`);
          // Not a failure: the run keeps its place, waits for the limit to lift and continues the same session.
          const pause = this.pauseFor(err);
          log("info", `${err.cause === "busy" ? "Claude is overloaded right now" : "Claude's usage limit was reached"}. This run waits and carries on by itself ${describeTime(new Date(pause.until))}. Nothing it saved is lost.`);
          run = updateRun(studio, runId, { status: "queued" });
          await this.clearToRun(signal);
          if (signal.aborted) throw new Error("Cancelled");
          run = updateRun(studio, runId, { status: "running" });
          log("info", "Carrying on.");
          const session = run.claudeSessionId ?? run.payload.resumeFrom;
          attempt = session ? { ...request, prompt: CONTINUE + task, resumeSessionId: session } : { ...request };
        }
      }
    } catch (err) {
      const message = (err as Error).message;
      log("error", message);
      // Stopped by the studio closing rather than by you: kept apart, so starting it again continues it.
      if (signal.aborted && this.stopped) return updateRun(studio, runId, { status: "failed", error: CLOSED_MID_RUN, durationMs: Date.now() - started, finishedAt: nowIso() });
      return updateRun(studio, runId, { status: signal.aborted ? "cancelled" : "failed", error: message, durationMs: Date.now() - started, finishedAt: nowIso() });
    }
  }

  // ---------- Usage limits ----------

  /** The pause in force, if work is on hold for a usage limit. */
  usagePause(): UsagePause | null {
    const p = this.pause;
    return p ? { since: new Date(p.since).toISOString(), until: new Date(p.until).toISOString(), known: p.known, cause: p.cause, waiting: this.waitingRuns } : null;
  }

  /** Do not wait any longer: let the waiting runs try now. If the limit is still there, they pause again. */
  resumeNow() {
    this.endPause();
  }

  /** Put everything that needs Claude on hold until the limit lifts. Runs that hit the same limit share one pause. */
  private pauseFor(err: UsageLimitError) {
    const now = Date.now();
    const known = Boolean(err.resetAt && err.resetAt.getTime() > now);
    const retry = this.studio.config.studio.usageLimit.retryMinutes;
    const base = err.cause === "busy" ? Math.min(2, retry) : retry;
    const until = known ? err.resetAt!.getTime() + this.limitMarginMs : now + Math.min(base * 2 ** this.limitStreak, Math.max(60, base)) * 60_000;
    if (this.pause) {
      // A stated reset time beats a guess, and the later of two stated times is the one to wait for.
      if (known && (!this.pause.known || until > this.pause.until)) {
        this.pause.until = until;
        this.pause.known = true;
        this.pause.cause = err.cause;
        this.watchPause();
      }
      return this.pause;
    }
    this.limitStreak++;
    let open!: () => void;
    const wait = new Promise<void>((resolve) => (open = resolve));
    this.pause = { since: now, until, known, cause: err.cause, wait, open };
    // Every project waits on the same limit, so every open page hears about it.
    this.studio.emit("usage.paused", { data: { until: new Date(until).toISOString(), known, cause: err.cause } });
    this.watchPause();
    return this.pause;
  }

  /** Looks at the clock every so often, not once, so a computer that slept through the reset still wakes the work up. */
  private watchPause() {
    const p = this.pause;
    if (!p) return;
    clearTimeout(p.timer);
    const left = p.until - Date.now();
    if (left <= 0) return this.endPause();
    p.timer = setTimeout(() => this.watchPause(), Math.min(left, 30_000));
  }

  private endPause() {
    const p = this.pause;
    if (!p) return;
    clearTimeout(p.timer);
    this.pause = undefined;
    p.open();
    if (!this.stopped) this.studio.emit("usage.resumed", {});
  }

  /** Resolves when no usage limit is holding work back, or when the run is cancelled. */
  private async clearToRun(signal: AbortSignal) {
    while (this.pause && !signal.aborted) {
      let cancel!: () => void;
      const cancelled = new Promise<void>((resolve) => (cancel = resolve));
      signal.addEventListener("abort", cancel, { once: true });
      this.waitingRuns++;
      try {
        await Promise.race([this.pause.wait, cancelled]);
      } finally {
        this.waitingRuns--;
        signal.removeEventListener("abort", cancel);
      }
    }
  }

  /** Stop a run. Whatever it had already saved stays. */
  cancel(runId: string) {
    const abort = this.aborts.get(runId);
    if (abort) abort.abort();
    else if (["queued", "running"].includes(getRun(this.studio, runId).status)) {
      updateRun(this.studio, runId, { status: "cancelled", error: "Cancelled", finishedAt: nowIso() });
    }
  }

  // ---------- Stages ----------

  stageStatus(projectId: string): StageStatus {
    const { studio } = this;
    const project = getProject(studio, projectId);
    const active = listRuns(studio, projectId, { active: true });
    const waitingOn: string[] = [];
    const scenes = listScenes(studio, projectId);
    switch (project.stage) {
      case "outline":
        if (!latestDocument(studio, projectId, "outline")) waitingOn.push("The outline has not been written yet.");
        if (!listChapters(studio, projectId).length) waitingOn.push("There are no chapters yet.");
        else if (hasOwnScript(studio, projectId) && !ownScriptCut(studio, projectId)) waitingOn.push("Your script has not been cut into chapters as it stands now. Start the outline again.");
        break;
      case "bible":
        if (waitsForLook(studio, projectId)) waitingOn.push(`This Short uses the look of "${longVideoOf(studio, project)?.title}", whose style guide and shared parts are not approved yet. It carries on by itself once they are.`);
        else if (!latestDocument(studio, projectId, "bible")) waitingOn.push("The style guide has not been written yet.");
        else if (latestDocument(studio, projectId, "bible")!.status === "superseded") waitingOn.push("The style guide has not been written again from the new outline yet.");
        break;
      case "foundation":
        if (project.mode === "story") {
          const cast = listCast(studio, projectId);
          if (!cast.length) waitingOn.push("This story has no cast yet. Add your Grease Pencil files (.blend) under Cast, or have Claude draw them there.");
          for (const member of cast) for (const problem of cardProblems(member.card, member.info)) waitingOn.push(`${member.card.name}: ${problem}`);
        }
        for (const s of listShared(studio, projectId)) {
          if (!s.currentVersion) waitingOn.push(`${s.name} has not been built yet.`);
          // Put back on the build list when a reopened outline was approved.
          else if (s.status === "planned") waitingOn.push(`${s.name} has not been built again from the new outline yet.`);
        }
        break;
      case "models":
        // The build list waits for the person to look it over. Before the shared parts, approving it starts the builds;
        // after them, each model is built and waits for approval here.
        if (partsToBuild(studio, projectId)) break;
        for (const s of listShared(studio, projectId)) if (s.kind === "model" && !s.currentVersion) waitingOn.push(`The 3D model ${s.name} has not been built yet.`);
        break;
      case "script":
        if (!latestDocument(studio, projectId, "script")) waitingOn.push("The script has not been written yet.");
        else if (latestDocument(studio, projectId, "script")!.status === "superseded") waitingOn.push("The script has not been written again from the new outline yet.");
        break;
      case "chapters":
        for (const c of listChapters(studio, projectId)) {
          if (!scenes.some((s) => s.chapterId === c.id)) waitingOn.push(`Chapter ${c.position}, "${c.title}", has no scenes yet.`);
        }
        break;
      case "scenes": {
        if (scenes.some((s) => s.type === "cartoon")) waitingOn.push(...castWaiting(studio, projectId));
        for (const c of listChapters(studio, projectId)) {
          if (c.status === "scripting") waitingOn.push(`The scene list of chapter ${c.position}, "${c.title}", is being rewritten.`);
          if (c.status === "script_review") waitingOn.push(`The scene list of chapter ${c.position}, "${c.title}", is waiting for your approval.`);
        }
        const open = scenes.filter((s) => s.status !== "approved");
        if (open.length) waitingOn.push(`${open.length} of ${scenes.length} scenes are not approved yet.`);
        break;
      }
      case "assembly": {
        // A scene can still be sent back for changes here, and then the finished video is no longer the video.
        for (const c of listChapters(studio, projectId)) {
          if (c.status === "scripting") waitingOn.push(`The scene list of chapter ${c.position}, "${c.title}", is being rewritten.`);
          if (c.status === "script_review") waitingOn.push(`The scene list of chapter ${c.position}, "${c.title}", is waiting for your approval.`);
        }
        const open = scenes.filter((s) => s.status !== "approved");
        if (open.length) waitingOn.push(`${open.length} of ${scenes.length} scenes are not approved yet.`);
        const final = listRenders(studio, projectId).find((r) => r.kind === "final" && r.scope === "project");
        const changed = final ? scenesChangedSince(studio, final) : 0;
        if (!final) waitingOn.push("The final video has not been rendered yet.");
        else if (changed) waitingOn.push(`${changed === 1 ? "1 scene has" : `${changed} scenes have`} changed since the final video was rendered. Render it again.`);
        break;
      }
    }
    // Scenes of an approved chapter are built while later chapters are still being written, so scene runs never hold a stage back.
    // A thumbnail is designed beside the video and holds nothing back either.
    // Research is done before the outline, or beside the video later, and holds nothing back.
    const stageWork = active.filter((r) => r.targetKind !== "thumbnail" && r.targetKind !== "research");
    const planning = stageWork.filter((r) => r.targetKind !== "scene");
    if (planning.length && project.stage !== "scenes") waitingOn.unshift(`${planning.length} run(s) still working.`);
    // While scene lists are being written, the scenes of chapters already approved are built alongside; those runs belong to the next stage.
    const running = project.stage === "chapters" ? planning.length : stageWork.length;
    if (project.mode === "story") return { stage: project.stage, about: ABOUT_STORY[project.stage], running, waitingOn: waitingOn.map(storyWords) };
    return { stage: project.stage, about: ABOUT[project.stage], running, waitingOn };
  }

  /**
   * The outline is planned around the research the person chose, so it waits until research has
   * finished and every proposal and the brief are decided: imported or dismissed, kept or left out.
   * A video with no research passes straight through.
   */
  private settleResearch(projectId: string, skip: boolean): void {
    const { studio } = this;
    // A Short's research is its long video's, so that is where a search may still be running.
    if (listRuns(studio, researchHome(studio, projectId).id, { active: true }).some((r) => r.targetKind === "research")) {
      throw new Error("Claude is still researching this video. The outline is planned from what you pick of it, so wait for the research to finish, or stop it under Activity.");
    }
    const pending = researchPending(studio, projectId);
    if (!pending.proposals && !pending.brief) return;
    if (skip) {
      skipPendingResearch(studio, projectId);
      return;
    }
    const open = [pending.proposals ? (pending.proposals === 1 ? "1 proposal is" : `${pending.proposals} proposals are`) + " neither imported nor dismissed" : "", pending.brief ? "the research brief is not kept as a source" : ""].filter(Boolean).join(", and ");
    throw new Error(`Research is not decided yet: ${open}. The outline is planned around what you keep, so decide on the Research tab first, or start the outline without them.`);
  }

  /** Start, or start again, the work of the project's current stage. `notes` asks for changes to what exists. */
  startStage(projectId: string, notes?: string, opts: { /** The person starts the outline without the research they have not decided on. */ skipResearch?: boolean } = {}): AgentRun[] {
    const { studio } = this;
    const project = getProject(studio, projectId);
    // Held Short first, a video still gets its bible and shared parts, because its Shorts are drawn with them.
    if (project.shortFirst === "held" && project.stage !== "bible" && project.stage !== "foundation") throw new Error("This video is on hold while its Shorts are made. Choose \"Make the full video\" to carry on.");
    if (waitsForLook(studio, projectId)) {
      if (!this.takeLookAndGoOn(projectId)) throw new Error(`This Short uses the look of "${longVideoOf(studio, project)?.title}", and waits until that video's style guide and shared parts are approved. It then carries on by itself. To go on now, give it a look of its own on its Shorts page.`);
      return this.startStage(projectId, notes, opts);
    }
    const review = (kind: "outline" | "bible") => {
      const doc = latestDocument(studio, projectId, kind);
      if (notes && doc) addReview(studio, { projectId, targetKind: "document", targetId: doc.id, targetVersion: doc.version, decision: "revise", notes });
    };
    switch (project.stage) {
      case "outline":
        // A backlog entry may be a title and nothing more. The outline is planned from the description.
        if (project.description.trim().length < 10) throw new Error("Describe the video in at least a sentence before its outline is started. Its Brief tab is where the description is written.");
        this.settleResearch(projectId, opts.skipResearch === true);
        review("outline");
        return [this.startRun({ projectId, kind: "outline", notes }, (finished) => this.afterOwnScriptOutline(finished))];
      case "bible":
        review("bible");
        return [this.startRun({ projectId, kind: "bible", notes })];
      case "foundation": {
        if (getProject(studio, projectId).mode === "story") return listCast(studio, projectId).length ? [this.startRun({ projectId, kind: "foundation", notes })] : [];
        // The 3D models are built by runs of their own, side by side with the run that builds the components and characters.
        const models = this.startModelBuilds(projectId, notes);
        const parts = listShared(studio, projectId).some((s) => s.kind !== "model") ? [this.startRun({ projectId, kind: "foundation", notes })] : [];
        return [...parts, ...models];
      }
      case "script": {
        const doc = latestDocument(studio, projectId, "script");
        if (notes && doc) addReview(studio, { projectId, targetKind: "document", targetId: doc.id, targetVersion: doc.version, decision: "revise", notes });
        return [this.startRun({ projectId, kind: "script", notes })];
      }
      case "models": {
        // One run for each model that is not built yet; with notes, the built ones waiting for review are changed too.
        if (listRuns(studio, projectId, { active: true }).some((r) => r.targetKind === "foundation" && !castOfTarget(r.targetId))) throw new Error("Claude is already building the 3D models.");
        planScriptModels(studio, projectId);
        const models = listShared(studio, projectId).filter((s) => s.kind === "model");
        const build = this.startModelBuilds(projectId, notes);
        const change = notes ? models.filter((s) => s.currentVersion && s.status !== "approved").map((s) => this.startRun({ projectId, kind: "foundation", targetId: s.id, notes, task: "revise" })) : [];
        return [...build, ...change];
      }
      case "chapters": {
        // With notes: every scene list not yet approved is written again. Without: carry on with the next unwritten chapter.
        if (notes) {
          return listChapters(studio, projectId)
            .filter((c) => c.status === "planned" || c.status === "script_review")
            .map((c) => this.scriptChapter(c.id, notes));
        }
        // A scene list the studio's closing cut short is finished first, in the session that was writing it.
        const cut = listChapters(studio, projectId).filter((c) => c.status !== "in_production" && c.status !== "done" && closedMidRun(studio, "chapter", c.id, projectId));
        if (cut.length) return cut.map((c) => this.scriptChapter(c.id));
        const run = this.scriptNextChapter(projectId);
        return run ? [run] : [];
      }
      case "scenes":
        this.detach(projectId, this.produce(projectId));
        return [];
      default:
        return [];
    }
  }

  /**
   * The outline of the person's own script only says where its chapters begin: the words are
   * theirs and already settled, so there is nothing to judge, and it is approved by itself.
   * It stops for the person only when there is something to decide: the script has points
   * they have not looked at yet, the outline was reopened, or the cut did not work out.
   */
  private afterOwnScriptOutline(run: AgentRun): void {
    const { studio } = this;
    if (run.status !== "done" || this.stopped) return;
    const project = getProject(studio, run.projectId);
    if (project.stage !== "outline" || project.reopened || !hasOwnScript(studio, project.id)) return;
    if (ownScriptWaitsForYou(studio, project.id)) return;
    if (this.stageStatus(project.id).waitingOn.length) return;
    try {
      this.approveStage(project.id, "Approved by itself: the outline of your own script only marks where its chapters begin.");
    } catch (err) {
      appendRunLog(studio, run, "info", `The outline of your script was not approved by itself: ${(err as Error).message}`);
    }
  }

  // ---------- Reopening the outline ----------

  /**
   * Go back to the outline of a video whose scenes are not built yet. Nothing is removed:
   * the outline is a draft again, to change, write again or approve as it is. Only people call this.
   */
  reopenOutline(projectId: string): Project {
    return reopenOutline(this.studio, projectId);
  }

  /** Take the reopening back while the outline is untouched: the video is where it stood. */
  keepOutline(projectId: string): Project {
    return keepOutline(this.studio, projectId);
  }

  /**
   * After the video's style changed: write the style guide again in it and build the shared
   * parts again, keeping the script. Only while no scene is built. Only people call this.
   */
  redoLook(projectId: string): { stage: Project["stage"]; redo: string[] } {
    const redo = redoLook(this.studio, projectId);
    this.startStage(projectId);
    return { stage: getProject(this.studio, projectId).stage, redo };
  }

  /** While the outline is reopened, nothing is written or built from the old one. */
  /** Start a build for each 3D model on the list that is not built and is not being built. */
  private startModelBuilds(projectId: string, notes = ""): AgentRun[] {
    const { studio } = this;
    const busy = new Set(listRuns(studio, projectId, { active: true }).filter((r) => r.targetKind === "foundation" && r.targetId).map((r) => r.targetId));
    return listShared(studio, projectId)
      .filter((s) => s.kind === "model" && !s.currentVersion && !busy.has(s.id))
      .map((s) => this.startRun({ projectId, kind: "foundation", targetId: s.id, task: "build", ...(notes ? { notes } : {}) }));
  }

  private holdWhileReopened(projectId: string) {
    if (getProject(this.studio, projectId).reopened) {
      throw new Error("The outline of this video is reopened. Approve it, or keep it as it was, first: the script, the scene lists and the scenes follow the outline you approve.");
    }
  }

  /**
   * Ask for changes to a script that is already approved, at any later stage. A new version is
   * written and waits for the person; until they approve it, everything goes on from the
   * version approved before.
   */
  reviseScript(projectId: string, notes: string): AgentRun {
    const { studio } = this;
    const project = getProject(studio, projectId);
    if (!notes.trim()) throw new Error("Say what should change in the script.");
    this.holdWhileReopened(projectId);
    if (project.stage === "script") return this.startStage(projectId, notes)[0]!;
    if (project.stage === "done") throw new Error("The video is finished.");
    if (!approvedScript(studio, projectId)) this.scriptFromScenes(projectId);
    const doc = latestDocument(studio, projectId, "script")!;
    addReview(studio, { projectId, targetKind: "document", targetId: doc.id, targetVersion: doc.version, decision: "revise", notes });
    return this.startRun({ projectId, kind: "script", notes });
  }

  /**
   * A video made without a script stage has its narration only in its scene lists. Put it
   * together as the video's approved script, word for word, so it can be changed like one:
   * the chapters a revision leaves alone then keep their scenes.
   */
  private scriptFromScenes(projectId: string) {
    const { studio } = this;
    const project = getProject(studio, projectId);
    if (project.mode === "story") throw new Error("This story has no approved screenplay to change.");
    const markdown = scriptFromScenes(studio, project);
    if (!markdown) throw new Error("This video has no narration yet to change. Ask for changes on a chapter's scene list instead.");
    const doc = saveDocument(studio, projectId, "script", markdown, { createdBy: "scene-lists", status: "approved" });
    studio.emit("document.changed", { projectId, targetId: doc.id, data: { kind: "script", status: "approved" } });
  }

  /**
   * Approve a revised script. The scene list of every chapter whose words changed is cut
   * again from it and comes back for approval; a built scene whose words are unchanged is
   * kept as it is, and the other chapters are not touched. Only people call this.
   */
  approveScript(projectId: string, notes = ""): { version: number; recut: Chapter[] } {
    const { studio } = this;
    if (getProject(studio, projectId).stage === "script") throw new Error("Approve the script with the stage: it is what the video is waiting for.");
    this.holdWhileReopened(projectId);
    const pending = pendingScript(studio, projectId);
    if (!pending) throw new Error("There is no revised script waiting for your approval.");
    const active = listRuns(studio, projectId, { active: true });
    if (active.some((r) => r.targetKind === "script")) throw new Error("The script is still being rewritten.");
    const scenes = listScenes(studio, projectId);
    const changed = changedChapters(listChapters(studio, projectId), approvedScript(studio, projectId)!.markdown, pending.markdown).filter((c) => scenes.some((s) => s.chapterId === c.id));
    const busy = changed.filter((c) => active.some((r) => (r.targetKind === "chapter" && r.targetId === c.id) || (r.targetKind === "scene" && getScene(studio, r.targetId!).chapterId === c.id)));
    if (busy.length) throw new Error(`Claude is working on chapter ${busy.map((c) => c.position).join(", ")} right now, and the revised script changes it. Wait for that to finish, or cancel it, then approve the script.`);
    approveDocument(studio, pending.id, notes);
    for (const c of changed) this.scriptChapter(c.id);
    return { version: pending.version, recut: changed };
  }

  // ---------- Chapters ----------

  /**
   * Write the scene list of the first chapter that has none. Chapters are written one after
   * another, so each can read what the ones before it said, and so the first is ready for
   * review while the rest are still to come.
   */
  private scriptNextChapter(projectId: string): AgentRun | undefined {
    const { studio } = this;
    if (getProject(studio, projectId).stage !== "chapters") return undefined;
    if (listRuns(studio, projectId, { active: true }).some((r) => r.targetKind === "chapter" && r.task === "build")) return undefined;
    const scenes = listScenes(studio, projectId);
    const next = listChapters(studio, projectId).find((c) => !scenes.some((s) => s.chapterId === c.id));
    return next ? this.scriptChapter(next.id) : undefined;
  }

  private scriptChapter(chapterId: string, notes?: string): AgentRun {
    const { studio } = this;
    const chapter = getChapter(studio, chapterId);
    this.holdWhileReopened(chapter.projectId);
    const building = listRuns(studio, chapter.projectId, { active: true }).filter((r) => r.targetKind === "scene" && getScene(studio, r.targetId!).chapterId === chapterId);
    if (building.length) throw new Error("Scenes of this chapter are being built right now. Wait for them to finish, or cancel them, before changing its scene list.");
    const before = chapter.status;
    const run = this.startRun({ projectId: chapter.projectId, kind: "chapter", targetId: chapterId, notes }, (finished) => this.afterChapterRun(finished, before));
    updateChapter(studio, chapterId, { status: "scripting" });
    return run;
  }

  private afterChapterRun(run: AgentRun, before: ChapterStatus) {
    const { studio } = this;
    const chapterId = run.targetId!;
    const written = listScenes(studio, run.projectId, chapterId).length > 0;
    const wasApproved = before === "in_production" || before === "done";
    // A list that was written or changed is looked at again before anything is built from it. A run that failed leaves the chapter as it was.
    const status: ChapterStatus = !written ? "planned" : run.status !== "done" && wasApproved ? before : "script_review";
    updateChapter(studio, chapterId, { status });
    syncChapterStatus(studio, chapterId);
    if (run.status === "done" && written && !this.scriptNextChapter(run.projectId)) this.readForCoherence(run.projectId);
  }

  /**
   * Once every chapter has its scene list, the whole narration is read for how the chapters
   * hang together. It changes nothing: what it finds is shown under Script checks, where
   * each finding can be sent to the chapter it names.
   */
  private readForCoherence(projectId: string) {
    const { studio } = this;
    const project = getProject(studio, projectId);
    // The check reads an explainer's narration for how its chapters hang together; a story is not read that way.
    if (!project.settings.checks.coherence || this.stopped || project.mode === "story") return;
    const chapters = listChapters(studio, projectId);
    const scenes = listScenes(studio, projectId);
    if (chapters.length < 2 || chapters.some((c) => !scenes.some((s) => s.chapterId === c.id))) return;
    if (chapters.some((c) => c.status === "scripting") || coherenceStatus(studio, projectId).current) return;
    const abort = new AbortController();
    const key = `coherence-${projectId}`;
    this.aborts.get(key)?.abort();
    this.aborts.set(key, abort);
    this.detach(
      projectId,
      this.lanes
        .run("light", () => writeCoherenceCheck(studio, projectId, { signal: abort.signal }))
        .catch((err) => {
          if (!abort.signal.aborted) throw new Error(`The check of how the chapters hang together did not finish: ${(err as Error).message} Run it again under Script checks.`);
        })
        .finally(() => {
          if (this.aborts.get(key) === abort) this.aborts.delete(key);
        }),
    );
  }

  /**
   * Held back when the answer check, which only runs when the person asks for it, found
   * something serious in the script as it stands that the person has not accepted.
   */
  private holdForAnswer(projectId: string) {
    if (getProject(this.studio, projectId).settings.checks.answerGate) answerGate(this.studio, projectId);
  }

  /** Write one chapter's scene list again, with your notes. An approved list goes back up for your approval. */
  reviseChapter(chapterId: string, notes: string): AgentRun {
    return this.scriptChapter(chapterId, notes);
  }

  /**
   * Approve one chapter's scene list. Its narration is recorded and its scenes are built
   * straight away, while later chapters are still being written.
   */
  approveChapter(chapterId: string): Chapter {
    const { studio } = this;
    const chapter = getChapter(studio, chapterId);
    const project = getProject(studio, chapter.projectId);
    // A list can still change after the video is rendered: a scene added then is built by itself, and the scenes already built stay as they are.
    if (project.stage === "outline" || project.stage === "bible" || project.stage === "foundation" || project.stage === "models") throw new Error("Scene lists are approved after the outline, the bible, the shared components and the 3D models.");
    if (chapter.status === "in_production" || chapter.status === "done") throw new Error("This chapter's scene list is already approved.");
    if (listRuns(studio, project.id, { active: true }).some((r) => r.targetKind === "chapter" && r.targetId === chapterId)) throw new Error("This chapter's scene list is still being written.");
    if (!listScenes(studio, project.id, chapterId).length) throw new Error("This chapter has no scenes yet.");
    this.holdForAnswer(project.id);
    updateChapter(studio, chapterId, { status: "in_production" });
    // With the last scene list approved, planning is over.
    if (project.stage === "chapters" && listChapters(studio, project.id).every((c) => c.status === "in_production" || c.status === "done")) {
      updateProject(studio, project.id, { stage: "scenes" });
    }
    // A finished video whose scene list changed is no longer finished: it waits for the new scenes and a new render.
    if (project.stage === "done") updateProject(studio, project.id, { stage: "assembly" });
    this.detach(project.id, this.produce(project.id, chapterId));
    return syncChapterStatus(studio, chapterId);
  }

  /** Build the scenes of an approved chapter that are not built yet, or that failed. */
  buildChapter(chapterId: string) {
    const chapter = getChapter(this.studio, chapterId);
    if (chapter.status !== "in_production" && chapter.status !== "done") throw new Error("Approve this chapter's scene list first.");
    this.holdWhileReopened(chapter.projectId);
    this.detach(chapter.projectId, this.produce(chapter.projectId, chapterId));
  }

  /** Join one chapter's scenes into a video to watch, using each scene as it stands now. */
  previewChapter(chapterId: string): Promise<AssembleResult> {
    return this.assemble(getChapter(this.studio, chapterId).projectId, { chapterId, quality: "preview" });
  }

  /** Approve the current stage and start the next one. Only people call this. */
  approveStage(projectId: string, notes = ""): Project {
    const { studio } = this;
    const status = this.stageStatus(projectId);
    if (status.waitingOn.length) throw new Error(`This stage is not ready to approve:\n  - ${status.waitingOn.join("\n  - ")}`);
    const next = (stage: Project["stage"]) => updateProject(studio, projectId, { stage });
    // The whole narration is written and approved first, unless the video skips that or has only one chapter to hold together.
    // A video built from the person's own script has its script already: there is nothing to write.
    // After the words come the 3D models they name, when they name any and those are not settled yet; then the scene lists.
    const afterScript = (): Project["stage"] => (modelsOpen(studio, projectId) ? "models" : "chapters");
    // Once the script is approved, its words are settled and the stages after it follow; until then it is written next.
    const scriptDone = () => latestDocument(studio, projectId, "script")?.status === "approved";
    const writing = (): Project["stage"] => (!scriptDone() && !hasOwnScript(studio, projectId) && scriptFirst(studio, getProject(studio, projectId)) ? "script" : afterScript());
    // An explainer has its script written straight after the outline, so the style guide, the shared parts and the 3D
    // models are designed from the words the scenes will say. A Short drawn with its long video's look, and a video made
    // Short first, still take their look first: the Shorts are drawn with it before any script exists.
    const project0 = getProject(studio, projectId);
    const scriptBeforeLook = () =>
      project0.mode !== "story" && !hasOwnScript(studio, projectId) && !project0.shortFirst && !project0.sharesLook && scriptFirst(studio, getProject(studio, projectId));
    switch (status.stage) {
      case "outline":
        approveDocument(studio, latestDocument(studio, projectId, "outline")!.id, notes);
        // A reopened outline: what was written after the old one is written again from this one, stage by stage.
        redoAfterOutline(studio, projectId);
        // The person's own script, cut into the chapters of this outline, is approved with it: the words are theirs.
        if (hasOwnScript(studio, projectId)) approveDocument(studio, latestDocument(studio, projectId, "script")!.id, "The person's own script.");
        if (scriptBeforeLook() && !scriptDone()) {
          next("script");
          break;
        }
        next("bible");
        // A Short that uses its long video's look has that video's bible and shared components, so it goes straight on to its words.
        // Until the long video has a look to give, the Short waits for it instead of drawing one of its own.
        if (getProject(studio, projectId).sharesLook && !this.takeLookAndGoOn(projectId)) return getProject(studio, projectId);
        break;
      case "bible":
        approveDocument(studio, latestDocument(studio, projectId, "bible")!.id, notes);
        // With the script approved, the 3D models it names are settled first, so the shared parts reuse them instead of drawing them again.
        if (scriptDone() && modelsOpen(studio, projectId)) {
          next("models");
          break;
        }
        // With nothing to build, the foundation stage would only be a button to press.
        // A story always stops at its cast: the person approves who is in it before anything is written for them.
        next(listShared(studio, projectId).some((s) => s.kind !== "model") || getProject(studio, projectId).mode === "story" ? "foundation" : writing());
        if (getProject(studio, projectId).stage !== "foundation" && this.lookSettled(projectId)) return getProject(studio, projectId);
        break;
      case "foundation":
        if (getProject(studio, projectId).mode === "story") {
          const cast = listCast(studio, projectId);
          if (!cast.length) throw new Error("This story has no cast yet. Add your Grease Pencil files (.blend) under Cast, or have Claude draw them there, first.");
          for (const member of cast) if (!member.card.approved) approveCard(studio, member.assetId);
        }
        for (const s of listShared(studio, projectId)) if (s.status !== "approved") approveShared(studio, projectId, s.name, notes);
        next(writing());
        if (this.lookSettled(projectId)) return getProject(studio, projectId);
        break;
      case "script":
        approveDocument(studio, latestDocument(studio, projectId, "script")!.id, notes);
        // Written before the look: the style guide is written next, from these words.
        next(latestDocument(studio, projectId, "bible")?.status === "approved" ? afterScript() : "bible");
        break;
      case "models":
        // Before the shared parts: approving the list starts the models that are not being built yet, and the shared parts
        // are built beside them. Each model is then looked at and approved with the shared parts.
        if (partsToBuild(studio, projectId)) {
          next("foundation");
          break;
        }
        for (const s of listShared(studio, projectId)) if (s.kind === "model" && s.status === "needs_review") approveShared(studio, projectId, s.name, notes);
        next("chapters");
        break;
      case "chapters":
        this.holdForAnswer(projectId);
        // Approves every scene list that has not been approved chapter by chapter.
        for (const c of listChapters(studio, projectId)) {
          if (c.status !== "in_production" && c.status !== "done") updateChapter(studio, c.id, { status: "in_production" });
        }
        next("scenes");
        break;
      case "scenes":
        for (const c of listChapters(studio, projectId)) updateChapter(studio, c.id, { status: "done" });
        next("assembly");
        break;
      case "assembly":
        next("done");
        break;
      case "done":
        throw new Error("The video is already finished.");
    }
    // Once the script is approved, the cast it names for the cartoon scenes is drawn, each waiting for the person's approval.
    this.drawScriptCast(projectId);
    // The 3D models the script names are put on the build list, and wait for the person to look at the list and start them.
    if (getProject(studio, projectId).stage === "models") {
      planScriptModels(studio, projectId);
      return getProject(studio, projectId);
    }
    this.startStage(projectId);
    return getProject(studio, projectId);
  }

  // ---------- Shared components after they are approved ----------

  /**
   * Change a shared component or character that is already built, at any point of the video.
   * Claude saves a new version of that one component. Every scene that draws it is then out of
   * date and is rendered again with it, and comes back for review, approved scenes included:
   * the rendered scene is where the change is judged. Shorts that use this video's look get the new version
   * the same way.
   */
  reviseShared(projectId: string, name: string, notes: string): AgentRun {
    const { studio } = this;
    const asset = getShared(studio, projectId, name);
    if (!notes.trim()) throw new Error(`Say what should change about ${asset.name}.`);
    if (!asset.currentVersion) throw new Error(`${asset.name} has not been built yet. It is built with the other shared parts.`);
    this.holdWhileReopened(projectId);
    if (listRuns(studio, projectId, { active: true }).some((r) => r.targetKind === "foundation" && !castOfTarget(r.targetId))) throw new Error("Claude is working on the shared parts right now. Wait for that to finish, or stop it under Activity, first.");
    return this.startRun({ projectId, kind: "foundation", targetId: asset.id, notes: notes.trim(), task: "revise" }, () => {
      this.afterSharedChange(projectId);
    });
  }

  // ---------- Grease Pencil cast members Claude draws ----------

  /**
   * Have Claude draw one cast member with Grease Pencil: a character, a prop or a set, from a
   * description, or after one of the video's shared 2D parts. It joins the cast as a card that
   * waits for the person's approval, like a drawing they added themselves.
   */
  drawCast(projectId: string, input: { name: string; role?: string; brief: string; from?: string; form?: "drawn" | "3d" }): AgentRun {
    const { studio } = this;
    const project = getProject(studio, projectId);
    if (project.kind !== "video") throw new Error("A cast member is drawn inside a video. Open a video and draw it there.");
    const can = castDrawing(studio);
    if (!can.ready) throw new Error(can.why ?? "Blender is not set up.");
    const name = input.name.trim();
    if (!/^[A-Za-z][A-Za-z0-9 _-]{0,29}$/.test(name)) throw new Error(`"${name}" is not a usable name. Use up to 30 letters, digits and spaces, starting with a letter, such as Pip or Old Tree.`);
    const role = (["character", "set", "prop"] as const).find((r) => r === input.role) ?? "character";
    const from = input.from?.trim() ? getShared(studio, projectId, input.from.trim()) : undefined;
    if (from && from.kind === "model") throw new Error(`${from.name} is a 3D model. A cast member is drawn after a 2D shared part: a character or a component.`);
    if (from && !from.currentVersion) throw new Error(`${from.name} has not been built yet, so there is nothing to draw it after.`);
    const brief = input.brief.trim() || (from ? `${from.name} as it looks in the 2D scenes: ${from.brief}` : "");
    if (brief.length < 10) throw new Error("Say who or what it is in a sentence or two: how it looks, what it wears, what it is like.");
    if (findCast(studio, projectId, name)) throw new Error(`This video already has a cast member called ${name}. Choose another name, or ask for a change to that one.`);
    // The video's setting decides how its cast is made, unless the person asked for one way.
    const form = input.form ?? project.settings.cartoon.cast;
    return this.startRun({ projectId, kind: "foundation", targetId: castTarget(name), task: "build", cast: { name, role, brief, ...(from ? { from: from.name } : {}), ...(form === "3d" ? { form } : {}) } }, () => {
      studio.emit("cast.changed", { projectId });
    });
  }

  /**
   * Draw the cast the approved script names for its cartoon scenes and the video does not have:
   * one run each, side by side. Those the person left out are not drawn. Nothing happens before
   * the script and the style guide are approved, or where Blender cannot draw.
   */
  drawScriptCast(projectId: string): AgentRun[] {
    const { studio } = this;
    if (latestDocument(studio, projectId, "script")?.status !== "approved") return [];
    // Drawn in the video's look, so only once the style guide is settled too.
    if (!getProject(studio, projectId).sharesLook && latestDocument(studio, projectId, "bible")?.status !== "approved") return [];
    const runs: AgentRun[] = [];
    for (const m of castToDraw(studio, projectId)) {
      try {
        runs.push(this.drawCast(projectId, { name: m.name, role: m.role, brief: castBrief(m), ...(m.after ? { from: m.after } : {}) }));
      } catch (err) {
        studio.emit("notice", { projectId, data: { level: "error", message: `${m.name} could not be drawn: ${(err as Error).message}` } });
      }
    }
    return runs;
  }

  /**
   * After a cast card is approved, or the script's cast changes: the cartoon scenes that waited
   * for the cast are built once every member the script names is drawn and approved.
   */
  afterCastChange(projectId: string): void {
    const { studio } = this;
    if (castOpen(studio, projectId)) return;
    const waiting = listScenes(studio, projectId).some((s) => s.type === "cartoon" && s.status === "planned" && ["in_production", "done"].includes(getChapter(studio, s.chapterId).status));
    if (waiting) this.detach(projectId, this.produce(projectId));
  }

  /** Have Claude draw a cast member it drew before again, with a change. The new version waits for approval again. */
  redrawCast(projectId: string, assetId: string, notes: string): AgentRun {
    const { studio } = this;
    const asset = getAsset(studio, assetId);
    const drawn = drawnFrom(asset);
    if (!drawn) throw new Error(`"${asset.label}" is one of your own drawings. Change it in Blender and add it again.`);
    if (!notes.trim()) throw new Error(`Say what should change about ${drawn.name}.`);
    const can = castDrawing(studio);
    if (!can.ready) throw new Error(can.why ?? "Blender is not set up.");
    const name = cardOf(asset)?.name ?? drawn.name;
    return this.startRun({ projectId, kind: "foundation", targetId: castTarget(name), task: "revise", notes: notes.trim(), cast: { name, role: drawn.role, brief: drawn.brief, ...(drawn.from ? { from: drawn.from } : {}), ...(drawn.form === "3d" ? { form: "3d" as const } : {}) } }, () => {
      studio.emit("cast.changed", { projectId });
    });
  }

  // ---------- 3D models built in Blender ----------

  /**
   * Put one 3D model on the build list outside the shared-parts stage, and have Claude build
   * it now: asked for from the Assets tab, or by a scene. It comes back for the person's review,
   * and scenes can use it once it is approved.
   */
  buildModel(projectId: string, name: string, brief: string, opts: { requestId?: string } = {}): AgentRun {
    const { studio } = this;
    const project = getProject(studio, projectId);
    if (project.kind !== "video") throw new Error("3D models are built inside a video. Open a video and build it there; once approved it can be shared with the project or the channel.");
    if (project.mode === "story") throw new Error("A story's cast is drawn with Grease Pencil, not built as 3D models.");
    const can = modelBuilding(studio);
    if (!can.ready) throw new Error(can.why ?? "Blender is not set up.");
    const clean = name.trim();
    if (!SHARED_NAME.test(clean)) throw new Error(`"${clean}" is not a usable name. Use one word or several run together, each starting with a capital letter, such as ToolBox or SolarPanel.`);
    if (brief.trim().length < 10) throw new Error("Say what the model is in a sentence or two: what it looks like, the parts that move and what they do.");
    const existing = findShared(studio, projectId, clean);
    if (existing && existing.kind !== "model") throw new Error(`This video already has a shared ${existing.kind} called ${clean}. Choose another name.`);
    if (existing?.currentVersion) throw new Error(`${clean} is already built. Ask for a change to it instead.`);
    if (listRuns(studio, projectId, { active: true }).some((r) => r.targetKind === "foundation" && !castOfTarget(r.targetId))) throw new Error("Claude is working on the shared parts right now. Wait for that to finish, or stop it under Activity, first.");
    const [part] = planShared(studio, projectId, [{ name: clean, brief: brief.trim(), kind: "model" }]).filter((s) => s.name === clean);
    if (opts.requestId) closeSharedRequest(studio, opts.requestId, "done");
    return this.startRun({ projectId, kind: "foundation", targetId: part!.id, task: "build" });
  }

  /** Build the 3D model a scene asked for. */
  buildRequestedModel(requestId: string): AgentRun {
    const request = getSharedRequest(this.studio, requestId);
    if (request.kind !== "model") throw new Error("Only a 3D model a scene asked for is built from here.");
    if (request.status !== "open") throw new Error("This request is already closed.");
    return this.buildModel(request.projectId, request.name, request.why, { requestId });
  }

  /** Approve one shared component as it is now, outside the shared-parts stage. Only people call this. */
  approveSharedPart(projectId: string, name: string, notes = ""): void {
    const { studio } = this;
    if (listRuns(studio, projectId, { active: true }).some((r) => r.targetKind === "foundation" && !castOfTarget(r.targetId))) throw new Error("Claude is still working on the shared parts.");
    approveShared(studio, projectId, name, notes);
    this.shareLook(projectId);
  }

  /** After a shared component changed: the scenes that draw it are rendered again, here and in the Shorts that use this video's look. */
  private afterSharedChange(projectId: string) {
    const { studio } = this;
    const refresh = (id: string) => {
      const project = getProject(studio, id);
      if (!listScenes(studio, id).some((s) => s.status === "stale")) return;
      // A finished video whose picture changed is no longer finished: it waits for a new render.
      if (project.stage === "done") updateProject(studio, id, { stage: "assembly" });
      if (!this.stopped) this.rebuildStale(id);
    };
    refresh(projectId);
    for (const short of this.shareLook(projectId)) refresh(short);
  }

  /**
   * A Short that uses its long video's look takes it and moves past the bible and shared
   * parts it has no need to make. False when that video has no look to give yet: the Short
   * then stays at its bible stage with nothing started, and waits.
   */
  private takeLookAndGoOn(shortId: string): boolean {
    const { studio } = this;
    takeLook(studio, shortId);
    if (!holdsLook(studio, shortId)) return false;
    const short = getProject(studio, shortId);
    const writing: Project["stage"] = !hasOwnScript(studio, shortId) && scriptFirst(studio, short) ? "script" : "chapters";
    updateProject(studio, shortId, { stage: listShared(studio, shortId).some((s) => s.status !== "approved") ? "foundation" : writing });
    return true;
  }

  /**
   * A video's bible and shared parts are approved: its Shorts that waited for them take
   * them and go on, and the others are brought up to date. True when the video was made
   * Short first, which is where it goes on hold: nothing more of it is started.
   */
  private lookSettled(projectId: string): boolean {
    const { studio } = this;
    const waiting = shortsSharingLook(studio, projectId).filter((s) => waitsForLook(studio, s.id));
    this.shareLook(projectId);
    for (const short of waiting) {
      try {
        if (this.takeLookAndGoOn(short.id)) this.startStage(short.id);
      } catch (err) {
        studio.emit("notice", { projectId: short.id, data: { level: "error", message: `"${short.title}" could not carry on with the long video's look: ${(err as Error).message}` } });
      }
    }
    const { shortFirst } = getProject(studio, projectId);
    if (shortFirst === "waiting") holdForShorts(studio, projectId);
    return shortFirst !== "";
  }

  /** Bring the Shorts that use this video's look up to date with it. Returns the Shorts that changed. */
  private shareLook(projectId: string): string[] {
    const { studio } = this;
    const changed: string[] = [];
    for (const short of shortsSharingLook(studio, projectId)) {
      try {
        const taken = takeLook(studio, short.id);
        if (taken.bible || taken.shared.length || taken.staleScenes.length) changed.push(short.id);
      } catch (err) {
        studio.emit("notice", { projectId: short.id, data: { level: "error", message: `"${short.title}" could not take the long video's shared parts: ${(err as Error).message}` } });
      }
    }
    return changed;
  }

  /**
   * Have a Short use its long video's look, or get one of its own after all. Chosen while
   * the Short is at its outline, because the next step is where the two ways part: with the
   * long video's look, the Short has no bible or shared parts of its own to make.
   */
  useLongVideoLook(projectId: string, on: boolean): Project {
    const { studio } = this;
    const short = getProject(studio, projectId);
    const parent = longVideoOf(studio, short);
    if (!parent) throw new Error("Only a Short can use the look of its long video.");
    if (Boolean(short.sharesLook) === on) return short;
    // Waiting for a look the long video does not have yet, it can still get one of its own: its bible is then written now.
    if (!on && waitsForLook(studio, short.id)) {
      setSharesLook(studio, short.id, false);
      this.startStage(short.id);
      return getProject(studio, short.id);
    }
    if (short.stage !== "outline") {
      throw new Error(
        on
          ? "This Short already has a look of its own. Reopen its outline first: approving the outline again then gives it the long video's look."
          : "This Short was written around the long video's look. Reopen its outline first: approving the outline again then gives it a look of its own.",
      );
    }
    setSharesLook(studio, short.id, on);
    if (on) takeLook(studio, short.id);
    else {
      // What was copied is no longer its bible; the bible stage writes one.
      studio.db.run("UPDATE documents SET status = 'superseded' WHERE project_id = ? AND kind = 'bible' AND created_by = 'long-video' AND status <> 'superseded'", [short.id]);
      studio.emit("document.changed", { projectId: short.id, data: { kind: "bible" } });
    }
    return getProject(studio, short.id);
  }

  /**
   * Carry on with a long video that was held while its Shorts were made: its words are
   * written from the outline, bible and shared parts approved then, with the same research and assets.
   */
  makeFullVideo(projectId: string): Project {
    const { studio } = this;
    const project = getProject(studio, projectId);
    if (!project.shortFirst) throw new Error("This video is not on hold.");
    setShortFirst(studio, project.id, false);
    // Not yet held, it simply goes on as any video does.
    if (project.shortFirst === "held") this.startStage(project.id);
    return getProject(studio, project.id);
  }

  // ---------- Scenes ----------

  /**
   * Record narration in one pass, then build each scene that has not been built: for one
   * chapter, or for every chapter whose scene list is approved.
   */
  async produce(projectId: string, chapterId?: string) {
    const { studio } = this;
    this.holdWhileReopened(projectId);
    const ready = () => {
      const unapproved = new Set(listChapters(studio, projectId).filter((c) => c.status === "scripting" || c.status === "script_review").map((c) => c.id));
      return listScenes(studio, projectId, chapterId).filter((s) => !unapproved.has(s.chapterId));
    };
    await this.lanes.run("light", () => ensureVoice(studio, ready().map((s) => s.id)));
    const active = new Set(listRuns(studio, projectId, { active: true }).map((r) => r.targetId));
    const toBuild = ready().filter((s) => !active.has(s.id) && (s.status === "planned" || s.status === "spec_ready" || s.status === "failed"));
    const coming = new Set([...active, ...toBuild.map((s) => s.id)]);
    // Cartoon scenes wait for the cast the script names: drawn, and approved by the person. afterCastChange starts them.
    const castReady = !toBuild.some((s) => s.type === "cartoon") || !castOpen(studio, projectId);
    for (const scene of toBuild) {
      if (scene.type === "cartoon" && !castReady) continue;
      // A scene that starts from the last frame of the one before is built once that one is: afterSceneRun starts it.
      const before = continuesFrom(studio, scene);
      if (before && coming.has(before.id)) {
        if (scene.status === "failed") setSceneStatus(studio, scene.id, "planned");
        continue;
      }
      this.buildScene(scene.id);
    }
  }

  /**
   * Once a scene is built, the scene after it is started if it was waiting for this one's
   * last frame. Scenes that continue one picture are built one after another this way, and
   * the others side by side.
   */
  private buildWaiting(sceneId: string) {
    const { studio } = this;
    if (this.stopped) return;
    const scene = getScene(studio, sceneId);
    const all = listScenes(studio, scene.projectId);
    const next = all[all.findIndex((s) => s.id === sceneId) + 1];
    if (!next || continuesFrom(studio, next)?.id !== sceneId) return;
    if (next.status !== "planned" && next.status !== "spec_ready") return;
    const chapter = getChapter(studio, next.chapterId);
    if (chapter.status !== "in_production" && chapter.status !== "done") return;
    if (listRuns(studio, scene.projectId, { active: true }).some((r) => r.targetId === next.id)) return;
    try {
      this.buildScene(next.id);
    } catch (err) {
      setSceneStatus(studio, next.id, "failed", (err as Error).message);
    }
  }

  /** Have an agent build a scene, then render it for review. With `notes`, it changes the scene it built before. */
  buildScene(sceneId: string, notes?: string): AgentRun {
    const { studio } = this;
    const scene = getScene(studio, sceneId);
    this.holdWhileReopened(scene.projectId);
    const run = this.startRun({ projectId: scene.projectId, kind: "scene", targetId: sceneId, notes }, (finished) => this.afterSceneRun(finished));
    setSceneStatus(studio, sceneId, "in_production");
    return run;
  }

  private async afterSceneRun(run: AgentRun) {
    const { studio } = this;
    const sceneId = run.targetId!;
    const version = currentVersion(studio, getScene(studio, sceneId));
    // A scene the person stopped, or that the studio closed on, leaves the ones waiting for it where they are.
    if (run.status === "cancelled") return setSceneStatus(studio, sceneId, "failed", "The run was cancelled.");
    if (run.error === CLOSED_MID_RUN) return setSceneStatus(studio, sceneId, "failed", CLOSED_WHILE_BUILDING);
    if (run.status !== "done") {
      setSceneStatus(studio, sceneId, "failed", run.error ?? "The run failed.");
      // The scene after it does not wait for ever: it is built from what this one's plan says it ends on.
      return this.buildWaiting(sceneId);
    }
    if (!version?.summary) {
      const problems = version?.checkProblems.length ? ` Its last check reported: ${version.checkProblems.slice(0, 3).join("; ")}` : "";
      setSceneStatus(studio, sceneId, "failed", `The agent finished without handing the scene over.${problems}`);
      return this.buildWaiting(sceneId);
    }
    this.buildWaiting(sceneId);
    try {
      await this.renderScene(sceneId);
    } catch {
      // renderScene has already marked the scene failed.
    }
  }

  /** Ask for changes to a scene: a new version is started and the agent that built it continues with your notes. */
  reviseScene(sceneId: string, notes: string): AgentRun {
    if (!notes.trim()) throw new Error("Say what should change.");
    this.holdWhileReopened(getScene(this.studio, sceneId).projectId);
    reviseScene(this.studio, sceneId, notes.trim());
    return this.buildScene(sceneId, notes.trim());
  }

  approveScene(sceneId: string, notes = ""): Scene {
    return approveScene(this.studio, sceneId, notes);
  }

  /**
   * Approve every scene of a chapter that is rendered and waiting for review, in one go.
   * Scenes still being built, failed or out of date are left for the person to look at.
   */
  approveChapterScenes(chapterId: string): Scene[] {
    const { studio } = this;
    const chapter = getChapter(studio, chapterId);
    const waiting = listScenes(studio, chapter.projectId, chapterId).filter((s) => s.status === "needs_review" || s.status === "rendered");
    if (!waiting.length) throw new Error("No scene of this chapter is waiting for your review.");
    return waiting.map((s) => approveScene(studio, s.id, "Approved with the rest of the chapter."));
  }

  /** The same for the whole video: every rendered scene waiting for review, in every chapter. */
  approveWaitingScenes(projectId: string): Scene[] {
    const { studio } = this;
    const waiting = listScenes(studio, getProject(studio, projectId).id).filter((s) => s.status === "needs_review" || s.status === "rendered");
    if (!waiting.length) throw new Error("No scene is waiting for your review.");
    return waiting.map((s) => approveScene(studio, s.id, "Approved with every scene waiting for review."));
  }

  /**
   * Hand a finding of a script check to whoever can act on it. A scene that is already built
   * is changed by itself; one that is only planned is changed through its chapter's scene list.
   */
  sendFinding(target: { sceneId?: string; chapterId?: string }, notes: string): { run: AgentRun; sent: "scene" | "chapter" } {
    const { studio } = this;
    if (!notes.trim()) throw new Error("There is nothing to send.");
    // Marked as coming from a check, so the run that acts on it keeps all three checks passing.
    const text = `${CHECK_NOTE_PREFIX}${notes.trim()}`;
    if (target.sceneId) {
      const scene = getScene(studio, target.sceneId);
      if (scene.currentVersionId) return { run: this.reviseScene(scene.id, text), sent: "scene" };
      return { run: this.reviseChapter(scene.chapterId, `${CHECK_NOTE_PREFIX}about the scene "${scene.title}": ${notes.trim()}`), sent: "chapter" };
    }
    if (!target.chapterId) throw new Error("Say which scene or chapter the finding is about.");
    return { run: this.reviseChapter(getChapter(studio, target.chapterId).id, text), sent: "chapter" };
  }

  /**
   * Render a scene's clip and the review copy with narration, and put the scene up for
   * review. Also what brings a stale scene up to date after a shared component changed.
   */
  async renderScene(sceneId: string, quality: ClipQuality = "preview"): Promise<Clip> {
    const { studio } = this;
    const scene = getScene(studio, sceneId);
    return this.job(scene.projectId, "clip", sceneId, async (progress) => {
      try {
        const { clip } = await renderSceneClip(studio, sceneId, quality, progress);
        await this.reviewCopy(sceneId, clip);
        if (getScene(studio, sceneId).status !== "approved") setSceneStatus(studio, sceneId, "needs_review");
        return clip;
      } catch (err) {
        setSceneStatus(studio, sceneId, "failed", `Rendering failed: ${(err as Error).message.split("\n")[0]}`);
        throw err;
      }
    });
  }

  /**
   * Bring every out-of-date scene up to date in one go. Each is rendered again with the
   * shared components as they are now, and goes back up for your review. No agent runs.
   */
  /**
   * Have Claude search the web for what the video could rest on. It proposes; the person
   * picks what is fetched. `focus` says what to look for in particular.
   */
  research(projectId: string, focus?: string): AgentRun {
    // Research is kept with the long video, so asked for from a Short it is done there, for all of its Shorts.
    const project = researchHome(this.studio, projectId);
    if (project.kind !== "video") throw new Error("Research is done for a video.");
    if (project.description.trim().length < 10 && !focus?.trim()) throw new Error("Describe the video in a sentence first, or say what to look for.");
    return this.startRun({ projectId: project.id, kind: "research", notes: focus?.trim() || undefined, task: "build" });
  }

  /**
   * Have Claude design the video's thumbnail, or change the one it made. It can be asked for
   * at any point after the outline; the later it is, the more of the video it can draw on.
   */
  designThumbnail(projectId: string, notes?: string): AgentRun {
    const project = getProject(this.studio, projectId);
    if (!latestDocument(this.studio, projectId, "outline")) throw new Error("The thumbnail is designed from the video's plan. Wait until the outline is written.");
    return this.startRun({ projectId: project.id, kind: "thumbnail", notes: notes?.trim() || undefined });
  }

  /**
   * Build a 3D scene again for the engine its settings now ask for: a three.js scene as a
   * Blender scene, or the other way round. The narration, the cues and what the viewer sees
   * stay; the code is written anew, in a new version, so the earlier one can be gone back to.
   */
  switchSceneEngine(sceneId: string): AgentRun {
    const { studio } = this;
    const scene = getScene(studio, sceneId);
    const to = engineSwitch(studio, scene);
    if (!to) throw new Error("This scene is already written for the 3D engine its settings ask for.");
    if (scene.status === "in_production") throw new Error("Claude is working on this scene right now. Wait for that run to finish, or stop it, first.");
    const version = currentVersion(studio, scene);
    const earlier = version ? versionPaths(studio, getProject(studio, scene.projectId), version).source : null;
    const engine = ENGINE_LABELS[sceneSettings(studio, sceneId).three.engine];
    updatePlan(studio, sceneId, { type: to });
    if (version) {
      beginVersion(studio, sceneId, "human", { ...version.spec, type: to, uses: [] } as SceneSpec);
      setSceneStatus(studio, sceneId, "spec_ready");
    }
    const why = is3d(scene.type) ? `The 3D engine for this scene is now ${engine}` : "This video is now made only in Blender";
    const notes = `${why}, so its type changed from "${scene.type}" to "${to}". Build the same scene again for the new engine: keep the narration, the cues and what the viewer sees, and write the code file anew for the new type.${earlier ? ` The earlier code is at ${earlier}, to read for what it showed; none of it runs in the new engine.` : ""}`;
    return this.buildScene(sceneId, notes);
  }

  rebuildStale(projectId: string): string[] {
    const { studio } = this;
    const stale = listScenes(studio, projectId).filter((s) => s.status === "stale");
    for (const scene of stale) {
      // A 3D scene whose engine changed family is written again; every other one is only rendered again.
      if (engineSwitch(studio, scene)) {
        this.switchSceneEngine(scene.id);
        continue;
      }
      // Marked first, so asking twice does not render twice.
      setSceneStatus(studio, scene.id, "in_production");
      void this.track(this.renderScene(scene.id)).catch(() => undefined); // renderScene marks the scene failed, with the reason.
    }
    return stale.map((s) => s.id);
  }

  /** The clip with its narration and its sound effects, for watching in the GUI. Clips themselves stay silent so they can be joined. */
  private async reviewCopy(sceneId: string, clip: Clip) {
    const { studio } = this;
    const version = getVersion(studio, clip.sceneVersionId);
    const project = getProject(studio, getScene(studio, sceneId).projectId);
    const p = projectPaths(studio, project);
    const out = versionPaths(studio, project, version).review(clip.quality);
    const args = ["-y", "-i", p.abs(clip.path)];
    const work = path.join(p.work, sceneId, `review-sound-${clip.quality}`);
    try {
      if (version.voiceTrackId && getVoiceTrack(studio, version.voiceTrackId)) {
        // The scene by itself, without the video's music: what is reviewed here is the scene.
        const quiet = { ...project, settings: { ...project.settings, music: { ...project.settings.music, assetId: null } } };
        const mix = mixArgs(await buildSoundtrack(studio, quiet, [{ versionId: version.id, startFrame: 0, frames: clip.durationFrames }], work), 1);
        args.push(...mix.inputs);
        if (mix.filter) args.push("-filter_complex", mix.filter);
        args.push("-map", "0:v", "-map", mix.map, "-c:a", "aac", "-b:a", "128k", "-ar", "48000");
      }
      await ffmpeg([...args, "-c:v", "copy", "-movflags", "+faststart", out]);
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  }

  /** Join the scenes into the video. Scenes whose clips are missing are rendered first. */
  assemble(projectId: string, opts: Omit<AssembleOptions, "onProgress" | "log"> = {}): Promise<AssembleResult> {
    return this.job(projectId, "assemble", opts.chapterId ?? null, (progress, detail) =>
      assemble(this.studio, projectId, { ...opts, concurrency: this.studio.config.studio.lanes.renders, ...sceneReports(progress, detail) }),
    );
  }

  /** Export the approved video, or one chapter, in one format. Clips the format still needs are rendered first. */
  export(projectId: string, opts: Omit<ExportOptions, "onProgress" | "log" | "concurrency"> = {}): Promise<ExportResult> {
    return this.job(projectId, "export", opts.chapterId ?? null, (progress, detail) =>
      exportVideo(this.studio, projectId, { ...opts, concurrency: this.studio.config.studio.lanes.renders, ...sceneReports(progress, detail) }),
    );
  }

  /** Add narration languages to the latest export, or to one named: nothing is rendered, the video is left as it is. */
  languages(projectId: string, opts: Pick<AddLanguagesOptions, "exportId" | "languages"> = {}) {
    return this.job(projectId, "languages", opts.exportId ?? null, (progress) => addLanguages(this.studio, projectId, { ...opts, onProgress: (done, total) => progress(total ? done / total : 0) }));
  }

  /** Run something in the render lane, with a row in the jobs table so the GUI can show it. */
  private job<T>(projectId: string, kind: string, targetId: string | null, work: (progress: (p: number) => void, detail: (d: unknown) => void) => Promise<T>): Promise<T> {
    const { studio } = this;
    const id = newId("job");
    studio.db.run("INSERT INTO jobs (id, project_id, kind, target_id, queued_at) VALUES (?, ?, ?, ?, ?)", [id, projectId, kind, targetId, nowIso()]);
    const changed = (status: string) => studio.emit("job.changed", { projectId, targetId: id, data: { kind, target: targetId, status } });
    changed("queued");
    return this.track(
      this.lanes.run("renders", async () => {
        studio.db.run("UPDATE jobs SET status = 'running', started_at = ? WHERE id = ?", [nowIso(), id]);
        changed("running");
        let last = 0;
        // What the job is doing in more detail, such as where each scene is, kept in its result for the GUI.
        let pending: unknown;
        let timer: NodeJS.Timeout | undefined;
        let lastDetail = 0;
        const writeDetail = () => {
          clearTimeout(timer);
          timer = undefined;
          if (pending === undefined) return;
          lastDetail = Date.now();
          studio.db.run("UPDATE jobs SET result_json = ? WHERE id = ?", [JSON.stringify(pending), id]);
          pending = undefined;
          studio.emit("job.progress", { projectId, targetId: id, data: { kind, target: targetId } });
        };
        try {
          const result = await work(
            (p) => {
              // Progress arrives every frame; the database only needs it a few times a second.
              if (Date.now() - last < 400) return;
              last = Date.now();
              studio.db.run("UPDATE jobs SET progress = ? WHERE id = ?", [p, id]);
              studio.emit("job.progress", { projectId, targetId: id, data: { kind, target: targetId, progress: p } });
            },
            (d) => {
              pending = d;
              const wait = 400 - (Date.now() - lastDetail);
              if (wait <= 0) writeDetail();
              else timer ??= setTimeout(writeDetail, wait);
            },
          );
          writeDetail();
          studio.db.run("UPDATE jobs SET status = 'done', progress = 1, finished_at = ? WHERE id = ?", [nowIso(), id]);
          changed("done");
          return result;
        } catch (err) {
          writeDetail();
          studio.db.run("UPDATE jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?", [(err as Error).message, nowIso(), id]);
          changed("failed");
          throw err;
        }
      }),
    );
  }
}

// ---------- One studio at work per workspace ----------

const ownerFile = (studio: Studio) => path.join(studio.workspaceDir, "studio.owner");

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // No permission to signal it still means it exists.
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * Note that this process runs the workspace's work. False when another live process already
 * does: then this one is a visitor, and must not treat that process's runs as abandoned.
 */
function claimWorkspace(studio: Studio): boolean {
  const file = ownerFile(studio);
  try {
    const pid = Number(fs.readFileSync(file, "utf8").trim());
    if (pid && pid !== process.pid && alive(pid)) return false;
  } catch {
    // No owner yet.
  }
  try {
    fs.writeFileSync(file, String(process.pid));
  } catch {
    // A workspace that cannot be written to will say so soon enough.
  }
  return true;
}

function releaseWorkspace(studio: Studio) {
  const file = ownerFile(studio);
  try {
    if (Number(fs.readFileSync(file, "utf8").trim()) === process.pid) fs.rmSync(file);
  } catch {
    // Already gone.
  }
}

/**
 * Report a video being put together scene by scene: the bar counts a scene being rendered by how
 * far along it is, and the job keeps each scene's state so the GUI can list them.
 */
function sceneReports(progress: (p: number) => void, detail: (d: unknown) => void): Pick<AssembleOptions, "onScenes"> {
  return {
    onScenes: (scenes: SceneProgress[]) => {
      const done = scenes.reduce((sum, s) => sum + (s.state === "rendering" ? (s.progress ?? 0) : ["reused", "done", "failed"].includes(s.state) ? 1 : 0), 0);
      progress(scenes.length ? done / scenes.length : 0);
      detail({ scenes, summary: summarizeScenes(scenes) });
    },
  };
}

/**
 * The film style a run works in, and what it is told about the others when the video mixes
 * them: a chapter or scene run works in its chapter's or scene's style, every other run in the
 * video's own. A Short is made in one style. See store/styles.ts.
 */
export function runStyle(studio: Studio, project: Project, run: AgentRun): { filmStyle: string; mixed?: MixedStyleOpts } {
  const own = project.settings.theme.filmStyle;
  if (isShortVideo(project)) return { filmStyle: own };
  const shared = project.settings.styles.shareAccentAndFont;
  switch (run.targetKind) {
    case "outline":
      return { filmStyle: own, ...(project.settings.styles.suggestPerChapter && project.mode !== "story" ? { mixed: { suggest: { max: MAX_STYLES }, shared } } : {}) };
    case "bible":
    case "foundation": {
      const used = usedStyles(studio, project.id);
      // Styles not suggested with the outline (a script of the person's own, or the switch turned on later) are suggested
      // with the style guide, from the script, while no chapter has one yet.
      const unsuggested = run.targetKind === "bible" && project.settings.styles.suggestPerChapter && project.mode !== "story" && !listChapters(studio, project.id).some((c) => c.styleTag || c.filmStyle);
      if (unsuggested) return { filmStyle: own, mixed: { suggest: { max: MAX_STYLES }, shared } };
      return { filmStyle: own, ...(used.length > 1 ? { mixed: { styles: used.map((u) => ({ id: u.id, chapters: u.chapters })), shared } } : {}) };
    }
    case "chapter": {
      if (!run.targetId) return { filmStyle: own };
      const chapter = getChapter(studio, run.targetId);
      const id = chapterStyleId(studio, chapter, project);
      const before = listChapters(studio, project.id).filter((c) => c.position < chapter.position).at(-1);
      const after = before ? chapterStyleId(studio, before, project) : undefined;
      return { filmStyle: id, mixed: { shared, ...(id !== own ? { videoStyle: own } : {}), ...(after && after !== id ? { after } : {}) } };
    }
    case "scene": {
      if (!run.targetId) return { filmStyle: own };
      const scene = getScene(studio, run.targetId);
      const id = sceneStyleId(studio, scene, project);
      const all = listScenes(studio, project.id);
      const before = all[all.findIndex((s) => s.id === scene.id) - 1];
      const after = before ? sceneStyleId(studio, before, project) : undefined;
      return { filmStyle: id, mixed: { shared, ...(id !== own ? { videoStyle: own } : {}), ...(after && after !== id ? { after } : {}) } };
    }
    default:
      return { filmStyle: own };
  }
}
