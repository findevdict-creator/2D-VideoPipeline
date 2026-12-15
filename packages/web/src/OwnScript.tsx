import React, { useEffect, useState } from "react";
import { api, type ScriptPreview, type Snapshot } from "./api";
import { Chip, duration, useAction, useToast } from "./ui";

const EXAMPLE = `## The quiet cabin

Put on noise-cancelling headphones in a plane, and the engine's roar drops to a whisper.
[Visual: A plane cabin from the side. A thick wave fills it, then shrinks to a thin line.]

Nothing blocked that sound. Something was added to it.
[Visual: A second wave, upside down, slides over the first. Where they meet, a flat line.]`;

/**
 * The request that has ChatGPT answer with a JSON script: every field and what it holds, so
 * every scene arrives with its picture, its last frame and its transition. It asks only for the
 * script, not for writing rules: the plan agreed in the chat decides those. The same text is in
 * packages/lib/guides/own-script.md.
 */
export const JSON_PROMPT = `Write the complete script for the video we planned, and answer with JSON only: nothing before or after it, no code fence. Be as expressive and specific as you can in every field. The studio's animator has never seen our chat and draws each scene only from what you write here, so a rich, concrete description gives a better video than a short one.

The JSON has exactly this shape:

{
  "format": "studio-script/1",
  "title": "...",
  "chapters": [
    {
      "title": "...",
      "scenes": [
        {
          "narration": "...",
          "visual": "...",
          "endsOn": "...",
          "transition": "cut",
          "sfx": { "cue": "...", "at": "start", "volume": "low" },
          "models": ["ObjectName"]
        }
      ]
    }
  ],
  "models": {
    "ObjectName": { "describe": "...", "parts": ["..."], "animations": ["..."] }
  }
}

What each field holds:

- "format": always the text "studio-script/1".
- "title": the video's title, as the viewer will see it.
- "chapters": the parts of the video, in order. Each has:
  - "title": a short name for the chapter, with no number.
  - "scenes": the scenes of the chapter, in order. A scene is one thought shown with one picture.
- In each scene:
  - "narration" (required): exactly the words the narrator says in this scene, and nothing else. Every word in it is spoken aloud, so no labels such as "Narrator:", no stage directions and no time codes.
  - "visual": what the viewer sees while the narration is spoken, described as fully as you can: every thing on screen, where it sits in the frame (left, centre, right, top, bottom), its colour, size and shape, any labels or numbers written on screen, and what moves, appears, changes or is highlighted, in the order it happens and in step with the words. The video is animated and drawn in code, so think in diagrams, shapes, icons, charts, graphs, maps, equations, labels and simple characters. Give a thing that appears in several scenes the same name every time, such as "the blue courier van", so it is drawn the same way each time.
  - "endsOn": the very last frame of the scene: each thing still on screen and exactly where it sits. The next scene can start from this picture.
  - "transition": how this scene's picture begins. "cut": a completely new picture. "continue": the picture of the scene before stays and this scene adds to it or changes it, which suits narration that goes on about the same thing; "visual" then says only what is added or changed. "match": the last frame of the scene before reshapes into this scene's picture. The first scene of the video is always "cut".
  - "sfx" (optional, leave it out when there is none): a sound that the thing on screen makes in the real world, such as an engine, rain, a door or a crowd. "cue" says what is heard, in a few vivid words; "at" says when: "start", "end" or a number of seconds into the scene; "volume" is "low", "medium" or "high". No music and no voices here.
  - "models" (optional, leave it out when there is none): the names of the 3D objects this scene shows, from the top-level "models".
- "models" (optional, leave it out when the video needs no 3D object): real objects that come back in several scenes and are worth seeing in 3D, such as a machine, a device, a vehicle, a building or a planet. Each is named in PascalCase, such as "CameraSensor", and has:
  - "describe": what the object is, what it looks like (shape, materials, colours, details) and how big it is in the real world, as fully as you can.
  - "parts": the named pieces that scenes move or highlight separately, such as "Lens" or "Shutter".
  - "animations": the named movements scenes play, such as "Open" or "Spin".

Use only the fields shown, and write valid JSON: straight double quotes, no comments, no trailing commas.`;

const JSON_EXAMPLE = `{
  "title": "How GPS finds you",
  "chapters": [
    {
      "title": "Three satellites",
      "scenes": [
        {
          "narration": "Three satellites agree on one point, and that point is you.",
          "visual": "Three satellites top left, a receiver on the right. A ring grows from each until all three meet at the receiver.",
          "endsOn": "Three satellites top left, three rings crossing at one dot on the receiver, right.",
          "transition": "cut",
          "sfx": { "cue": "soft radio beeps from space", "at": "start", "volume": "low" }
        },
        {
          "narration": "But three are not enough. A fourth is needed.",
          "visual": "A fourth satellite enters top right and its ring tightens the dot.",
          "endsOn": "Four satellites along the top, four rings, one sharp dot on the receiver.",
          "transition": "continue"
        }
      ]
    }
  ]
}`;

