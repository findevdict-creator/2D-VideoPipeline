import { LanguagesCard } from "./Languages";
import { CharactersSummary, CharactersTab } from "./Characters";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, settingsApi, type RenderPlan, listen, type Snapshot } from "./api";
import { AssetsTab } from "./Assets";
import { ScriptCast } from "./Cast";
import { EditEntry } from "./Backlog";
import { ChecksTab } from "./Checks";
import { ResearchTab } from "./Research";
import { OwnScriptBrief, OwnScriptFlags } from "./OwnScript";
import { DocView } from "./DocView";
import { ShortsFields, shortsOk, VideoCard } from "./NewVideo";
import { SettingsForm } from "./Settings";
import { RunLog } from "./RunLog";
import { SceneDrawer } from "./SceneDrawer";
import { ChapterStyle, StylesSummary } from "./MixedStyles";
import { StylePicker } from "./StylePicker";
import { Crumbs, PageBar, SideSection } from "./Shell";
import { CloneVoice } from "./VoiceClone";
import { useConfirm, MoreMenu, ago, CHAPTER_STATUS, Chip, closedMidRun, duration, Link, NotesBox, RUN_KIND, RUN_STATUS, SCENE_STATUS, chooseMode, stagesOf, TYPE_NAME, useAction, useRoute, useToast, wordsOf } from "./ui";

/**
 * In the order the work goes, and the same order as the steps above the page: what is decided
 * before anything is written, then each stage of making the video, each with a page of its
 * own, then what comes out. A page's name is its stage's name.
 */
const TABS = [
  { id: "brief", name: "Brief" },
  { id: "research", name: "Research" },
  { id: "assets", name: "Files" },
  { id: "settings", name: "Settings" },
  { id: "outline", name: "Outline" },
  { id: "script", name: "Script" },
  { id: "characters", name: "Characters" },
  { id: "bible", name: "Style guide" },
  { id: "models", name: "3D models" },
  { id: "shared", name: "Shared parts" },
  { id: "chapters", name: "Scene list" },
  { id: "scenes", name: "Scenes" },
  { id: "video", name: "Final video" },
  { id: "publish", name: "Publish" },
  { id: "shorts", name: "Shorts" },
  { id: "activity", name: "Activity" },
] as const;
/** The steps before the outline, in order, and what each is for. */
const SETUP: { id: Tab; name: string; about: string }[] = [
  { id: "brief", name: "Brief", about: "Say what the video is: its title, what it is about, how long, and when you want it out." },
  { id: "research", name: "Research", about: "Optional. Claude searches the web and proposes sources and pictures. You pick what is added." },
  { id: "assets", name: "Files", about: "Add your own documents, images, clips and links. Claude reads them before it plans." },
  { id: "settings", name: "Settings", about: "Optional. Choose how it is made: the voice, the look, the scene types, and which model does each stage. What you leave alone follows the channel, the project and the global settings." },
];
type Tab = (typeof TABS)[number]["id"];
/** Pages that were renamed or split, so an old link still lands somewhere sensible. */
const OLD_TABS: Record<string, Tab> = { checks: "chapters" };
/** The same pages as the sidebar lists them: what is decided first, what is made, and what comes out. */
const SIDE_GROUPS: { name: string; tabs: Tab[] }[] = [
  { name: "Set up", tabs: ["brief", "research", "assets", "settings"] },
  { name: "Make", tabs: ["outline", "script", "characters", "bible", "models", "shared", "chapters", "scenes"] },
  { name: "Finish", tabs: ["video", "publish", "shorts"] },
];
/** A story's page: the same places under a story's names, without the pages an explainer alone has. */
const STORY_TAB_NAMES: Partial<Record<Tab, string>> = { assets: "Cast and files", outline: "Story outline", bible: "Story bible", shared: "Cast", script: "Screenplay", chapters: "Shot list", scenes: "Shots" };
const STORY_HIDDEN: Tab[] = ["research", "models", "characters"];
const STORY_SETUP: { id: Tab; name: string; about: string }[] = [
  { id: "brief", name: "Brief", about: "Say what the story is: who it is about, what happens, how long, and when you want it out." },
  { id: "assets", name: "Cast", about: "Add your Grease Pencil files (.blend): the characters, sets and props. The story is written for the cast you have, so add them before you start the outline." },
  { id: "settings", name: "Settings", about: "Optional. Choose how it is made: the narrator's voice, the look, and which model does each stage. What you leave alone follows the global settings." },
];
/** The stage each page belongs to, and back: the steps above the page link to these. */
const STAGE_TAB: Record<string, Tab> = { outline: "outline", bible: "bible", foundation: "shared", script: "script", models: "models", chapters: "chapters", scenes: "scenes", assembly: "video", done: "publish" };
/** Whether a video has a script page: one written first, one the person brought, or one being written. */
// Every video has a Script page: one without a script stage shows its narration put together from its scene lists.
const hasScriptPage = (_snap: Snapshot) => true;
/** In a Short, the place of "Shorts" is where it says which long video it belongs to and whose look it uses. */
const tabsOf = (snap: Snapshot) =>
  (snap.project.mode === "story"
    ? TABS.filter((t) => !STORY_HIDDEN.includes(t.id) && (t.id !== "shared" || snap.shared.length > 0)).map((t) => ({ ...t, name: STORY_TAB_NAMES[t.id] ?? t.name }))
    : TABS.filter((t) => t.id !== "script" || hasScriptPage(snap))
  ).map((t) => (t.id === "shorts" && snap.shortOf ? { ...t, name: "Long video" } : t));
const setupOf = (snap: Snapshot) => (snap.project.mode === "story" ? STORY_SETUP : SETUP);

const HOME_TAB: Record<string, Tab> = { ...STAGE_TAB, done: "video" };

