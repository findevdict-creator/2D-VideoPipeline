import React, { useEffect, useState } from "react";
import { api, type Asset, type CastCard, type CastSheet, type Drawing, type Snapshot } from "./api";
import { useConfirm, Chip, useAction } from "./ui";

const SHAPES = ["X", "A", "B", "C", "D", "E", "F", "G", "H"] as const;
const ROLES: Record<string, string> = { character: "Character", set: "Set", prop: "Prop" };

/**
 * The cast: every Grease Pencil file of a video or a project, each with the card that says
 * who it is and what it can do. A card is approved by the person before it goes on a stage.
 */
export function CastSection({ snap, story }: { snap: Snapshot; story: boolean }) {
  const cast = snap.assets.filter((a) => a.drawing);
  if (!cast.length && !story) return null;
  const waiting = cast.filter((a) => !a.drawing?.card?.approved).length;
  return (
    <section className="asset-group cast">
      <h4>
        Cast <span className="muted">· {cast.length}</span> {waiting > 0 && <Chip tone="warn">{waiting === 1 ? "1 waits for your approval" : `${waiting} wait for your approval`}</Chip>}
      </h4>
      <p className="muted small">
        Your Grease Pencil files. Each one is a character, a set or a prop. Its card says what it is called, who speaks for it, which drawings are its mouth shapes and expressions, and which saved animations it can play. Claude fills
        the cards in at the Cast stage; you can also fill them in yourself. Shots use a cast member only as its approved card describes it, so a character stays the same in every shot.
      </p>
      {!cast.length && <p className="muted">No cast yet. Drop your .blend files above: one file for each character, set or prop works best.</p>}
      <div className="cast-list">
        {cast.map((asset) => (
          <CastMember key={asset.id} asset={asset} snap={snap} />
        ))}
      </div>
    </section>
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
          </div>
          <span className="muted small">
            {asset.label} · saved with Blender {drawing.blender}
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
                  <strong>Lip-sync</strong> {card.mouth ? `${Object.keys(card.mouth.shapes).length} of 9 mouth shapes, on the layer “${card.mouth.layer}”` : "no mouth drawings named, so its mouth does not move"}
                </li>
              )}
              {card.role === "character" && (
                <li>
                  <strong>Blinks</strong> {card.blink ? "yes" : "no"}
                </li>
              )}
              <li>
                <strong>Looks</strong> {Object.keys(card.looks).length ? Object.keys(card.looks).join(", ") : "none"}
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
            {sheet && sheet.pictures.length > 1 && (
              <button className="btn btn-quiet" onClick={() => setShowAll(!showAll)}>
                {showAll ? "Hide the drawings" : `Show all ${sheet.pictures.length - 1} drawings`}
              </button>
            )}
            <span className="grow" />
            <button className="btn btn-quiet btn-danger" disabled={busy} onClick={async () => (await confirm(`Remove “${asset.label}” from this ${asset.fromShared ? "video" : "list"}? Shots that use it can no longer be built.`)) && act(() => api.deleteAsset(asset.id), "Removed")}>
              Remove
            </button>
          </div>
        </div>
      </div>
      {showAll && sheet && !editing && <Sheet sheet={sheet} card={card} />}
      {editing && card && <CardEditor asset={asset} drawing={drawing} card={card} sheet={sheet} snap={snap} onDone={() => setEditing(false)} />}
    </section>
  );
}

/** Every drawing of every layer that swaps, with the frame it is on and what the card uses it for. */
function Sheet({ sheet, card }: { sheet: CastSheet; card: CastCard | null }) {
  const layers = [...new Set(sheet.pictures.flatMap((p) => (p.layer ? [p.layer] : [])))];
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

      {character && (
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

      {c.role !== "set" && (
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
