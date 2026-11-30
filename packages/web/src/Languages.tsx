import { useEffect, useState } from "react";
import { api, settingsApi, type Snapshot } from "./api";
import { useAction } from "./ui";

type Made = Snapshot["languages"]["made"][number];
type Line = Made["lines"][number];

const STATUS: Record<string, { label: string; chip: string }> = {
  fits: { label: "Fits", chip: "chip-good" },
  sped_up: { label: "Spoken faster", chip: "chip-good" },
  shortened: { label: "Shortened", chip: "chip-good" },
  over_limit: { label: "Too long", chip: "chip-bad" },
};

/**
 * Narration in more languages. The video is rendered once; each language becomes an audio
 * file of the video's exact length, to add to the video on YouTube as another audio track.
 */
export function LanguagesCard({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [busy, act] = useAction();
  const l = snap.languages;
  const jobs = snap.jobs as { id: string; kind: string; status: string; progress: number }[];
  const job = jobs.find((j) => j.kind === "languages" && (j.status === "running" || j.status === "queued"));
  const exported = snap.exports.find((e) => e.scope === "project") ?? snap.exports[0];
  const toggle = (code: string) => {
    const next = l.available.map((a) => a.code).filter((c) => (c === code ? !l.chosen.includes(c) : l.chosen.includes(c)));
    return act(() => settingsApi.change("video", slug, { set: { "languages.codes": next } }));
  };
  const needs = l.available.filter((a) => a.needs && l.chosen.includes(a.code));
  return (
    <section className="card">
      <h3>Other languages</h3>
      <p className="muted">
        The video stays as it is. Each language ticked here gets its own audio file, exactly as long as the video, with the same music and sound effects, and its own subtitles. Claude translates every scene's line to fit the time its
        English line takes. A line that still runs over is spoken up to {l.maxSpeedUp}x faster, and shortened if that is not enough. Words in the picture, and captions drawn in it, stay in English.
      </p>
      <div className="setting-list">
        {l.available.map((a) => (
          <label key={a.code} className="switch">
            <input type="checkbox" checked={l.chosen.includes(a.code)} disabled={busy} onChange={() => toggle(a.code)} /> {a.name}
          </label>
        ))}
      </div>
      {needs.length > 0 && (
        <p className="muted small">
          {needs.map((n) => n.name).join(" and ")} need one more install before the first recording: <code>npm run setup:languages</code>
        </p>
      )}
      {l.silent && <p className="notice">The stand-in voice is in use, so the audio files are silent and the lines are the English ones. With Kokoro set up, they are spoken.</p>}
      <div className="row wrap centred">
        <button
          className="btn btn-primary"
          disabled={busy || Boolean(job) || !exported || !l.chosen.length}
          title={!exported ? "Export the video first: the audio is made to match an export" : !l.chosen.length ? "Tick a language first" : ""}
          onClick={() => act(() => api.makeLanguages(slug), "Making the languages")}
        >
          {l.made.some((m) => m.lines.some((x) => x.text)) ? "Make the audio again" : "Translate and make the audio"}
        </button>
        <span className="muted small grow">
          {exported ? "The files go into the latest export's folder, next to the video. Only lines that changed are recorded again." : "Export the video first. The languages are made from an export, so their audio matches it to the frame."}
        </span>
      </div>
      {job && (
        <div className="job">
          <span className="spinner" /> <span>Translating and recording</span>
          <progress value={job.progress} max={1} />
        </div>
      )}
      {l.made.map((m) => (
        <LanguageLines key={m.code} made={m} />
      ))}
    </section>
  );
}

function LanguageLines({ made }: { made: Made }) {
  const written = made.lines.filter((x) => x.text);
  if (!written.length) return null;
  const count = (status: string) => written.filter((x) => x.status === status).length;
  const over = count("over_limit");
  const outdated = written.filter((x) => x.outdated).length;
  return (
    <details className="language" open={over > 0}>
      <summary>
        <strong>{made.name}</strong>{" "}
        <span className="muted small">
          {written.length} lines · {count("sped_up")} spoken faster · {count("shortened")} shortened
        </span>{" "}
        {over > 0 && <span className="chip chip-bad">{over} too long</span>} {outdated > 0 && <span className="chip chip-warn">{outdated} out of date</span>}
      </summary>
      {made.lines.map((line) => (
        <LineRow key={line.sceneId} code={made.code} line={line} />
      ))}
    </details>
  );
}

function LineRow({ code, line }: { code: string; line: Line }) {
  const [busy, act] = useAction();
  const [text, setText] = useState(line.text);
  useEffect(() => setText(line.text), [line.text]);
  if (!line.english.trim()) return null;
  const status = line.status ? STATUS[line.status] : undefined;
  return (
    <div className="language-line">
      <div className="row">
        <strong>
          {line.label} {line.title}
        </strong>
        {status ? <span className={`chip ${status.chip}`}>{status.label}</span> : line.text ? <span className="chip">Not recorded yet</span> : <span className="chip">Not translated yet</span>}
        {line.edited && <span className="chip">Your wording</span>}
        {line.outdated && <span className="chip chip-warn">English changed since</span>}
        <span className="grow" />
        {line.audioUrl && <audio src={line.audioUrl} controls preload="none" />}
      </div>
      <p className="muted small">{line.english}</p>
      <textarea rows={2} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} placeholder="Claude writes this line when the audio is made. Or write it yourself." />
      {line.note && <p className={`small ${line.status === "over_limit" ? "notice notice-bad" : "muted"}`}>{line.note}</p>}
      <div className="row">
        {text.trim() !== line.text && text.trim() && (
          <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.saveTranslation(line.sceneId, code, text), "Saved. Make the audio again to hear it.")}>
            Save my wording
          </button>
        )}
        {line.edited && (
          <button className="btn btn-quiet" disabled={busy} onClick={() => act(() => api.saveTranslation(line.sceneId, code, ""), "Claude writes this line again when the audio is made")}>
            Let Claude write it again
          </button>
        )}
      </div>
    </div>
  );
}
