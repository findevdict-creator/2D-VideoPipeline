import React, { useEffect, useState } from "react";
import { api, type Asset, type CastCard, type CastSheet, type Drawing, type Snapshot } from "./api";
import { useConfirm, Chip, Link, useAction } from "./ui";

const SHAPES = ["X", "A", "B", "C", "D", "E", "F", "G", "H"] as const;
const ROLES: Record<string, string> = { character: "Character", set: "Set", prop: "Prop" };

/**
 * The cast: every Grease Pencil file of a video or a project, each with the card that says
 * who it is and what it can do. A card is approved by the person before it goes on a stage.
 */
export function CastSection({ snap, story }: { snap: Snapshot; story: boolean }) {
  const cast = snap.assets.filter((a) => a.drawing);
  const drawing = snap.castDrawing;
  if (!cast.length && !story && !drawing?.cartoonShots) return null;
  const waiting = cast.filter((a) => !a.drawing?.card?.approved).length;
  return (
    <section className="asset-group cast">
      <h4>
        Cast <span className="muted">· {cast.length}</span> {waiting > 0 && <Chip tone="warn">{waiting === 1 ? "1 waits for your approval" : `${waiting} wait for your approval`}</Chip>}
      </h4>
      <p className="muted small">
        The Grease Pencil drawings cartoon shots are acted by: yours, or ones Claude drew. Each one is a character, a set or a prop. Its card says what it is called, who speaks for it, which drawings are its mouth shapes and expressions, and
        which saved animations it can play. Shots use a cast member only as its approved card describes it, so a character stays the same in every shot.
      </p>
      {!cast.length && !drawing?.drawing.length && <p className="muted">No cast yet. Drop your .blend files above, one file for each character, set or prop, or have Claude draw one below.</p>}
      {drawing?.drawing.map((d) => (
        <p key={d.runId} className="row centred small">
          <Chip tone="busy">{d.change ? "Changing" : "Drawing"}</Chip> Claude is drawing {d.name} with Grease Pencil{d.change ? " again, with your change" : ""}. It appears here for your approval when it is done.
        </p>
      ))}
      {drawing && (drawing.script.members.length > 0 || drawing.script.leftOut.length > 0) && <ScriptCast snap={snap} />}
      <div className="cast-list">
        {cast.map((asset) => (
          <CastMember key={asset.id} asset={asset} snap={snap} />
        ))}
      </div>
      {drawing && snap.project.kind === "video" && <DrawCast snap={snap} />}
    </section>
  );
}

const CAST_STATE: Record<string, string> = { have: "in the cast", waiting: "drawn, waiting for your approval", drawing: "Claude is drawing it", "to draw": "to be drawn" };

