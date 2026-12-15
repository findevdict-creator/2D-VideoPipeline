import React, { useEffect, useState } from "react";
import { api, settingsApi, type GroupSummary, type ProjectSummary } from "./api";
import { ScriptBox, ScriptFormat, scriptEstimate } from "./OwnScript";
import { StylePicker } from "./StylePicker";
import { ago, Chip, duration, Link, stagesOf, useAction, useRoute, useToast, useView, ViewToggle } from "./ui";

/** Lengths offered by name. Any other length, from 10 seconds to 60 minutes, is typed in. */
export const LENGTHS = [30, 60, 120, 180, 300, 600, 1200, 1800, 2700, 3600];
const MIN_LENGTH = 10;
const MAX_LENGTH = 3600;

const SHORT_LENGTHS = [15, 20, 30, 45, 60, 90, 120, 180];
export interface ShortLimits {
  maxCount: number;
  minSec: number;
  maxSec: number;
}
export const SHORT_LIMITS: ShortLimits = { maxCount: 10, minSec: 15, maxSec: 180 };

/** How many Shorts and how long each is. Used when a video is created and on a video's own page. */
export function ShortsFields({ count, lengthSec, limits, onChange }: { count: number; lengthSec: number; limits: ShortLimits; onChange: (next: { count: number; lengthSec: number }) => void }) {
  const listed = SHORT_LENGTHS.includes(lengthSec);
  const [typing, setTyping] = useState(!listed);
  return (
    <>
      <label className="narrow">
        How many
        <input type="number" min={1} max={limits.maxCount} step={1} value={count} onChange={(e) => onChange({ count: Math.round(Number(e.target.value)), lengthSec })} />
      </label>
      <label>
        Length of each
        <select
          value={typing ? "custom" : lengthSec}
          onChange={(e) => {
            setTyping(e.target.value === "custom");
            if (e.target.value !== "custom") onChange({ count, lengthSec: Number(e.target.value) });
          }}
        >
          {SHORT_LENGTHS.filter((s) => s >= limits.minSec && s <= limits.maxSec).map((s) => (
            <option key={s} value={s}>
              {duration(s)}
            </option>
          ))}
          <option value="custom">Another length…</option>
        </select>
      </label>
      {typing && (
        <label className="narrow">
          Seconds
          <input type="number" min={limits.minSec} max={limits.maxSec} step={5} value={lengthSec} onChange={(e) => onChange({ count, lengthSec: Math.round(Number(e.target.value)) })} />
        </label>
      )}
    </>
  );
}

export const shortsOk = (s: { count: number; lengthSec: number }, limits: ShortLimits) =>
  Number.isInteger(s.count) && s.count >= 1 && s.count <= limits.maxCount && Number.isInteger(s.lengthSec) && s.lengthSec >= limits.minSec && s.lengthSec <= limits.maxSec;

/**
 * Describe a new video. It can be put in a project, started straight away or left waiting
 * for its files, and Shorts can be planned with it: next to the full video, or first, with
 * the full video held at its outline until it is asked for.
 */