export function ProjectPage({ slug, tab }: { slug: string; tab?: string }) {
  const { go } = useRoute();
  const toast = useToast();
  const [snap, setSnap] = useState<Snapshot>();
  const [missing, setMissing] = useState<string>();
  const [openScene, setOpenScene] = useState<string>();
  const [version, setVersion] = useState(0);
  const projectId = useRef<string | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      const next = await api.project(slug);
      projectId.current = next.project.id;
      setSnap(next);
      setVersion((v) => v + 1);
    } catch (err) {
      setMissing(err instanceof Error ? err.message : String(err));
    }
  }, [slug]);

  // Reload when the studio says something about this project changed, at most a few times a second.
  useEffect(() => {
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = listen((event) => {
      if (event.projectId && event.projectId !== projectId.current) return;
      if (event.kind === "notice") toast(String(event.data.message ?? ""), event.data.level === "error" ? "bad" : "good");
      timer ??= setTimeout(() => {
        timer = undefined;
        void load();
      }, 300);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [load, toast]);

  // The lists behind this page show the kind of video it is.
  const mode = snap?.project.mode;
  useEffect(() => {
    if (mode) chooseMode(mode === "story" ? "story" : "explainer");
  }, [mode]);

  if (missing) return <main className="page"><p className="notice notice-bad">{missing}</p><Link to="/">Back to Home</Link></main>;
  if (!snap) return <main className="page"><p className="muted">Loading…</p></main>;
  const w = wordsOf(snap.project.mode);
  const tabs = tabsOf(snap);

  // A video that has not started opens on the first step of its setup.
  const home = w.story && snap.project.stage === "foundation" && !snap.shared.length ? "assets" : HOME_TAB[snap.project.stage];
  // "plan" was the page that held the outline, the style guide and the script: it opens on the one the video is at.
  const asked = tab === "plan" ? (["outline", "bible", "script"].includes(snap.project.stage) ? snap.project.stage : "outline") : tab && OLD_TABS[tab] ? OLD_TABS[tab] : tab;
  const current: Tab = (tabs.find((t) => t.id === asked)?.id ?? (snap.started ? home : "brief")) as Tab;
  const base = `/p/${encodeURIComponent(slug)}`;
  const counts: Partial<Record<Tab, number>> = {
    scenes: snap.scenes.filter((s) => s.status === "needs_review").length,
    activity: snap.runs.filter((r) => r.status === "running" || r.status === "queued").length + snap.jobs.filter((j: any) => j.status === "running" || j.status === "queued").length,
    shared: snap.sharedRequests.filter((r) => r.kind !== "model").length,
    models: snap.sharedRequests.filter((r) => r.kind === "model").length,
    chapters: (snap.answer.needsConfirm ? 1 : 0) + (seams(snap) ? 1 : 0),
    script: snap.scriptRevision.pending ? 1 : 0,
    shorts: snap.shorts.length,
    research: snap.research.found?.items.filter((i) => i.status === "proposed").length ?? 0,
  };

  return (
    <main className={`page ${openScene ? "with-drawer" : ""}`}>
      <Crumbs>
        <Link to="/">Home</Link> <span>›</span> {snap.channel && <><Link to={`/c/${encodeURIComponent(snap.channel.slug)}`}>{snap.channel.name}</Link> <span>›</span>{" "}</>}
        {snap.group ? <Link to={`/g/${encodeURIComponent(snap.group.slug)}`}>{snap.group.name}</Link> : <span className="muted">No project</span>} <span>›</span>{" "}
        {snap.shortOf && (
          <>
            <Link to={`/p/${encodeURIComponent(snap.shortOf.slug)}/shorts`}>{snap.shortOf.title}</Link> <span>›</span>{" "}
          </>
        )}
        <span>{snap.project.title}</span>
      </Crumbs>
      <PageBar
        title={
          <>
            {snap.project.title} {w.story && <Chip tone="busy">Story</Chip>} {snap.shortOf && <Chip tone="busy">Short</Chip>}
          </>
        }
        meta={
          <>
            {duration(snap.project.targetDurationSec)} · {snap.project.aspect} · {snap.scenes.length ? `${snap.scenes.length} ${w.scenes}` : `no ${w.scenes} yet`}
            {snap.shortOf && (
              <>
                {" · a Short of "}
                <Link to={`/p/${encodeURIComponent(snap.shortOf.slug)}/shorts`}>{snap.shortOf.title}</Link>
              </>
            )}
          </>
        }
      >
        {!snap.shortOf && <MoveVideo snap={snap} onMoved={load} />}
        <RemoveVideo snap={snap} onChanged={load} />
      </PageBar>
      <SideSection
        kicker={w.story ? "This story" : snap.shortOf ? "This Short" : "This video"}
        title={snap.project.title}
        groups={SIDE_GROUPS.map((g) => ({ name: g.name, items: tabs.filter((t) => g.tabs.includes(t.id)).map((t) => ({ to: `${base}/${t.id}`, name: t.name, on: t.id === current, count: counts[t.id] })) })).filter((g) => g.items.length)}
      />
      {snap.project.archivedAt && (
        <section className="notice notice-warn usage">
          {snap.shortOf?.archived ? (
            <div>
              <strong>This Short is archived with its long video.</strong> Restore <Link to={`/p/${encodeURIComponent(snap.shortOf.slug)}`}>{snap.shortOf.title}</Link> and this Short comes back with it.
            </div>
          ) : (
            <>
              <div>
                <strong>This video is archived.</strong> It is kept whole and left out of your lists. Restore it to work on it again.
              </div>
              <button className="btn" onClick={() => void api.archiveVideo(slug, false).then(load)}>
                Restore
              </button>
            </>
          )}
        </section>
      )}
      {snap.project.shortFirst === "held" && <ShortFirstHold snap={snap} onChanged={load} />}
      {snap.usage && <UsageBanner usage={snap.usage} />}
      {snap.started ? (
        <StageBar
          snap={snap}
          onChanged={() => {
            // An approved stage hands over to the next one, so show the tab where that stage's work appears.
            go(base);
            void load();
          }}
        />
      ) : (
        <SetupBar snap={snap} current={current} base={base} onStarted={() => (go(`${base}/outline`), void load())} />
      )}

      <div className="row centred page-title">
        <h2 className="grow">{tabs.find((t) => t.id === current)?.name}</h2>
        {current !== "activity" && (
          <Link to={`${base}/activity`} className="activity-link">
            {snap.stage.running > 0 ? (
              <>
                <span className="spinner" /> Claude is working · Activity
              </>
            ) : (
              "Activity"
            )}
          </Link>
        )}
      </div>

      {current === "brief" && <BriefTab snap={snap} onChanged={load} />}
      {current === "research" && <ResearchTab snap={snap} slug={slug} />}
      {current === "assets" && <AssetsTab snap={snap} slug={slug} />}
      {current === "settings" && <SettingsForm level="video" id={snap.project.id} onChanged={load} />}
      {(current === "outline" || current === "bible" || current === "script") && <PlanTab snap={snap} part={current} />}
      {current === "shared" && <SharedTab snap={snap} />}
      {current === "models" && <ModelsTab snap={snap} />}
      {current === "characters" && <CharactersTab snap={snap} />}
      {current === "chapters" && (
        <>
          <ScenesTab snap={snap} layout="list" checksUrl={`${base}/chapters#checks`} onOpen={setOpenScene} open={openScene} />
          {!w.story && (
            <section id="checks" className="checks-panel">
              <h2>Script checks</h2>
              <ChecksTab snap={snap} slug={slug} />
            </section>
          )}
        </>
      )}
      {current === "scenes" && <ScenesTab snap={snap} layout="board" checksUrl={`${base}/chapters#checks`} onOpen={setOpenScene} open={openScene} />}
      {current === "video" && <VideoTab snap={snap} slug={slug} onOpenScenes={() => go(`${base}/scenes`)} />}
      {current === "publish" && <PublishTab snap={snap} slug={slug} />}
      {current === "shorts" && <Shorts snap={snap} />}
      {current === "activity" && <ActivityTab snap={snap} />}

      {openScene && <SceneDrawer sceneId={openScene} snapshot={snap} refreshKey={version} onClose={() => setOpenScene(undefined)} />}
    </main>
  );
}

// ---------- Before the outline: the brief, and the steps of setting a video up ----------

/** The steps before anything is written, with the way to the next one and the button that starts the outline. */
/**
 * Start the stage's work. The outline is planned around the research the person chose, so when
 * proposals or the brief are still undecided, they are asked first whether to start without them.
 * Resolves to false when they would rather decide on the Research tab.
 */
async function startStage(snap: Snapshot, confirm: (text: string) => Promise<boolean>, notes?: string): Promise<boolean> {
  const { proposals, brief } = snap.project.stage === "outline" ? snap.research.pending : { proposals: 0, brief: false };
  if (!proposals && !brief) return (await api.startStage(snap.project.slug, notes), true);
  const open = [proposals ? (proposals === 1 ? "1 proposal is" : `${proposals} proposals are`) + " neither imported nor dismissed" : "", brief ? "the research brief is not kept as a source" : ""].filter(Boolean).join(", and ");
  if (!(await confirm(`Research is not decided yet: ${open}.\n\nThe outline is planned around what you keep. Start it without them? They are dismissed, and you can bring them back on the Research tab.\n\nPress Cancel to decide on the Research tab first.`))) return false;
  await api.startStage(snap.project.slug, notes, true);
  return true;
}

function SetupBar({ snap, current, base, onStarted }: { snap: Snapshot; current: Tab; base: string; onStarted: () => void }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const SETUP = setupOf(snap);
  const story = snap.project.mode === "story";
  const cast = snap.assets.filter((a) => a.drawing).length;
  const at = SETUP.findIndex((s) => s.id === current);
  const next = SETUP[at + 1];
  const described = snap.project.description.trim().length >= 10;
  const marks: Partial<Record<Tab, string>> = {
    research: snap.research.searching ? "…" : snap.research.found ? String(snap.research.found.items.filter((i) => i.status === "imported").length) : "",
    assets: story ? (cast ? String(cast) : "") : snap.assets.length ? String(snap.assets.length) : "",
  };
  return (
    <section className="card stage">
      <ol className="steps">
        {SETUP.map((s, i) => (
          <li key={s.id} className={i === at ? "step step-now" : at > i ? "step step-done" : "step"}>
            <Link to={`${base}/${s.id}`} className="step-link">
              <span className="step-dot">{at > i ? "✓" : i + 1}</span>
              {s.name}
              {marks[s.id] ? <span className="count count-quiet">{marks[s.id]}</span> : null}
            </Link>
          </li>
        ))}
        <li className="step">
          <span className="step-dot">{SETUP.length + 1}</span>
          Outline
        </li>
      </ol>
      <div className="stage-body">
        <div className="stage-text">
          <strong>{at >= 0 ? SETUP[at]!.about : story ? "Nothing has been written yet. Add your cast, then start the outline." : "Nothing has been written yet. Set the video up, then start the outline."}</strong>
          <p>
            {snap.project.planStatus === "idea" ? `This ${story ? "story" : "video"} is an idea in the backlog. ` : ""}
            {story
              ? cast
                ? `Nothing is written until you start the outline. ${cast === 1 ? "1 Grease Pencil file is" : `${cast} Grease Pencil files are`} in the cast, and the story is planned for them.`
                : "Nothing is written until you start the outline. The story needs a cast first: add at least one character under Cast."
              : "Nothing is written until you start the outline, and every step here can be skipped. When there is research or there are files, the outline is planned around them."}
            {!described && " The outline is planned from the description, so write that on the Brief tab first."}
          </p>
        </div>
        <div className="stage-actions">
          {next && (
            <Link to={`${base}/${next.id}`} className="btn btn-primary">
              Next: {next.name}
            </Link>
          )}
          <button className={`btn ${next ? "" : "btn-primary"}`} disabled={busy || !described || snap.research.searching || (story && !cast)} title={story && !cast ? "Add your Grease Pencil files under Cast first." : snap.research.searching ? "Claude is still researching. Wait for it, or stop it under Activity." : undefined} onClick={() => act(async () => ((await startStage(snap, confirm)) ? onStarted() : undefined))}>
            Start the outline
          </button>
        </div>
      </div>
    </section>
  );
}

/** What the video is: its title, what it is about, the person's notes, its length, shape and target date. */
function BriefTab({ snap, onChanged }: { snap: Snapshot; onChanged: () => void }) {
  const { project } = snap;
  const plan = project.stage === "done" ? "finished" : snap.started ? "production" : project.planStatus;
  return (
    <div className="columns columns-wide">
      <div>
      <section className="card">
        <h3 className="brief-head">Brief</h3>
        <EditEntry key={project.updatedAt} video={{ slug: project.slug, title: project.title, description: project.description, notes: project.notes, targetDurationSec: project.targetDurationSec, aspect: project.aspect, targetDate: project.targetDate, plan, started: snap.started }} onDone={onChanged} />
      </section>
      <OwnScriptBrief key={`script-${snap.ownScript?.words ?? 0}`} snap={snap} onChanged={onChanged} />
      </div>
      <section className="card">
        <h3>What this is for</h3>
        <p className="muted">
          The description is what Claude plans the outline from: what the video explains, where it starts and who it is for. Your notes are read with it, so the angle or the hook you have in mind is planned for.
        </p>
        <p className="muted small">The length and the shape are fixed once the outline is started, because everything after it is planned to them. The target date is for you: it is shown in the backlog.</p>
        {snap.group ? (
          <p className="small">
            This video is in the backlog of <Link to={`/g/${encodeURIComponent(snap.group.slug)}/backlog`}>{snap.group.name}</Link>.
          </p>
        ) : (
          <p className="small">
            This video is in the <Link to="/">backlog of videos in no project</Link>.
          </p>
        )}
      </section>
    </div>
  );
}

/** Which project the video belongs to. Moving it into a project gives it that project's shared assets. */
function MoveVideo({ snap, onMoved }: { snap: Snapshot; onMoved: () => void }) {
  const [busy, act] = useAction();
  if (!snap.groups.length) return null;
  return (
    <label className="move">
      Project
      <select value={snap.group?.slug ?? ""} disabled={busy} onChange={(e) => act(async () => (await api.moveVideo(snap.project.slug, e.target.value || null), onMoved()), e.target.value ? "Moved. The project's shared assets were added to this video." : "Taken out of the project")}>
        <option value="">No project</option>
        {snap.groups.map((g) => (
          <option key={g.id} value={g.slug}>
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A long video made Short first, held at its approved outline while only its Shorts are made. */
function ShortFirstHold({ snap, onChanged }: { snap: Snapshot; onChanged: () => void }) {
  const [busy, act] = useAction();
  const { go } = useRoute();
  const n = snap.shorts.length;
  return (
    <section className="notice notice-warn usage">
      <div>
        <strong>On hold, Short first.</strong> The outline, the style guide and the shared parts are approved, and {n === 0 ? "its Shorts are not planned yet" : n === 1 ? "only its Short is being made, drawn with those parts" : `only its ${n} Shorts are being made, drawn with those parts`}. When you want the full video, it carries on from here, with the same research and assets.
      </div>
      <div className="row">
        <button className="btn" onClick={() => go(`/p/${encodeURIComponent(snap.project.slug)}/shorts`)}>
          {n ? "Open the Shorts" : "Plan the Shorts"}
        </button>
        <button className="btn btn-primary" disabled={busy} onClick={() => act(async () => (await api.shortFirst(snap.project.slug, { on: false }), onChanged()), "The full video is under way.")}>
          Make the full video
        </button>
      </div>
    </section>
  );
}

/** Put the video away, or remove it for good. Archiving can be undone; deleting cannot. */
function RemoveVideo({ snap, onChanged }: { snap: Snapshot; onChanged: () => void }) {
  const confirm = useConfirm();
  const { go } = useRoute();
  const [busy, act] = useAction();
  const { project } = snap;
  // A Short is left for the long video it lives in.
  const back = snap.shortOf ? `/p/${encodeURIComponent(snap.shortOf.slug)}/shorts` : snap.group ? `/g/${encodeURIComponent(snap.group.slug)}` : "/";
  const shorts = snap.shorts.length ? ` Its ${snap.shorts.length === 1 ? "Short is" : `${snap.shorts.length} Shorts are`} part of it and ${snap.shorts.length === 1 ? "is" : "are"} deleted too: ${snap.shorts.map((v) => `“${v.title}”`).join(", ")}.` : "";
  const remove = async () => {
    if (!(await confirm(`Delete “${project.title}” for good? Its plan, scenes, renders, exports and files are removed from this computer.${shorts} This cannot be undone. To only put it away, use Archive.`))) return;
    void act(async () => (await api.deleteVideo(project.slug), go(back)), "Video deleted");
  };
  if (project.archivedAt)
    return snap.shortOf?.archived ? null : (
      <button className="btn btn-quiet" disabled={busy} onClick={() => act(async () => (await api.archiveVideo(project.slug, false), onChanged()), "Restored")}>
        Restore
      </button>
    );
  return (
    <MoreMenu>
      <button className="more-item" disabled={busy} onClick={() => act(async () => (await api.archiveVideo(project.slug, true), go(back)), snap.shorts.length ? "Archived with its Shorts. You can restore it from the home page." : "Archived. You can restore it from the home page.")}>
        Archive
        <span className="muted small">{snap.shorts.length ? "Keep it and its Shorts whole, out of your lists." : "Keep it whole, out of your lists."}</span>
      </button>
      <button className="more-item more-danger" disabled={busy} onClick={remove}>
        Delete for good
        <span className="muted small">Removes everything made for it. Cannot be undone.</span>
      </button>
    </MoreMenu>
  );
}

// ---------- Claude's usage limit ----------

function UsageBanner({ usage }: { usage: NonNullable<Snapshot["usage"]> }) {
  const [busy, act] = useAction();
  const until = new Date(usage.until);
  const today = until.toDateString() === new Date().toDateString();
  const when = `${today ? "at" : `on ${until.toLocaleDateString([], { weekday: "long" })} at`} ${until.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  const runs = usage.waiting === 1 ? "1 run is" : `${usage.waiting} runs are`;
  return (
    <section className="notice notice-warn usage">
      <div>
        <strong>{usage.cause === "busy" ? "Claude is overloaded right now." : "Claude's usage limit was reached."}</strong>{" "}
        {usage.known ? `${runs} waiting and will carry on by ${usage.waiting === 1 ? "itself" : "themselves"} ${when}, when the limit lifts.` : `${runs} waiting. Claude did not say when the limit lifts, so the studio tries again ${when}.`}{" "}
        Nothing is lost, and you can keep reviewing and rendering in the meantime.
      </div>
      <button className="btn" disabled={busy} onClick={() => act(() => api.resumeUsage())}>
        Try now
      </button>
    </section>
  );
}

// ---------- The stage: where the project stands and what it needs from you ----------

/** The stage whose work is one Claude run, and the kind of run it is. */
const STAGE_RUN: Record<string, string> = { outline: "outline", bible: "bible", foundation: "foundation", script: "script", models: "foundation", chapters: "chapter" };

/** True when the coherence check of the narration as it stands found a join that breaks or something serious. */
const seams = (snap: Snapshot) => snap.coherence.current && snap.coherence.check?.verdict === "seams";

/** The points the checks found in the person's own script that they have neither fixed nor kept. */
const openPoints = (snap: Snapshot) => snap.ownScript?.flags.filter((f) => !f.accepted).length ?? 0;

/** The older order, kept by the videos that take their look before their words. */
const LOOK_FIRST = ["outline", "bible", "foundation", "script", "models", "chapters", "scenes", "assembly"];

function StageBar({ snap, onChanged }: { snap: Snapshot; onChanged: () => void }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const [asking, setAsking] = useState(false);
  const { stage } = snap;
  // A video that skips the script has no such step to show.
  const w = wordsOf(snap.project.mode);
  // A story, a video made Short first and a Short drawn with its long video's look take their look before the script.
  const lookFirst = w.story || Boolean(snap.project.shortFirst) || Boolean(snap.project.sharesLook);
  const ordered = lookFirst ? [...stagesOf(snap.project.mode)].sort((a, b) => LOOK_FIRST.indexOf(a.stage) - LOOK_FIRST.indexOf(b.stage)) : stagesOf(snap.project.mode);
  const steps = ordered
    .filter((s) => s.stage !== "script" || (!snap.ownScript && (snap.scriptFirst || stage.stage === "script" || snap.documents.script)))
    // An explainer always shows its 3D models step, so it is clear from the start whether any are made.
    .filter((s) => s.stage !== "models" || !w.story);
  // Once the script is written and names none, the step says so instead of looking skipped.
  const noModels = !snap.modelPlan.models.length && Boolean(snap.documents.script?.status === "approved" || ["chapters", "scenes", "assembly", "done"].includes(stage.stage));
  const at = steps.findIndex((s) => s.stage === stage.stage);
  const done = stage.stage === "done";
  const slug = snap.project.slug;
  const working = stage.running > 0;
  const ready = !stage.waitingOn.length;
  const failed = snap.runs.find((r) => r.status === "failed" && r.targetKind === STAGE_RUN[stage.stage]);
  const lastOfKind = snap.runs.find((r) => r.targetKind === failed?.targetKind);
  // A Short waiting for its long video's look has nothing to start: it goes on by itself.
  const waitsForLook = Boolean(snap.shortOf) && stage.stage === "bible" && Boolean(snap.project.sharesLook) && !snap.look.held && !snap.documents.bible;
  const stuck = !working && !ready && stage.stage in STAGE_RUN && !waitsForLook;
  // The newest run of this stage was stopped by the studio closing. What it saved is kept, and Continue lets it finish.
  const stageKind = STAGE_RUN[stage.stage];
  const newest = snap.runs.find((r) => r.targetKind === stageKind);
  const cutShort = !working && closedMidRun(newest);
  const canAsk = stage.stage in STAGE_RUN && !working && ready;
  // Created with "Add files first": nothing has been asked of Claude yet.
  const waitingToStart = !snap.started;
  const sceneWork = stage.stage === "scenes" && snap.scenes.some((s) => ["planned", "spec_ready", "failed"].includes(s.status)) && !working;
  const toast = useToast();
  const approve = async () => {
    const done = await api.approveStage(slug);
    if (done.shortsError) toast(`The outline is approved and the video is on hold, but its Shorts were not planned: ${done.shortsError} Plan them under Shorts in the sidebar.`);
    else if (done.shorts?.length) toast(`${done.shorts.length === 1 ? "1 Short was" : `${done.shorts.length} Shorts were`} planned from the outline and started. The full video makes its style guide and shared parts, which the Shorts are drawn with, and then goes on hold.`, "good");
    onChanged();
  };
  const held = snap.project.shortFirst === "held";
  const { reopen } = snap;
  const shortFirstWaiting = snap.project.shortFirst === "waiting" && stage.stage === "outline";

  return (
    <section className="card stage">
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={s.stage} className={done || i < at ? "step step-done" : i === at ? "step step-now" : "step"}>
            <Link to={`/p/${encodeURIComponent(slug)}/${STAGE_TAB[s.stage] ?? s.stage}`} className="step-link">
              <span className="step-dot">{done || i < at ? "✓" : i + 1}</span>
              {s.name}
              {s.stage === "models" && noModels ? <span className="muted small"> · none needed</span> : null}
            </Link>
          </li>
        ))}
      </ol>
      <div className="stage-body">
        <div className="stage-text">
          <strong>{stage.about}</strong>
          {working && (
            <p className="busy-line">
              <span className="spinner" /> Claude is working on it. You can watch under Activity.
            </p>
          )}
          {working && stage.stage === "chapters" && snap.chapters.some((c) => c.status === "script_review") && (
            <p>You do not have to wait for the rest: a {w.chapter} whose {w.sceneList} is ready can be approved under {w.Scenes}, and its {w.scenes} are built while the others are written.</p>
          )}
          {!working && ready && !done && stage.stage === "script" && (
            <p>{w.story ? "Ready for you on the Screenplay page. Read it from start to end: these are the lines the shots keep, so it is the place to change what anyone says." : "Ready for you on the Script page. Read it from start to end as one piece: this is the wording the scenes keep, so it is the place to change how the chapters lead into each other."}</p>
          )}
          {!working && ready && !done && stage.stage !== "script" && <p>{w.story && stage.stage === "foundation" ? "Ready for you on the Cast page. Look at each card and its drawings. Approving here approves every card." : "Ready for you. Look it over, then approve it or ask for changes."}</p>}
          {stage.stage === "chapters" && snap.scriptRevision.canRevise && !working && (
            <p className="muted small">{w.story ? "“Ask for changes” here rewrites the shot lists. To change the lines themselves, use the Screenplay page." : "“Ask for changes” here rewrites the scene lists. To change the wording of the script itself, use the Script page."}</p>
          )}
          {stage.stage === "script" && !working && <CharactersSummary snap={snap} />}
          {(stage.stage === "models" || (stage.stage === "script" && !working && !snap.characters.list.length)) && snap.modelBuilding.ready && (snap.modelPlan.models.length > 0 || snap.modelPlan.leftOut.length > 0) && <ScriptModels snap={snap} building={stage.stage === "models"} />}
          {["script", "bible", "models", "foundation", "chapters", "scenes"].includes(stage.stage) && !working && snap.castDrawing.ready && (snap.castDrawing.script.members.length > 0 || snap.castDrawing.script.leftOut.length > 0) && <ScriptCast snap={snap} />}
          {stage.stage === "foundation" && !w.story && snap.shared.some((s) => s.kind === "model" && s.status !== "approved") && (
            <p>
              The 3D models are built at the same time, and approving here approves them too. Look at them on the <Link to={`/p/${encodeURIComponent(slug)}/models`}>3D models</Link> page first.
            </p>
          )}
          {stage.stage === "scenes" && !ready && <p>Open a {w.scene} to watch it, then approve it or say what should change. Each {w.scene} is rebuilt on its own.</p>}
          {reopen.reopened && (
            <p className="notice">
              The outline is reopened. {reopen.redo.length ? `Approving it has ${listOf(reopen.redo)} written again from it.` : "Nothing was written after it yet, so approving it simply carries on."} Your research, assets and description are kept
              {reopen.shorts ? `, and ${reopen.shorts === 1 ? "its Short stays as it is" : `its ${reopen.shorts} Shorts stay as they are`}` : ""}.
              {reopen.canKeep ? " The outline below is still the earlier one: “Write it again” has Claude write a new one, and “Ask for changes” has it change this one with your notes. Changed your mind? “Keep it as it was” puts the video back where it stood." : ""}
            </p>
          )}
          {stage.stage === "outline" && snap.ownScript && !working && ready && !reopen.reopened && (
            <p>
              {openPoints(snap) === 0
                ? "Your script is cut into chapters and nothing in it is left to look at. Approve to go on."
                : `Your script is cut into chapters. ${openPoints(snap) === 1 ? "One point in it is" : `${openPoints(snap)} points in it are`} worth a look first, listed under “Your own script” below: change the script, or keep it as written, then approve. A script with nothing to look at goes on by itself.`}
            </p>
          )}
          {shortFirstWaiting && <p className="muted small">Short first: approving the outline plans the Shorts from it and starts them. The full video goes on only as far as its style guide and shared parts, which the Shorts are drawn with, and then waits until you ask for it.</p>}
          {waitingToStart && <p>{w.story ? "Nothing has been written yet. Add your Grease Pencil files under Cast, then start the outline. The story is written for the cast you have." : "Nothing has been written yet. Add the files and links the video should be built on under Files, then start the outline. Claude reads them before it plans."}</p>}
          {held && <p>On hold while the Shorts are made. “Make the full video” above starts this stage.</p>}
          {!working && !ready && !waitingToStart && !held && (
            <ul className="waiting">
              {stage.waitingOn.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {cutShort ? (
            <p className="notice">
              The studio was closed before Claude finished this.{ready ? " What it saved is shown here: approve it as it is, or continue to let Claude finish." : " Continue to pick up where it stopped."}
            </p>
          ) : (
            stuck && failed && lastOfKind?.id === failed.id && <p className="notice notice-bad">The last run failed: {failed.error}</p>
          )}
        </div>
        {!done && !held && (
          <div className="stage-actions">
            {ready && !working && (
              <button className="btn btn-primary" disabled={busy} onClick={() => act(approve)}>
                {stage.stage === "assembly" ? "Mark the video finished" : stage.stage === "chapters" ? `Approve every ${w.sceneList} and build` : w.story && stage.stage === "foundation" ? "Approve the cast and continue" : stage.stage === "script" && snap.characters.list.length ? "Approve the script and characters" : stage.stage === "models" && snap.modelPlan.beforeParts ? "Approve the list and build" : shortFirstWaiting ? "Approve and make the Shorts" : reopen.reopened && reopen.redo.length ? "Approve and write the rest again" : "Approve and continue"}
              </button>
            )}
            {reopen.reopened && ready && !working && !cutShort && (
              <button className="btn" disabled={busy} title="Claude writes a new outline and chapter plan from your description, research and files. The earlier outline is kept as a version." onClick={() => act(() => startStage(snap, confirm), "Claude is writing a new outline. You can watch under Activity.")}>
                Write it again
              </button>
            )}
            {reopen.canKeep && !working && (
              <button className="btn" disabled={busy} onClick={() => act(async () => (await api.keepOutline(slug), onChanged()), "The outline is kept as it was, and the video is back where it stood.")}>
                Keep it as it was
              </button>
            )}
            {canAsk && !asking && (
              <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
                Ask for changes
              </button>
            )}
            {(stuck || sceneWork || cutShort) && (
              <button className={`btn ${ready ? "" : "btn-primary"}`} disabled={busy} onClick={() => act(() => startStage(snap, confirm))}>
                {sceneWork ? `Build the remaining ${w.scenes}` : cutShort ? "Continue" : waitingToStart ? "Start the outline" : stage.stage === "models" ? "Build the 3D models" : "Start"}
              </button>
            )}
          </div>
        )}
      </div>
      {asking && (
        <NotesBox
          label="Send to Claude"
          placeholder="What should change?"
          busy={busy}
          onCancel={() => setAsking(false)}
          onSend={async (notes) => {
            let sent = false;
            if ((await act(async () => void (sent = await startStage(snap, confirm, notes)))) && sent) setAsking(false);
          }}
        />
      )}
    </section>
  );
}

/** The 3D models the script suggests: the list the person looks over and trims before anything is built, and what each one reuses. */
function ScriptModels({ snap, building }: { snap: Snapshot; building: boolean }) {
  const [busy, act] = useAction();
  const { models, problems, leftOut, canChoose, beforeParts } = snap.modelPlan;
  const slug = snap.project.slug;
  const built = (name: string) => snap.shared.find((s) => s.kind === "model" && s.name === name);
  // With a Characters list, what is a 3D model is changed there.
  const listed = snap.characters.list.length > 0;
  return (
    <div className="script-models">
      <p>
        {!building
          ? "The script suggests these recurring characters and objects as 3D models. After the style guide you look over the list once more, and the models are built before the shared parts, so the shared parts reuse them instead of drawing them again in 2D."
          : snap.project.stage === "foundation"
            ? "These are built in Blender beside the shared parts, which leave them out, and you approve them with the shared parts. Those the video already has are used as they are."
            : snap.project.stage === "models" && beforeParts
            ? "Approve this list to start building the models in Blender. The shared parts are built at the same time and leave these out, so nothing is drawn twice. You approve each model with the shared parts. Those the video already has are used as they are."
            : "These are built in Blender, and each waits for your approval here before any scene list is written. Those the video already has are used as they are."}
      </p>
      <ul className="waiting">
        {models.map((m) => {
          const part = built(m.name);
          const state = m.reused ? `uses ${m.reused}` : !part ? "to be built" : part.status === "approved" ? "built and approved" : part.currentVersion ? "built, waiting for you" : "to be built";
          return (
            <li key={m.name}>
              <strong>{m.name}</strong> ({state}){m.describe ? `: ${m.describe}` : ""}
              {m.parts.length ? <span className="muted small"> Parts: {m.parts.join(", ")}.</span> : null}
              {m.animations.length ? <span className="muted small"> Animations: {m.animations.join(", ")}.</span> : null}
              {canChoose && !listed && !m.reused && !part?.currentVersion && (
                <>
                  {" "}
                  <button className="btn small" disabled={busy} onClick={() => act(() => api.leaveOutModel(slug, m.name), `${m.name} is left out. Its scenes are drawn without a 3D model.`)}>
                    Leave out
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {leftOut.length > 0 && (
        <p className="muted small">
          Left out: {leftOut.map((m, i) => (
            <span key={m.name}>
              {i ? ", " : ""}
              {m.name}
              {canChoose && (
                <>
                  {" "}
                  <button className="btn small" disabled={busy} onClick={() => act(() => api.putBackModel(slug, m.name), `${m.name} is back on the list.`)}>
                    Put back
                  </button>
                </>
              )}
            </span>
          ))}
          .
        </p>
      )}
      {problems.length > 0 && (
        <div className="notice">
          {problems.map((p) => (
            <p key={p} className="small">{p}</p>
          ))}
        </div>
      )}
      {listed && canChoose && (
        <p className="small">
          These come from the <Link to={`/p/${encodeURIComponent(slug)}/characters`}>Characters</Link> list. Change how one is made, or take it off, there.
        </p>
      )}
      {!canChoose && <p className="muted small">The list is settled: these models are built, or being built, with the shared parts. To add one, build it below.</p>}
    </div>
  );
}

// ---------- Plan ----------

/** "a, b and c". */
const listOf = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Go back to the outline of a video whose scenes are not built yet. The confirmation names what is written again. */
function ReopenOutline({ snap }: { snap: Snapshot }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const { reopen, project } = snap;
  if (reopen.reopened || (!reopen.allowed && !reopen.reason)) return null;
  const shorts = reopen.shorts ? ` ${reopen.shorts === 1 ? "Its Short stays as it is" : `Its ${reopen.shorts} Shorts stay as they are`}: each has an outline of its own.` : "";
  const ask = async () => {
    const redo = reopen.redo.length
      ? `When you approve the outline, these are written again from it: ${listOf(reopen.redo)}. Earlier versions of the style guide, the script and the shared parts are kept. Scene lists are replaced.`
      : "Nothing has been written after the outline yet, so nothing is redone.";
    const hold = project.shortFirst === "held" ? "\n\nThe video stays Short first: it goes on hold again once you approve the outline." : "";
    if (!(await confirm(`Reopen the outline of “${project.title}”?\n\nNothing is removed now. The outline becomes a draft, and nothing is written by itself: you then choose “Write it again” or “Ask for changes”. ${redo}\n\nYour research, assets and description are kept.${shorts}${hold}\n\nUntil you ask for a change, “Keep it as it was” takes this back.`))) return;
    void act(() => api.reopenOutline(project.slug), "The outline is reopened. Above, have it written again or ask for changes.");
  };
  return (
    <section className="card">
      <h3>Change the outline</h3>
      {reopen.allowed ? (
        <>
          <p className="muted">
            No scene is built yet, so the outline can still be reopened. {reopen.redo.length ? `Approving the new one has ${listOf(reopen.redo)} written again from it.` : "Nothing after it has been written yet."}
          </p>
          <button className="btn" disabled={busy} onClick={ask}>
            Reopen the outline
          </button>
        </>
      ) : (
        <p className="muted">{reopen.reason}</p>
      )}
    </section>
  );
}

function Doc({ title, doc, empty }: { title: string; doc: Snapshot["documents"]["outline"]; empty: string }) {
  return (
    <section className="card doc">
      <div className="row">
        <h3>{title}</h3>
        {doc && <Chip tone={doc.status === "approved" ? "good" : doc.status === "superseded" ? "quiet" : "warn"}>{doc.status === "approved" ? "Approved" : doc.status === "superseded" ? "From the earlier outline" : "Needs your review"}</Chip>}
        {doc && <span className="muted small nowrap">version {doc.version}</span>}
      </div>
      {doc ? <DocView id={`${title}-${doc.id}`} markdown={doc.markdown} /> : <p className="muted">{empty}</p>}
    </section>
  );
}

/** The script as a Markdown file, to read and mark up outside the studio. */
function ExportScript({ snap }: { snap: Snapshot }) {
  const any = Boolean(snap.documents.script) || snap.scenes.length > 0;
  return (
    <section className="card">
      <h3>Review it outside the studio</h3>
      <p className="muted small">
        One Markdown file with the whole narration, chapter by chapter, and how long each chapter runs. A chapter that already has scenes is given scene by scene, in the words the narrator says now.
      </p>
      {any ? (
        <a className="btn" href={api.scriptUrl(snap.project.slug)} download>
          Export script as Markdown
        </a>
      ) : (
        <button className="btn" disabled title="There is nothing to export until the script or a chapter's scene list is written.">
          Export script as Markdown
        </button>
      )}
    </section>
  );
}

/**
 * The script after it was approved: ask for changes to it, and approve the version that
 * comes back. Only the chapters whose words changed get their scene lists cut again.
 */
function ReviseScript({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const [asking, setAsking] = useState(false);
  const slug = snap.project.slug;
  const { pending, approvedVersion } = snap.scriptRevision;
  const writing = snap.runs.some((r) => r.targetKind === "script" && (r.status === "running" || r.status === "queued"));
  const chapters = (list: number[]) => (list.length === 1 ? `chapter ${list[0]}` : `chapters ${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
  return (
    <section className={`card ${pending && !writing ? "check-hold" : ""}`}>
      <h3>Change the script</h3>
      {writing ? (
        <p className="busy-line">
          <span className="spinner" /> Claude is rewriting the script. Nothing changes until you approve the new version.
        </p>
      ) : pending ? (
        <>
          <p>
            <strong>Version {pending.version} is waiting for you.</strong> The scenes still follow version {approvedVersion}.{" "}
            {pending.recut.length
              ? `Approving it cuts the scene list of ${chapters(pending.recut)} again, and each comes back for your approval. Scenes whose words did not change keep what was built for them; the others are built again.`
              : "It changes no chapter that has a scene list, so nothing is cut again."}
          </p>
          {!asking && (
            <div className="row" style={{ flexWrap: "wrap" }}>
              <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.approveScript(slug), "Approved. The changed chapters are being cut again.")}>
                Approve the revised script
              </button>
              <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
                Ask for more changes
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="muted">
            {snap.scriptRevision.fromScenes
              ? "This video's narration was written with its scene lists. Asking for a change first puts it together, word for word, as the video's script. Claude then writes a new version for you to read; once you approve it, only the chapters whose words changed get their scene lists cut again, and the others keep their scenes."
              : "The script is approved, and you can still change it. Claude writes a new version for you to read; once you approve it, the chapters whose words changed get their scene lists cut again. “Ask for changes” on the Scene list step rewrites the scene lists, not the script."}
          </p>
          {!asking && (
            <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
              Ask for changes to the script
            </button>
          )}
        </>
      )}
      {asking && (
        <NotesBox
          label="Send to Claude"
          placeholder="What should change in the script?"
          busy={busy}
          onCancel={() => setAsking(false)}
          onSend={async (notes) => {
            if (await act(() => api.reviseScript(slug, notes), "Claude is rewriting the script")) setAsking(false);
          }}
        />
      )}
    </section>
  );
}

type PlanPart = "outline" | "bible" | "script";

/**
 * The whole narration of a video without a script stage, put together from its scene lists in
 * order: each chapter's words are written with its scene list, so this is where they read as one.
 */
function NarrationFromScenes({ snap }: { snap: Snapshot }) {
  const chapters = snap.chapters.map((c) => ({ chapter: c, scenes: snap.scenes.filter((s) => s.chapterId === c.id && s.narration.trim()) })).filter((c) => c.scenes.length);
  const words = chapters.reduce((n, c) => n + c.scenes.reduce((m, s) => m + s.narration.split(/\s+/).filter(Boolean).length, 0), 0);
  return (
    <section className="card doc">
      <div className="row">
        <h3 className="grow">Script</h3>
        {words > 0 && <span className="muted small">{words.toLocaleString()} words, from the scene lists</span>}
      </div>
      <p className="muted small">
        This video was made without a script step, so each chapter's narration was written with its scene list. This is that narration, chapter by chapter, as it will be said. “Ask for changes to the script” turns it into the video's script
        and changes it from there.
      </p>
      {chapters.length ? (
        chapters.map(({ chapter, scenes }) => (
          <div key={chapter.id} className="script-from-scenes">
            <h4>{chapter.title}</h4>
            {scenes.map((s) => (
              <p key={s.id}>{s.narration}</p>
            ))}
          </div>
        ))
      ) : (
        <p className="muted">No narration yet. It shows here, chapter by chapter, as each scene list is written.</p>
      )}
    </section>
  );
}

/**
 * One written part of the plan, each on its own page: the outline with its chapters, the style
 * guide with the look, voice and sound every scene shares, or the script.
 */
function PlanTab({ snap, part }: { snap: Snapshot; part: PlanPart }) {
  const theme = snap.project.settings.theme;
  const w = wordsOf(snap.project.mode);
  return (
    <>
      {part === "outline" && (
        <div className="columns columns-wide">
          <div>
            <Doc title={w.Outline} doc={snap.documents.outline} empty={snap.started ? "Not written yet." : "Not written yet. Start the outline above when your files are in."} />
          </div>
          <div>
            <section className="card">
              <h3>What you asked for</h3>
              <p className="brief">{snap.project.description}</p>
            </section>
            <OwnScriptFlags snap={snap} />
            <ReopenOutline snap={snap} />
            {snap.chapters.length > 0 && (
              <section className="card">
                <div className="row">
                  <h3 className="grow">{w.Chapters}</h3>
                  <span className="muted small">
                    {snap.chapters.length} · {duration(snap.chapters.reduce((n, c) => n + c.targetDurationSec, 0))}
                  </span>
                </div>
                <StylesSummary snap={snap} />
                <ol className="chapters">
                  {snap.chapters.map((c) => (
                    <li key={c.id}>
                      <strong>{c.title}</strong> <span className="muted small">· {duration(c.targetDurationSec)}</span>
                      <div className="muted small">{c.goal}</div>
                      {(snap.filmStyles.suggest || snap.filmStyles.used.length > 1) && <ChapterStyle snap={snap} chapter={c} />}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        </div>
      )}
      {/* At the script stage the bar above already shows it. */}
      {part === "script" && !w.story && snap.project.stage !== "script" && <CharactersSummary snap={snap} page />}
      {part === "script" && (
        <div className="columns columns-wide">
          <div>
            {!snap.documents.script && !snap.ownScript && !w.story && !snap.scriptFirst ? (
              <NarrationFromScenes snap={snap} />
            ) : (
            <Doc
              title={snap.ownScript ? "Your script, cut into chapters" : w.Script}
              doc={snap.documents.script}
              empty={snap.ownScript ? "Your script is cut into chapters when the outline is written. Until then it is on the Brief tab." : w.story ? "Written after you approve the cast: every line and who says it, with what is seen in brackets, before any shot is planned." : "Written straight after you approve the outline: every word of the narration, as one piece, with the 3D models it suggests. The style guide, the 3D models and the shared parts are then designed from it."}
            />
            )}
          </div>
          <div>
            <OwnScriptFlags snap={snap} />
            <ExportScript snap={snap} />
            {snap.scriptRevision.canRevise && <ReviseScript snap={snap} />}
            <section className="card" hidden={Boolean(snap.ownScript) || (!snap.documents.script && !w.story && !snap.scriptFirst)}>
              <h3>What this is for</h3>
              {w.story ? (
                <p className="muted">
                  The whole story as it is spoken. A line is “Name: words”, with the name of a cast member or “Narrator”. A line in round brackets is what is seen, and is never spoken. Once you approve it, each sequence is cut into shots that keep
                  these lines word for word, and each character's lines are recorded in that character's voice.
                </p>
              ) : (
                <p className="muted">
                  The whole narration, written in one go so that each chapter leads into the next and the video keeps one thread. Once you approve it, each chapter's scene list is cut from its section and keeps this wording.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
      {part === "bible" && <StyleGuidePage snap={snap} />}
    </>
  );
}

const GUIDE_TABS = [
  { id: "guide", name: "Style guide" },
  { id: "look", name: "Look and styles" },
  { id: "voice", name: "Voice" },
  { id: "sound", name: "Sound" },
  { id: "scenes", name: "Subtitles and scene kinds" },
] as const;

/** The style guide and everything every scene shares, a tab at a time. */
function StyleGuidePage({ snap }: { snap: Snapshot }) {
  const [tab, setTab] = useState<(typeof GUIDE_TABS)[number]["id"]>("guide");
  const theme = snap.project.settings.theme;
  const w = wordsOf(snap.project.mode);
  const tabs = GUIDE_TABS.filter((t) => !(w.story && t.id === "scenes")).map((t) => (t.id === "guide" ? { ...t, name: w.Bible } : t));
  return (
    <>
      <nav className="settings-tabs guide-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={t.id === tab} className={`settings-tab ${t.id === tab ? "settings-tab-on" : ""}`} onClick={() => setTab(t.id)}>
            {t.name}
          </button>
        ))}
      </nav>
      {tab === "guide" && (
        <Doc
          title={w.Bible}
          doc={snap.documents.bible}
          empty={w.story ? "Written after you approve the outline: the characters, the world, the tone, and what comes back." : "Written after you approve the script: the voice, the look, and the things that recur, designed from what the script says."}
        />
      )}
      {tab === "look" && (
        <div className="columns">
          <div>
            <section className="card">
              <h3>Colours, font and lines</h3>
              <Colours snap={snap} />
              <p className="muted">{theme.visualStyle}</p>
              <LookSwitch snap={snap} />
            </section>
          </div>
          <div>
            {!w.story && <FilmStyles snap={snap} />}
            <RedoLook snap={snap} />
          </div>
        </div>
      )}
      {tab === "voice" && <Voice snap={snap} />}
      {tab === "sound" && <Sound snap={snap} />}
      {tab === "scenes" && (
        <div className="columns">
          <div>
            <Subtitles snap={snap} />
          </div>
          <div>
            <SceneTypes snap={snap} />
          </div>
        </div>
      )}
    </>
  );
}

/**
 * After the video's style changed: the style guide is written again in it and the shared parts
 * are built again, while the script stays. Only while no scene is built.
 */
function RedoLook({ snap }: { snap: Snapshot }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const { redoLook, project } = snap;
  if (!redoLook.allowed) return null;
  const style = redoLook.style;
  const ask = async () => {
    const what = listOf(redoLook.redo);
    const kept = redoLook.redo.some((r) => r.startsWith("the scene list")) ? " Scene lists are cut again from the script." : "";
    if (!(await confirm(`Make the look of “${project.title}” again in ${style}?\n\n${what.charAt(0).toUpperCase()}${what.slice(1)} ${redoLook.redo.length === 1 ? "is" : "are"} made again, one after the other, and each waits for your approval as before.${kept}\n\nYour script, outline, research, assets, 3D models and cast are kept, and so are the earlier versions of the style guide and the shared parts.`))) return;
    void act(() => api.redoLook(project.slug), "Claude is writing the style guide again in the new style");
  };
  return (
    <section className="card">
      <h3>Make the look again</h3>
      <p className="muted">
        Changed the style? No scene is built yet, so {listOf(redoLook.redo)} can be made again in {style}. Your script stays as it is.
      </p>
      <button className="btn" disabled={busy || snap.stage.running > 0} onClick={ask}>
        Make the look again
      </button>
    </section>
  );
}

/**
 * The film style of the video and of each chapter, before any scene is drawn. Claude can
 * suggest a style for each chapter from the script; the person confirms or changes each one.
 */
function FilmStyles({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const { project, filmStyles } = snap;
  const drawn = snap.scenes.some((s) => ["rendered", "needs_review", "approved"].includes(s.status));
  const suggested = snap.chapters.some((c) => c.styleTag || c.filmStyle);
  const working = snap.stage.running > 0;
  const setSuggest = (on: boolean) => act(() => settingsApi.change("video", project.id, { set: { "styles.suggestPerChapter": on } }), on ? "Claude will suggest a style for each chapter" : "One style for the whole video");
  return (
    <section className="card">
      <h3>Film styles</h3>
      <label className="setting-inline">
        <span className="muted small">The video's own style</span>
        <StylePicker id="video-style" value={filmStyles.video} disabled={busy || drawn} onChange={(id) => void act(() => settingsApi.change("video", project.id, { set: { "theme.filmStyle": id } }), snap.redoLook.allowed ? "Style changed. To have the style guide and shared parts made again in it, use “Make the look again” below." : "Style changed")} />
      </label>
      {drawn && <p className="muted small">Scenes are already drawn, so the video's style is fixed. A chapter's style can still be changed below; its scenes are then drawn again.</p>}
      {filmStyles.mixable && (
        <>
          <label className="check">
            <input type="checkbox" checked={filmStyles.suggest} disabled={busy} onChange={(e) => void setSuggest(e.target.checked)} />
            <span>
              Let Claude suggest a style for each chapter <span className="muted small">· from the script, at most {filmStyles.max} in the video. You confirm each one below before anything is drawn.</span>
            </span>
          </label>
          {filmStyles.suggest && !suggested && (
            <p className="small">
              {project.stage === "bible" && !working ? (
                <button className="btn" disabled={busy} onClick={() => act(() => api.startStage(project.slug, "Suggest a film style for each chapter from the script, then write the style guide around them."), "Claude is suggesting styles and writing the style guide again")}>
                  Suggest styles now
                </button>
              ) : ["outline", "script"].includes(project.stage) ? (
                <span className="muted">Claude suggests them when it writes the style guide, from the script.</span>
              ) : (
                <span className="muted">The style guide is already approved, so choose each chapter's style below yourself.</span>
              )}
            </p>
          )}
          <StylesSummary snap={snap} />
          {snap.chapters.length > 0 && (
            <ol className="chapters">
              {snap.chapters.map((c) => (
                <li key={c.id}>
                  <strong>{c.title}</strong>
                  <ChapterStyle snap={snap} chapter={c} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  );
}

/** Shorts planned from this video: how many, how long, and the ones already made. Each lives here, inside its long video. */
function Shorts({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  // Starts from the Shorts settings of the video, which it may inherit from its project or the studio.
  const [want, setWant] = useState({ count: snap.project.settings.shorts.count, lengthSec: snap.project.settings.shorts.lengthSec });
  const [start, setStart] = useState(true);
  // On unless switched off. Before the long video has a look to share, the Shorts wait for it.
  const [sharesLook, setSharesLook] = useState(true);
  const [prompt, setPrompt] = useState("");
  const [oneLength, setOneLength] = useState(snap.project.settings.shorts.lengthSec);
  const { go: navigate } = useRoute();
  const parts = snap.look.parts === 1 ? "1 shared part" : `${snap.look.parts} shared parts`;
  if (snap.shortOf) {
    return (
      <section className="card">
        <h3>Shorts</h3>
        <p>
          This video is itself a Short of <Link to={`/p/${encodeURIComponent(snap.shortOf.slug)}/shorts`}>{snap.shortOf.title}</Link>. It takes that video's research and assets, including what is added there later. Plan more Shorts from that
          video's Shorts page.
        </p>
        {snap.project.shortIdea && <p className="muted">Its angle: {snap.project.shortIdea}</p>}
        {snap.fromScenes.length > 0 && (
          <p className="muted">
            Built from {snap.fromScenes.length === 1 ? "this scene" : "these scenes"} of that video, each drawn again for a vertical frame: {snap.fromScenes.map((s) => `${s.title} (${s.label})`).join(", ")}.
          </p>
        )}
        <p>
          {snap.project.sharesLook
            ? snap.look.held
              ? "It uses that video's look: its style guide, colours, characters and shared parts. It has none of its own to make, and gets every change made to them there."
              : snap.look.ready
                ? "It will use that video's look: its style guide, colours, characters and shared parts are taken when this Short's outline is approved."
                : "It is set to use that video's look, but that video's style guide and shared parts are not approved yet. Once this Short's outline is approved it waits for them, and then carries on by itself."
            : "It has a look of its own: its own style guide, colours and shared parts."}{" "}
          {(snap.project.stage === "outline" || (snap.project.stage === "bible" && Boolean(snap.project.sharesLook) && !snap.look.held)) && (
            <button
              className="link"
              disabled={busy}
              onClick={() => act(() => api.useLongVideoLook(snap.project.slug, !snap.project.sharesLook), snap.project.sharesLook ? "This Short gets a look of its own." : "This Short uses the long video's look and shared parts.")}
            >
              {snap.project.sharesLook ? "Give it a look of its own" : "Use the long video's look and shared parts"}
            </button>
          )}
        </p>
      </section>
    );
  }
  return (
    <>
      <section className="card">
        <h3>Shorts from this video</h3>
        <p className="muted">
          Claude plans each Short around a different angle of your description{snap.documents.outline ? " and the outline" : ""}: one fact, one mistake, one question. Each is a vertical video that lives here, inside this
          video, and goes through the same steps. It has this video's voice, research and assets, and gets what you add here later as well.
        </p>
        <div className="row wrap">
          <ShortsFields count={want.count} lengthSec={want.lengthSec} limits={snap.shortLimits} onChange={setWant} />
          <button className="btn btn-primary" disabled={busy || !shortsOk(want, snap.shortLimits)} onClick={() => act(() => api.planShorts(snap.project.slug, { ...want, start, sharesLook }), "Planned. They are listed below.")}>
            {busy ? "Planning the Shorts…" : snap.shorts.length ? "Plan more Shorts" : "Plan the Shorts"}
          </button>
        </div>
        <label className="check shorts-start">
          <input type="checkbox" checked={start} onChange={(e) => setStart(e.target.checked)} />
          <span>
            Write their outlines straight away <span className="muted small">· off: each Short waits until you start it, so you can add files or drop one first</span>
          </span>
        </label>
        <LookCheck checked={sharesLook} ready={snap.look.ready} parts={parts} onChange={setSharesLook} />
        {snap.project.stage === "outline" && !snap.project.shortFirst && (
          <p className="muted small">
            Want to see how a Short does before making the full video?{" "}
            <button className="link" disabled={busy} onClick={() => act(() => api.shortFirst(snap.project.slug, { on: true, shorts: shortsOk(want, snap.shortLimits) ? want : undefined }), "Short first: only the Shorts are made past the shared parts.")}>
              Make this video Short first
            </button>
            . Approving the outline then plans {want.count === 1 ? "the Short" : "the Shorts"} from it, and holds the full video once its style guide and shared parts are approved.
          </p>
        )}
        {snap.project.shortFirst === "waiting" && (
          <p className="muted small">
            {snap.project.stage === "outline"
              ? `Short first: approving the outline plans ${snap.project.settings.shorts.count === 1 ? "1 Short" : `${snap.project.settings.shorts.count} Shorts`} from it. The full video is held once its style guide and shared parts are approved.`
              : "Short first: the full video is held once its style guide and shared parts are approved, and only the Shorts go on."}{" "}
            <button className="link" disabled={busy} onClick={() => act(() => api.shortFirst(snap.project.slug, { on: false }), "The full video will be made as usual.")}>
              Make the full video as usual
            </button>
          </p>
        )}
        {!shortsOk(want, snap.shortLimits) && (
          <p className="warn small">
            From 1 to {snap.shortLimits.maxCount} Shorts, each from {snap.shortLimits.minSec} to {snap.shortLimits.maxSec} seconds long.
          </p>
        )}
      </section>
      <section className="card">
        <h3>Write a Short from this video</h3>
        <p className="muted">
          Say what the Short should be about, and Claude writes it as a Short of this video: with its voice, research and assets{snap.look.ready ? `, and around its look and ${parts}, so its characters and diagrams are the ones this video already has` : ""}.
        </p>
        <textarea rows={3} maxLength={4000} value={prompt} placeholder="For example: the moment the second clock disagrees with the first, told as one surprising fact." onChange={(e) => setPrompt(e.target.value)} />
        <div className="row wrap">
          <label>
            Length
            <select value={oneLength} onChange={(e) => setOneLength(Number(e.target.value))}>
              {[...new Set([15, 30, 45, 60, 90, 120, 180, oneLength])]
                .filter((sec) => sec >= snap.shortLimits.minSec && sec <= snap.shortLimits.maxSec)
                .sort((a, b) => a - b)
                .map((sec) => (
                  <option key={sec} value={sec}>
                    {sec} seconds
                  </option>
                ))}
            </select>
          </label>
          <button
            className="btn btn-primary"
            disabled={busy || prompt.trim().length < 10}
            onClick={() =>
              act(async () => {
                const made = await api.writeShort(snap.project.slug, { prompt, lengthSec: oneLength, sharesLook, start });
                setPrompt("");
                navigate(`/p/${encodeURIComponent(made.short)}`);
              }, start ? "Made. Claude is writing its outline from what you asked." : "Made. Start its outline when you are ready.")
            }
          >
            {busy ? "Making the Short…" : "Write this Short"}
          </button>
        </div>
        <LookCheck checked={sharesLook} ready={snap.look.ready} parts={parts} onChange={setSharesLook} />
      </section>
      <ShortFromScenes snap={snap} start={start} />
      {snap.shorts.length > 0 && (
        <div className="grid">
          {snap.shorts.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}
    </>
  );
}

/**
 * A Short built from scenes this video already has. The person types a title, Claude ticks
 * the scenes that could tell it, and the person settles the pick and its order. The Short's
 * words are then written new, and each scene is redrawn for a vertical frame from the one picked.
 */
function ShortFromScenes({ snap, start }: { snap: Snapshot; start: boolean }) {
  const [busy, act] = useAction();
  const { go: navigate } = useRoute();
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [lengthSec, setLengthSec] = useState(Math.min(Math.max(snap.project.settings.shorts.lengthSec, snap.shortLimits.minSec), snap.shortLimits.maxSec));
  /** The scenes picked, in the order the Short shows them. Undefined until scenes were suggested or the list was opened. */
  const [picked, setPicked] = useState<string[]>();
  const [why, setWhy] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const scenes = snap.sceneSources;
  const byId = new Map(scenes.map((s) => [s.id, s]));
  if (!scenes.length) {
    return (
      <section className="card">
        <h3>Build a Short from this video's scenes</h3>
        <p className="muted">Once scenes of this video are built, you can pick some of them here and have a Short made from them: the same pictures, drawn again for a vertical frame, with new narration.</p>
      </section>
    );
  }
  const chosen = (picked ?? []).filter((id) => byId.has(id));
  const seconds = chosen.reduce((sum, id) => sum + byId.get(id)!.seconds, 0);
  const toggle = (id: string) => setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  const move = (id: string, by: number) => {
    const at = chosen.indexOf(id);
    const to = at + by;
    if (at < 0 || to < 0 || to >= chosen.length) return;
    const next = [...chosen];
    [next[at], next[to]] = [next[to]!, next[at]!];
    setPicked(next);
  };
  const suggest = async () => {
    setSuggesting(true);
    await act(async () => {
      const found = await api.suggestScenes(snap.project.slug, { title, about, lengthSec });
      setPicked(found.sceneIds);
      setWhy(found.why);
    });
    setSuggesting(false);
  };
  const tooMany = chosen.length > snap.fromScenesMax;
  return (
    <section className="card">
      <h3>Build a Short from this video's scenes</h3>
      <p className="muted">
        Type the Short's title and Claude suggests which of this video's {scenes.length === 1 ? "built scene" : `${scenes.length} built scenes`} could tell it. You settle the pick. The narration is then written new for the Short, and each scene is drawn
        again for a vertical frame from the one you picked, so the pictures stay the ones this video has.
      </p>
      <div className="row wrap">
        <label className="grow">
          Title of the Short
          <input type="text" maxLength={100} value={title} placeholder="For example: Why the second microphone matters most" onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Length
          <select value={lengthSec} onChange={(e) => setLengthSec(Number(e.target.value))}>
            {[...new Set([15, 30, 45, 60, 90, 120, 180, lengthSec])]
              .filter((sec) => sec >= snap.shortLimits.minSec && sec <= snap.shortLimits.maxSec)
              .sort((a, b) => a - b)
              .map((sec) => (
                <option key={sec} value={sec}>
                  {sec} seconds
                </option>
              ))}
          </select>
        </label>
      </div>
      <textarea rows={2} maxLength={2000} value={about} placeholder="Optional: what it should say or leave out." onChange={(e) => setAbout(e.target.value)} />
      <div className="row wrap">
        <button className="btn btn-primary" disabled={busy || title.trim().length < 3} onClick={suggest}>
          {suggesting ? "Choosing scenes…" : picked ? "Suggest again" : "Suggest scenes"}
        </button>
        {!picked && (
          <button className="btn" disabled={busy} onClick={() => setPicked([])}>
            Pick the scenes myself
          </button>
        )}
      </div>
      {picked && (
        <>
          {why && <p className="notice">{why}</p>}
          {chosen.length > 0 && (
            <>
              <h4>In the Short, in this order</h4>
              <ol className="scene-pick-order">
                {chosen.map((id, i) => (
                  <li key={id} className="row centred">
                    <span className="grow">
                      <strong>{byId.get(id)!.title}</strong> <span className="muted small">· scene {byId.get(id)!.label}</span>
                    </span>
                    <button className="btn btn-quiet" disabled={i === 0} aria-label="Earlier" title="Earlier" onClick={() => move(id, -1)}>
                      ↑
                    </button>
                    <button className="btn btn-quiet" disabled={i === chosen.length - 1} aria-label="Later" title="Later" onClick={() => move(id, 1)}>
                      ↓
                    </button>
                    <button className="btn btn-quiet" onClick={() => toggle(id)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}
          <h4>This video's scenes</h4>
          <div className="scene-pick">
            {scenes.map((s) => (
              <label key={s.id} className={`scene-pick-item ${chosen.includes(s.id) ? "scene-pick-on" : ""}`}>
                <input type="checkbox" checked={chosen.includes(s.id)} onChange={() => toggle(s.id)} />
                {s.stillUrl ? <img src={s.stillUrl} alt="" loading="lazy" /> : <span className="scene-pick-blank muted small">No picture</span>}
                <span>
                  <strong>{s.title}</strong> <span className="muted small">· {s.label} · {s.chapter} · about {s.seconds} s there</span>
                  <span className="muted small scene-pick-words">{s.visualIdea || s.narration}</span>
                </span>
              </label>
            ))}
          </div>
          <p className={tooMany ? "warn small" : "muted small"}>
            {chosen.length === 0
              ? "Tick the scenes the Short is built from."
              : tooMany
                ? `A Short is built from at most ${snap.fromScenesMax} scenes. Untick some.`
                : `${chosen.length === 1 ? "1 scene" : `${chosen.length} scenes`} picked, which run about ${seconds} seconds in this video. In the Short each is cut to the part its new narration needs, to fit ${lengthSec} seconds.`}
          </p>
          <button
            className="btn btn-primary"
            disabled={busy || !chosen.length || tooMany || title.trim().length < 3}
            onClick={() =>
              act(async () => {
                const made = await api.shortFromScenes(snap.project.slug, { title, about, lengthSec, sceneIds: chosen, start });
                navigate(`/p/${encodeURIComponent(made.short)}`);
              }, start ? "Made. Claude is writing its outline around the scenes you picked." : "Made. Start its outline when you are ready.")
            }
          >
            {busy && !suggesting ? "Making the Short…" : "Build this Short"}
          </button>
        </>
      )}
    </section>
  );
}

/** Whether new Shorts use the long video's look and shared parts. On unless switched off. */
function LookCheck({ checked, ready, parts, onChange }: { checked: boolean; ready: boolean; parts: string; onChange: (on: boolean) => void }) {
  return (
    <label className="check shorts-start">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        Use this video's look and shared parts{" "}
        <span className="muted small">
          {ready
            ? `· its style guide, colours and ${parts}. The Short skips its own style guide and shared parts and follows changes made here. Off: it gets a look of its own`
            : "· its style guide and shared parts are not approved yet, so each Short waits for them after its own outline is approved, and then carries on by itself. Off: it gets a look of its own straight away"}
        </span>
      </span>
    </label>
  );
}

/** Who narrates and how fast, with a sample to listen to before choosing. A narrator is a built-in voice or one cloned from your own. */
function Voice({ snap }: { snap: Snapshot }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const toast = useToast();
  const current = snap.project.settings.voice;
  const { list, paces, silent, clones, engines } = snap.voices;
  const [voice, setVoice] = useState(current.kokoroVoice);
  const [pace, setPace] = useState<string>(current.pace);
  const [line, setLine] = useState("");
  const [sample, setSample] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [cloning, setCloning] = useState(false);
  useEffect(() => {
    setVoice(current.kokoroVoice);
    setPace(current.pace);
  }, [current.kokoroVoice, current.pace]);
  const changed = voice !== current.kokoroVoice || pace !== current.pace;
  const recorded = snap.scenes.filter((s) => s.status !== "planned").length;
  const groups = [
    { name: "American, female", match: (v: (typeof list)[number]) => v.accent === "American" && v.gender === "female" },
    { name: "American, male", match: (v: (typeof list)[number]) => v.accent === "American" && v.gender === "male" },
    { name: "British, female", match: (v: (typeof list)[number]) => v.accent === "British" && v.gender === "female" },
    { name: "British, male", match: (v: (typeof list)[number]) => v.accent === "British" && v.gender === "male" },
  ];
  const clone = clones.find((c) => c.id === voice || c.chatterboxId === voice);
  const chatterbox = clone?.chatterboxId === voice;
  const known = list.some((v) => v.id === voice) || !!clone;
  // A project can still name a cloned voice that was deleted since.
  const gone = !known && voice.startsWith("clone.");
  const listen = async () => {
    setLoading(true);
    setSample(undefined);
    try {
      const got = await api.previewVoice(snap.project.slug, { voice, pace, text: line.trim() || undefined });
      setSample(got.url);
    } catch (err) {
      toast(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };
  const forget = async () => {
    if (!clone || !(await confirm(`Delete the voice "${clone.name}" and its recording? Videos that use it will need another narrator.`))) return;
    void act(() => api.deleteVoice(clone.slug), "Voice deleted").then((ok) => ok && (setVoice(current.kokoroVoice === clone.id || current.kokoroVoice === clone.chatterboxId ? "af_heart" : current.kokoroVoice), setSample(undefined)));
  };
  return (
    <section className="card">
      <h3>Voice</h3>
      <div className="row wrap">
        <label>
          Narrator
          <select value={voice} disabled={busy} onChange={(e) => (setVoice(e.target.value), setSample(undefined))}>
            {!known && <option value={voice}>{gone ? "A deleted voice" : voice}</option>}
            {clones.length > 0 && (
              <optgroup label="Your voices">
                {clones.flatMap((c) => [
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>,
                  <option key={c.chatterboxId} value={c.chatterboxId}>
                    {c.name} (Chatterbox)
                  </option>,
                ])}
              </optgroup>
            )}
            {groups.map((g) => (
              <optgroup key={g.name} label={g.name}>
                {list.filter(g.match).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.id})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          Pace
          <select value={pace} disabled={busy} onChange={(e) => (setPace(e.target.value), setSample(undefined))}>
            {paces.map((p) => (
              <option key={p} value={p}>
                {p[0]!.toUpperCase() + p.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <button className="btn" disabled={loading || gone} onClick={listen}>
          {loading ? "Recording a sample…" : "Listen"}
        </button>
        <button className="btn btn-primary" disabled={busy || !changed || gone} onClick={() => act(() => api.setVoice(snap.project.slug, { voice, pace }), "Voice changed")}>
          Use this voice
        </button>
        {!cloning && (
          <button className="btn" disabled={busy} onClick={() => setCloning(true)}>
            Clone my voice
          </button>
        )}
      </div>
      <label className="test-line">
        <span>
          Test line <span className="muted small">· optional: a sentence of your own for Listen to speak</span>
        </span>
        <input type="text" value={line} maxLength={400} placeholder="This is how your video will sound. Each satellite carries a clock, and your phone listens for it." onChange={(e) => (setLine(e.target.value), setSample(undefined))} />
      </label>
      {sample && <audio src={sample} controls autoPlay style={{ width: "100%", marginTop: 10 }} />}
      {gone && <p className="warn small">This video was narrated by a cloned voice that has been deleted. Choose another narrator, or clone the voice again under the same name.</p>}
      {clone && (
        <div className="row wrap clone-row">
          <label>
            {clone.name} starts from
            <select value={clone.baseVoice} disabled={busy || chatterbox} onChange={(e) => (setSample(undefined), void act(() => api.setVoiceBase(clone.slug, e.target.value)))}>
              {!list.some((v) => v.id === clone.baseVoice) && <option value={clone.baseVoice}>{clone.baseVoice}</option>}
              {list.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.accent}, {v.gender})
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-quiet btn-danger" disabled={busy} onClick={forget}>
            Delete this voice
          </button>
          <span className="muted small">
            {chatterbox
              ? "Chatterbox speaks the line itself in your voice: closer to how you talk, but several times slower to record, and what happens on screen is timed a little less exactly."
              : `Made from a ${Math.round(clone.clipSec)} second recording. A built-in voice speaks and is then turned into yours. If it is not close enough, try another voice to start from, a cleaner recording, or ${clone.name} (Chatterbox).`}
          </span>
        </div>
      )}
      {clone && !silent && !chatterbox && !engines.kokoclone && <p className="warn small">Voice cloning is not installed yet. Run npm run setup:clone once (about 1 GB), then restart the studio.</p>}
      {clone && !silent && chatterbox && !engines.chatterbox && <p className="warn small">Chatterbox is not installed yet. Run npm run setup:chatterbox once (several GB), then restart the studio.</p>}
      {cloning && (
        <CloneVoice
          voices={snap.voices}
          onClose={() => setCloning(false)}
          onSaved={(id) => {
            setCloning(false);
            setVoice(id);
            setSample(undefined);
          }}
        />
      )}
      {silent && <p className="warn small">The stand-in voice is in use, so samples and narration are silent. Install the voice model (npm run setup:voice) to hear them.</p>}
      <p className="muted small">
        {recorded > 0 && changed
          ? `The narration of ${recorded} scene${recorded === 1 ? "" : "s"} is recorded again in the new voice the next time a preview or the final video is put together. Scenes keep their approval, and what happens on screen follows the new timing.`
          : "The first sample of a voice takes a few seconds while the voice model loads. Narration is recorded again only for a voice it has not been recorded in."}
      </p>
    </section>
  );
}

/** Whether the narration is also drawn in the picture, word by word. The subtitle file next to a video is written either way. */
function Subtitles({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const on = snap.project.settings.captions;
  return (
    <section className="card">
      <h3>Subtitles</h3>
      <label className="check">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => act(() => api.updateSettings(snap.project.slug, { captions: e.target.checked }), e.target.checked ? "Subtitles are on" : "Subtitles are off")} />
        <span>
          <strong>Draw subtitles in the video</strong>
          <span className="muted small"> · the words of the narration, with the one being spoken highlighted</span>
        </span>
      </label>
      <p className="muted small">
        Scenes are drawn again {on ? "with" : "without"} them the next time a preview or the final video is put together; no scene is built again. A subtitle file (.srt) is always written next to the video, and one export can be made with or
        without them on the Final video page.
      </p>
    </section>
  );
}

/** How loud the voice is, music under the narration, and the sound effects scenes ask for. Mixed when the video is put together, so nothing has to be rendered again. */
function Sound({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const { voice, music, sfx } = snap.project.settings;
  const files = snap.assets.filter((a) => a.kind === "audio_music" || a.kind === "audio_sfx");
  const set = (settings: { voice?: Record<string, unknown>; music?: Record<string, unknown>; sfx?: Record<string, unknown> }) => void act(() => api.updateSettings(snap.project.slug, settings));
  const percent = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <section className="card">
      <h3>Sound</h3>
      <div className="form">
        <label>
          <span>
            How loud the voice is <span className="muted small">· {percent(voice.volume)}{voice.volume === 1 ? ", the standard level" : ""}</span>
          </span>
          <input type="range" min={0.25} max={2} step={0.05} defaultValue={voice.volume} disabled={busy} onPointerUp={(e) => set({ voice: { volume: Number(e.currentTarget.value) } })} onKeyUp={(e) => set({ voice: { volume: Number(e.currentTarget.value) } })} />
          <span className="muted small">Every narration is evened out to one loudness, whichever voice speaks it, and at 100% the finished video is as loud as YouTube plays videos (-14 LUFS). Loud moments are turned down so nothing clips.</span>
        </label>
        <label>
          Music
          <select value={music.assetId ?? ""} disabled={busy} onChange={(e) => set({ music: { assetId: e.target.value || null } })}>
            <option value="">No music</option>
            {files.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
                {a.durationSec ? ` (${duration(a.durationSec)})` : ""}
              </option>
            ))}
          </select>
          {!files.length && <span className="muted small">Add a music file on the Files tab to choose it here. A file shorter than the video is repeated.</span>}
        </label>
        {music.assetId && (
          <>
            <label>
              <span>
                How loud under the voice <span className="muted small">· {percent(music.volume)}</span>
              </span>
              <input type="range" min={0} max={0.5} step={0.01} defaultValue={music.volume} disabled={busy} onPointerUp={(e) => set({ music: { volume: Number(e.currentTarget.value) } })} onKeyUp={(e) => set({ music: { volume: Number(e.currentTarget.value) } })} />
            </label>
            <label className="check">
              <input type="checkbox" checked={music.duck} disabled={busy} onChange={(e) => set({ music: { duck: e.target.checked } })} />
              <span>Bring the music up in the pauses, and back down before the next words</span>
            </label>
            {music.duck && (
              <label>
                <span>
                  How loud in the pauses <span className="muted small">· {percent(music.gapVolume)}</span>
                </span>
                <input type="range" min={0} max={1} step={0.01} defaultValue={music.gapVolume} disabled={busy} onPointerUp={(e) => set({ music: { gapVolume: Number(e.currentTarget.value) } })} onKeyUp={(e) => set({ music: { gapVolume: Number(e.currentTarget.value) } })} />
              </label>
            )}
          </>
        )}
        <label className="check">
          <input type="checkbox" checked={sfx.enabled} disabled={busy} onChange={(e) => set({ sfx: { enabled: e.target.checked } })} />
          <span>
            Sound effects <span className="muted small">· the pops, clicks and whooshes scenes put on their cues</span>
          </span>
        </label>
        {sfx.enabled && (
          <label>
            <span>
              How loud the effects are <span className="muted small">· {percent(sfx.volume)}</span>
            </span>
            <input type="range" min={0} max={2} step={0.05} defaultValue={sfx.volume} disabled={busy} onPointerUp={(e) => set({ sfx: { volume: Number(e.currentTarget.value) } })} onKeyUp={(e) => set({ sfx: { volume: Number(e.currentTarget.value) } })} />
          </label>
        )}
        {sfx.enabled && (
          <label className="check">
            <input type="checkbox" checked={sfx.duck} disabled={busy} onChange={(e) => set({ sfx: { duck: e.target.checked } })} />
            <span>
              Turn longer effects down while the narrator speaks <span className="muted small">· an engine or rain under the words. Pops and clicks are left as they are</span>
            </span>
          </label>
        )}
        {sfx.enabled && sfx.duck && (
          <label>
            <span>
              How much of them is left under the voice <span className="muted small">· {percent(sfx.underVoice)}</span>
            </span>
            <input type="range" min={0} max={1} step={0.05} defaultValue={sfx.underVoice} disabled={busy} onPointerUp={(e) => set({ sfx: { underVoice: Number(e.currentTarget.value) } })} onKeyUp={(e) => set({ sfx: { underVoice: Number(e.currentTarget.value) } })} />
          </label>
        )}
      </div>
      {sfx.enabled && <DescribedSounds snap={snap} />}
      <p className="muted small">The voice's level and the music are set when a preview or the final video is put together. Effects are also in each scene's own clip the next time it is rendered. No scene has to be built again.</p>
    </section>
  );
}

/** Where sounds a scene describes in words come from on this machine: a model, Freesound, or nowhere yet. */
function DescribedSounds({ snap }: { snap: Snapshot }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const [key, setKey] = useState("");
  const [editKey, setEditKey] = useState(false);
  const s = snap.sounds;
  if (s.engine === "mock") return <p className="notice small">The stand-in sound engine is in use: a sound a scene describes in words is a plain tone.</p>;
  return (
    <details className="small" open={!s.ready}>
      <summary>Sounds from a description, such as “jet airliner passing overhead”</summary>
      <p>
        A scene, or a <code>[Sound: …]</code> line in your own script, can ask for a sound in words. It is made or found once and kept for every video and Short.{" "}
        {s.modelReady ? (
          <>
            <strong>{s.engineName}</strong> makes them on this computer's graphics card. {s.licence}
          </>
        ) : s.engine === "off" ? (
          <>No sound model is chosen in <code>pipeline.config.json</code>.</>
        ) : (
          <>
            <strong>{s.engineName} is not installed</strong>, so nothing is made on this computer yet. To install it, stop the studio and run <code>{s.setup}</code>. {s.licence}
          </>
        )}{" "}
        {s.freesoundReady
          ? `Freesound's public-domain library is searched ${s.modelReady ? "when the model fails" : "for them"}.`
          : s.modelReady
            ? ""
            : "With a free Freesound key, such sounds are taken from its public-domain library instead. Without either, they are left out and everything else works."}
      </p>
      {(!s.freesoundKeyFrom || editKey) && (
        <>
          <div className="row wrap">
            <label className="grow">
              Freesound API key
              <input type="password" value={key} placeholder="Paste the Client secret/Api key of your Freesound credentials" autoComplete="off" onChange={(e) => setKey(e.target.value)} />
            </label>
            <button className="btn" disabled={busy || !key.trim()} onClick={() => act(async () => (await api.saveSoundKey(key), setKey(""), setEditKey(false)), "Key saved")}>
              Save key
            </button>
          </div>
          <p className="muted">
            The key is free: sign in at{" "}
            <a href="https://freesound.org/apiv2/apply" target="_blank" rel="noreferrer">
              freesound.org/apiv2/apply
            </a>
            , fill in the short form, and copy the <strong>Client secret/Api key</strong>. It is kept in your projects folder on this computer and is sent only to Freesound. Only sounds marked Creative Commons 0 are taken.
          </p>
        </>
      )}
      {s.freesoundKeyFrom && !editKey && (
        <p className="muted">
          A Freesound key is set{s.freesoundKeyFrom === "environment" ? " (FREESOUND_API_KEY)" : s.freesoundKeyFrom === "config" ? " (pipeline.config.json)" : ""}.{" "}
          {s.freesoundKeyFrom === "studio" && (
            <>
              <button className="link" onClick={() => setEditKey(true)}>
                Change it
              </button>{" "}
              ·{" "}
              <button className="link danger" disabled={busy} onClick={async () => (await confirm("Forget the key?")) && act(() => api.saveSoundKey(""), "Key removed")}>
                Forget it
              </button>
            </>
          )}
        </p>
      )}
    </details>
  );
}

/**
 * The video's six colours and its font. Claude picks them when it writes the style guide; here the
 * person can pick a ready-made scheme or any colour of their own, at any stage. Their choice
 * is kept by Claude from then on. Built scenes go out of date and one action renders them again.
 */
function Colours({ snap }: { snap: Snapshot }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const theme = snap.project.settings.theme;
  const { schemes, fonts, use } = snap.colours;
  const [editing, setEditing] = useState(false);
  const [palette, setPalette] = useState<Record<string, string>>(theme.palette);
  const [font, setFont] = useState(theme.fontFamily);
  // What is saved changed under the editor (Claude set the theme, or another window did): show that.
  const saved = JSON.stringify([theme.palette, theme.fontFamily]);
  useEffect(() => {
    setPalette(theme.palette);
    setFont(theme.fontFamily);
  }, [saved]);
  const drawn = snap.scenes.filter((s) => ["rendered", "needs_review", "approved"].includes(s.status)).length;
  const changed = JSON.stringify([palette, font.trim() || theme.fontFamily]) !== saved;
  const scheme = schemes.find((s) => JSON.stringify(s.palette).toLowerCase() === JSON.stringify(palette).toLowerCase());
  const valid = Object.values(palette).every((c) => /^#[0-9a-fA-F]{6}$/.test(c));

  const save = async () => {
    if (drawn && !(await confirm(`${drawn} scene${drawn === 1 ? " is" : "s are"} already drawn in the current colours. They will be marked out of date; “Render all again” on the Scenes tab redraws them without a Claude run. Change the colours?`))) return;
    void act(async () => {
      await api.chooseColours(snap.project.slug, { palette, fontFamily: font.trim() || undefined });
      setEditing(false);
    }, "Colours changed");
  };

  if (!editing) {
    return (
      <>
        <div className="swatches">
          {Object.entries(theme.palette).map(([name, colour]) => (
            <div key={name} className="swatch" title={`${use[name as keyof typeof use]}: ${colour}`}>
              <span style={{ background: colour }} />
              {name}
            </div>
          ))}
        </div>
        {snap.colours.warnings.map((w) => (
          <p key={w} className="warn small">
            {w}
          </p>
        ))}
        <p className="muted small">
          Font: {theme.fontFamily}. {theme.locked ? "You chose these colours and this font, so Claude keeps them." : "Claude chooses these when it writes the style guide. Change them and it keeps yours."}
        </p>
        <div className="row">
          <button className="btn" onClick={() => setEditing(true)}>
            Change colours and font
          </button>
          {theme.locked && (
            <button className="link" disabled={busy} onClick={() => act(() => api.chooseColours(snap.project.slug, { locked: false }), "Claude will choose the colours the next time it writes the style guide")}>
              Let Claude choose again
            </button>
          )}
        </div>
      </>
    );
  }
  return (
    <div className="colours">
      <label className="small">
        Scheme
        <select value={scheme?.id ?? ""} onChange={(e) => setPalette(schemes.find((s) => s.id === e.target.value)?.palette ?? palette)}>
          {!scheme && <option value="">Your own colours</option>}
          {schemes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="colour-grid">
        {Object.entries(palette).map(([name, colour]) => (
          <label key={name} className="small colour">
            <span>
              {name} <span className="muted">· {use[name as keyof typeof use]}</span>
            </span>
            <span className="row">
              <input type="color" aria-label={`${name} colour`} value={/^#[0-9a-fA-F]{6}$/.test(colour) ? colour : "#000000"} onChange={(e) => setPalette({ ...palette, [name]: e.target.value.toUpperCase() })} />
              <input type="text" aria-label={`${name} hex code`} value={colour} maxLength={7} spellCheck={false} onChange={(e) => setPalette({ ...palette, [name]: e.target.value.trim() })} />
            </span>
          </label>
        ))}
      </div>
      <div className="colour-sample" style={{ background: palette.background, color: palette.text, fontFamily: `${JSON.stringify(font)}, Inter, sans-serif` }}>
        <strong>How a title looks</strong>
        <span className="colour-card" style={{ background: palette.surface }}>
          A label on a card, with <span style={{ color: palette.primary }}>primary</span>, <span style={{ color: palette.secondary }}>secondary</span> and <span style={{ color: palette.accent }}>accent</span>
        </span>
      </div>
      <label className="small">
        Font
        <input type="text" list="studio-fonts" value={font} onChange={(e) => setFont(e.target.value)} />
        <datalist id="studio-fonts">
          {fonts.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
        <span className="muted" style={{ fontWeight: 400 }}>
          Any font installed on this computer works. Type its name as it appears in your font list.
        </span>
      </label>
      {!valid && <p className="warn small">Each colour is a hex code such as #1A2B3C.</p>}
      <div className="row">
        <button className="btn btn-primary" disabled={busy || !changed || !valid} onClick={save}>
          Save colours and font
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            setPalette(theme.palette);
            setFont(theme.fontFamily);
            setEditing(false);
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/** Clean lines, or the slight wobble of something drawn by hand. Changing it puts built scenes out of date, and one action renders them again. */
function LookSwitch({ snap }: { snap: Snapshot }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const look = snap.project.settings.theme.look;
  const drawn = snap.scenes.filter((s) => ["rendered", "needs_review", "approved"].includes(s.status)).length;
  const change = async (next: string) => {
    if (next === look) return;
    if (drawn && !(await confirm(`${drawn} scene${drawn === 1 ? " is" : "s are"} already drawn in the ${look === "hand-drawn" ? "hand-drawn" : "clean"} look. They will be marked out of date; “Render all again” on the Scenes tab redraws them without a Claude run. Change the look?`))) return;
    void act(() => api.updateSettings(snap.project.slug, { theme: { look: next } }), "Look changed");
  };
  return (
    <label className="small">
      Lines
      <select value={look} disabled={busy} onChange={(e) => change(e.target.value)}>
        <option value="clean">Clean</option>
        <option value="hand-drawn">Hand-drawn: everything wobbles slightly, like a sketch</option>
      </select>
    </label>
  );
}

/** Which kinds of scene Claude may choose when it plans a chapter. A scene's own kind can always be changed by hand. */
function SceneTypes({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const allowed = snap.project.settings.sceneTypes;
  const toggle = (type: string) => {
    const next = allowed.includes(type) ? allowed.filter((t) => t !== type) : [...allowed, type];
    if (!next.some((t) => snap.sceneTypes.some((s) => s.type === t))) return;
    void act(() => api.updateSettings(snap.project.slug, { sceneTypes: next }));
  };
  const allBlender = snap.project.settings.blenderOnly;
  const confirm = useConfirm();
  const built = snap.scenes.some((sc) => sc.type !== "blender" && sc.type !== "cartoon" && sc.version !== null);
  const switchBlender = async (on: boolean) => {
    if (on && built && !(await confirm("Make every scene in Blender?\n\nScenes already built another way are marked to be built again in Blender, with their narration and what the viewer sees kept. Each one is a Claude run and a Blender render."))) return;
    void act(() => settingsApi.change("video", snap.project.id, { set: { blenderOnly: on } }), on ? "Every scene of this video is now made in Blender." : "Scenes are made the usual way again.");
  };
  return (
    <section className="card">
      <h3>Kinds of scene</h3>
      <label className="check blender-only">
        <input type="checkbox" checked={allBlender} disabled={busy} onChange={(e) => void switchBlender(e.target.checked)} />
        <span>
          <strong>Make every scene in Blender</strong>
          <span className="muted small"> · Titles, words, diagrams, charts, graphs and equations are drawn and rendered in Blender too, with one light, camera and look throughout. Slower to render than 2D. Manim and the 2D engine are not used.</span>
        </span>
      </label>
      {snap.blenderOnly?.why && <p className="notice small">{snap.blenderOnly.why}</p>}
      <p className="muted small">{allBlender && snap.blenderOnly?.on ? "Every scene is one of these:" : "Claude picks one of these for each scene when it plans a chapter. You can change a scene's kind before it is built."}</p>
      <ul className="types">
        {snap.sceneTypes.map((t) => (
          <li key={t.type}>
            <label className="check">
              <input type="checkbox" checked={allBlender && snap.blenderOnly?.on ? true : allowed.includes(t.type)} disabled={busy || Boolean(allBlender && snap.blenderOnly?.on)} onChange={() => toggle(t.type)} />
              <span>
                <strong>{TYPE_NAME[t.type] ?? t.type}</strong>
                <span className="muted small"> · {t.about}</span>
              </span>
            </label>
          </li>
        ))}
        {!(allBlender && snap.blenderOnly?.on) && snap.missingSceneTypes.map((t) => (
          <li key={t.type}>
            <label className="check">
              <input type="checkbox" checked={false} disabled readOnly />
              <span>
                <strong>{TYPE_NAME[t.type] ?? t.type}</strong>
                <span className="muted small"> · Not set up on this computer. {t.why}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- Shared parts ----------

/**
 * The build list, in two pages: the shared parts drawn before the script (characters, diagrams,
 * anything that recurs), and the 3D models, which are built after it because the script decides
 * which ones the video needs.
 */
function SharedTab({ snap, models = false }: { snap: Snapshot; models?: boolean }) {
  const [busy, act] = useAction();
  const w = wordsOf(snap.project.mode);
  const base = `/p/${encodeURIComponent(snap.project.slug)}`;
  const shown = snap.shared.filter((s) => (s.kind === "model") === models);
  const requests = snap.sharedRequests.filter((r) => (r.kind === "model") === models);
  const modelCount = snap.shared.filter((s) => s.kind === "model").length;
  const early = ["outline", "bible"].includes(snap.project.stage);
  return (
    <>
      {models ? (
        <ModelsIntro snap={snap} />
      ) : (
        <>
          <p className="muted lead">
            Things that appear in more than one scene are built once, here, before any scene: those made as 2D parts on the <Link to={`${base}/characters`}>Characters</Link> list, and the components the style guide plans. Every scene then draws them the same way. A character is built with fixed proportions and colours and a set of poses and expressions; scenes can only
            place and pose it.
          </p>
          {!w.story && (
            <p className="muted small">
              3D models are not built here. They are settled first, on the <Link to={`${base}/models`}>3D models</Link> page, so nothing named there is drawn again here
              {modelCount ? ` (${modelCount === 1 ? "1 is" : `${modelCount} are`} on that list now)` : snap.modelPlan.models.length ? ` (the script names ${snap.modelPlan.models.length})` : ""}.
            </p>
          )}
        </>
      )}
      {!models && !shown.length && <p className="muted">Nothing shared is planned{early ? " yet. The style guide decides what recurs." : "."}</p>}
      <div className="grid">
        {shown.map((s) => {
          const preview = s.versions.at(-1)?.previewUrl;
          return (
            <section key={s.id} className="card shared-card">
              {preview ? (
                <a href={preview} target="_blank" rel="noreferrer">
                  <img className="thumb" src={preview} alt={s.kind === "character" ? `${s.name}: every pose and expression` : `${s.name} demo`} />
                </a>
              ) : <div className="thumb thumb-empty">{s.currentVersion ? "No picture" : "Not built yet"}</div>}
              <div className="row wrap centred">
                <h3>{s.name}</h3>
                {s.kind === "character" && <Chip>Character</Chip>}
                {s.kind === "model" && <Chip>3D model</Chip>}
                {s.fromLongVideo && <Chip tone="busy">From the long video</Chip>}
                <Chip tone={s.status === "approved" ? "good" : s.status === "needs_review" ? "warn" : "quiet"}>
                  {s.status === "approved" ? "Approved" : s.status === "needs_review" ? "Needs your review" : "Planned"}
                </Chip>
                {s.currentVersion > 0 && <span className="muted small nowrap">version {s.currentVersion}</span>}
              </div>
              <p>{s.brief}</p>
              {s.character && (
                <p className="small">
                  <span className="muted">Poses:</span> {s.character.poses.join(", ") || "none"} <span className="muted">· Expressions:</span> {s.character.expressions.join(", ") || "none"}
                </p>
              )}
              {s.model && s.currentVersion > 0 && <BuiltModel snap={snap} part={s} />}
              {s.code && (
                <details>
                  <summary>{s.kind === "model" ? "Blender code" : "Code"}</summary>
                  <pre className="code">{s.code}</pre>
                </details>
              )}
              {s.currentVersion > 0 && <SharedChange snap={snap} part={s} />}
            </section>
          );
        })}
      </div>
      {requests.length > 0 && (
        <section className="card">
          <h3>Asked for by scenes</h3>
          <ul className="history">
            {requests.map((r) => (
              <li key={r.id}>
                <strong>{r.name}</strong> <span className="muted small">from scene {snap.scenes.find((s) => s.id === r.sceneId)?.label}</span>
                {r.kind === "model" && <Chip>3D model</Chip>}
                <div>{r.why}</div>
                {r.kind === "model" && snap.modelBuilding.ready && (
                  <button className="link" disabled={busy} onClick={() => act(() => api.buildRequestedModel(r.id), "Claude is building it in Blender. It comes back here for your review.")}>
                    Build it
                  </button>
                )}{" "}
                <button className="link" disabled={busy} onClick={() => act(() => api.closeSharedRequest(r.id, "declined"))}>
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {models && <NewModel snap={snap} />}
    </>
  );
}

/** The 3D models page: the models a video needs, the ones the script names, and when they are built. */
function ModelsTab({ snap }: { snap: Snapshot }) {
  return <SharedTab snap={snap} models />;
}

function ModelsIntro({ snap }: { snap: Snapshot }) {
  const { models } = snap.modelPlan;
  const written = Boolean(snap.documents.script) || ["chapters", "scenes", "assembly", "done", "models"].includes(snap.project.stage);
  return (
    <>
      <p className="muted lead">
        The script suggests which recurring characters and objects deserve a 3D model, and you can leave any out while you approve it. The list comes before the shared parts, so each one is built once, in Blender, and the shared parts reuse
        it instead of drawing it again in 2D. 3D scenes then load it and move its named parts. A video whose script names no models skips this step.
      </p>
      {!snap.modelBuilding.ready && models.length > 0 && (
        <section className="notice notice-warn usage">
          <div>
            <strong>The script names {models.length === 1 ? "a 3D model" : `${models.length} 3D models`}, but Blender is not set up.</strong> {snap.modelBuilding.why} Until it is, those scenes are drawn in 2D instead. See{" "}
            <Link to="/setup">Set-up check</Link>.
          </div>
        </section>
      )}
      {models.length > 0 || snap.modelPlan.leftOut.length > 0 ? (
        <section className="card">
          <h3>Suggested by the script</h3>
          <ScriptModels snap={snap} building={!["outline", "script", "bible"].includes(snap.project.stage)} />
        </section>
      ) : (
        <p className="muted">{written ? "The script names no 3D models, so none are needed." : "None are planned yet. Once the script is written, the models it names are listed here before anything is built."}</p>
      )}
    </>
  );
}

/** What a built 3D model has, and where an approved one can be shared. */
function BuiltModel({ snap, part }: { snap: Snapshot; part: Snapshot["shared"][number] }) {
  const [busy, act] = useAction();
  const m = part.model!;
  return (
    <>
      <p className="small">
        <span className="muted">Parts scenes can move:</span> {m.parts.join(", ") || "none with a name"}
        <br />
        <span className="muted">Animations:</span> {m.animations.map((a) => `${a.name} (${a.durationSec} s)`).join(", ") || "none"}
        {m.size && (
          <>
            <br />
            <span className="muted">Size:</span> {m.size.map((v) => `${Math.round(v * 100) / 100} m`).join(" × ")} · {m.triangles?.toLocaleString()} triangles
          </>
        )}
        {m.usedBy > 0 && (
          <>
            <br />
            <span className="muted">Used by {m.usedBy === 1 ? "1 scene" : `${m.usedBy} scenes`}.</span>
          </>
        )}
      </p>
      {m.warnings.map((w) => (
        <p key={w} className="small warn">
          {w}
        </p>
      ))}
      {part.status === "approved" && (m.shareTo.project || m.shareTo.channel) && (
        <div className="row wrap">
          {m.shareTo.project && (
            <button className="btn small" disabled={busy} onClick={() => act(async () => api.shareModel(snap.project.slug, part.name, "project"), "Shared with every video of the project.")}>
              Share with project
            </button>
          )}
          {m.shareTo.channel && (
            <button className="btn small" disabled={busy} onClick={() => act(async () => api.shareModel(snap.project.slug, part.name, "channel"), "Added to the channel's assets.")}>
              Add to channel
            </button>
          )}
        </div>
      )}
      {part.status !== "approved" && <p className="muted small">Scenes can use it once you approve it.</p>}
    </>
  );
}

/** Have Claude build a 3D model in Blender, outside the shared-parts stage. */
function NewModel({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  const tidy = (text: string) => text.replace(/[^A-Za-z0-9 ]/g, "").replace(/(^|\s+)([a-z])/g, (_, __, c: string) => c.toUpperCase()).replace(/\s+/g, "");
  return (
    <section className="card">
      <h3>Build a 3D model</h3>
      {!snap.modelBuilding.ready ? (
        <p className="muted small">{snap.modelBuilding.why}</p>
      ) : (
        <>
          <p className="muted small">
            Claude builds it in Blender from your description and shows it to you from four sides. Once you approve it, 3D scenes can use it, and you can share it with the project or the channel. Simple objects come out best: machines, devices,
            vehicles, buildings. Realistic people and animals do not.
          </p>
          <input value={name} placeholder="Name, such as Tool Box" onChange={(e) => setName(e.target.value)} />
          <textarea rows={3} value={brief} placeholder="What it is and looks like, how big it is, the parts that move and what they do. For example: a red toolbox 50 cm wide whose lid swings open." onChange={(e) => setBrief(e.target.value)} />
          <button
            className="btn"
            disabled={busy || tidy(name).length < 2 || brief.trim().length < 10}
            onClick={() => act(async () => (await api.buildModel(snap.project.slug, tidy(name), brief), setName(""), setBrief("")), "Claude is building it in Blender. It comes back here for your review.")}
          >
            Build it
          </button>
        </>
      )}
    </section>
  );
}

/** Ask for a change to a shared part that is already built, and approve the new version. Scenes that draw it are rendered again by themselves. */
function SharedChange({ snap, part }: { snap: Snapshot; part: Snapshot["shared"][number] }) {
  const [busy, act] = useAction();
  const [notes, setNotes] = useState("");
  const users = snap.scenes.filter((s) => s.uses.includes(part.name)).length;
  if (part.changing) return <p className="muted small">Claude is working on it now. The scenes that draw it are rendered again when it is done.</p>;
  // While the shared parts are the stage, changes are asked for and approved with the stage.
  if (snap.project.stage === "foundation" || snap.reopen.reopened) return null;
  return (
    <details>
      <summary>Ask for a change</summary>
      <p className="muted small">
        Claude saves a new version. {users ? `The ${users === 1 ? "scene that draws" : `${users} scenes that draw`} it ${users === 1 ? "is" : "are"}` : "Every scene that draws it is"} rendered again with it and shown under “Needs your review”, approved ones
        included{snap.shorts.length ? ", and Shorts that use this video's look get it too" : ""}.{part.fromLongVideo ? " Changed here, it becomes this Short's own and no longer follows the long video." : ""}
      </p>
      <textarea rows={2} value={notes} placeholder="What should change?" onChange={(e) => setNotes(e.target.value)} />
      <div className="row wrap">
        <button className="btn" disabled={busy || !notes.trim()} onClick={() => act(async () => (await api.reviseShared(snap.project.slug, part.name, notes), setNotes("")), "Claude is changing it.")}>
          Change it
        </button>
        {part.status === "needs_review" && (
          <button className="btn" disabled={busy} onClick={() => act(() => api.approveShared(snap.project.slug, part.name), "Approved.")}>
            Approve version {part.currentVersion}
          </button>
        )}
      </div>
    </details>
  );
}

// ---------- Scenes ----------

const SCENE_FILTERS: { id: string; name: string; statuses?: string[] }[] = [
  { id: "all", name: "Every scene" },
  { id: "review", name: "Needs your review", statuses: ["needs_review", "rendered"] },
  { id: "working", name: "Being built", statuses: ["in_production", "spec_ready"] },
  { id: "attention", name: "Failed or out of date", statuses: ["failed", "stale"] },
  { id: "approved", name: "Approved", statuses: ["approved"] },
];

/**
 * The chapters and their scenes, in one of two layouts. "list" is the Scene list page: what each
 * scene says, a row each, where a chapter's list is read, changed and approved. "board" is the
 * Scenes page: the built scenes as pictures, where they are reviewed and approved.
 */
function ScenesTab({ snap, layout, checksUrl, open, onOpen }: { snap: Snapshot; layout: "list" | "board"; checksUrl: string; open?: string; onOpen: (id: string) => void }) {
  const confirm = useConfirm();
  const list = layout === "list";
  const base = `/p/${encodeURIComponent(snap.project.slug)}`;
  const [busy, act] = useAction();
  const [revising, setRevising] = useState<string>();
  const [watching, setWatching] = useState<string>();
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState("all");
  const w = wordsOf(snap.project.mode);
  if (!snap.chapters.length) return <p className="muted">{w.Scenes} come after the outline: each {w.chapter} gets its {w.sceneList}, and you approve the list before anything is built.</p>;
  const planning = snap.project.stage === "chapters";
  const statuses = SCENE_FILTERS.find((f) => f.id === filter)?.statuses;
  const jobs = snap.jobs as { id: string; kind: string; targetId: string | null; status: string; progress: number }[];
  const many = snap.chapters.length > 2;
  // With more than one chapter, one button approves everything and each chapter has a quieter one of its own.
  const several = snap.chapters.length > 1;
  const stale = snap.scenes.filter((s) => s.status === "stale");
  const waiting = snap.scenes.filter((s) => s.status === "needs_review" || s.status === "rendered").length;
  return (
    <>
      {planning && (
        <p className="muted lead">
          {w.story
            ? "Shot lists are written one sequence after another. Open a shot to read its lines, or ask Claude to rewrite a sequence. Approve a sequence's list and its shots are built straight away, while later sequences are still being written."
            : "Scene lists are written one chapter after another. Open a scene to edit its narration or type by hand, or ask Claude to rewrite a chapter. Approve a chapter's list and its scenes are built straight away, while later chapters are still being written."}
        </p>
      )}
      {snap.answer.needsConfirm && (
        <section className="notice notice-bad usage">
          <div>
            <strong>The answer check found something to look at before scenes are built.</strong> Scene lists cannot be approved until you change the script or choose to build anyway.
          </div>
          <Link to={checksUrl} className="btn">
            Open the script checks
          </Link>
        </section>
      )}
      {seams(snap) && (
        <section className="notice notice-warn usage">
          <div>
            <strong>The chapters do not read as one video yet.</strong> {snap.coherence.check!.summary}
          </div>
          <Link to={checksUrl} className="btn">
            Open the script checks
          </Link>
        </section>
      )}
      {planning && !w.story && snap.scenes.length > 0 && !snap.answer.needsConfirm && (
        <p className="muted small lead">
          Before you approve the scene lists, you can have the script read under <Link to={checksUrl}>Script checks</Link>: is the answer good, and will people keep watching. They run only when you ask.
        </p>
      )}
      {stale.length > 0 && (
        <section className="notice notice-warn usage">
          <div>
            <strong>{stale.length === 1 ? "1 scene is out of date." : `${stale.length} scenes are out of date.`}</strong> {[...new Set(stale.map((s) => s.reason?.replace(/\.\s*$/, "")).filter(Boolean))].join(". ")}
            {". "}Rendering them again draws them with the shared parts as they are now, and puts them back up for your review.
          </div>
          <button className="btn" disabled={busy} onClick={() => act(() => api.rebuildStale(snap.project.slug))}>
            {stale.length === 1 ? "Render it again" : `Render all ${stale.length} again`}
          </button>
        </section>
      )}
      <div className="row wrap centred board-tools">
        {!list && waiting > 0 && several && (
          <button
            className="btn btn-primary"
            disabled={busy}
            title="Approve every rendered scene in every chapter. Look through them first: an approved scene is locked, though you can still ask for changes to it."
            onClick={async () =>
              (await confirm(`Approve ${waiting === 1 ? "the 1 scene" : `all ${waiting} scenes`} waiting for your review, across the whole video? An approved scene is locked; you can still ask for changes to it afterwards.`)) &&
              act(() => api.approveWaitingScenes(snap.project.slug), waiting === 1 ? "Scene approved" : `${waiting} scenes approved`)
            }
          >
            {waiting === 1 ? `Approve the 1 ${w.scene} waiting for review` : `Approve all ${waiting} ${w.scenes} waiting for review`}
          </button>
        )}
        {many && (
          <nav className="chapter-strip">
            {snap.chapters.map((c) => {
              const scenes = snap.scenes.filter((s) => s.chapterId === c.id);
              const approved = scenes.filter((s) => s.status === "approved").length;
              const tone = (CHAPTER_STATUS[c.status] ?? { tone: "quiet" }).tone;
              return (
                <a key={c.id} href={`#chapter-${c.position}`} className={`chip chip-${tone}`} title={`${c.title}: ${(CHAPTER_STATUS[c.status] ?? { label: c.status }).label}`}>
                  {c.position}
                  {scenes.length > 0 && c.status !== "planned" && c.status !== "scripting" ? ` · ${approved}/${scenes.length}` : ""}
                </a>
              );
            })}
          </nav>
        )}
        <span className="grow" />
        {!list && snap.scenes.length > 0 && (
          <label className="check small">
            Show
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              {SCENE_FILTERS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id === "all" ? `Every ${w.scene}` : f.name}
                  {f.statuses ? ` (${snap.scenes.filter((s) => f.statuses!.includes(s.status)).length})` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {snap.chapters.map((chapter) => {
        const all = snap.scenes.filter((s) => s.chapterId === chapter.id);
        const scenes = statuses && !list ? all.filter((s) => statuses.includes(s.status)) : all;
        if (statuses && !list && !scenes.length) return null;
        const words = all.reduce((n, s) => n + s.narration.split(/\s+/).filter(Boolean).length, 0);
        const run = snap.runs.find((r) => r.targetKind === "chapter" && r.targetId === chapter.id && (r.status === "running" || r.status === "queued"));
        const known = CHAPTER_STATUS[chapter.status] ?? { label: chapter.status, tone: "quiet" };
        const status = w.story ? { ...known, label: known.label.replace("Scene list", "Shot list") } : known;
        const approvedList = chapter.status === "in_production" || chapter.status === "done";
        const approved = all.filter((s) => s.status === "approved").length;
        const building = all.some((s) => s.status === "in_production");
        const unbuilt = all.filter((s) => ["planned", "spec_ready", "failed"].includes(s.status)).length;
        const built = all.filter((s) => s.current?.hasClip).length;
        const toApprove = all.filter((s) => s.status === "needs_review" || s.status === "rendered").length;
        const joining = jobs.find((j) => j.kind === "assemble" && j.targetId === chapter.id && (j.status === "running" || j.status === "queued"));
        const isFolded = folded[chapter.id] ?? false;
        return (
          <section key={chapter.id} className="chapter" id={`chapter-${chapter.position}`}>
            <div className="row centred">
              <button className="fold" aria-expanded={!isFolded} title={isFolded ? "Show this chapter's scenes" : "Hide this chapter's scenes"} onClick={() => setFolded((f) => ({ ...f, [chapter.id]: !isFolded }))}>
                {isFolded ? "▸" : "▾"}
              </button>
              <h3>
                {chapter.position}. {chapter.title}
              </h3>
              {(planning || approvedList || chapter.status === "scripting" || chapter.status === "script_review") && <Chip tone={status.tone}>{approvedList && all.length ? `${status.label} · ${approved} of ${all.length} approved` : status.label}</Chip>}
              {all.length > 0 && (
                <span className="muted small">
                  {all.length} {w.scenes} · about {duration((words / (w.story ? 110 : 150)) * 60)} of {duration(chapter.targetDurationSec)}
                </span>
              )}
              {run && (
                <span className="busy-line">
                  <span className="spinner" /> being written
                </span>
              )}
            </div>
            {snap.filmStyles.mixable && <ChapterStyle snap={snap} chapter={chapter} />}
            <div className="row wrap centred chapter-actions">
              {list && chapter.status === "script_review" && !run && (
                <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.approveChapter(chapter.id))}>
                  Approve this {w.sceneList} and build it
                </button>
              )}
              {!list && chapter.status === "script_review" && !run && (
                <Link to={`${base}/chapters#chapter-${chapter.position}`} className="btn">
                  Read and approve this {w.sceneList}
                </Link>
              )}
              {list && approvedList && all.length > 0 && (
                <Link to={`${base}/scenes#chapter-${chapter.position}`} className="link">
                  See its {w.scenes}
                </Link>
              )}
              {!list && toApprove > 0 && (
                <button
                  className={`btn ${several ? "" : "btn-primary"}`}
                  disabled={busy}
                  title="Approves the scenes of this chapter that are rendered and waiting for your review. Scenes still being built, failed or out of date are left alone."
                  onClick={async () =>
                    (await confirm(`Approve ${toApprove === 1 ? "the scene" : `all ${toApprove} scenes`} of chapter ${chapter.position} waiting for your review? An approved scene is locked; you can still ask for changes to it afterwards.`)) &&
                    act(() => api.approveChapterScenes(chapter.id), toApprove === 1 ? "Scene approved" : `${toApprove} scenes approved`)
                  }
                >
                  {several ? (toApprove === 1 ? `Approve this ${w.chapter}'s waiting ${w.scene}` : `Approve this ${w.chapter}'s ${toApprove} waiting ${w.scenes}`) : toApprove === 1 ? `Approve the ${w.scene} waiting for review` : `Approve all ${toApprove} ${w.scenes} waiting for review`}
                </button>
              )}
              {!list && approvedList && unbuilt > 0 && !building && (
                <button className="btn" disabled={busy} onClick={() => act(() => api.buildChapter(chapter.id))}>
                  Build the remaining {unbuilt === 1 ? "scene" : `${unbuilt} scenes`}
                </button>
              )}
              {!list && approvedList && built > 0 && !joining && (
                <button className="btn" disabled={busy} onClick={() => act(() => api.previewChapter(chapter.id))}>
                  {chapter.preview ? "Make a new chapter preview" : "Preview this chapter"}
                </button>
              )}
              {joining && (
                <span className="busy-line">
                  <span className="spinner" /> joining the chapter preview
                </span>
              )}
              {chapter.preview?.url && (
                <button className="link" onClick={() => setWatching(watching === chapter.id ? undefined : chapter.id)}>
                  {watching === chapter.id ? "Hide the preview" : `Watch the preview (${duration(chapter.preview.durationSec)}${chapter.preview.current ? "" : ", scenes changed since"})`}
                </button>
              )}
              {list && !run && all.length > 0 && !building && revising !== chapter.id && (
                <button className="link" onClick={() => setRevising(chapter.id)}>
                  Ask for changes to this {w.sceneList}
                </button>
              )}
            </div>
            {watching === chapter.id && chapter.preview?.url && <video className="player" src={chapter.preview.url} controls />}
            {revising === chapter.id && (
              <NotesBox
                label="Send to Claude"
                placeholder="What should change in this chapter's scenes?"
                busy={busy}
                onCancel={() => setRevising(undefined)}
                onSend={async (notes) => {
                  if (await act(() => api.reviseChapter(chapter.id, notes))) setRevising(undefined);
                }}
              />
            )}
            {!isFolded && list && (
              <ol className="scene-rows">
                {scenes.map((scene) => (
                  <li key={scene.id}>
                    <button className={`scene-row ${open === scene.id ? "scene-open" : ""}`} onClick={() => onOpen(scene.id)}>
                      <span className="label">{scene.label}</span>
                      <span className="grow">
                        <strong>{scene.title}</strong> <span className="muted small">· {TYPE_NAME[scene.type] ?? scene.type}</span>
                        <span className="muted scene-row-words">{scene.lines.length ? scene.lines.map((l) => `${l.speaker}: ${l.text}`).join(" · ") : scene.narration}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {!isFolded && !list && (
              <div className="grid scenes">
                {scenes.map((scene) => {
                  const sceneStatus = SCENE_STATUS[scene.status] ?? { label: scene.status, tone: "quiet" };
                  const still = scene.current?.stills.at(-1)?.url;
                  return (
                    <button key={scene.id} className={`card scene-card ${open === scene.id ? "scene-open" : ""}`} onClick={() => onOpen(scene.id)}>
                      {still ? <img className="thumb" src={still} alt="" loading="lazy" /> : <div className="thumb thumb-empty">{scene.status === "in_production" ? <span className="spinner" /> : (TYPE_NAME[scene.type] ?? scene.type)}</div>}
                      <div className="row">
                        <span className="label">{scene.label}</span>
                        <strong className="grow">{scene.title}</strong>
                      </div>
                      <p className="clamp muted">{scene.lines.length ? scene.lines.map((l) => `${l.speaker}: ${l.text}`).join(" · ") : scene.narration}</p>
                      <div className="row">
                        <Chip tone={sceneStatus.tone}>{sceneStatus.label}</Chip>
                        <span className="muted small">{TYPE_NAME[scene.type] ?? scene.type}</span>
                        {scene.startsFrom && <span className="muted small" title={`Starts from the last frame of ${scene.startsFrom.label} ${scene.startsFrom.title}`}>· {scene.transition === "match" ? "matches" : "continues"} {scene.startsFrom.label}{scene.startsFrom.waiting ? ", waiting for it" : ""}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

// ---------- Activity ----------

function ActivityTab({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const active = snap.runs.find((r) => r.status === "running") ?? snap.runs[0];
  const [chosen, setChosen] = useState<string>();
  const shown = snap.runs.find((r) => r.id === chosen) ?? active;
  const target = (run: Snapshot["runs"][number]) => {
    if (run.targetKind === "scene") return `Scene ${snap.scenes.find((s) => s.id === run.targetId)?.label ?? ""}`;
    if (run.targetKind === "chapter") return `Scene list, chapter ${snap.chapters.find((c) => c.id === run.targetId)?.position ?? ""}`;
    return RUN_KIND[run.targetKind] ?? run.targetKind;
  };
  const jobs = snap.jobs as { id: string; kind: string; targetId: string | null; status: string; progress: number; error: string | null }[];
  const liveJobs = jobs.filter((j) => j.status === "running" || j.status === "queued");
  if (!snap.runs.length && !jobs.length) return <p className="muted">Nothing has run yet.</p>;
  return (
    <div className="columns activity">
      <div>
        {liveJobs.length > 0 && (
          <section className="card">
            <h3>Rendering</h3>
            {liveJobs.map((j) => (
              <div key={j.id} className="job">
                <span>{j.kind === "clip" ? `Scene ${snap.scenes.find((s) => s.id === j.targetId)?.label ?? ""}` : "The video"}</span>
                <progress value={j.status === "queued" ? 0 : j.progress} max={1} />
                <span className="muted small">{j.status === "queued" ? "waiting" : `${Math.round(j.progress * 100)}%`}</span>
              </div>
            ))}
          </section>
        )}
        <section className="card">
          <h3>Claude runs</h3>
          <ul className="runs">
            {snap.runs.map((run) => (
              <li key={run.id}>
                <button className={`run ${shown?.id === run.id ? "run-on" : ""}`} onClick={() => setChosen(run.id)}>
                  <span className="grow">
                    {target(run)}
                    {run.task === "revise" ? " · changes" : ""}
                  </span>
                  <Chip tone={RUN_STATUS[run.status]?.tone}>{RUN_STATUS[run.status]?.label ?? run.status}</Chip>
                  <span className="muted small">{ago(run.startedAt ?? run.queuedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div>
        {shown && (
          <section className="card">
            <div className="row">
              <h3 className="grow">{target(shown)}</h3>
              {shown.durationMs ? <span className="muted small">{duration(shown.durationMs / 1000)}</span> : null}
              {(shown.status === "running" || shown.status === "queued") && (
                <button className="btn" disabled={busy} onClick={() => act(() => api.cancelRun(shown.id))}>
                  Stop
                </button>
              )}
            </div>
            {shown.payload.notes && <p className="notice">Your notes: {shown.payload.notes}</p>}
            <RunLog runId={shown.id} live={shown.status === "running" || shown.status === "queued"} />
          </section>
        )}
      </div>
    </div>
  );
}

// ---------- Video ----------

/** The picture that decides whether someone clicks: designed by Claude, shown at full size and at the size it is seen at. */
function ThumbnailCard({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [busy, act] = useAction();
  const [asking, setAsking] = useState(false);
  const { design, designing, failed, draws } = snap.thumbnail;
  const hasOutline = Boolean(snap.documents.outline);
  return (
    <section className="card">
      <h3>Thumbnail</h3>
      <p className="muted">
        Claude writes a prompt to paste into an image model such as Nano Banana, by itself, into an empty chat. It tells the model what the video is about and gives it the studio's rules for thumbnails that get clicked: one subject, at most three words,
        strong contrast, readable at phone size, and a reason to be curious that the title does not already give. The model chooses the picture, the words and the colours. {draws ? "Claude also draws the thumbnail here, and it goes into every export of the video's own shape at the size YouTube recommends: 3840 by 2160, or 2160 by 3840 for a Short." : 'To have Claude draw the thumbnail here as well, switch on "Also draw the thumbnail" in the video\'s settings.'}
      </p>
      {design?.imagePrompt && <CopyField label="Prompt for an image model (Nano Banana)" value={design.imagePrompt} rows={8} count={`${design.imagePrompt.split(/\s+/).length} words`} onChange={() => {}} />}
      {design && !design.url && (
        <div>
          {design.text && (
            <p>
              <strong>{design.text}</strong>
              {design.angle ? <span className="muted small"> · {design.angle}</span> : null}
            </p>
          )}
          {design.idea && <p className="muted small">{design.idea}</p>}
          {design.drawn && <p className="muted">A drawn design is saved, but it has not been drawn on this computer.</p>}
        </div>
      )}
      {design?.url ? (
        <div className="thumbnail">
          <img src={design.url} alt="The designed thumbnail" />
          <div>
            {design.smallUrl && (
              <>
                <img className="thumbnail-small" src={design.smallUrl} alt="The thumbnail at the size it is seen at in a list" />
                <p className="muted small">The size most people see it at. If you cannot read it here, ask for larger text.</p>
              </>
            )}
            {design.text && (
              <p>
                <strong>{design.text}</strong>
              </p>
            )}
            {design.idea && <p className="muted small">{design.idea}</p>}
            <a className="btn btn-quiet" href={design.url} download="thumbnail.png">
              Download
            </a>
          </div>
        </div>
      ) : null}
      {failed && !designing && <p className="notice notice-bad">The last design run failed: {failed.split("\n")[0]}</p>}
      {designing ? (
        <p className="notice">{draws ? "Claude is designing the thumbnail. It draws a version, looks at it small, improves it, and writes its image prompt, which takes a few minutes." : "Claude is designing the thumbnail and writing its image prompt, which takes a minute or two."} Progress is on the Activity tab.</p>
      ) : asking ? (
        <NotesBox
          label="Send to Claude"
          placeholder="What should change? For example: make the number larger, use the character, try a different idea."
          busy={busy}
          onCancel={() => setAsking(false)}
          onSend={(notes) => act(async () => (await api.designThumbnail(slug, notes), setAsking(false)), "Claude is on it")}
        />
      ) : (
        <div className="row">
          <button className={`btn ${design ? "" : "btn-primary"}`} disabled={busy || !hasOutline} title={hasOutline ? "" : "The thumbnail is designed from the outline, which is not written yet"} onClick={() => act(() => api.designThumbnail(slug), "Claude is designing the thumbnail")}>
            {design ? "Design a new one" : draws ? "Design a thumbnail" : "Write the thumbnail prompt"}
          </button>
          {design && (
            <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
              Ask for changes
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** One field of the upload form, with a button that copies it. */
function CopyField({ label, value, rows, count, onChange }: { label: string; value: string; rows: number; count?: string; onChange: (value: string) => void }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${label} copied`, "good");
    } catch {
      toast("Copying is not allowed in this browser. Select the text and copy it.");
    }
  };
  return (
    <label className="copy-field">
      <span className="row">
        <span className="grow">
          {label} {count && <span className="muted small">· {count}</span>}
        </span>
        <button type="button" className="link" onClick={copy}>
          Copy
        </button>
      </span>
      {rows === 1 ? <input type="text" value={value} onChange={(e) => onChange(e.target.value)} /> : <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

/** The title, description and tags for uploading, written by Claude from the outline and the narration, and editable. */
function UploadDetails({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [busy, act] = useAction();
  const [asking, setAsking] = useState(false);
  const y = snap.youtube;
  const [title, setTitle] = useState(y?.title ?? "");
  const [description, setDescription] = useState(y?.description ?? "");
  const [tags, setTags] = useState(y?.tags.join(", ") ?? "");
  const [hashtags, setHashtags] = useState(y?.hashtags.join(", ") ?? "");
  const saved = JSON.stringify(y);
  useEffect(() => {
    setTitle(y?.title ?? "");
    setDescription(y?.description ?? "");
    setTags(y?.tags.join(", ") ?? "");
    setHashtags(y?.hashtags.join(", ") ?? "");
  }, [saved]);
  const changed = y && (title !== y.title || description !== y.description || tags !== y.tags.join(", ") || hashtags !== y.hashtags.join(", "));
  const hasOutline = Boolean(snap.documents.outline);
  return (
    <section className="card">
      <h3>Title, description and tags</h3>
      <p className="muted">
        What YouTube asks for when you upload, written from the video's outline and narration. Edit anything; an export puts it in the folder as youtube.txt, with the chapter times and hashtags added to the description.
      </p>
      {y && (
        <div className="upload-details">
          <CopyField label="Title" value={title} rows={1} count={`${title.length} of 100 characters`} onChange={setTitle} />
          {y.alternativeTitles.length > 0 && (
            <p className="muted small">
              Other titles:{" "}
              {y.alternativeTitles.map((t) => (
                <button key={t} className="link" style={{ marginRight: 12 }} onClick={() => setTitle(t)}>
                  {t}
                </button>
              ))}
            </p>
          )}
          <CopyField label="Description" value={description} rows={8} onChange={setDescription} />
          <CopyField label="Tags" value={tags} rows={3} count={`${tags.length} of 500 characters`} onChange={setTags} />
          <CopyField label="Hashtags" value={hashtags} rows={1} count="up to three" onChange={setHashtags} />
        </div>
      )}
      {asking ? (
        <NotesBox
          label="Write them again"
          placeholder="What should be different? For example: aim the title at students, mention the prize."
          busy={busy}
          onCancel={() => setAsking(false)}
          onSend={(notes) => act(async () => (await api.writeYouTube(slug, notes), setAsking(false)), "Written")}
        />
      ) : (
        <div className="row">
          {changed && (
            <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.saveYouTube(slug, { title, description, tags, hashtags }), "Saved")}>
              Save changes
            </button>
          )}
          <button className={`btn ${y ? "" : "btn-primary"}`} disabled={busy || !hasOutline} title={hasOutline ? "" : "They are written from the outline, which is not there yet"} onClick={() => act(() => api.writeYouTube(slug), "Written")}>
            {busy ? "Claude is writing…" : y ? "Write them again" : "Write title, description and tags"}
          </button>
          {y && (
            <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
              Ask for changes
            </button>
          )}
        </div>
      )}
    </section>
  );
}

const FRAMINGS = [
  { id: "fill", fit: "fill", zoom: undefined, name: "Fill the frame (crops what does not fit)" },
  { id: "blur", fit: "blur", zoom: 1, name: "The whole picture, on a blurred copy of itself" },
  { id: "whole", fit: "whole", zoom: 1, name: "The whole picture, on the background colour" },
  { id: "closer", fit: "blur", zoom: 1.5, name: "Halfway: closer, on a blurred copy (crops a third of the width)" },
] as const;

type SceneState = "waiting" | "checking" | "reused" | "rendering" | "done" | "failed";
type SceneRow = { sceneId: string; label: string; title: string; state: SceneState; progress?: number; reason?: string };
type RenderJob = { id: string; kind: string; targetId: string | null; status: string; progress: number; error?: string | null; finishedAt?: string | null; detail?: { scenes?: SceneRow[]; summary?: string } | null };

const SCENE_STATE: Record<SceneState, { text: string; tone: string }> = {
  waiting: { text: "Waiting", tone: "quiet" },
  checking: { text: "Checking", tone: "busy" },
  reused: { text: "Reused", tone: "good" },
  rendering: { text: "Rendering", tone: "busy" },
  done: { text: "Rendered", tone: "good" },
  failed: { text: "Failed", tone: "bad" },
};

/**
 * Where each scene is while a video is put together or exported: reused from a clip it has,
 * rendering, done or failed, with why a scene could not reuse its preview. While the job runs
 * the list is open; afterwards it folds into one line under the card.
 */
function SceneProgressList({ job, what }: { job: RenderJob; what: string }) {
  const scenes = job.detail?.scenes ?? [];
  const live = job.status === "running" || job.status === "queued";
  if (!scenes.length) return null;
  const rows = (
    <ol className="scene-progress">
      {scenes.map((s) => {
        const state = SCENE_STATE[s.state] ?? SCENE_STATE.waiting;
        return (
          <li key={s.sceneId} className={`scene-progress-row is-${s.state}`}>
            <span className="scene-progress-label">{s.label}</span>
            <span className="scene-progress-title">
              {s.title}
              {s.reason && <span className="muted small scene-progress-reason">{s.reason}</span>}
            </span>
            {s.state === "rendering" ? (
              <span className="scene-progress-bar">
                <progress value={s.progress ?? 0} max={1} /> <span className="muted small">{Math.round((s.progress ?? 0) * 100)}%</span>
              </span>
            ) : (
              <span />
            )}
            <span className={`chip chip-${state.tone}`}>{state.text}</span>
          </li>
        );
      })}
    </ol>
  );
  if (live) {
    return (
      <div className="scene-progress-wrap">
        <div className="muted small">{job.detail?.summary}</div>
        {rows}
      </div>
    );
  }
  return (
    <details className="scene-progress-wrap">
      <summary>
        {what} {job.status === "failed" ? "stopped" : "finished"} {job.finishedAt ? ago(job.finishedAt) : ""}: {job.detail?.summary}
      </summary>
      {rows}
    </details>
  );
}

/**
 * Before the final render: how many scenes will reuse a clip they have and how many will render
 * again, each with why, so a long render is no surprise and its cause can be fixed first.
 */
function RenderPlanView({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [plan, setPlan] = useState<RenderPlan | null>(null);
  const [failed, setFailed] = useState("");
  // Asked again whenever a scene, a setting or a finished job could have changed the answer.
  const finished = (snap.jobs as RenderJob[]).filter((j) => j.status === "done" || j.status === "failed").length;
  const key = JSON.stringify([snap.scenes.map((s) => [s.id, s.status, s.reason]), snap.project.settings, finished]);
  useEffect(() => {
    let live = true;
    api.renderPlan(slug).then(
      (p) => live && (setPlan(p), setFailed("")),
      (err) => live && setFailed((err as Error).message),
    );
    return () => {
      live = false;
    };
  }, [slug, key]);
  if (failed) return <p className="muted small">Could not check which scenes the final render would reuse: {failed}</p>;
  if (!plan) return <p className="muted small">Checking which scenes the final render can reuse…</p>;
  if (!plan.scenes.length) return null;
  const again = plan.scenes.filter((s) => !s.reuse);
  return (
    <details className="scene-progress-wrap render-plan" open={again.length > 0 && again.length <= 8}>
      <summary>
        <strong>Final render:</strong> {plan.summary}
        {!again.length && plan.blocked.length === 0 && " (it only joins the clips, which takes seconds)"}
      </summary>
      <ol className="scene-progress">
        {[...again, ...plan.scenes.filter((s) => s.reuse)].map((s) => (
          <li key={s.sceneId} className={`scene-progress-row ${s.reuse ? "is-reused" : "is-rendering"}`}>
            <span className="scene-progress-label">{s.label}</span>
            <span className="scene-progress-title">
              {s.title}
              {s.reason && <span className="muted small scene-progress-reason">{s.reason}</span>}
            </span>
            <span />
            <span className={`chip chip-${s.reuse ? "good" : "warn"}`}>{s.reuse ? "Reused" : "Renders again"}</span>
          </li>
        ))}
        {plan.blocked.map((s) => (
          <li key={s.sceneId} className="scene-progress-row">
            <span className="scene-progress-label">{s.label}</span>
            <span className="scene-progress-title">{s.title}</span>
            <span />
            <span className="chip chip-quiet">Not approved</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** The running job of a kind, or else the last one that finished, for its list of scenes. */
function renderJob(snap: Snapshot, kind: string, wholeVideo = false): { job?: RenderJob; last?: RenderJob } {
  const jobs = (snap.jobs as RenderJob[]).filter((j) => j.kind === kind && (!wholeVideo || !j.targetId));
  const job = jobs.find((j) => j.status === "running" || j.status === "queued");
  const last = job ? undefined : jobs.find((j) => (j.status === "done" || j.status === "failed") && j.detail?.scenes?.length);
  return { job, last };
}

/** Export the approved video in a shape, as a package: the video, subtitles, a thumbnail and a description. */
function ExportCard({ snap, slug, ready }: { snap: Snapshot; slug: string; ready: boolean }) {
  const [busy, act] = useAction();
  const [format, setFormat] = useState(snap.exportFormats.find((f) => f.asBuilt)?.format ?? snap.exportFormats[0]!.format);
  const [chapterId, setChapterId] = useState("");
  const [framing, setFraming] = useState<string>("fill");
  const [captions, setCaptions] = useState(snap.project.settings.captions);
  // The project's own switch is where this starts; changing it there moves this one too.
  useEffect(() => setCaptions(snap.project.settings.captions), [snap.project.settings.captions]);
  const { job, last } = renderJob(snap, "export");
  const chosen = snap.exportFormats.find((f) => f.format === format)!;
  const reshaped = !chosen.asBuilt;
  const frame = FRAMINGS.find((f) => f.id === framing)!;
  const chapter = snap.chapters.find((c) => c.id === chapterId);
  const open = snap.scenes.filter((s) => (!chapter || s.chapterId === chapter.id) && s.status !== "approved").length;
  const can = snap.scenes.length > 0 && (chapter ? open === 0 : ready);
  return (
    <>
      <section className="card">
        <h3>Export</h3>
        <p className="muted">
          The approved video in the shape a site wants, as a folder with the video, its subtitles, a thumbnail and a description with chapter times. Another shape is made from the same scenes: nothing is built again, and the
          subtitles are laid out again to fit. A wide video cannot fill a vertical frame without losing its sides; for a video laid out for phones, choose 9:16 when you create the video.
        </p>
        <div className="formats">
          {snap.exportFormats.map((f) => (
            <label key={f.format} className={`format ${f.format === format ? "chosen" : ""}`}>
              <input type="radio" name="export-format" checked={f.format === format} onChange={() => setFormat(f.format)} />
              <span className="grow">
                <strong>
                  {f.name} {f.asBuilt && <Chip>As built</Chip>}
                </strong>
                <span className="muted small">
                  {f.width} by {f.height}. {f.about}
                </span>
              </span>
              <span className="format-shape" style={{ width: Math.round((34 * f.width) / Math.max(f.width, f.height)), height: Math.round((34 * f.height) / Math.max(f.width, f.height)) }} />
            </label>
          ))}
        </div>
        <div className="row wrap">
          <label>
            What
            <select value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              <option value="">The whole video</option>
              {snap.chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Chapter {c.position}: {c.title}
                </option>
              ))}
            </select>
          </label>
          {reshaped && (
            <label>
              How the picture fits
              <select value={framing} onChange={(e) => setFraming(e.target.value)}>
                {FRAMINGS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} />
            <span>
              <strong>Subtitles in the picture</strong>
              <span className="muted small"> · the subtitle file is in the folder either way</span>
            </span>
          </label>
          <button
            className="btn btn-primary"
            disabled={busy || Boolean(job) || !can}
            title={can ? "" : "Every scene in it must be approved first"}
            onClick={() => act(() => api.exportVideo(slug, { format, ...(reshaped ? { fit: frame.fit, zoom: frame.zoom } : {}), captions, chapterId: chapterId || undefined }), "Exporting")}
          >
            Export
          </button>
          {!can && snap.scenes.length > 0 && <span className="muted small">{open || snap.scenes.filter((s) => s.status !== "approved").length} scenes are not approved yet.</span>}
        </div>
        {job && (
          <div className="job">
            <span className="spinner" /> <span>Exporting</span>
            <progress value={job.progress} max={1} />
          </div>
        )}
        {job ? <SceneProgressList job={job} what="The export" /> : last && <SceneProgressList job={last} what="The last export" />}
      </section>
      {snap.exports.map((e) => {
        const f = snap.exportFormats.find((x) => x.format === e.format);
        const part = e.scope !== "project" ? `chapter ${snap.chapters.find((c) => c.id === e.scope)?.position ?? ""}` : "the whole video";
        return (
          <section key={e.id} className="card">
            <div className="row">
              <h3>Export: {f?.name ?? e.format}</h3>
              <span className="muted small">
                {part} · {e.width} by {e.height} · {duration(e.durationSec)} · {ago(e.createdAt)}
              </span>
            </div>
            <div className="export">
              {e.url ? <video src={e.url} controls poster={e.thumbnailUrl ?? undefined} preload="none" /> : <span className="muted">The files were moved or deleted.</span>}
              <div>
                {e.notes.map((note, n) => (
                  <p key={n} className="notice">
                    {note}
                  </p>
                ))}
                <ul className="files">
                  {e.url && (
                    <li>
                      <a className="btn" href={e.url} download>
                        Download the video
                      </a>
                    </li>
                  )}
                  {e.subtitlesUrl && (
                    <li>
                      <a className="btn btn-quiet" href={e.subtitlesUrl} download>
                        Subtitles
                      </a>
                    </li>
                  )}
                  {e.thumbnailUrl && (
                    <li>
                      <a className="btn btn-quiet" href={e.thumbnailUrl} download>
                        Thumbnail
                      </a>
                    </li>
                  )}
                  {e.youtubeUrl && (
                    <li>
                      <a className="btn btn-quiet" href={e.youtubeUrl} target="_blank" rel="noreferrer">
                        Title, description and tags
                      </a>
                    </li>
                  )}
                  {e.descriptionUrl && (
                    <li>
                      <a className="btn btn-quiet" href={e.descriptionUrl} target="_blank" rel="noreferrer">
                        Description
                      </a>
                    </li>
                  )}
                </ul>
                {e.languages.map((l) => (
                  <ul key={l.language} className="files">
                    <li className="muted">{l.name}</li>
                    {l.audioUrl && (
                      <li>
                        <a className="btn btn-quiet" href={l.audioUrl} download>
                          Audio track
                        </a>
                      </li>
                    )}
                    {l.subtitlesUrl && (
                      <li>
                        <a className="btn btn-quiet" href={l.subtitlesUrl} download>
                          Subtitles
                        </a>
                      </li>
                    )}
                    {l.youtubeUrl && (
                      <li>
                        <a className="btn btn-quiet" href={l.youtubeUrl} target="_blank" rel="noreferrer">
                          Title and description
                        </a>
                      </li>
                    )}
                    {l.overLimit > 0 && (
                      <li>
                        <span className="chip chip-bad">{l.overLimit} too long</span>
                      </li>
                    )}
                  </ul>
                ))}
                <div className="muted small">
                  All of it is in this folder: <code>{e.folderPath}</code>
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
}

function VideoTab({ snap, slug, onOpenScenes }: { snap: Snapshot; slug: string; onOpenScenes: () => void }) {
  const [busy, act] = useAction();
  const approved = snap.scenes.filter((s) => s.status === "approved").length;
  const built = snap.scenes.filter((s) => s.current).length;
  const { job, last } = renderJob(snap, "assemble", true);
  const allApproved = snap.scenes.length > 0 && approved === snap.scenes.length;
  return (
    <>
      <section className="card">
        <h3>Put the video together</h3>
        <p className="muted">
          Scenes are joined in order with their narration. Joining takes seconds because every scene already has its own clip. {approved} of {snap.scenes.length} scenes are approved.
        </p>
        <div className="row wrap centred">
          <button className="btn" disabled={busy || Boolean(job) || !built} onClick={() => act(() => api.assemble(slug, "preview"))}>
            Make a preview
          </button>
          <button className="btn btn-primary" disabled={busy || Boolean(job) || !allApproved} onClick={() => act(() => api.assemble(slug, "final"))} title={allApproved ? "" : "Every scene must be approved first"}>
            Render the final video
          </button>
          {!allApproved && snap.scenes.length > 0 && (
            <button className="link" onClick={onOpenScenes}>
              See which scenes are still open
            </button>
          )}
        </div>
        {job && (
          <div className="job">
            <span className="spinner" /> <span>{job.status === "queued" ? "Waiting for the render lane" : "Working"}</span>
            <progress value={job.progress} max={1} />
            <span className="muted small">{Math.round(job.progress * 100)}%</span>
          </div>
        )}
        {!job && snap.scenes.length > 0 && <RenderPlanView snap={snap} slug={slug} />}
        {job ? <SceneProgressList job={job} what="The render" /> : last && <SceneProgressList job={last} what="The last render" />}
      </section>
      {snap.renders.map((r, i) => (
        <section key={r.id} className="card render">
          <div className="row">
            <h3>{r.scope !== "project" ? `Preview of chapter ${snap.chapters.find((c) => c.id === r.scope)?.position ?? ""}` : r.kind === "final" ? "Final video" : "Preview"}</h3>
            <span className="muted small">
              {duration(r.durationSec)} · {r.sceneVersions.length} scenes · {ago(r.createdAt)}
              {r.changed > 0 && ` · ${r.changed === 1 ? "1 scene" : `${r.changed} scenes`} changed since`}
            </span>
            <span className="grow" />
            {r.url && (
              <a className="btn" href={r.url} download>
                Download
              </a>
            )}
            {r.srtUrl && (
              <a className="btn btn-quiet" href={r.srtUrl} download>
                Subtitles
              </a>
            )}
          </div>
          {r.url && (i === 0 ? <video className="player" src={r.url} controls /> : <details><summary>Watch</summary><video className="player" src={r.url} controls preload="none" /></details>)}
        </section>
      ))}
      {snap.renders.some((r) => r.kind === "final" && r.scope === "project") && (
        <p className="muted lead">
          The final video is made. Its title, description, thumbnail, other languages and the files for each site are under <Link to={`/p/${encodeURIComponent(slug)}/publish`}>Publish</Link>.
        </p>
      )}
    </>
  );
}

/**
 * What goes out with the video, in the order each needs the one before: the title and
 * description, then the thumbnail made from them, then the export that packs both for a site,
 * then other languages, which are made from an export.
 */
function PublishTab({ snap, slug }: { snap: Snapshot; slug: string }) {
  const allApproved = snap.scenes.length > 0 && snap.scenes.every((s) => s.status === "approved");
  return (
    <>
      <p className="muted lead">
        Work down the page: the title and description first, then the thumbnail, then export the video for each site with both packed in, then other languages, which are made from an export.
        {!allApproved && " The export opens once every scene is approved; the title, description and thumbnail can be written now."}
      </p>
      <UploadDetails snap={snap} slug={slug} />
      <ThumbnailCard snap={snap} slug={slug} />
      <ExportCard snap={snap} slug={slug} ready={allApproved} />
      <LanguagesCard snap={snap} slug={slug} />
    </>
  );
}
