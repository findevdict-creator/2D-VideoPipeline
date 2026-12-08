import React, { useState } from "react";
import { api, type Snapshot } from "./api";
import { Chip, duration, useAction, useToast } from "./ui";

/** What to tell ChatGPT, or anyone, so the script arrives in the form the studio reads. The same text is in packages/lib/guides/own-script.md. */
export const SCRIPT_PROMPT = `Write the complete narration script for this video as plain text, in this exact format:

- Narration only, as it will be spoken: short sentences, written for the ear. No "Narrator:" labels, no stage directions, no time codes.
- One paragraph per thought, one to three sentences each, with an empty line between paragraphs.
- Directly under each paragraph, one line in square brackets starting with "Visual:" that says what is on screen while it is spoken. The video is a 2D animated explainer drawn in code, so describe diagrams, shapes, icons, charts, maps, labels and simple characters, and say what moves. No filmed footage, no real people's faces, no logos. When something returns later, call it by the same name each time.
- Start each chapter with a line "## " and a short title, with no number.
- Open on the most surprising true claim, with no greeting. End on the answer to the opening question, with no recap and no call to subscribe.
- Aim for about [N] words in total, which is [N ÷ 150] minutes when spoken.`;

const EXAMPLE = `## The quiet cabin

Put on noise-cancelling headphones in a plane, and the engine's roar drops to a whisper.
[Visual: A plane cabin from the side. A thick wave fills it, then shrinks to a thin line.]

Nothing blocked that sound. Something was added to it.
[Visual: A second wave, upside down, slides over the first. Where they meet, a flat line.]`;