export function NewVideoForm({ groups, group, runner, mode = "explainer", onGroupsChanged }: { groups: GroupSummary[]; group?: string; runner?: string; mode?: "explainer" | "story"; onGroupsChanged?: () => void }) {
  const story = mode === "story";
  const { go } = useRoute();
  const toast = useToast();
  const [busy, act] = useAction();
  const [description, setDescription] = useState("");
  const [title, setTitle] = useState("");
  const [length, setLength] = useState(story ? 120 : 180);
  /** True while the length is typed in as minutes and seconds, not picked from the list. */
  const [custom, setCustom] = useState(false);
  const [advice, setAdvice] = useState<{ seconds: number; reason: string; for: string }>();
  const [asking, setAsking] = useState(false);
  const [aspect, setAspect] = useState("16:9");
  /** The look the whole video is made in. "studio-default" is the studio's own, and every Short of the video shares what is chosen here. */
  const [filmStyle, setFilmStyle] = useState("studio-default");
  const [suggestStyles, setSuggestStyles] = useState(false);
  const [allBlender, setAllBlender] = useState(false);
  /** Which part of the settings pane is open. */
  const [pane, setPane] = useState<"basics" | "style" | "output">("basics");
  const paneTabs: ["basics" | "style" | "output", string][] = story ? [["basics", "Basics"], ["output", "Output"]] : [["basics", "Basics"], ["style", "Style and scenes"], ["output", "Output"]];
  /** The scene engines the video may use, starting from what it would inherit. Saved on the video only when changed. */
  const [types, setTypes] = useState<string[]>();
  const [inheritedTypes, setInheritedTypes] = useState<string[]>();
  const [into, setInto] = useState(group ?? "");
  const [newGroup, setNewGroup] = useState("");
  /** "": the full video only. "with": Shorts are planned next to it. "first": only the Shorts are made until the full video is asked for. */
  const [shortsPlan, setShortsPlan] = useState<"" | "with" | "first">("");
  const [startNow, setStartNow] = useState(true);
  const withShorts = shortsPlan !== "" && aspect !== "9:16";
  const shortFirst = shortsPlan === "first" && aspect !== "9:16";
  const [shorts, setShorts] = useState({ count: 3, lengthSec: 45 });
  const [working, setWorking] = useState<string>();
  /** The person brings the script: Claude plans and builds around it. */
  const [ownScriptOn, setOwnScript] = useState(false);
  // A story is written in the studio from its cast, so only an explainer takes a script.
  const ownScript = ownScriptOn && !story;
  const [script, setScript] = useState("");
  /** With a script, the video is as long as the script unless the person picks a length to compare it with. */
  const [scriptLength, setScriptLength] = useState(true);
  const scripted = ownScript && script.trim().length > 0;
  // The Shorts fields start from the settings of the project the video goes into, or the studio's.
  const [shortsTouched, setShortsTouched] = useState(false);
  const intoGroup = groups.find((g) => g.slug === into)?.id;
  useEffect(() => {
    if (shortsTouched) return;
    let stale = false;
    void settingsApi.get(intoGroup ? "project" : "studio", intoGroup).then(
      (view) => {
        const value = (key: string) => Number(view.settings.find((s) => s.key === key)?.value);
        if (!stale && value("shorts.lengthSec")) setShorts((s) => ({ count: s.count, lengthSec: value("shorts.lengthSec") }));
        const inherited = view.settings.find((s) => s.key === "sceneTypes")?.value;
        if (!stale && Array.isArray(inherited)) {
          // 3D is one box, whichever of its two types the list holds.
          const ticked = [...new Set((inherited as string[]).map((t) => (t === "blender" ? "r3f" : t)))];
          setInheritedTypes(ticked);
          setTypes((t) => t ?? ticked);
        }
      },
      () => undefined,
    );
    return () => {
      stale = true;
    };
  }, [intoGroup, shortsTouched]);

  const lengthOk = Number.isInteger(length) && length >= MIN_LENGTH && length <= MAX_LENGTH;
  const typed = (minutes: number, seconds: number) => setLength(Math.max(0, Math.round(minutes || 0)) * 60 + Math.max(0, Math.round(seconds || 0)));
  const ready = (ownScript ? scriptEstimate(script).words >= 20 : description.trim().length >= 10) && (lengthOk || (ownScript && scriptLength)) && (!withShorts || shortsOk(shorts, SHORT_LIMITS)) && (into !== "+" || newGroup.trim().length >= 2);

  /** Claude suggests a length for what is described so far. It only fills the field: you can still change it. */
  const recommend = async () => {
    setAsking(true);
    await act(async () => {
      const text = description.trim();
      const answer = await api.recommendLength(text);
      setAdvice({ ...answer, for: text });
      setLength(answer.seconds);
      setCustom(!LENGTHS.includes(answer.seconds));
    });
    setAsking(false);
  };

  const create = (start: boolean) =>
    act(async () => {
      setWorking(withShorts && !shortFirst ? "Planning the Shorts…" : "Creating…");
      try {
        let groupId = into && into !== "+" ? into : undefined;
        if (into === "+") {
          groupId = (await api.createGroup({ name: newGroup.trim() })).slug;
          onGroupsChanged?.();
        }
        const made = await api.createProject({ mode, description: description.trim(), title: title.trim() || undefined, targetDurationSec: length, aspect, groupId, start, shorts: withShorts ? shorts : undefined, shortFirst: shortFirst || undefined, filmStyle, suggestStyles: (suggestStyles && aspect !== "9:16" && !story) || undefined, blenderOnly: (allBlender && !story) || undefined, ...(ownScript ? { ownScript: script, wantedSec: scriptLength ? undefined : length } : {}) });
        if (made.shortsError) toast(`The ${story ? "story" : "video"} was created, but its Shorts were not: ${made.shortsError} You can plan them again under Shorts in the video's sidebar.`);
        else if (made.shorts.length) toast(`${made.shorts.length === 1 ? "1 Short was" : `${made.shorts.length} Shorts were`} planned with it. They are listed under Shorts in the video's sidebar.`, "good");
        // A video that is set up first opens on its brief, the first of the steps before the outline.
        // A story that is set up first opens on its cast, which is what it needs before anything is written.
        // Scene engines chosen here are the video's own setting, like any other on its Settings page.
        if (!story && !allBlender && types && inheritedTypes && [...types].sort().join() !== [...inheritedTypes].sort().join()) await settingsApi.change("video", made.slug, { set: { sceneTypes: types } });
        go(`/p/${encodeURIComponent(made.slug)}${story && !start ? "/assets" : ""}`);
      } finally {
        setWorking(undefined);
      }
    });

  return (
    <div className="new-layout new-project">
    <section className="card new-main">
      {!story && (
        <div className="start-tabs" role="tablist" aria-label="How the video starts">
          {(
            [
              [false, "Describe it", "Claude writes the script"],
              [true, "I have a script", "Paste your own, or one from ChatGPT"],
            ] as const
          ).map(([own, name, hint]) => (
            <button key={name} type="button" role="tab" aria-selected={ownScript === own} className={`start-tab ${ownScript === own ? "start-tab-on" : ""}`} onClick={() => setOwnScript(own)}>
              <span className="start-tab-name">{name}</span>
              <span className="start-tab-hint">{hint}</span>
            </button>
          ))}
        </div>
      )}
      {!ownScript && (
        <>
          <p className="muted">
            {story
              ? "Describe the story: who it is about, what they want and what happens. You add your Grease Pencil drawings as the cast, Claude writes the story for them, and nothing is built until you have approved the plan."
              : "Describe the video. Claude drafts an outline first, and nothing is built until you have approved the plan."}
          </p>
          <textarea
            rows={4}
            value={description}
            placeholder={
              story
                ? "For example: Pip's kite is stuck at the top of the tallest tree in the meadow. Bo, who is twice as tall and never in a hurry, has three ideas for getting it down, and each one makes things worse. Gentle and funny, for children of five to eight."
                : "For example: How noise-cancelling headphones work. Start with the airplane hum everyone knows, then show how a second sound wave can cancel the first. For curious adults, no maths."
            }
            onChange={(e) => setDescription(e.target.value)}
          />
        </>
      )}
      {ownScript && (
        <div className="own-script">
          <div className="script-step">
            <h3>Your script</h3>
            <p className="muted small">Paste it here, whether you wrote it or ChatGPT did. Your narration is kept word for word, and the video is as long as the script. Claude cuts it into chapters and scenes and draws every scene from it, following your visual notes and transitions where the script has them.</p>
            <ScriptBox value={script} onChange={setScript} rows={12} />
          </div>
          <details className="script-more">
            <summary>Anything else Claude should know (optional)</summary>
            <textarea rows={3} value={description} placeholder="Who the video is for, the tone, what to stress. Left empty, Claude goes by the script alone." onChange={(e) => setDescription(e.target.value)} />
          </details>
          <ScriptFormat compact={script.trim().length > 0} />
        </div>
      )}
    </section>
    <aside className="card new-side" aria-label="Video settings">
      <h3>{story ? "Story settings" : "Video settings"}</h3>
      <nav className="new-pane-tabs" role="tablist" aria-label="Video settings">
        {paneTabs.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={pane === id} className={`settings-tab ${pane === id ? "settings-tab-on" : ""}`} onClick={() => setPane(id)}>
            {name}
          </button>
        ))}
      </nav>
      {pane === "basics" && (
      <>
      <div className="new-fields">
        <label>
          <span>
            Title <span className="muted">(optional)</span>
          </span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={ownScript ? "Taken from the script" : "Taken from the description"} />
        </label>
        {!group && (
          <label>
            Project
            <select value={into} onChange={(e) => setInto(e.target.value)}>
              <option value="">No project</option>
              {groups.map((g) => (
                <option key={g.id} value={g.slug}>
                  {g.name}
                </option>
              ))}
              <option value="+">A new project…</option>
            </select>
          </label>
        )}
        {into === "+" && (
          <label>
            Name of the new project
            <input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder="For example: Physics channel" autoFocus />
          </label>
        )}
      </div>
      <div className="new-fields">
        <div className="new-length" style={ownScript ? { display: "none" } : undefined}>
        <label>
          Length
          <select
            value={ownScript && scriptLength ? "script" : custom ? "custom" : length}
            onChange={(e) => {
              setScriptLength(e.target.value === "script");
              if (e.target.value === "script") return;
              setCustom(e.target.value === "custom");
              if (e.target.value !== "custom") setLength(Number(e.target.value));
            }}
          >
            {ownScript && <option value="script">As long as the script{scripted ? ` (about ${duration(scriptEstimate(script).seconds)})` : ""}</option>}
            {LENGTHS.map((s) => (
              <option key={s} value={s}>
                {duration(s)}
              </option>
            ))}
            <option value="custom">Another length…</option>
          </select>
        </label>
        {custom && !(ownScript && scriptLength) && (
          <div className="length-typed">
            <label>
              Minutes
              <input type="number" min={0} max={60} step={1} value={Math.floor(length / 60)} onChange={(e) => typed(Number(e.target.value), length % 60)} />
            </label>
            <label>
              Seconds
              <input type="number" min={0} max={59} step={5} value={length % 60} onChange={(e) => typed(Math.floor(length / 60), Number(e.target.value))} />
            </label>
          </div>
        )}
        {!ownScript && (
          <button className="link small" disabled={busy || description.trim().length < 10} onClick={recommend} title="Claude reads your description and suggests a length. You can change it before you start.">
            {asking ? "Asking Claude…" : "Not sure? Let Claude recommend a length"}
          </button>
        )}
        </div>
        <label>
          Shape
          <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
            <option value="16:9">Wide (16:9)</option>
            <option value="9:16">Tall (9:16)</option>
            <option value="1:1">Square (1:1)</option>
          </select>
        </label>
      </div>
      {ownScript && !scriptLength && <p className="muted small">The video still runs as long as your script, because the narration is kept. Picking a length here only has the studio tell you how far the script is from it.</p>}
      {(!lengthOk || advice) && !(ownScript && scriptLength) && (
        <div className="length-advice">
          {!lengthOk && <span className="warn small">A {story ? "story" : "video"} is between 10 seconds and 60 minutes long.</span>}
          {advice && lengthOk && (
            <span className="small">
              <strong>Claude recommends {duration(advice.seconds)}.</strong> {advice.reason}{" "}
              <span className="muted">
                {advice.for !== description.trim() ? "The description has changed since. " : ""}
                {length === advice.seconds ? "It is filled in above, and you can change it." : `You have set ${duration(length)} instead.`}
              </span>
            </span>
          )}
        </div>
      )}
      </>
      )}
      {pane === "style" && (
      <>
      <label className="new-style new-pane-field">
        <span>Style</span>
        <StylePicker value={filmStyle} onChange={setFilmStyle} disabled={busy} />
      </label>
      {aspect !== "9:16" && !story && (
        <label className="check suggest-styles" title="When the outline is written, Claude tags each chapter (maths, history, mystery...) and suggests a style for it, at most three in the video. You confirm or change them before anything is drawn.">
          <input type="checkbox" checked={suggestStyles} disabled={busy} onChange={(e) => setSuggestStyles(e.target.checked)} />
          <span>
            Let Claude suggest a style for each chapter <span className="muted small">· such as Blueprint for the maths and a newsreel for the history, at most three. You confirm them with the outline.</span>
          </span>
        </label>
      )}
      {!story && (
        <label className="check suggest-styles" title="Every scene is made and rendered in Blender: titles, words, diagrams, charts, graphs and equations as well as 3D. It can be changed later under the video's Settings.">
          <input type="checkbox" checked={allBlender} disabled={busy} onChange={(e) => setAllBlender(e.target.checked)} />
          <span>
            Make every scene in Blender <span className="muted small">· words, diagrams, charts and equations too, with one light and look throughout. Slower to render.</span>
          </span>
        </label>
      )}
      {!story && !allBlender && types && (
        <div className="new-pane-field">
          <strong>Scene engines Claude may use</strong>
          {SCENE_ENGINES.map(([value, name, hint]) => (
            <label key={value} className="check suggest-styles">
              <input type="checkbox" checked={types.includes(value)} disabled={busy} onChange={() => setTypes(types.includes(value) ? (types.length > 1 ? types.filter((t) => t !== value) : types) : [...types, value])} />
              <span>
                {name} <span className="muted small">· {hint}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      </>
      )}
      {pane === "output" && aspect === "9:16" && <p className="muted small">A tall video is itself a Short, so there is nothing more to choose here.</p>}
      {pane === "output" && aspect !== "9:16" && (
        <div className="shorts-option">
          <div className="shorts-plan" role="radiogroup" aria-label="What to make">
            <strong>Make</strong>
            {(
              [
                ["", story ? "The full story" : "The full video"],
                ["with", story ? "The full story and Shorts" : "The full video and Shorts"],
                ["first", "Shorts first"],
              ] as const
            ).map(([value, name]) => (
              <label key={value} className="check">
                <input type="radio" name="shorts-plan" checked={shortsPlan === value} onChange={() => setShortsPlan(value)} />
                <span>{name}</span>
              </label>
            ))}
          </div>
          {shortsPlan === "with" && <p className="muted small">Claude plans each Short around a different angle of this description. They are made alongside the full video, drawn with its characters and shared parts, and listed inside it under Shorts.</p>}
          {shortsPlan === "first" && (
            <p className="muted small">
              The outline is written for the full video. Once you approve it, the Shorts are planned from it. The full video goes on only as far as its style guide and shared parts, so the Shorts are drawn with the same characters and diagrams, and then waits. “Make the full video”
              continues it later from the same outline, research and files.
            </p>
          )}
          {withShorts && (
            <div className="row wrap">
              <ShortsFields count={shorts.count} lengthSec={shorts.lengthSec} limits={SHORT_LIMITS} onChange={(next) => (setShortsTouched(true), setShorts(next))} />
              {!shortsOk(shorts, SHORT_LIMITS) && (
                <span className="warn small">
                  From 1 to {SHORT_LIMITS.maxCount} Shorts, each from {SHORT_LIMITS.minSec} to {SHORT_LIMITS.maxSec} seconds long.
                </span>
              )}
            </div>
          )}
        </div>
      )}
      <p className="muted small new-pane-more">
        Voice, sound, captions, languages and Claude follow your <Link to="/settings">settings</Link>. Change any of them for this {story ? "story" : "video"} alone on its Settings page once it is made.
      </p>
      <div className="new-actions">
        {story ? (
          <>
            <button className="btn btn-primary" disabled={busy || !ready} onClick={() => create(false)}>
              {working ?? "Create it and add the cast"}
            </button>
            {group && (
              <button className="btn" disabled={busy || !ready} onClick={() => create(true)} title="For a project whose project files already hold the cast. The outline is written straight away.">
                Start with the outline
              </button>
            )}
            <span className="muted small">
              The story is created and opens on its Cast step: add your .blend files there, then start the outline. {group ? "“Start with the outline” is for a project whose shared cast is already in place." : ""}
            </span>
          </>
        ) : (
          <>
            <button className="btn btn-primary" disabled={busy || !ready} onClick={() => create(startNow)}>
              {working ?? (startNow ? "Create and start the outline" : "Create the video")}
            </button>
            <label className="check">
              <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} /> Start the outline straight away
            </label>
            <span className="muted small">{startNow ? "Claude writes the outline now. Nothing is built until you approve it." : "The video waits on its setup steps: add research, files and settings, then start the outline so Claude plans from them."}</span>
          </>
        )}
      </div>
      {runner === "mock" && <p className="notice small">The studio is running with the stand-in runner, which writes a fixed sample plan instead of calling Claude.</p>}
    </aside>
    </div>
  );
}

/** The scene engines a new video can be given, as the Scene engines setting names and explains them. */
const SCENE_ENGINES: [string, string, string][] = [
  ["remotion-2d", "2D animation", "Flat animated drawings, words, diagrams and charts. Fast. The everyday choice."],
  ["manim", "Maths (Manim)", "Equations that transform, graphs that draw themselves, geometry."],
  ["r3f", "3D", "Objects in 3D space with light and depth, in three.js or Blender."],
  ["illustration", "Images", "Still pictures that move gently, from your files or an image model."],
  ["footage", "Video clips", "Real clips you add to the video's files."],
  ["cartoon", "Cartoon (Grease Pencil)", "Hand-drawn characters that move and talk. Needs Blender."],
];

export const SHAPE: Record<string, string> = { "16:9": "Wide", "9:16": "Tall", "1:1": "Square" };

/** One video in a list. */
export function VideoCard({ video, parent }: { video: ProjectSummary; parent?: ProjectSummary }) {
  const stage = video.stage === "done" ? "Finished" : !video.started ? "Not started" : (stagesOf(video.mode).find((s) => s.stage === video.stage)?.name ?? video.stage);
  return (
    <Link to={`/p/${encodeURIComponent(video.slug)}`} className={`card project-card ${parent ? "project-card-short" : ""}`}>
      <div className="row">
        <h3 className="grow">{video.title}</h3>
        {video.shortOf && <Chip tone="busy">Short</Chip>}
      </div>
      <p className="clamp muted small">{video.shortOf ? video.shortIdea || video.description : video.description}</p>
      {parent && <span className="muted small">From “{parent.title}”</span>}
      <div className="row wrap centred">
        <Chip tone={video.stage === "done" ? "good" : !video.started ? "warn" : "quiet"}>{stage}</Chip>
        {video.shortFirst === "held" && <Chip tone="warn">On hold, Short first</Chip>}
        {video.shortCount > 0 && <Chip tone="busy">{video.shortCount === 1 ? "1 Short" : `${video.shortCount} Shorts`}</Chip>}
        {video.toReview > 0 && <Chip tone="warn">{video.toReview} to review</Chip>}
        <span className="muted small">
          {duration(video.targetDurationSec)} · {SHAPE[video.aspect] ?? video.aspect}
          {video.scenes ? ` · ${video.approved} of ${video.scenes} ${video.mode === "story" ? "shots" : "scenes"} approved` : ""} · {ago(video.updatedAt)}
        </span>
      </div>
    </Link>
  );
}

/** Videos as cards or as rows. Each long video is followed by the Shorts that live inside it, so a Short is one click away from any list. `name` keeps the choice of view for this list. */
export function VideoGrid({ videos, all, name = "videos", tools }: { videos: ProjectSummary[]; all?: ProjectSummary[]; name?: string; tools?: React.ReactNode }) {
  const [view, setView] = useView(name);
  const known = all ?? videos;
  // A list of Shorts alone, as on a video's Shorts page, has nothing nested in it.
  const inside = (v: ProjectSummary) => (v.shortList ?? []).map((s) => ({ ...s, shortList: [] }) as ProjectSummary);
  const ordered = videos.flatMap((v) => [v, ...inside(v)]);
  const parentOf = (v: ProjectSummary) => (v.shortOf ? (videos.find((p) => p.id === v.shortOf) ?? known.find((p) => p.id === v.shortOf)) : undefined);
  const stage = (v: ProjectSummary) => (v.stage === "done" ? "Finished" : !v.started ? "Not started" : (stagesOf(v.mode).find((s) => s.stage === v.stage)?.name ?? v.stage));
  return (
    <>
      <div className="row wrap centred list-tools">
        {tools}
        <span className="grow" />
        {videos.length > 0 && <ViewToggle view={view} onChange={setView} />}
      </div>
      {view === "cards" ? (
        <div className="grid">
          {ordered.map((v) => (
            <VideoCard key={v.id} video={v} parent={parentOf(v)} />
          ))}
        </div>
      ) : (
        videos.length > 0 && (
          <div className="table-wrap">
            <table className="list-table">
              <thead>
                <tr>
                  <th>Video</th>
                  <th>Stage</th>
                  <th>Length</th>
                  <th>Scenes</th>
                  <th>Changed</th>
                </tr>
              </thead>
              <tbody>
                {ordered.map((v) => (
                  <tr key={v.id}>
                    <td className={`list-main ${v.shortOf && parentOf(v) && videos.includes(parentOf(v)!) ? "list-sub" : ""}`}>
                      <Link to={`/p/${encodeURIComponent(v.slug)}`} className="list-title">
                        {v.title}
                      </Link>
                      <div className="muted small clamp-2">
                        {parentOf(v) ? `From “${parentOf(v)!.title}”. ` : ""}
                        {v.shortOf ? v.shortIdea || v.description : v.description}
                      </div>
                    </td>
                    <td>
                      <div className="row wrap chips">
                        <Chip tone={v.stage === "done" ? "good" : !v.started ? "warn" : "quiet"}>{stage(v)}</Chip>
                        {v.shortOf && <Chip tone="busy">Short</Chip>}
                        {v.shortFirst === "held" && <Chip tone="warn">On hold, Short first</Chip>}
                        {v.shortCount > 0 && <Chip tone="busy">{v.shortCount === 1 ? "1 Short" : `${v.shortCount} Shorts`}</Chip>}
                        {v.toReview > 0 && <Chip tone="warn">{v.toReview} to review</Chip>}
                      </div>
                    </td>
                    <td className="nowrap">
                      {duration(v.targetDurationSec)} <span className="muted">· {SHAPE[v.aspect] ?? v.aspect}</span>
                    </td>
                    <td className="nowrap">{v.scenes ? `${v.approved} of ${v.scenes} approved` : <span className="muted">–</span>}</td>
                    <td className="nowrap muted">{ago(v.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </>
  );
}
