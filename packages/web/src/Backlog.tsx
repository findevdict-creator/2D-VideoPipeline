import React, { useState } from "react";
import { api, type BacklogEntry, type ProjectSummary } from "./api";
import { LENGTHS, SHAPE } from "./NewVideo";
import { useConfirm, Chip, duration, Link, PLAN, useAction, useRoute, useView, ViewToggle } from "./ui";

/** Videos in backlog order: the ones the person placed first, then the rest, oldest first. */
export function inOrder(videos: ProjectSummary[]): ProjectSummary[] {
  return [...videos].sort((a, b) => (a.planOrder ?? Infinity) - (b.planOrder ?? Infinity) || a.createdAt.localeCompare(b.createdAt));
}

const FILTERS = [
  { id: "open", name: "Not finished" },
  { id: "waiting", name: "Not started" },
  { id: "production", name: "In production" },
  { id: "finished", name: "Finished" },
  { id: "all", name: "Everything" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];
const shown = (v: ProjectSummary, filter: Filter) =>
  filter === "all" || (filter === "open" ? v.plan !== "finished" : filter === "waiting" ? v.plan === "idea" || v.plan === "ready" : v.plan === filter);

/** A date as the backlog shows it, with how far off it is when that matters. */
function due(date: string | null, plan: string): { text: string; late: boolean } | null {
  if (!date) return null;
  const day = new Date(`${date}T00:00:00`);
  const days = Math.round((day.getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000);
  const text = day.toLocaleDateString([], { day: "numeric", month: "short", year: day.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  if (plan === "finished") return { text, late: false };
  return { text: days < 0 ? `${text} · ${-days} ${days === -1 ? "day" : "days"} late` : days === 0 ? `${text} · today` : days <= 14 ? `${text} · in ${days} ${days === 1 ? "day" : "days"}` : text, late: days < 0 };
}

/**
 * The backlog: every video the person means to make, in the order they mean to make them.
 * An entry is a video that has not started, so it can be given files, settings and research
 * before any of it is written. `group` is the project the list belongs to; left out, it
 * lists the videos that are in no project.
 */
export function Backlog({ videos, group, mode, onChanged }: { videos: ProjectSummary[]; group?: string; mode?: "explainer" | "story"; onChanged: () => void }) {
  const confirm = useConfirm();
  const { go } = useRoute();
  const [busy, act] = useAction();
  const [view, setView] = useView("backlog", "list");
  const [filter, setFilter] = useState<Filter>("open");
  const [editing, setEditing] = useState<string>();
  const all = inOrder(videos);
  const list = all.filter((v) => shown(v, filter));
  const count = (f: Filter) => all.filter((v) => shown(v, f)).length;

  /** Swap a video with the one shown above or below it, and keep everything else where it is. */
  const move = (video: ProjectSummary, by: -1 | 1) => {
    const other = list[list.indexOf(video) + by];
    if (!other) return;
    const ids = all.map((v) => v.id);
    const [a, b] = [ids.indexOf(video.id), ids.indexOf(other.id)];
    [ids[a], ids[b]] = [ids[b]!, ids[a]!];
    void act(async () => (await api.orderBacklog(ids), onChanged()));
  };
  const start = (video: ProjectSummary) => act(async () => (await api.startStage(video.slug), go(`/p/${encodeURIComponent(video.slug)}`)));
  const remove = async (video: ProjectSummary) => {
    if (!(await confirm(`Delete “${video.title}” for good? ${video.started ? "Its plan, scenes, renders, exports and files are removed from this computer." : "Its notes and any files added to it are removed."} This cannot be undone.`))) return;
    void act(async () => (await api.deleteVideo(video.slug), onChanged()), "Deleted");
  };
  const canStart = (v: ProjectSummary) => !v.started && v.description.trim().length >= 10;

  const actions = (v: ProjectSummary, i: number) => (
    <div className="row backlog-actions">
      <button className="btn btn-small btn-quiet" disabled={busy || i === 0} title="Move up" aria-label={`Move ${v.title} up`} onClick={() => move(v, -1)}>
        ↑
      </button>
      <button className="btn btn-small btn-quiet" disabled={busy || i === list.length - 1} title="Move down" aria-label={`Move ${v.title} down`} onClick={() => move(v, 1)}>
        ↓
      </button>
      {!v.started && (
        <button className="btn btn-small btn-primary" disabled={busy || !canStart(v)} title={canStart(v) ? "Claude writes the outline now." : "Describe the video in a sentence first: press Edit."} onClick={() => start(v)}>
          Start
        </button>
      )}
      <Link className="btn btn-small" to={`/p/${encodeURIComponent(v.slug)}`}>
        {v.started ? "Open" : "Set up"}
      </Link>
      <button className="btn btn-small btn-quiet" disabled={busy} onClick={() => setEditing(editing === v.id ? undefined : v.id)}>
        Edit
      </button>
      <button className="btn btn-small btn-quiet btn-danger" disabled={busy} onClick={() => remove(v)}>
        Delete
      </button>
    </div>
  );
  const status = (v: ProjectSummary) => (
    <>
      <Chip tone={PLAN[v.plan]!.tone}>{PLAN[v.plan]!.label}</Chip>
      {v.shortOf && <Chip tone="busy">Short</Chip>}
      {v.toReview > 0 && <Chip tone="warn">{v.toReview} to review</Chip>}
    </>
  );

  return (
    <>
      <p className="muted lead">
        Every video you mean to make, in the order you mean to make them. Note a video with a title and fill in the rest when you get to it. <strong>Set up</strong> opens its brief, settings, research and assets, and <strong>Start</strong> has
        Claude write its outline.
      </p>
      <AddToBacklog group={group} mode={mode} onAdded={onChanged} />
      <div className="row wrap centred list-tools">
        <div className="subnav">
          {FILTERS.map((f) => (
            <button key={f.id} className={`subnav-item ${f.id === filter ? "subnav-on" : ""}`} onClick={() => setFilter(f.id)}>
              {f.name}
              <span className="count count-quiet">{count(f.id)}</span>
            </button>
          ))}
        </div>
        <span className="grow" />
        <ViewToggle view={view} onChange={setView} />
      </div>
      {!list.length && <p className="muted">{all.length ? "No videos here." : "Nothing in the backlog yet. Add the first video above."}</p>}
      {view === "list" && list.length > 0 && (
        <div className="table-wrap">
          <table className="list-table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Video</th>
                <th>Status</th>
                <th>Length</th>
                <th>Target date</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((v, i) => {
                const date = due(v.targetDate, v.plan);
                return (
                  <React.Fragment key={v.id}>
                    <tr>
                      <td className="num muted">{i + 1}</td>
                      <td className="list-main">
                        <Link to={`/p/${encodeURIComponent(v.slug)}`} className="list-title">
                          {v.title}
                        </Link>
                        {(v.shortOf ? v.shortIdea || v.description : v.description) && <div className="muted small clamp-2">{v.shortOf ? v.shortIdea || v.description : v.description}</div>}
                        {v.notes && <div className="small clamp-2 backlog-notes">{v.notes}</div>}
                      </td>
                      <td>
                        <div className="row wrap chips">{status(v)}</div>
                      </td>
                      <td className="nowrap">
                        {duration(v.targetDurationSec)} <span className="muted">· {SHAPE[v.aspect] ?? v.aspect}</span>
                      </td>
                      <td className={`nowrap ${date?.late ? "warn" : ""}`}>{date?.text ?? <span className="muted">–</span>}</td>
                      <td>{actions(v, i)}</td>
                    </tr>
                    {editing === v.id && (
                      <tr className="list-edit">
                        <td />
                        <td colSpan={5}>
                          <EditEntry video={v} onDone={() => (setEditing(undefined), onChanged())} onCancel={() => setEditing(undefined)} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {view === "cards" && (
        <div className="grid">
          {list.map((v, i) => {
            const date = due(v.targetDate, v.plan);
            return (
              <section key={v.id} className="card project-card">
                <div className="row">
                  <span className="muted small">{i + 1}</span>
                  <h3 className="grow">
                    <Link to={`/p/${encodeURIComponent(v.slug)}`}>{v.title}</Link>
                  </h3>
                </div>
                {editing === v.id ? (
                  <EditEntry video={v} onDone={() => (setEditing(undefined), onChanged())} onCancel={() => setEditing(undefined)} />
                ) : (
                  <>
                    {v.description && <p className="clamp muted small">{v.shortOf ? v.shortIdea || v.description : v.description}</p>}
                    {v.notes && <p className="clamp small backlog-notes">{v.notes}</p>}
                    <div className="row wrap centred">
                      {status(v)}
                      <span className="muted small">
                        {duration(v.targetDurationSec)} · {SHAPE[v.aspect] ?? v.aspect}
                      </span>
                      {date && <span className={`small ${date.late ? "warn" : "muted"}`}>{date.text}</span>}
                    </div>
                    {actions(v, i)}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function LengthAndShape({ length, aspect, shapeFixed, onChange }: { length: number; aspect: string; shapeFixed?: boolean; onChange: (next: { length?: number; aspect?: string }) => void }) {
  const listed = LENGTHS.includes(length);
  return (
    <>
      <label className="narrow">
        Length
        {listed ? (
          <select value={length} onChange={(e) => onChange({ length: Number(e.target.value) })}>
            {LENGTHS.map((s) => (
              <option key={s} value={s}>
                {duration(s)}
              </option>
            ))}
            <option value={length + 1}>Another length…</option>
          </select>
        ) : (
          <input type="number" min={10} max={3600} step={5} value={length} title="In seconds, from 10 to 3600" onChange={(e) => onChange({ length: Math.round(Number(e.target.value)) })} />
        )}
      </label>
      <label className="narrow">
        Shape
        <select value={aspect} disabled={shapeFixed} title={shapeFixed ? "The shape is fixed once the outline is started. Export the finished video in another shape instead." : undefined} onChange={(e) => onChange({ aspect: e.target.value })}>
          <option value="16:9">Wide (16:9)</option>
          <option value="9:16">Tall (9:16)</option>
          <option value="1:1">Square (1:1)</option>
        </select>
      </label>
    </>
  );
}

const lengthOk = (s: number) => Number.isInteger(s) && s >= 10 && s <= 3600;

/** Note one video, or paste a list of titles and note them all. */
function AddToBacklog({ group, mode, onAdded }: { group?: string; mode?: "explainer" | "story"; onAdded: () => void }) {
  const [busy, act] = useAction();
  const [open, setOpen] = useState(false);
  const [many, setMany] = useState(false);
  const blank = { title: "", description: "", notes: "", length: 300, aspect: "16:9", date: "" };
  const [entry, setEntry] = useState(blank);
  const [lines, setLines] = useState("");
  const parsed: BacklogEntry[] = lines
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter(Boolean)
    .map((line) => {
      const [title, ...rest] = line.split("|");
      return { title: title!.trim(), description: rest.join("|").trim() || undefined, groupId: group };
    });
  const bad = parsed.findIndex((e) => e.title.length < 2 || e.title.length > 120);
  const add = (entries: BacklogEntry[]) =>
    act(async () => {
      await api.addToBacklog(entries.map((e) => ({ ...e, mode })));
      setEntry(blank);
      setLines("");
      onAdded();
    }, entries.length === 1 ? "Added to the backlog" : `${entries.length} videos added to the backlog`);

  if (!open) {
    return (
      <div className="row board-tools">
        <button className="btn btn-primary" onClick={() => setOpen(true)}>
          Add to the backlog
        </button>
      </div>
    );
  }
  return (
    <section className="card form backlog-add">
      <div className="row">
        <h3 className="grow">{mode === "story" ? (many ? "Add several stories" : "Add a story to the backlog") : many ? "Add several videos" : "Add a video to the backlog"}</h3>
        <button className="link small" onClick={() => setMany(!many)}>
          {many ? "Add one, with its details" : "Paste a list of titles instead"}
        </button>
      </div>
      {many ? (
        <>
          <label>
            One video on each line. To give one a description as well, write it after a | sign.
            <textarea rows={7} value={lines} autoFocus placeholder={"Why the sky is blue\nHow noise cancelling works | Start with the airplane hum, then the second wave that cancels it\nWhat a black hole's shadow shows"} onChange={(e) => setLines(e.target.value)} />
          </label>
          {bad >= 0 && <span className="warn small">Line {bad + 1}: a title is between 2 and 120 characters long.</span>}
          <div className="row">
            <button className="btn btn-primary" disabled={busy || !parsed.length || parsed.length > 100 || bad >= 0} onClick={() => add(parsed)}>
              {parsed.length > 1 ? `Add ${parsed.length} videos` : "Add"}
            </button>
            <button className="btn btn-quiet" onClick={() => setOpen(false)}>
              Close
            </button>
            {parsed.length > 100 && <span className="warn small">At most 100 at a time.</span>}
          </div>
        </>
      ) : (
        <>
          <label>
            Title
            <input value={entry.title} autoFocus maxLength={120} placeholder="For example: How noise cancelling works" onChange={(e) => setEntry({ ...entry, title: e.target.value })} />
          </label>
          <label>
            <span>
              What the video is about <span className="muted">(can wait until you start it)</span>
            </span>
            <textarea rows={3} value={entry.description} placeholder="What it explains, where it starts and who it is for. Claude plans the outline from this." onChange={(e) => setEntry({ ...entry, description: e.target.value })} />
          </label>
          <label>
            <span>
              Notes <span className="muted">(optional: the angle, the hook, why now)</span>
            </span>
            <textarea rows={2} value={entry.notes} onChange={(e) => setEntry({ ...entry, notes: e.target.value })} />
          </label>
          <div className="row wrap">
            <LengthAndShape length={entry.length} aspect={entry.aspect} onChange={(next) => setEntry({ ...entry, ...next })} />
            <label className="narrow">
              <span>
                Target date <span className="muted">(optional)</span>
              </span>
              <input type="date" value={entry.date} onChange={(e) => setEntry({ ...entry, date: e.target.value })} />
            </label>
          </div>
          <div className="row">
            <button
              className="btn btn-primary"
              disabled={busy || entry.title.trim().length < 2 || !lengthOk(entry.length)}
              onClick={() => add([{ title: entry.title.trim(), description: entry.description.trim(), notes: entry.notes.trim(), targetDurationSec: entry.length, aspect: entry.aspect, targetDate: entry.date || undefined, groupId: group }])}
            >
              Add to the backlog
            </button>
            <button className="btn btn-quiet" onClick={() => setOpen(false)}>
              Close
            </button>
            {!lengthOk(entry.length) && <span className="warn small">A video is between 10 seconds and 60 minutes long.</span>}
          </div>
        </>
      )}
    </section>
  );
}

/** Change what the backlog keeps about a video. Also the Brief tab of a video's own page. */
export function EditEntry({ video, onDone, onCancel }: { video: Pick<ProjectSummary, "slug" | "title" | "description" | "notes" | "targetDurationSec" | "aspect" | "targetDate" | "plan" | "started">; onDone: () => void; onCancel?: () => void }) {
  const [busy, act] = useAction();
  const [title, setTitle] = useState(video.title);
  const [description, setDescription] = useState(video.description);
  const [notes, setNotes] = useState(video.notes);
  const [length, setLength] = useState(video.targetDurationSec);
  const [aspect, setAspect] = useState<string>(video.aspect);
  const [date, setDate] = useState(video.targetDate ?? "");
  const [idea, setIdea] = useState(video.plan === "idea");
  /** Claude's suggested length for the description as it stands. It only fills the field. */
  const [advice, setAdvice] = useState<{ seconds: number; reason: string }>();
  const changed = title !== video.title || description !== video.description || notes !== video.notes || length !== video.targetDurationSec || aspect !== video.aspect || date !== (video.targetDate ?? "") || (!video.started && idea !== (video.plan === "idea"));
  const save = () =>
    act(async () => {
      await api.saveBrief(video.slug, { title: title.trim(), description: description.trim(), notes: notes.trim(), targetDurationSec: length, targetDate: date, ...(video.started ? {} : { planStatus: idea ? "idea" : "ready" }) });
      if (aspect !== video.aspect) await api.setShape(video.slug, aspect);
      onDone();
    }, "Saved");
  return (
    <div className="form entry-edit">
      <label>
        Title
        <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        What the video is about
        <textarea rows={4} value={description} placeholder="What it explains, where it starts and who it is for. Claude plans the outline from this." onChange={(e) => setDescription(e.target.value)} />
      </label>
      {video.started && description !== video.description && <span className="muted small">The outline is already written. To have it follow the new description, use “Ask for changes” on the outline.</span>}
      <label>
        <span>
          Notes <span className="muted">(the angle, the hook, who it is for; Claude reads them when it plans)</span>
        </span>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="row wrap">
        <LengthAndShape length={length} aspect={aspect} shapeFixed={video.started} onChange={(next) => (next.length !== undefined && setLength(next.length), next.aspect !== undefined && setAspect(next.aspect))} />
        <label className="narrow">
          Target date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {!video.started && (
          <button
            type="button"
            className="link small"
            disabled={busy || description.trim().length < 10}
            title="Claude reads the description and suggests a length. You can change it before you save."
            onClick={() =>
              act(async () => {
                const answer = await api.recommendLength(description.trim());
                setAdvice(answer);
                setLength(answer.seconds);
              })
            }
          >
            Not sure? Let Claude recommend a length
          </button>
        )}
        {!video.started && (
          <label className="narrow">
            In the backlog as
            <select value={idea ? "idea" : "ready"} onChange={(e) => setIdea(e.target.value === "idea")}>
              <option value="idea">An idea</option>
              <option value="ready">Ready to start</option>
            </select>
          </label>
        )}
      </div>
      {advice && (
        <p className="small">
          <strong>Claude recommends {Math.round(advice.seconds / 60) >= 1 ? `${Math.floor(advice.seconds / 60)} min${advice.seconds % 60 ? ` ${advice.seconds % 60} s` : ""}` : `${advice.seconds} s`}.</strong> {advice.reason} <span className="muted">It is filled in above. Save to keep it.</span>
        </p>
      )}
      <div className="row">
        <button className="btn btn-primary" disabled={busy || !changed || title.trim().length < 2 || !lengthOk(length)} onClick={save}>
          Save
        </button>
        {onCancel && (
          <button className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
        {!lengthOk(length) && <span className="warn small">A video is between 10 seconds and 60 minutes long.</span>}
      </div>
    </div>
  );
}