/** The cast the script names for its cartoon scenes: each one's state, with Leave out and Put back. */
export function ScriptCast({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const { members, leftOut, problems } = snap.castDrawing.script;
  const slug = snap.project.slug;
  const approved = snap.documents.script?.status === "approved" && snap.documents.bible?.status === "approved";
  // With a Characters list, who is in the cast is changed there.
  const listed = snap.characters.list.length > 0;
  return (
    <div className="card script-cast">
      <h4>{listed ? "From the Characters list" : "Named by the script"}</h4>
      {listed && (
        <p className="small">
          These are made as cartoon cast on the <Link to={`/p/${encodeURIComponent(slug)}/characters`}>Characters</Link> page. Change or take one off there.
        </p>
      )}
      <p className="muted small">
        {approved
          ? "The script names these for its cartoon scenes. Claude draws each one the video does not have, and the cartoon scenes are built once you approve them all. Leave out any you do not want drawn."
          : "The script names these for its cartoon scenes. Once the script and the style guide are approved, Claude draws each one the video does not have, and each waits for your approval. Leave out any you do not want drawn."}
      </p>
      <ul className="waiting">
        {members.map((m) => (
          <li key={m.name}>
            <strong>{m.name}</strong> <span className="muted small">({m.role}, {CAST_STATE[m.state]})</span>
            {m.after ? <span className="muted small"> Drawn after the shared part {m.after}.</span> : m.describe ? <span className="small">: {m.describe}</span> : null}
            {m.state === "to draw" && !listed && (
              <>
                {" "}
                <button className="btn btn-small" disabled={busy} onClick={() => act(() => api.leaveOutCast(slug, m.name), `${m.name} is left out and will not be drawn.`)}>
                  Leave out
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {leftOut.length > 0 && (
        <p className="muted small">
          Left out:{" "}
          {leftOut.map((m, i) => (
            <span key={m.name}>
              {i ? ", " : ""}
              {m.name}{" "}
              <button className="btn btn-small" disabled={busy} onClick={() => act(() => api.putBackCast(slug, m.name), `${m.name} is back on the list.`)}>
                Put back
              </button>
            </span>
          ))}
        </p>
      )}
      {problems.map((p) => (
        <p key={p} className="small warn">
          {p}
        </p>
      ))}
    </div>
  );
}

/** Ask Claude to draw a cast member: from a description, or after one of the video's shared 2D parts. */
function DrawCast({ snap }: { snap: Snapshot }) {
  const [busy, act] = useAction();
  const [name, setName] = useState("");
  const [role, setRole] = useState("character");
  const [brief, setBrief] = useState("");
  const [from, setFrom] = useState("");
  const parts = snap.shared.filter((s) => s.kind !== "model" && s.currentVersion > 0);
  const ready = snap.castDrawing.ready;
  const fromPart = parts.find((p) => p.name === from);
  const canDraw = ready && name.trim().length > 0 && (brief.trim().length >= 10 || Boolean(fromPart));
  return (
    <details className="card fold-card draw-cast" open={!snap.assets.some((a) => a.drawing) || undefined}>
      <summary>Have Claude draw a cast member</summary>
      {!ready ? (
        <p className="warn small">{snap.castDrawing.why} The Set-up check page says how to set it up.</p>
      ) : (
        <div className="form">
          <p className="muted small">
            {snap.project.settings.cartoon?.cast === "3d"
              ? "Claude builds it in 3D from simple shapes in the video's look, with a skeleton, eyes that blink, a jaw that follows its lines, and a few poses and moves. It joins the cast with its sheet of turnarounds and poses, and waits for your approval like a file you added."
              : "Claude draws it with Grease Pencil in the video's look, with eyes that blink, a mouth that follows its lines, and a few poses and expressions. It joins the cast with its sheet of drawings, and waits for your approval like a file you added."}
          </p>
          {parts.length > 0 && (
            <label>
              Draw it after a shared part (optional)
              <select
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (e.target.value && !name.trim()) setName(e.target.value);
                  const part = parts.find((p) => p.name === e.target.value);
                  if (part?.kind === "character") setRole("character");
                }}
              >
                <option value="">No: draw it from my description</option>
                {parts.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.kind === "character" ? "character" : "component"})
                  </option>
                ))}
              </select>
            </label>
          )}
          {fromPart && (
            <div className="row centred small">
              {fromPart.versions.at(-1)?.previewUrl && <img className="draw-cast-from" src={fromPart.versions.at(-1)!.previewUrl!} alt={fromPart.name} />}
              <span className="muted">The 2D scenes draw {fromPart.name} like this. Claude draws the same thing for cartoon shots, so the viewer sees one {fromPart.kind === "character" ? "character" : "thing"} in both.</span>
            </div>
          )}
          <div className="row wrap">
            <label>
              Name in the story
              <input value={name} maxLength={30} placeholder="Pip" onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              It is a
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {Object.entries(ROLES).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            {fromPart ? "Anything to add (optional)" : role === "set" ? "The place: what is in it, the time of day, the mood" : role === "prop" ? "What it is and how it looks" : "Who they are and how they look"}
            <textarea
              rows={3}
              maxLength={1500}
              value={brief}
              placeholder={role === "character" ? "A small, round, cheerful robot with one antenna, a teal body and big eyes. Curious and a bit clumsy." : role === "set" ? "A sunny meadow with one big tree on the left and hills behind." : "A red diamond kite with a long tail."}
              onChange={(e) => setBrief(e.target.value)}
            />
          </label>
          <div className="row">
            <button
              className="btn btn-primary"
              disabled={busy || !canDraw}
              onClick={() =>
                act(async () => {
                  await api.drawCast(snap.project.slug, { name: name.trim(), role, brief: brief.trim(), ...(from ? { from } : {}) });
                  setName("");
                  setBrief("");
                  setFrom("");
                }, `Claude is drawing ${name.trim()}`)
              }
            >
              Draw it
            </button>
          </div>
        </div>
      )}
    </details>
  );
}

function CastMember({ asset, snap }: { asset: Asset; snap: Snapshot }) {
  const confirm = useConfirm();
  const drawing = asset.drawing!;
  const card = drawing.card;
  const [busy, act] = useAction();
  const [sheet, setSheet] = useState<CastSheet>();
  const [sheetError, setSheetError] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [asking, setAsking] = useState(false);
  const [change, setChange] = useState("");
  const changing = Boolean(card && snap.castDrawing?.drawing.some((d) => d.name.toLowerCase() === card.name.toLowerCase()));
  useEffect(() => {
    let stale = false;
    api.castSheet(asset.id).then(
      (s) => !stale && setSheet(s),
      (err) => !stale && setSheetError(err instanceof Error ? err.message : String(err)),
    );
    return () => {
      stale = true;
    };
  }, [asset.id, asset.sha256]);
  const whole = sheet?.pictures.find((p) => !p.layer);
  const is3d = card?.form === "3d";
  const looks = card ? (is3d ? Object.keys(card.rig?.poses ?? {}) : Object.keys(card.looks)) : [];
  const problems = drawing.problems;
  const voiceName = (id: string) => snap.voices.clones.find((c) => c.id === id || c.chatterboxId === id)?.name ?? snap.voices.list.find((v) => v.id === id)?.name ?? id;
  return (
    <section className="card cast-card">
      <div className="cast-top">
        <div className="cast-picture">
          {whole?.url ? <img src={whole.url} alt={card?.name ?? asset.label} /> : <div className="thumb thumb-empty">{sheetError ? "No picture" : "Drawing the sheet…"}</div>}
        </div>
        <div className="cast-facts">
          <div className="row wrap centred">
            <h3>{card?.name ?? asset.label}</h3>
            {card && <Chip>{ROLES[card.role]}</Chip>}
            {card?.approved ? <Chip tone="good">Approved</Chip> : <Chip tone="warn">Not approved yet</Chip>}
            {asset.fromShared && <Chip>Shared in the project</Chip>}
            {is3d && <Chip>3D</Chip>}
            {drawing.drawn && <Chip tone="busy">{is3d ? "Built by Claude" : "Drawn by Claude"}</Chip>}
          </div>
          <span className="muted small">
            {drawing.drawn ? `Version ${drawing.drawn.version}${drawing.drawn.from ? `, drawn after the shared part ${drawing.drawn.from}` : ""}` : asset.label} · saved with Blender {drawing.blender}
            {drawing.converted ? " · converted from the older Grease Pencil format" : ""}
          </span>
          {card?.description && <p>{card.description}</p>}
          {card && card.role !== "set" && (
            <ul className="cast-can">
              {card.role === "character" && (
                <li>
                  <strong>Voice</strong> {card.voice ? voiceName(card.voice) : "the narrator's"}
                </li>
              )}
              {card.role === "character" && (
                <li>
                  <strong>Lip-sync</strong> {is3d ? (card.rig?.mouth ? `its ${card.rig.mouth.kind === "rotate" ? "jaw" : "mouth"} opens with the words` : "no mouth, so it does not talk") : card.mouth ? `${Object.keys(card.mouth.shapes).length} of 9 mouth shapes, on the layer “${card.mouth.layer}”` : "no mouth drawings named, so its mouth does not move"}
                </li>
              )}
              {card.role === "character" && (
                <li>
                  <strong>Blinks</strong> {(is3d ? card.rig?.blink : card.blink) ? "yes" : "no"}
                </li>
              )}
              <li>
                <strong>{is3d ? "Poses" : "Looks"}</strong> {looks.length ? looks.join(", ") : "none"}
              </li>
              <li>
                <strong>Animations</strong> {Object.keys(card.moves).length ? Object.keys(card.moves).join(", ") : "none"}
              </li>
            </ul>
          )}
          {card?.role === "set" && (
            <ul className="cast-can">
              <li>
                <strong>Places to stand</strong> {card.spots.length ? card.spots.map((s) => s.name).join(", ") : "left, centre and right"}
              </li>
            </ul>
          )}
          {sheetError && <p className="warn small">{sheetError}</p>}
          {drawing.warnings.map((w) => (
            <p key={w} className="warn small">
              {w}
            </p>
          ))}
          {problems.length > 0 && (
            <ul className="waiting">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="row wrap">
            {card && !card.approved && (
              <button className="btn btn-primary" disabled={busy || problems.length > 0} onClick={() => act(() => api.approveCard(asset.id), "Approved")}>
                Approve
              </button>
            )}
            {card?.approved && (
              <button className="btn btn-quiet" disabled={busy} onClick={() => act(() => api.approveCard(asset.id, false))}>
                Take the approval back
              </button>
            )}
            {card && (
              <button className="btn" onClick={() => setEditing(!editing)}>
                {editing ? "Close the card" : "Edit the card"}
              </button>
            )}
            {drawing.drawn && (
              <button className="btn" disabled={changing} onClick={() => setAsking(!asking)}>
                {changing ? (card?.form === "3d" ? "Claude is building it again…" : "Claude is drawing it again…") : "Ask for a change"}
              </button>
            )}
            {sheet && sheet.pictures.length > 1 && (
              <button className="btn btn-quiet" onClick={() => setShowAll(!showAll)}>
                {showAll ? (card?.form === "3d" ? "Hide the sheets" : "Hide the drawings") : card?.form === "3d" ? `Show all ${sheet.pictures.length - 1} sheets` : `Show all ${sheet.pictures.length - 1} drawings`}
              </button>
            )}
            <span className="grow" />
            <button className="btn btn-quiet btn-danger" disabled={busy} onClick={async () => (await confirm(`Remove “${asset.label}” from this ${asset.fromShared ? "video" : "list"}? Shots that use it can no longer be built.`)) && act(() => api.deleteAsset(asset.id), "Removed")}>
              Remove
            </button>
          </div>
        </div>
      </div>
      {asking && drawing.drawn && (
        <div className="form">
          <label>
            What should change in the drawing
            <textarea rows={2} value={change} placeholder="Make the scarf red and the eyes a little bigger." onChange={(e) => setChange(e.target.value)} />
          </label>
          <div className="row">
            <button
              className="btn btn-primary"
              disabled={busy || change.trim().length < 3}
              onClick={() =>
                act(async () => {
                  await api.redrawCast(asset.id, change.trim());
                  setChange("");
                  setAsking(false);
                }, `Claude is drawing ${card?.name ?? asset.label} again`)
              }
            >
              Draw it again
            </button>
            <span className="muted small">The new version takes the place of this one and waits for your approval again. Shots that use it are rendered again.</span>
          </div>
        </div>
      )}
      {showAll && sheet && !editing && <Sheet sheet={sheet} card={card} />}
      {editing && card && <CardEditor asset={asset} drawing={drawing} card={card} sheet={sheet} snap={snap} onDone={() => setEditing(false)} />}
    </section>
  );
}

/** Every drawing of every layer that swaps, with the frame it is on and what the card uses it for. */
function Sheet({ sheet, card }: { sheet: CastSheet; card: CastCard | null }) {
  const layers = [...new Set(sheet.pictures.flatMap((p) => (p.layer ? [p.layer] : [])))];
  if (card?.form === "3d")
    return (
      <div className="cast-sheet">
        <div className="cast-tiles">
          {sheet.pictures.slice(1).map((p) => (
            <figure key={p.url ?? p.caption} className="cast-tile">
              {p.url && <img src={p.url} alt={p.caption} loading="lazy" />}
              <figcaption>{p.caption}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    );
  const use = (layer: string, frame: number) => {
    const uses: string[] = [];
    if (card?.mouth?.layer === layer) for (const [shape, f] of Object.entries(card.mouth.shapes)) if (f === frame) uses.push(`mouth ${shape}`);
    if (card?.blink?.layer === layer) {
      if (card.blink.open === frame) uses.push("eyes open");
      if (card.blink.shut === frame) uses.push("eyes shut");
    }
    for (const [name, picks] of Object.entries(card?.looks ?? {})) if (picks[layer] === frame) uses.push(name);
    return uses;
  };
  return (
    <div className="cast-sheet">
      {layers.map((layer) => (
        <div key={layer}>
          <strong className="small">Layer “{layer}”</strong>
          <div className="cast-tiles">
            {sheet.pictures
              .filter((p) => p.layer === layer)
              .map((p) => (
                <figure key={p.frame} className="cast-tile">
                  {p.url && <img src={p.url} alt={p.caption} loading="lazy" />}
                  <figcaption>
                    frame {p.frame}
                    {use(layer, p.frame!).map((u) => (
                      <Chip key={u} tone="busy">
                        {u}
                      </Chip>
                    ))}
                  </figcaption>
                </figure>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

interface LookRow {
  name: string;
  layer: string;
  frame: number;
}
interface MoveRow {
  name: string;
  action: string;
  loop: boolean;
  about: string;
}

/** The card as a form. Saving a change that alters what the member is or does takes its approval back. */
function CardEditor({ asset, drawing, card, sheet, snap, onDone }: { asset: Asset; drawing: Drawing; card: CastCard; sheet?: CastSheet; snap: Snapshot; onDone: () => void }) {
  const [busy, act] = useAction();
  const [c, setC] = useState<CastCard>(card);
  const [looks, setLooks] = useState<LookRow[]>(() => Object.entries(card.looks).flatMap(([name, picks]) => Object.entries(picks).map(([layer, frame]) => ({ name, layer, frame }))));
  const [moves, setMoves] = useState<MoveRow[]>(() => Object.entries(card.moves).map(([name, m]) => ({ name, ...m })));
  const object = drawing.objects.find((o) => o.name === c.object) ?? drawing.objects[0];
  const swaps = object?.swaps ?? [];
  const framesOf = (layer: string) => swaps.find((s) => s.layer === layer)?.frames ?? [];
  const picture = (layer: string, frame: number) => sheet?.pictures.find((p) => p.layer === layer && p.frame === frame)?.url ?? undefined;
  const set = (patch: Partial<CastCard>) => setC({ ...c, ...patch });
  const character = c.role === "character";

  const save = (approve: boolean) =>
    act(async () => {
      const lookMap: Record<string, Record<string, number>> = {};
      for (const row of looks) if (row.name.trim() && row.layer) (lookMap[row.name.trim()] ??= {})[row.layer] = row.frame;
      const moveMap = Object.fromEntries(moves.filter((m) => m.name.trim() && m.action).map((m) => [m.name.trim(), { action: m.action, loop: m.loop, about: m.about }]));
      await api.saveCard(asset.id, { ...c, looks: lookMap, moves: moveMap, mouth: character ? c.mouth : null, blink: character ? c.blink : null }, approve);
      onDone();
    }, approve ? "Saved and approved" : "Saved");

  const FramePick = ({ layer, value, onChange, none }: { layer: string; value: number | undefined; onChange: (frame: number | undefined) => void; none?: string }) => (
    <span className="frame-pick">
      {value !== undefined && picture(layer, value) && <img src={picture(layer, value)} alt="" />}
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}>
        {none !== undefined && <option value="">{none}</option>}
        {framesOf(layer).map((f) => (
          <option key={f} value={f}>
            frame {f}
          </option>
        ))}
      </select>
    </span>
  );

  return (
    <div className="form cast-editor">
      <div className="row wrap">
        <label>
          Name in the story
          <input value={c.name} maxLength={30} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label>
          It is a
          <select value={c.role} onChange={(e) => set({ role: e.target.value as CastCard["role"] })}>
            {Object.entries(ROLES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {drawing.objects.length > 1 && (
          <label>
            Object in the file
            <select value={c.object} onChange={(e) => set({ object: e.target.value })}>
              {drawing.objects.map((o) => (
                <option key={o.name} value={o.name}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {c.role !== "set" && (
          <>
            <label className="narrow">
              Height (m)
              <input type="number" min={0.05} max={50} step={0.1} value={c.height ?? ""} placeholder="as drawn" onChange={(e) => set({ height: e.target.value === "" ? undefined : Number(e.target.value) })} />
            </label>
            <label>
              Drawn facing
              <select value={c.facing} onChange={(e) => set({ facing: e.target.value as CastCard["facing"] })}>
                <option value="right">right</option>
                <option value="left">left</option>
                <option value="front">the viewer</option>
              </select>
            </label>
          </>
        )}
        {character && (
          <label>
            Voice
            <select value={c.voice} onChange={(e) => set({ voice: e.target.value })}>
              <option value="">The narrator's voice</option>
              {snap.voices.clones.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} (your voice)
                </option>
              ))}
              {snap.voices.list.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.accent}, {v.gender})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label>
        {character ? "Who this is and how they talk" : "What this is"}
        <textarea rows={2} maxLength={600} value={c.description} onChange={(e) => set({ description: e.target.value })} />
      </label>

      {character && c.form !== "3d" && (
        <fieldset>
          <legend>Mouth, for lip-sync</legend>
          <div className="row wrap">
            <label>
              Layer with the mouth drawings
              <select value={c.mouth?.layer ?? ""} onChange={(e) => set({ mouth: e.target.value ? { layer: e.target.value, shapes: {} } : null })}>
                <option value="">None: the mouth does not move</option>
                {swaps.map((s) => (
                  <option key={s.layer} value={s.layer}>
                    {s.layer} ({s.frames.length} drawings)
                  </option>
                ))}
              </select>
            </label>
          </div>
          {c.mouth && (
            <div className="mouth-grid">
              {SHAPES.map((shape) => (
                <label key={shape} title={sheet?.mouthGuide[shape]}>
                  <span>
                    <strong>{shape}</strong> <span className="muted small">{sheet?.mouthGuide[shape] ?? ""}</span>
                  </span>
                  <FramePick
                    layer={c.mouth!.layer}
                    value={c.mouth!.shapes[shape]}
                    none="not drawn"
                    onChange={(frame) => {
                      const shapes = { ...c.mouth!.shapes };
                      if (frame === undefined) delete shapes[shape];
                      else shapes[shape] = frame;
                      set({ mouth: { layer: c.mouth!.layer, shapes } });
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          <p className="muted small">A shape that is not drawn falls back to the nearest one that is. With only a shut and an open mouth, the mouth still follows the words.</p>
          <div className="row wrap">
            <label>
              Layer with the eyes, for blinking
              <select value={c.blink?.layer ?? ""} onChange={(e) => set({ blink: e.target.value ? { layer: e.target.value, open: framesOf(e.target.value)[0]!, shut: framesOf(e.target.value).at(-1)! } : null })}>
                <option value="">None: it does not blink</option>
                {swaps.map((s) => (
                  <option key={s.layer} value={s.layer}>
                    {s.layer}
                  </option>
                ))}
              </select>
            </label>
            {c.blink && (
              <>
                <label>
                  Open
                  <FramePick layer={c.blink.layer} value={c.blink.open} onChange={(f) => f !== undefined && set({ blink: { ...c.blink!, open: f } })} />
                </label>
                <label>
                  Shut
                  <FramePick layer={c.blink.layer} value={c.blink.shut} onChange={(f) => f !== undefined && set({ blink: { ...c.blink!, shut: f } })} />
                </label>
              </>
            )}
          </div>
        </fieldset>
      )}

      {c.role !== "set" && c.form !== "3d" && (
        <fieldset>
          <legend>Looks: poses and expressions a shot can ask for</legend>
          {looks.map((row, i) => (
            <div key={i} className="row wrap centred">
              <label>
                Name
                <input value={row.name} placeholder="happy" onChange={(e) => setLooks(looks.map((r, n) => (n === i ? { ...r, name: e.target.value.toLowerCase() } : r)))} />
              </label>
              <label>
                Layer
                <select value={row.layer} onChange={(e) => setLooks(looks.map((r, n) => (n === i ? { ...r, layer: e.target.value, frame: framesOf(e.target.value)[0] ?? 0 } : r)))}>
                  {swaps.map((s) => (
                    <option key={s.layer} value={s.layer}>
                      {s.layer}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Drawing
                <FramePick layer={row.layer} value={row.frame} onChange={(f) => f !== undefined && setLooks(looks.map((r, n) => (n === i ? { ...r, frame: f } : r)))} />
              </label>
              <button className="link danger" onClick={() => setLooks(looks.filter((_, n) => n !== i))}>
                Remove
              </button>
            </div>
          ))}
          {swaps.length ? (
            <button className="btn btn-small" onClick={() => setLooks([...looks, { name: "", layer: swaps[0]!.layer, frame: swaps[0]!.frames[0]! }])}>
              Add a look
            </button>
          ) : (
            <p className="muted small">This file has no layer with more than one drawing, so there is nothing to switch.</p>
          )}
          <p className="muted small">A look that changes two layers, such as the eyes and an arm, is two rows with the same name.</p>
        </fieldset>
      )}

      {c.role !== "set" && (
        <fieldset>
          <legend>Animations saved in the file</legend>
          {moves.map((row, i) => (
            <div key={i} className="row wrap centred">
              <label>
                Name
                <input value={row.name} placeholder="wave" onChange={(e) => setMoves(moves.map((r, n) => (n === i ? { ...r, name: e.target.value.toLowerCase() } : r)))} />
              </label>
              <label>
                Action
                <select value={row.action} onChange={(e) => setMoves(moves.map((r, n) => (n === i ? { ...r, action: e.target.value } : r)))}>
                  {drawing.actions.map((a) => (
                    <option key={a.name} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input type="checkbox" checked={row.loop} onChange={(e) => setMoves(moves.map((r, n) => (n === i ? { ...r, loop: e.target.checked } : r)))} />
                <span>Loops</span>
              </label>
              <label className="grow">
                What it is
                <input value={row.about} maxLength={120} placeholder="raises the right arm and waves twice" onChange={(e) => setMoves(moves.map((r, n) => (n === i ? { ...r, about: e.target.value } : r)))} />
              </label>
              <button className="link danger" onClick={() => setMoves(moves.filter((_, n) => n !== i))}>
                Remove
              </button>
            </div>
          ))}
          {drawing.actions.length ? (
            <button className="btn btn-small" onClick={() => setMoves([...moves, { name: "", action: drawing.actions[0]!.name, loop: false, about: "" }])}>
              Add an animation
            </button>
          ) : (
            <p className="muted small">This file has no saved animation. Shots can still move, turn and place it.</p>
          )}
        </fieldset>
      )}

      {sheet && <Sheet sheet={sheet} card={c} />}
      <div className="row">
        <button className="btn btn-primary" disabled={busy} onClick={() => save(true)}>
          Save and approve
        </button>
        <button className="btn" disabled={busy} onClick={() => save(false)}>
          Save
        </button>
        <button className="btn btn-quiet" onClick={onDone}>
          Cancel
        </button>
      </div>
    </div>
  );
}
