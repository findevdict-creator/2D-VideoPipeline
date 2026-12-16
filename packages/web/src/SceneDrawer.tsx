import React, { useCallback, useEffect, useState } from "react";
import { SceneStyle } from "./MixedStyles";
import { api, settingsApi, type Keyframes, type SceneDetail, type Snapshot } from "./api";
import { SettingsForm } from "./Settings";
import { RunLog } from "./RunLog";
import { VersionCompare } from "./VersionCompare";
import { useConfirm, ago, Chip, closedMidRun, duration, NotesBox, RUN_STATUS, SCENE_STATUS, TYPE_NAME, useAction } from "./ui";

/** One scene, opened: watch it, approve it or say what to change, and see how it got here. */
export function SceneDrawer({ sceneId, snapshot, refreshKey, onClose, onOpen }: { sceneId: string; snapshot: Snapshot; refreshKey: number; onClose: () => void; onOpen?: (sceneId: string) => void }) {
  const confirm = useConfirm();
  const [scene, setScene] = useState<SceneDetail>();
  const [busy, act] = useAction();
  const [asking, setAsking] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  const [comparing, setComparing] = useState(false);

  const load = useCallback(() => act(async () => setScene(await api.scene(sceneId))), [act, sceneId]);
  useEffect(() => {
    void load();
  }, [load, refreshKey]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!scene) return <aside className="drawer" />;
  const status = SCENE_STATUS[scene.status] ?? { label: scene.status, tone: "quiet" };
  const version = scene.versions.find((v) => v.version === shown) ?? scene.current;
  const viewingOld = Boolean(version && scene.current && version.version !== scene.current.version);
  const run = scene.runs[0];
  const working = scene.status === "in_production";
  const planning = !scene.current;
  const order = snapshot.scenes.map((s) => s.id);
  const first = order[0] === scene.id;
  const last = order.at(-1) === scene.id;
  const stageIsScenes = snapshot.project.stage === "scenes" || snapshot.project.stage === "assembly";
  // The next scene waiting for a review, after this one in the video, or from the start again.
  const at = order.indexOf(scene.id);
  const waiting = snapshot.scenes.filter((s) => s.status === "needs_review" && s.id !== scene.id);
  const next = waiting.find((s) => order.indexOf(s.id) > at) ?? waiting[0];
  const approve = async () => {
    if ((await act(() => api.approveScene(scene.id), "Approved")) && next && onOpen) onOpen(next.id);
  };

  return (
    <aside className="drawer" aria-label={`Scene ${scene.label}`}>
      {comparing && scene.versions.length > 1 && <VersionCompare scene={scene} working={working} onClose={() => setComparing(false)} onChanged={load} />}
      <div className="drawer-head">
        <div>
          <div className="muted small">
            Scene {scene.label} · {TYPE_NAME[scene.type] ?? scene.type}
            {scene.version ? ` · version ${scene.version}` : ""}
          </div>
          <h2>{scene.title}</h2>
        </div>
        <Chip tone={status.tone}>{status.label}</Chip>
        {next && onOpen && (
          <button className="btn btn-small" onClick={() => onOpen(next.id)} title={`Scene ${next.label}: ${next.title}`}>
            Next to review →
          </button>
        )}
        <button className="btn btn-quiet" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>

      <div className="drawer-body">
        {scene.reason && <p className={`notice ${scene.status === "failed" ? "notice-bad" : ""}`}>{scene.reason}</p>}

        {version?.reviewUrl ? (
          <video key={version.reviewUrl} className="player" src={version.reviewUrl} controls />
        ) : version?.stills.length ? (
          <img className="player" src={version.stills[0]!.url!} alt="" />
        ) : (
          <div className="player player-empty">{working ? "Being built…" : "Nothing rendered yet"}</div>
        )}
        {version && version.stills.length > 0 && (
          <div className="stills">
            {version.stills.map((s) => (
              <a key={s.frame} href={s.url!} target="_blank" rel="noreferrer" title={`Frame ${s.frame}`}>
                <img src={s.url!} alt={`Frame ${s.frame}`} />
              </a>
            ))}
          </div>
        )}
        <Compare scene={scene} still={version?.stills.at(-1)?.url ?? null} />
        {viewingOld && <p className="notice">You are looking at version {version!.version}. The current one is version {scene.current!.version}.</p>}

        {/* What you can do */}
        {planning ? (
          <PlanForm scene={scene} types={snapshot.sceneTypes} locked={stageIsScenes || working} onSaved={load} />
        ) : (
          <div className="actions">
            {scene.status === "needs_review" && !asking && (
              <>
                <button className="btn btn-primary" disabled={busy} onClick={approve} title={next ? "Approve, then open the next scene waiting for you" : undefined}>
                  {next ? "Approve and go to the next" : "Approve this scene"}
                </button>
                <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
                  Ask for changes
                </button>
              </>
            )}
            {scene.status === "approved" && !asking && (
              <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
                Ask for changes
              </button>
            )}
            {scene.status === "failed" && (
              <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.buildScene(scene.id))}>
                {closedMidRun(run) ? "Continue building" : "Build it again"}
              </button>
            )}
            {scene.engineSwitch && scene.status !== "in_production" ? (
              <button className="btn btn-primary" disabled={busy} onClick={() => act(() => settingsApi.switchEngine(scene.id), `Claude is building this scene again for ${scene.engineSwitch}`)}>
                Build it again for {scene.engineSwitch}
              </button>
            ) : (
              (scene.status === "stale" || scene.status === "rendered") && (
                <button className="btn btn-primary" disabled={busy} onClick={() => act(() => api.renderScene(scene.id))}>
                  Render it again
                </button>
              )
            )}
            {(scene.status === "stale" || scene.status === "failed") && scene.current?.hasClip && !asking && (
              <button className="btn" disabled={busy} onClick={() => setAsking(true)}>
                Ask for changes
              </button>
            )}
            {working && run && (
              <button className="btn" disabled={busy} onClick={() => act(() => api.cancelRun(run.id))}>
                Stop this run
              </button>
            )}
            {asking && (
              <NotesBox
                label="Send to Claude"
                placeholder="What should change? For example: make the satellite larger, and bring the label in when the narrator says “atomic clock”."
                busy={busy}
                onCancel={() => setAsking(false)}
                onSend={async (notes) => {
                  if (await act(() => api.reviseScene(scene.id, notes))) setAsking(false);
                }}
              />
            )}
          </div>
        )}

        <h4>{scene.lines.length ? "Lines" : "Narration"} {version?.durationSec ? <span className="muted small">· {duration(version.durationSec)}</span> : null}</h4>
        {scene.lines.length ? (
          <ul className="lines">
            {scene.lines.map((line, i) => (
              <li key={i}>
                <strong>{line.speaker}</strong>
                {line.mood ? <span className="muted small"> ({line.mood})</span> : null}
                <span className="narration">{line.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="narration">{scene.narration}</p>
        )}
        {scene.visualIdea && (
          <>
            <h4>What the viewer sees</h4>
            <p>{scene.spec?.visual.description || scene.visualIdea}</p>
          </>
        )}
        {(scene.transition !== "cut" || scene.endsOn) && (
          <>
            <h4>How the picture joins</h4>
            <p className="small">
              <strong>Starts:</strong>{" "}
              {scene.startsFrom
                ? `${scene.transition === "match" ? "on the last frame of" : "in the same picture as"} ${scene.startsFrom.label} ${scene.startsFrom.title}${scene.transition === "match" ? ", which reshapes into this one" : ", and carries on"}. No fade in.${scene.startsFrom.waiting ? " It is built once that scene is." : ""}`
                : scene.transition !== "cut"
                  ? "the plan asks for the picture to carry on, but the scene before is of another kind, so this one starts a new picture."
                  : "a new picture."}
            </p>
            {scene.startsFrom?.endsOn && (
              <p className="small muted">
                {scene.startsFrom.label} ends on: {scene.startsFrom.endsOn}
              </p>
            )}
            {scene.endsOn && (
              <p className="small">
                <strong>Ends on:</strong> {scene.endsOn}
              </p>
            )}
          </>
        )}
        {scene.sources.length > 0 && (
          <>
            <h4>Where its facts come from</h4>
            <ul className="small">
              {scene.sources.map((s, i) => (
                <li key={i}>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.label}, page {s.page}
                    </a>
                  ) : (
                    `${s.label}, page ${s.page}`
                  )}
                  {s.note ? `: ${s.note}` : ""}
                </li>
              ))}
            </ul>
          </>
        )}
        {version && version.checkProblems.length > 0 && (
          <>
            <h4>Problems found by the check</h4>
            <ul className="problems">
              {version.checkProblems.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </>
        )}
        {version && version.checkNotes.length > 0 && (
          <>
            <h4>Worth knowing</h4>
            <ul className="notes">
              {version.checkNotes.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </>
        )}
        {scene.reviews.length > 0 && (
          <>
            <h4>Your reviews</h4>
            <ul className="history">
              {scene.reviews.map((r) => (
                <li key={r.id}>
                  <Chip tone={r.decision === "approve" ? "good" : "warn"}>{r.decision === "approve" ? "Approved" : "Asked for changes"}</Chip>
                  <span className="muted small">
                    version {r.targetVersion} · {ago(r.createdAt)}
                  </span>
                  {r.notes && <div>{r.notes}</div>}
                </li>
              ))}
            </ul>
          </>
        )}

        {scene.versions.length > 1 && (
          <>
            <h4>
              Versions{" "}
              <button className="link" onClick={() => setComparing(true)}>
                Compare two side by side
              </button>
            </h4>
            <ul className="history">
              {scene.versions.map((v) => (
                <li key={v.id}>
                  <button className="link" onClick={() => setShown(v.version)}>
                    Version {v.version}
                  </button>
                  {v.version === scene.version && <Chip>Current</Chip>}
                  {v.version === scene.approvedVersion && <Chip tone="good">Approved</Chip>}
                  <span className="muted small">{ago(v.createdAt)}</span>
                  {v.version !== scene.version && v.hasClip && !working && (
                    <button className="link" disabled={busy} onClick={() => act(() => api.rollbackScene(scene.id, v.version), `Back on version ${v.version}`)}>
                      Go back to this version
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <details className="drawer-more">
          <summary>Style, references and place in the video</summary>
          <References scene={scene} snapshot={snapshot} onChanged={load} />
          <SceneStyle snap={snapshot} sceneId={scene.id} />
          <h4>Place in the video</h4>
          <div className="row wrap centred">
            <button className="btn" disabled={busy || working || first} onClick={() => act(async () => (await api.moveScene(scene.id, "earlier"), load()))} title="Play this scene one place earlier">
              ↑ Move earlier
            </button>
            <button className="btn" disabled={busy || working || last} onClick={() => act(async () => (await api.moveScene(scene.id, "later"), load()))} title="Play this scene one place later">
              ↓ Move later
            </button>
            <span className="grow" />
            <button
              className="btn btn-danger"
              disabled={busy || working || order.length < 2}
              onClick={async () => {
                const built = scene.current ? " Everything built for it is deleted too." : "";
                if (!(await confirm(`Delete scene ${scene.label}, “${scene.title}”?${built} This cannot be undone.`))) return;
                void act(async () => {
                  await api.deleteScene(scene.id);
                  onClose();
                }, "Scene deleted");
              }}
            >
              Delete this scene
            </button>
          </div>
          <p className="muted small">
            Moving or deleting a scene builds nothing again: every scene keeps its own clip and narration, and the scenes are renumbered. A preview or final video made before the change is marked as out of date until you make it again.
          </p>
        </details>

        <details className="drawer-more">
          <summary>Settings for this scene{scene.engine ? ` · drawn with ${scene.engine}` : ""}</summary>
          <p className="muted small">A scene can have its own {scene.engine ? "3D engine, Blender quality, " : ""}voice, captions and entrance. Only what applies to this scene is listed.</p>
          <SettingsForm level="scene" id={scene.id} tab={scene.engine ? "scenes" : "voice"} onChanged={load} />
        </details>

        {/* What only matters when something looks wrong: how Claude built it, its cues, its run and its code. Open by itself when the scene failed. */}
        <details className="drawer-more" open={scene.status === "failed"}>
          <summary>Technical details</summary>
          {version?.summary && (
            <>
              <h4>What Claude says it built</h4>
              <p>{version.summary}</p>
            </>
          )}
          {scene.spec && scene.spec.cues.length > 0 && (
            <>
              <h4>Cues</h4>
              <table className="table">
                <tbody>
                  {scene.spec.cues.map((c) => (
                    <tr key={c.id}>
                      <td className="nowrap">“{c.phrase}”</td>
                      <td>{c.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {scene.spec && scene.spec.sfx.length > 0 && (
            <>
              <h4>
                Sound effects {!snapshot.project.settings.sfx.enabled && <span className="muted small">· switched off for this video on the Style guide page</span>}
              </h4>
              <table className="table">
                <tbody>
                  {scene.spec.sfx.map((s, i) => {
                    const cue = scene.spec!.cues.find((c) => c.id === s.at.cue);
                    // A described sound is kept by its words; its copy under Assets says where it came from.
                    const made = s.describe ? snapshot.assets.find((a) => a.sound && a.sound.describe.trim().toLowerCase() === s.describe!.trim().toLowerCase()) : undefined;
                    const sounds = snapshot.sounds;
                    return (
                      <tr key={i}>
                        <td>
                          {s.describe ? `“${s.describe}”` : (s.sound ?? snapshot.assets.find((a) => a.id === s.assetId)?.label ?? "a sound file")}
                          {s.describe && (
                            <div className="muted small">
                              {made?.sound
                                ? made.sound.source === "freesound"
                                  ? <>From Freesound, public domain: {made.sound.url ? <a href={made.sound.url} target="_blank" rel="noreferrer">{made.sound.madeBy}</a> : made.sound.madeBy}</>
                                  : <>Made by {made.sound.madeBy}{made.sound.synced ? ", following the picture" : ""}</>
                                : sounds.ready
                                  ? `Not made yet. ${sounds.modelReady ? sounds.engineName : "Freesound"} is asked the next time this scene is rendered or the video is put together.`
                                  : "Left out: no sound model is installed and there is no Freesound key. See Sound on the Style guide page."}
                              {made?.sound && made.url && <audio className="audio" src={made.url} controls preload="none" />}
                              {made?.sound && (
                                <button className="link" disabled={busy} onClick={() => act(() => api.soundAgain(made.sound!.key), "The next render makes another one")}>
                                  {made.sound.source === "freesound" ? "Take another one" : "Make another one"}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td>{s.sync && made?.sound?.synced ? "with the picture, from the scene's start" : cue ? `as the narrator says “${cue.phrase}”` : `${s.at.sec ?? 0} s into the scene`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}

          {run && (
            <>
              <h4>
                Latest run <Chip tone={RUN_STATUS[run.status]?.tone}>{RUN_STATUS[run.status]?.label ?? run.status}</Chip>
              </h4>
              <RunLog runId={run.id} live={run.status === "queued" || run.status === "running"} />
            </>
          )}

          {scene.code && (
            <details>
              <summary>Scene code</summary>
              <pre className="code">{scene.code}</pre>
            </details>
          )}
          {scene.spec && (
            <details>
              <summary>Scene spec</summary>
              <pre className="code">{JSON.stringify(scene.spec, null, 2)}</pre>
            </details>
          )}
        </details>
      </div>
    </aside>
  );
}

const ROLE_TAKES: Record<string, string> = { style: "the look", layout: "the composition", motion: "the motion" };
const clock = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, "0")}`;

/** The reference the scene was built after, next to the scene as it is now, so you can judge how well it was followed. */
function Compare({ scene, still }: { scene: SceneDetail; still: string | null }) {
  const ref = scene.references.find((r) => r.pictureUrl && r.role === "layout") ?? scene.references.find((r) => r.pictureUrl);
  if (!ref?.pictureUrl || !still) return null;
  return (
    <div className="compare">
      <figure>
        <img src={ref.pictureUrl} alt="" />
        <figcaption>
          Reference: {ref.label}
          {ref.atSec != null ? ` at ${clock(ref.atSec)}` : ""} · for {ROLE_TAKES[ref.role] ?? ref.role}
        </figcaption>
      </figure>
      <figure>
        <img src={still} alt="" />
        <figcaption>This scene, at its end</figcaption>
      </figure>
    </div>
  );
}

/** Pictures and clips you want this one scene to follow. */
function References({ scene, snapshot, onChanged }: { scene: SceneDetail; snapshot: Snapshot; onChanged: () => void }) {
  const [busy, act] = useAction();
  const [adding, setAdding] = useState(false);
  const [assetId, setAssetId] = useState("");
  const [role, setRole] = useState("layout");
  const [note, setNote] = useState("");
  const [atSec, setAtSec] = useState<number | null>(null);
  const [frames, setFrames] = useState<Keyframes>();
  const candidates = snapshot.assets.filter((a) => a.kind === "image" || a.kind === "video");
  const asset = candidates.find((a) => a.id === assetId);

  useEffect(() => {
    setFrames(undefined);
    setAtSec(null);
    if (asset?.kind !== "video") return;
    let live = true;
    api.keyframes(asset.id).then((k) => live && setFrames(k), () => undefined);
    return () => {
      live = false;
    };
  }, [asset?.id, asset?.kind]);

  const save = async () => {
    if (await act(() => api.setSceneReference(scene.id, { assetId, role, note: note.trim(), atSec }), "Attached")) {
      setAdding(false);
      setAssetId("");
      setNote("");
      onChanged();
    }
  };
  if (!candidates.length && !scene.references.length) return null;
  return (
    <>
      <h4>References for this scene</h4>
      {scene.references.length > 0 && (
        <ul className="refs">
          {scene.references.map((r) => (
            <li key={r.assetId}>
              {r.pictureUrl ? <img src={r.pictureUrl} alt="" /> : <span className="ref-empty" />}
              <div className="grow">
                <strong>{r.label}</strong>
                <span className="muted small">
                  {" "}
                  · for {ROLE_TAKES[r.role] ?? r.role}
                  {r.atSec != null ? ` · the moment at ${clock(r.atSec)}` : ""}
                </span>
                {r.note && <div className="small">{r.note}</div>}
              </div>
              <button className="link danger" disabled={busy} onClick={async () => (await act(() => api.setSceneReference(scene.id, { assetId: r.assetId, role: null }))) && onChanged()}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="form">
          <label>
            Picture or clip
            <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">Choose one of the project's files</option>
              {candidates.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} ({a.kind})
                </option>
              ))}
            </select>
          </label>
          {asset?.kind === "video" && (
            <div>
              <span className="small">Which moment? {frames ? "One frame of each shot is shown." : "Finding the shots…"}</span>
              {frames && (
                <div className="keyframes">
                  {frames.keyframes.map((k) => (
                    <button key={k.index} className={`keyframe ${atSec === k.atSec ? "keyframe-on" : ""}`} onClick={() => setAtSec(atSec === k.atSec ? null : k.atSec)} title={`Shot from ${clock(k.shotStartSec)} to ${clock(k.shotEndSec)}`}>
                      {k.url && <img src={k.url} alt={`Frame at ${clock(k.atSec)}`} />}
                      <span>{clock(k.atSec)}</span>
                    </button>
                  ))}
                </div>
              )}
              <span className="muted small">{atSec === null ? "No frame chosen: Claude looks at the whole clip." : `Claude builds this scene after the frame at ${clock(atSec)}.`}</span>
            </div>
          )}
          <label>
            Follow it for
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="layout">the composition: what is where, and how large</option>
              <option value="style">the look: colours and line</option>
              <option value="motion">the motion: how things move</option>
            </select>
          </label>
          <label>
            Anything to add
            <input value={note} placeholder="For example: same arrangement, but with our satellite instead of the rocket" onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="row">
            <button className="btn btn-primary" disabled={busy || !assetId} onClick={save}>
              Attach to this scene
            </button>
            <button className="btn btn-quiet" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        candidates.length > 0 && (
          <button className="link" onClick={() => setAdding(true)}>
            Attach a reference
          </button>
        )
      )}
      <p className="muted small">
        A reference is a direction, not something to copy. Claude follows it the next time it builds this scene{scene.current ? ": use “Ask for changes” to have it rebuilt." : "."}
      </p>
    </>
  );
}

/** Before a scene is built, its plan can be edited by hand. */
function PlanForm({ scene, types, locked, onSaved }: { scene: SceneDetail; types: Snapshot["sceneTypes"]; locked: boolean; onSaved: () => void }) {
  const [busy, act] = useAction();
  const [title, setTitle] = useState(scene.title);
  const [narration, setNarration] = useState(scene.narration);
  const [visualIdea, setVisualIdea] = useState(scene.visualIdea);
  const [type, setType] = useState<string>(scene.type);
  const [endsOn, setEndsOn] = useState(scene.endsOn);
  const [transition, setTransition] = useState<string>(scene.transition);
  const changed = title !== scene.title || narration !== scene.narration || visualIdea !== scene.visualIdea || type !== scene.type || endsOn !== scene.endsOn || transition !== scene.transition;
  const words = narration.split(/\s+/).filter(Boolean).length;
  return (
    <div className="form">
      <label>
        Title
        <input value={title} disabled={locked} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        <span>
          Narration <span className="muted small">· {words} words, about {duration((words / 150) * 60)}</span>
        </span>
        <textarea rows={4} value={narration} disabled={locked} onChange={(e) => setNarration(e.target.value)} />
      </label>
      <label>
        What the viewer sees
        <textarea rows={2} value={visualIdea} disabled={locked} onChange={(e) => setVisualIdea(e.target.value)} />
      </label>
      <label>
        How its picture starts
        <select value={transition} disabled={locked} onChange={(e) => setTransition(e.target.value)}>
          <option value="cut">Cut: a new picture</option>
          <option value="continue">Continue: the picture of the scene before carries on</option>
          <option value="match">Match: the last frame of the scene before reshapes into this one</option>
        </select>
        {transition !== "cut" && <span className="muted small">The scene before must be made the same way. This scene is then built after it, from its last frame, and opens without a fade.</span>}
      </label>
      <label>
        What it ends on
        <textarea rows={2} value={endsOn} disabled={locked} placeholder="The last frame: what is on screen and where each thing sits" onChange={(e) => setEndsOn(e.target.value)} />
      </label>
      <label>
        Made as
        <select value={type} disabled={locked} onChange={(e) => setType(e.target.value)}>
          {types.map((t) => (
            <option key={t.type} value={t.type}>
              {TYPE_NAME[t.type] ?? t.type}
            </option>
          ))}
        </select>
        <span className="muted small">{types.find((t) => t.type === type)?.about}</span>
      </label>
      {!locked && (
        <button
          className="btn btn-primary"
          disabled={busy || !changed || narration.trim().length < 3 || !title.trim()}
          onClick={async () => {
            if (await act(() => api.editPlan(scene.id, { title: title.trim(), narration: narration.trim(), visualIdea: visualIdea.trim(), type, endsOn: endsOn.trim(), transition }), "Saved")) onSaved();
          }}
        >
          Save changes
        </button>
      )}
    </div>
  );
}
