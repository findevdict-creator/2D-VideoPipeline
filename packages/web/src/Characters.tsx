import React, { useState } from "react";
import { api, type Snapshot } from "./api";
import { Chip, Dialog, Link, useAction, useConfirm } from "./ui";

type Entry = Snapshot["characters"]["list"][number];
type MadeAs = Entry["madeAs"];

const MADE_AS: { id: MadeAs; name: string; about: string }[] = [
  { id: "2d", name: "2D part", about: "Drawn once in code as a shared part, and placed and posed in 2D scenes." },
  { id: "3d", name: "3D model", about: "Built once in Blender, and loaded by 3D scenes, which move its parts." },
  { id: "cast", name: "Cartoon cast", about: "Drawn once with Grease Pencil, and acted on a flat stage in cartoon scenes." },
];
const KINDS: { id: Entry["kind"]; name: string }[] = [
  { id: "character", name: "Character" },
  { id: "prop", name: "Object" },
  { id: "set", name: "Place" },
];
const madeName = (m: MadeAs) => MADE_AS.find((x) => x.id === m)!.name;
/** "2 2D parts", "1 3D model", "cartoon cast". */
const madeLabel = (m: MadeAs, n: number) => (m === "cast" ? "cartoon cast" : `${madeName(m)}${n > 1 ? "s" : ""}`);
/** "Tool box" → "ToolBox". */
const tidy = (text: string) => text.replace(/[^A-Za-z0-9 ]/g, "").replace(/(^|\s+)([a-z])/g, (_, __, c: string) => c.toUpperCase()).replace(/\s+/g, "");
const listOf = (text: string) => text.split(",").map((s) => s.trim()).filter(Boolean);