/** Whether what is in the box is meant as a JSON script. */
const isJson = (raw: string) => /[{[]/.test(raw) && /["“”'](?:scenes|chapters|narration)["“”']\s*:/.test(raw);

/** A quick count while the person types. The studio reads the script properly when it is saved. */
export function scriptEstimate(raw: string) {
  if (isJson(raw)) {
    // Only what is said counts: the narration fields, whatever else the JSON holds.
    const said = [...raw.matchAll(/["“”](?:narration|audio|voiceover|text)["“”]\s*:\s*["“”]((?:[^"\\]|\\.)*)/g)].map((m) => m[1]).join(" ");
    const words = said.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    return { words, seconds: Math.round((words / 150) * 60), notes: (raw.match(/["“”](?:visual|visuals|video)["“”]\s*:/g) ?? []).length };
  }
  const notes = (raw.match(/[\[(]\s*\**\s*visuals?\b/gi) ?? []).length;
  const said = raw
    .replace(/[\[(]\s*\**\s*(?:visuals?|on[- ]screen|b-?roll)\b[^\])]*[\])]/gi, " ")
    .split("\n")
    .filter((line) => !/^\s*#{1,6}\s/.test(line) && !/^\s*\[[^\]]*\]\s*$/.test(line) && !/^\s*\**\s*visuals?\s*\**\s*:/i.test(line))
    .join(" ");
  const words = said.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return { words, seconds: Math.round((words / 150) * 60), notes };
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-primary"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => toast("Copied. Paste it into ChatGPT after the plan.", "good"),
          () => toast("Could not copy. Open “Read the request” and copy the text by hand."),
        )
      }
    >
      {label}
    </button>
  );
}

/** The request that has ChatGPT answer in a form the studio reads. */
function AskWay({ number, name, tag, children, prompt, copy }: { number: number; name: string; tag?: string; children: React.ReactNode; prompt: string; copy: string }) {
  return (
    <div className="ask-way">
      <div className="ask-way-head">
        <span className="ask-way-number">{number}</span>
        <strong>{name}</strong>
        {tag && <Chip tone="good">{tag}</Chip>}
      </div>
      <p className="small">{children}</p>
      <CopyButton text={prompt} label={copy} />
      <details>
        <summary>Read the request</summary>
        <pre className="brief small">{prompt}</pre>
      </details>
    </div>
  );
}

/**
 * The help under the script box, in two parts that are kept apart: how to have ChatGPT write
 * the script, with the request to copy, and the format itself for a script written by hand.
 */
export function ScriptFormat(_: { compact?: boolean } = {}) {
  return (
    <>
      <details className="ask-chatgpt">
        <summary>
          <strong>No script yet? Have ChatGPT write it</strong> <span className="muted small">· copy the request, paste it into ChatGPT, paste the answer above</span>
        </summary>
        <p className="small">
          Plan the video with ChatGPT first, then copy this request, paste it into the same chat, and paste its answer into <strong>Your script</strong> above.
        </p>
        <div className="ask-ways">
          <AskWay number={1} name="JSON script" prompt={JSON_PROMPT} copy="Copy the request">
            It lists every field of the script and what each should hold, and asks ChatGPT to describe every scene as fully as it can: its narration, its picture, its last frame, how it joins the scene before, and any sound or 3D object.
          </AskWay>
        </div>
      </details>
      <details className="script-more">
        <summary>Writing it by hand? The two formats the studio reads</summary>
        <p className="small muted">This is only about how a script is laid out. Whichever you use, it goes in the same box above.</p>
        <h4>Plain text</h4>
        <p className="small">
          Paragraphs of narration with an empty line between them: every word is spoken as written. Under a paragraph you may put a line <code>[Visual: …]</code> saying what is on screen while it is said, <code>[Ends on: …]</code> for its last
          frame, <code>[Transition: continue]</code> for how its picture starts, <code>[Sound: airplane flyover | start | low]</code> for a sound effect heard in it, and a line starting with <code>## </code> where a chapter begins. All are optional. Any other line in square brackets, such as <code>[music]</code>, is left out, and
          so are page numbers and a header repeated down the pages.
        </p>
        <pre className="brief small">{EXAMPLE}</pre>
        <p className="small muted">Scenes are drawn in code, so a visual note works best when it describes a diagram, shapes, a chart, a map or a simple character, names one thing that moves, and calls a returning thing by the same name each time.</p>
        <h4>JSON</h4>
        <p className="small">
          Each scene names its <code>narration</code>, its <code>visual</code>, what it <code>endsOn</code> and its <code>transition</code>: <code>cut</code> for a new picture, <code>continue</code> when the same picture carries
          on, <code>match</code> when the last frame reshapes into the next picture. A scene may also carry <code>sfx</code>, a sound effect heard in it: what is heard, when (<code>start</code>, <code>end</code> or seconds) and how
          loud (<code>low</code>, <code>medium</code>, <code>high</code>). Only these fields are read, so a page number, a header or the chat around the JSON never ends up in a scene. Only <code>narration</code> is required.
        </p>
        <pre className="brief small">{JSON_EXAMPLE}</pre>
      </details>
    </>
  );
}