/** A quick count while the person types. The studio reads the script properly when it is saved. */
export function scriptEstimate(raw: string) {
  const notes = (raw.match(/[\[(]\s*\**\s*visuals?\b/gi) ?? []).length;
  const said = raw
    .replace(/[\[(]\s*\**\s*(?:visuals?|on[- ]screen|b-?roll)\b[^\])]*[\])]/gi, " ")
    .split("\n")
    .filter((line) => !/^\s*#{1,6}\s/.test(line) && !/^\s*\[[^\]]*\]\s*$/.test(line) && !/^\s*\**\s*visuals?\s*\**\s*:/i.test(line))
    .join(" ");
  const words = said.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return { words, seconds: Math.round((words / 150) * 60), notes };
}

/** How a script is written for the studio, with the request to copy into ChatGPT. */
export function ScriptFormat() {
  const toast = useToast();
  return (
    <details>
      <summary>How to write it, and what to ask ChatGPT</summary>
      <p className="small">
        Plain text. Paragraphs of narration with an empty line between them: every word is spoken as written. Under a paragraph you may put a line <code>[Visual: …]</code> saying what is on screen while it is said, and a line starting with{" "}
        <code>## </code> where a chapter begins. Both are optional. Any other line in square brackets, such as <code>[music]</code>, is left out.
      </p>
      <pre className="brief small">{EXAMPLE}</pre>
      <p className="small muted">Scenes are drawn in code, so a visual note works best when it describes a diagram, shapes, a chart, a map or a simple character, names one thing that moves, and calls a returning thing by the same name each time.</p>
      <p className="small">
        <strong>To have ChatGPT write it this way</strong>, plan the video with it, then paste this:
      </p>
      <pre className="brief small">{SCRIPT_PROMPT}</pre>
      <button
        type="button"
        className="btn"
        onClick={() =>
          navigator.clipboard.writeText(SCRIPT_PROMPT).then(
            () => toast("Copied. Paste it into ChatGPT after the plan.", "good"),
            () => toast("Could not copy. Select the text and copy it by hand."),
          )
        }
      >
        Copy the request
      </button>
    </details>
  );
}

/** The script box on the new-video form and on the Brief tab. */
export function ScriptBox({ value, onChange, rows = 10 }: { value: string; onChange: (value: string) => void; rows?: number }) {
  const est = scriptEstimate(value);
  return (
    <>
      <textarea rows={rows} value={value} placeholder={"Paste the whole script here.\n\n" + EXAMPLE} onChange={(e) => onChange(e.target.value)} />
      {value.trim() && (
        <p className="small muted">
          About {est.words.toLocaleString("en")} words, which is {duration(est.seconds)} when spoken · {est.notes ? `${est.notes} visual ${est.notes === 1 ? "note" : "notes"}` : "no visual notes, so Claude chooses every picture"}
          {est.words < 20 ? " · A script needs at least 20 words." : ""}
        </p>
      )}
    </>
  );
}

const KIND: Record<string, string> = { length: "length", hook: "opening", ending: "ending", stall: "filler", visual: "hard to build", pacing: "pacing", other: "worth a look" };

/** What the checks found in the person's script. Advice: each is fixed in the script or kept as written. */
export function OwnScriptFlags({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const own = snap.ownScript;
  if (!own) return null;
  const open = own.flags.filter((f) => !f.accepted);
  const slug = snap.project.slug;
  return (
    <section className="card check">
      <div className="check-head">
        <div className="grow">
          <h3>Your own script</h3>
          <p className="muted small">
            {own.words.toLocaleString("en")} words, about {duration(own.spokenSec)} · {own.paragraphs} paragraphs · {own.notes ? `${own.notes} with a visual note` : "no visual notes"}
            {own.headings ? ` · ${own.headings} chapter ${own.headings === 1 ? "heading" : "headings"}` : ""}. The narration is kept word for word.
          </p>
        </div>
      </div>
      <div className="check-verdict">
        {own.flags.length === 0 ? <Chip tone="good">Nothing flagged</Chip> : open.length ? <Chip tone="warn">{`${open.length} ${open.length === 1 ? "thing" : "things"} worth a look`}</Chip> : <Chip tone="good">All kept as written</Chip>}
        {!own.cut && <Chip tone="quiet">Claude reads it when the outline is written</Chip>}
      </div>
      {own.leftOut.length > 0 && (
        <p className="small muted">
          Left out of the narration, as directions: {own.leftOut.slice(0, 4).join(" ")}
          {own.leftOut.length > 4 ? ` and ${own.leftOut.length - 4} more` : ""}
        </p>
      )}
      {own.flags.length > 0 && (
        <>
          <p className="small muted">
            These are advice and hold nothing back. {own.canChange ? "Change your script on the Brief tab and paste it again, or keep it as written." : "To change the wording now, use “Ask for changes to the script”. Otherwise keep it as written."}
          </p>
          <ul className="findings">
            {own.flags.map((f) => (
              <li key={f.id} style={f.accepted ? { opacity: 0.6 } : undefined}>
                <strong>{f.where}</strong> <Chip tone={f.accepted ? "quiet" : "warn"}>{KIND[f.kind] ?? f.kind}</Chip> {f.accepted && <Chip tone="good">kept as written</Chip>}
                <div>{f.problem}</div>
                <div className="muted">Suggestion: {f.suggestion}</div>
                <button className="btn finding-send" disabled={busy} onClick={() => act(() => api.acceptScriptFlag(slug, f.id, !f.accepted))}>
                  {f.accepted ? "Show as open again" : "Keep as written"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** On the Brief tab: give the video a script of your own, replace it, or take it away, until the outline is approved. */
export function OwnScriptBrief({ snap, onChanged }: { snap: Snapshot; onChanged: () => void }) {
  const [busy, act] = useAction();
  const own = snap.ownScript;
  const [text, setText] = useState(own?.raw ?? "");
  const [editing, setEditing] = useState(false);
  const slug = snap.project.slug;
  const canChange = snap.project.stage === "outline";
  if (!own && !canChange) return null;
  const writing = snap.runs.some((r) => r.targetKind === "outline" && (r.status === "queued" || r.status === "running"));
  const rewritten = own !== null && snap.documents.outline !== null && !own.cut;
  return (
    <section className="card">
      <h3>Your own script</h3>
      {!own && !editing && (
        <>
          <p className="muted">Already have the script, from ChatGPT or your own hand? Paste it and Claude plans and builds the scenes around it. Your narration is kept word for word.</p>
          <button className="btn" disabled={writing} onClick={() => setEditing(true)}>
            Use my own script
          </button>
        </>
      )}
      {own && !editing && (
        <>
          <p className="small">
            This video is built from your script: {own.words.toLocaleString("en")} words, about {duration(own.spokenSec)}, {own.notes ? `${own.notes} visual ${own.notes === 1 ? "note" : "notes"}` : "no visual notes"}. Its length follows the script.
          </p>
          {rewritten && <p className="notice small">The script changed after the outline was written. Start the outline again so it is planned from the script as it is now.</p>}
          {canChange ? (
            <div className="row wrap">
              <button className="btn" disabled={busy || writing} onClick={() => (setText(own.raw), setEditing(true))}>
                Replace or edit it
              </button>
              <button className="btn" disabled={busy || writing} onClick={() => act(async () => (await api.removeOwnScript(slug), onChanged()), "Claude writes the script for this video")}>
                Let Claude write it instead
              </button>
            </div>
          ) : (
            <p className="muted small">The outline is approved, so the script is settled. Read it under Plan → Script, where changes to it can still be asked for.</p>
          )}
        </>
      )}
      {editing && (
        <>
          <ScriptBox value={text} onChange={setText} rows={14} />
          <div className="row wrap">
            <button
              className="btn btn-primary"
              disabled={busy || scriptEstimate(text).words < 20}
              onClick={() =>
                act(async () => {
                  await api.setOwnScript(slug, text);
                  setEditing(false);
                  onChanged();
                }, "Script saved")
              }
            >
              Save the script
            </button>
            <button className="btn" disabled={busy} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
          <ScriptFormat />
        </>
      )}
    </section>
  );
}