/** The Characters page: every character, object and set that comes back, and how each one is made. */
export function CharactersTab({ snap }: { snap: Snapshot }) {
  const { list, open, why } = snap.characters;
  const scriptWritten = Boolean(snap.documents.script);
  const base = `/p/${encodeURIComponent(snap.project.slug)}`;
  const count = (m: MadeAs) => list.filter((c) => c.madeAs === m).length;
  const [opened, setOpened] = useState<string>();
  const [adding, setAdding] = useState(false);
  const entry = list.find((c) => c.id === opened);
  return (
    <>
      <p className="muted lead">
        One list of every character, object and place that comes back in the video, and how each is made. Claude writes it from the script, and you approve it with the script. The style guide, the{" "}
        <Link to={`${base}/models`}>3D models</Link>, the cartoon cast and the <Link to={`${base}/shared`}>shared parts</Link> are all made from it, so each thing is decided once and drawn one way.
      </p>
      {!list.length ? (
        <p className="muted">
          {scriptWritten
            ? "The script names nothing that comes back, so there is no list." + (open ? " Press + Add if something should." : "")
            : "Nothing yet. Claude writes this list with the script, from its words."}
        </p>
      ) : (
        <p className="small">
          {list.length} on the list: {MADE_AS.filter((m) => count(m.id)).map((m) => `${count(m.id)} as ${madeLabel(m.id, count(m.id))}`).join(", ")}.
          {!open && why ? <span className="muted"> {why}</span> : null}
        </p>
      )}
      {open && (
        <div className="row">
          <button className="btn btn-primary" onClick={() => setAdding(true)}>
            + Add
          </button>
        </div>
      )}
      {list.length > 0 && (
        <ul className="list-rows shared-rows">
          {list.map((c) => (
            <li key={c.id}>
              <button type="button" className="list-row shared-row" onClick={() => setOpened(c.id)}>
                <span className="list-row-main">
                  <span className="list-row-name">{c.name}</span>
                  <span className="muted small clamp">{c.describe}</span>
                </span>
                <Chip>{KINDS.find((k) => k.id === c.kind)?.name ?? c.kind}</Chip>
                <Chip tone={c.madeAs === "2d" ? "quiet" : "busy"}>{madeName(c.madeAs)}</Chip>
                {c.made && <Chip tone="good">{c.madeAs === "cast" ? "Drawn" : "Built"}</Chip>}
                <span aria-hidden="true" className="muted">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {entry && (
        <Dialog title={entry.name} onClose={() => setOpened(undefined)} wide>
          <CharacterCard snap={snap} entry={entry} open={open} />
        </Dialog>
      )}
      {adding && (
        <Dialog title="Add to the list" onClose={() => setAdding(false)} wide>
          <NewCharacter snap={snap} onAdded={() => setAdding(false)} />
        </Dialog>
      )}
    </>
  );
}

function CharacterCard({ snap, entry, open }: { snap: Snapshot; entry: Entry; open: boolean }) {
  const [busy, act] = useAction();
  const confirm = useConfirm();
  const [draft, setDraft] = useState({ describe: entry.describe, look: entry.look, personality: entry.personality, parts: entry.parts.join(", "), animations: entry.animations.join(", ") });
  const changed =
    draft.describe !== entry.describe || draft.look !== entry.look || draft.personality !== entry.personality || draft.parts !== entry.parts.join(", ") || draft.animations !== entry.animations.join(", ");
  const slug = snap.project.slug;
  const editable = open && !entry.made;
  const save = (patch: Record<string, unknown>, done: string) => act(() => api.saveCharacter(slug, { name: entry.name, ...patch }), done);
  const can = snap.characters.canMake;
  return (
    <section className="card character-card">
      <div className="row wrap character-head">
        <h3>{entry.name}</h3>
        <Chip>{KINDS.find((k) => k.id === entry.kind)?.name ?? entry.kind}</Chip>
        <Chip tone={entry.madeAs === "2d" ? "quiet" : "busy"}>{madeName(entry.madeAs)}</Chip>
        {entry.made && <Chip tone="good">{entry.madeAs === "cast" ? "Drawn" : "Built"}</Chip>}
      </div>
      {editable ? (
        <>
          <div className="made-as" role="radiogroup" aria-label={`How ${entry.name} is made`}>
            {MADE_AS.map((m) => {
              const allowed = can[m.id];
              return (
                <label key={m.id} className={`made-as-option${entry.madeAs === m.id ? " on" : ""}${allowed ? "" : " off"}`} title={allowed ? m.about : `${m.about} Not available for this video: ${m.id === "2d" ? "every scene of it is made in Blender" : `it needs Blender and ${m.id === "3d" ? "a 3D scene type" : "cartoon scenes"}`}.`}>
                  <input type="radio" name={`made-${entry.id}`} checked={entry.madeAs === m.id} disabled={busy || !allowed} onChange={() => save({ madeAs: m.id }, m.id === "cast" ? `${entry.name} is now made as cartoon cast.` : `${entry.name} is now made as a ${m.name}.`)} />
                  {m.name}
                </label>
              );
            })}
          </div>
          <label className="field">
            <span>Who or what it is</span>
            <textarea rows={2} value={draft.describe} onChange={(e) => setDraft({ ...draft, describe: e.target.value })} />
          </label>
          <label className="field">
            <span>How it looks</span>
            <textarea rows={2} value={draft.look} placeholder="Shape or build, colours, clothes, size" onChange={(e) => setDraft({ ...draft, look: e.target.value })} />
          </label>
          {entry.kind === "character" && (
            <label className="field">
              <span>Personality</span>
              <input value={draft.personality} placeholder="How it behaves and comes across" onChange={(e) => setDraft({ ...draft, personality: e.target.value })} />
            </label>
          )}
          {entry.madeAs === "3d" && (
            <div className="row wrap">
              <label className="field grow">
                <span>Parts scenes move</span>
                <input value={draft.parts} placeholder="Base, Arm, Claw" onChange={(e) => setDraft({ ...draft, parts: e.target.value })} />
              </label>
              <label className="field grow">
                <span>Animations</span>
                <input value={draft.animations} placeholder="Grab, Spin" onChange={(e) => setDraft({ ...draft, animations: e.target.value })} />
              </label>
            </div>
          )}
          <div className="row wrap">
            <button className="btn small" disabled={busy || !changed || draft.describe.trim().length < 3} onClick={() => save({ ...draft, parts: listOf(draft.parts), animations: listOf(draft.animations) }, "Saved.")}>
              Save changes
            </button>
            <button
              className="btn small"
              disabled={busy}
              onClick={async () => {
                if (await confirm(`Take ${entry.name} off the list? It is then not made as a shared part, a 3D model or a cast member, and scenes draw it themselves where they need it.`)) void act(() => api.removeCharacter(slug, entry.name), `${entry.name} is off the list.`);
              }}
            >
              Take off the list
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{entry.describe}</p>
          {entry.look && (
            <p className="small">
              <span className="muted">Looks:</span> {entry.look}
            </p>
          )}
          {entry.personality && (
            <p className="small">
              <span className="muted">Personality:</span> {entry.personality}
            </p>
          )}
          {entry.madeAs === "3d" && (entry.parts.length > 0 || entry.animations.length > 0) && (
            <p className="small">
              <span className="muted">Parts:</span> {entry.parts.join(", ") || "none"} · <span className="muted">Animations:</span> {entry.animations.join(", ") || "none"}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function NewCharacter({ snap, onAdded }: { snap: Snapshot; onAdded?: () => void }) {
  const [busy, act] = useAction();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Entry["kind"]>("character");
  const can = snap.characters.canMake;
  const [madeAs, setMadeAs] = useState<MadeAs>(can["2d"] === false ? "3d" : "2d");
  const [describe, setDescribe] = useState("");
  return (
    <section className="new-character">
      <div className="row wrap">
        <input style={{ flex: "1 1 220px" }} value={name} placeholder="Name, such as Robot Arm" onChange={(e) => setName(e.target.value)} />
        <select style={{ width: "auto" }} value={kind} onChange={(e) => setKind(e.target.value as Entry["kind"])}>
          {KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>
        <select style={{ width: "auto" }} value={madeAs} onChange={(e) => setMadeAs(e.target.value as MadeAs)}>
          {MADE_AS.filter((m) => can[m.id]).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <textarea rows={2} value={describe} placeholder="Who or what it is, and how it looks" onChange={(e) => setDescribe(e.target.value)} />
      <button
        className="btn"
        disabled={busy || tidy(name).length < 2 || describe.trim().length < 3}
        onClick={() => act(async () => (await api.saveCharacter(snap.project.slug, { name: tidy(name), kind, madeAs, describe }), setName(""), setDescribe(""), onAdded?.()), "Added to the list.")}
      >
        Add
      </button>
    </section>
  );
}

/** At the script stage: a line on the list Claude wrote with the script, which is approved with it. */
export function CharactersSummary({ snap, page = false }: { snap: Snapshot; page?: boolean }) {
  const { list } = snap.characters;
  if (!list.length) return null;
  const link = `/p/${encodeURIComponent(snap.project.slug)}/characters`;
  const by2 = (m: MadeAs) => list.filter((c) => c.madeAs === m).map((c) => c.name);
  // On the Script page, at every stage: what the script leads to, and where it is changed.
  if (page)
    return (
      <section className="card characters-summary">
        <p>
          <strong>Characters from this script.</strong>{" "}
          {MADE_AS.filter((m) => by2(m.id).length)
            .map((m) => `${madeLabel(m.id, by2(m.id).length)}: ${by2(m.id).join(", ")}`)
            .join("; ")}
          . <Link to={link}>{snap.characters.open ? "See or change the list" : "See the list"}</Link>
          {snap.project.stage === "script" ? ". It is approved with the script." : "."}
        </p>
      </section>
    );
  const by = (m: MadeAs) => list.filter((c) => c.madeAs === m).map((c) => c.name);
  return (
    <div className="characters-summary">
      <p>
        <strong>Characters.</strong> With the script, Claude listed what comes back and how each is made:{" "}
        {MADE_AS.filter((m) => by(m.id).length)
          .map((m) => `${madeLabel(m.id, by(m.id).length)}: ${by(m.id).join(", ")}`)
          .join("; ")}
        . <Link to={`/p/${encodeURIComponent(snap.project.slug)}/characters`}>Look over or change the list</Link>. It is approved with the script.
      </p>
    </div>
  );
}