const few = (list: string[], most = 4) => (list.length > most ? `${list.slice(0, most).join(" · ")} · and ${list.length - most} more` : list.join(" · "));

/** What the studio reads from the script in the box, asked a moment after the person stops typing. */
function useScriptPreview(value: string) {
  const [preview, setPreview] = useState<ScriptPreview>();
  useEffect(() => {
    if (!value.trim()) return setPreview(undefined);
    let stale = false;
    const timer = setTimeout(() => {
      api.previewScript(value).then(
        (p) => !stale && setPreview(p),
        () => !stale && setPreview(undefined),
      );
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [value]);
  return preview;
}

/** The script box on the new-video form and on the Brief tab. */
export function ScriptBox({ value, onChange, rows = 10 }: { value: string; onChange: (value: string) => void; rows?: number }) {
  const est = scriptEstimate(value);
  const preview = useScriptPreview(value);
  const toast = useToast();
  return (
    <>
      <textarea rows={rows} value={value} aria-label="Your script" placeholder="Paste the whole script here. Plain text and JSON are both read." className="script-paste" onChange={(e) => onChange(e.target.value)} />
      <label className="small muted script-file">
        Or open it from a file{" "}
        <input
          type="file"
          accept=".json,.txt,.md,.fountain,application/json,text/plain,text/markdown"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > 400_000) return toast("That file is too large to be a script.");
            void file.text().then(onChange, () => toast("That file could not be read."));
          }}
        />
      </label>
      {value.trim() && !preview && (
        <p className="small muted">
          About {est.words.toLocaleString("en")} words, which is {duration(est.seconds)} when spoken
          {est.words < 20 ? " · A script needs at least 20 words." : ""}
        </p>
      )}
      {value.trim() && preview && (
        <div className="script-preview small">
          {preview.problems.map((p) => (
            <p key={p} className="warn">
              {p}
            </p>
          ))}
          {!preview.problems.length && (
            <>
              <p>
                <strong>{preview.format === "json" ? "Read as a JSON script." : "Read as plain text."}</strong> {preview.words.toLocaleString("en")} words, about {duration(preview.spokenSec)} when spoken ·{" "}
                {preview.chapters ? `${preview.chapters} ${preview.chapters === 1 ? "chapter" : "chapters"}` : "Claude chooses the chapters"} · {preview.scenes} {preview.format === "json" ? (preview.scenes === 1 ? "scene" : "scenes") : preview.scenes === 1 ? "paragraph" : "paragraphs"} ·{" "}
                {preview.notes ? `${preview.notes} with a visual note` : "no visual notes, so Claude chooses every picture"}
                {preview.transitions ? ` · ${preview.transitions} that carry on from the picture before` : ""}
                {preview.sounds ? ` · ${preview.sounds} sound ${preview.sounds === 1 ? "effect" : "effects"}` : ""}
              </p>
              <p className="muted">It begins: “{preview.opening}”</p>
            </>
          )}
          {preview.warnings.map((w) => (
            <p key={w} className="warn">
              {w}
            </p>
          ))}
          {preview.ignored.length > 0 && <p className="muted">Fields that are not part of the format and were not read: {few(preview.ignored, 8)}</p>}
          {preview.leftOut.length > 0 && <p className="muted">Left out, because it is not narration: {few([...new Set(preview.leftOut)])}</p>}
        </div>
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
  // A script is given on the New video page. Here it can be read, replaced or taken away, not started again.
  if (!own) return null;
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
            This video is built from your script: {own.words.toLocaleString("en")} words, about {duration(own.spokenSec)}, {own.notes ? `${own.notes} visual ${own.notes === 1 ? "note" : "notes"}` : "no visual notes"}{own.transitions ? `, ${own.transitions} ${own.transitions === 1 ? "scene carries" : "scenes carry"} on from the picture before` : ""}{own.sounds ? `, ${own.sounds} sound ${own.sounds === 1 ? "effect" : "effects"}` : ""}. Its length follows the script.
          </p>
          {own.cut && snap.chapters.length > 0 && (
            <div className="small">
              <span className="muted">Chapters, cut where your script turns:</span>
              <ol className="chapter-breaks">
                {snap.chapters.map((c) => (
                  <li key={c.id}>{c.title}</li>
                ))}
              </ol>
              {!canChange && <span className="muted">To move a break, reopen the outline on its step, while no scene is built yet.</span>}
            </div>
          )}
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
            <p className="muted small">The outline is approved, so the script is settled. Read it on the Script page, where changes to it can still be asked for.</p>
          )}
        </>
      )}
      {editing && (
        <>
          <div className="script-step">
            <h3>Your script</h3>
            <ScriptBox value={text} onChange={setText} rows={14} />
          </div>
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
