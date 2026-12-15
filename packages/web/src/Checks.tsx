import React, { useState } from "react";
import { api, type Snapshot } from "./api";
import { findingNote, findingPlace } from "./findings";
import { ago, Chip, NotesBox, useAction } from "./ui";

/**
 * One click hands a finding to the scene or chapter it names, as a review note Claude acts on.
 * A place the check named too loosely to find gets no button.
 */
function SendFinding({ snap, slug, where, problem, fix }: { snap: Snapshot; slug: string; where: string; problem: string; fix?: string }) {
  const [busy, act] = useAction();
  const [sent, setSent] = useState<string>();
  const place = findingPlace(where, snap.scenes, snap.chapters);
  if (!place) return null;
  if (sent) return <Chip tone="good">{sent}</Chip>;
  return (
    <button
      className="btn btn-small finding-send"
      disabled={busy}
      title="Claude gets this finding as a review note and changes the script. A scene that is already built is built again and comes back for your review."
      onClick={() =>
        act(async () => {
          const { sent: to } = await api.sendFinding(slug, { sceneId: place.sceneId, chapterId: place.chapterId, notes: findingNote(where, problem, fix) });
          setSent(to === "scene" ? `Sent to ${place.name}` : `Sent to the scene list of chapter ${snap.chapters.find((c) => c.id === place.chapterId)?.position ?? ""}`.trim());
        }, "Sent as a review note")
      }
    >
      {busy ? "Sending…" : `Send to ${place.name}`}
    </button>
  );
}

/**
 * The two readings of the script, between the scene lists and the video: is the answer
 * good, and will people keep watching. Each runs only when its button is pressed, and
 * shows its verdict in a line with the findings folded away underneath.
 */
export function ChecksTab({ snap, slug }: { snap: Snapshot; slug: string }) {
  const hasScript = snap.scenes.length > 0;
  const [busy, act] = useAction();
  return (
    <>
      <p className="muted lead">
        Three readings of the script, for after the scene lists are written and before the scenes are built. The first runs by itself once every chapter has its scene list; the other two run when you ask. None of them changes anything: press “Send to…” beside a finding to hand it to the scene or chapter it names as a review note.
        {!hasScript && " All three read the scene lists, which are not written yet."}
      </p>
      <div className="notice small row centred checks-together">
        <span className="grow">
          The three checks work as one: each knows what the other two look for and what they last asked for, and every fix you send keeps all three passing, so fixing one no longer breaks another. After sending fixes, run all three again together to see where the script stands.
        </span>
        <button
          className="btn btn-primary btn-small"
          disabled={busy || !hasScript}
          title={hasScript ? "Runs the chapters check, then the answer check, then the retention check" : "The checks read the scene lists, which are not written yet"}
          onClick={() =>
            act(async () => {
              await api.checkCoherence(slug);
              await api.checkAnswer(slug);
              await api.checkRetention(slug);
            }, "All three checked")
          }
        >
          {busy ? "Checking…" : "Run all three checks"}
        </button>
      </div>
      <CoherenceCard snap={snap} slug={slug} />
      <AnswerCard snap={snap} slug={slug} />
      <RetentionCard snap={snap} slug={slug} />
    </>
  );
}

/** A group of findings that opens on a click, with how many there are. */
function Findings({ title, count, open, children }: { title: string; count?: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="finding-group" open={open}>
      <summary>
        {title}
        {count !== undefined && <span className="count count-quiet">{count}</span>}
      </summary>
      {children}
    </details>
  );
}

const KIND_NAME: Record<string, string> = { join: "join between chapters", term: "term or name", repeat: "said twice", thread: "dropped thread", drift: "strays from the script" };

/** The whole narration read for how the chapters hang together: each join, the thread, and what to change. */
export function CoherenceCard({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [busy, act] = useAction();
  const { check: c, current } = snap.coherence;
  const hasScript = snap.scenes.length > 0;
  const high = c?.findings.filter((f) => f.severity === "high").length ?? 0;
  const broken = c?.joins.filter((j) => !j.holds).length ?? 0;
  return (
    <section className="card check">
      <div className="check-head">
        <div className="grow">
          <h3>Do the chapters read as one video?</h3>
          <p className="muted small">Whether each chapter leads into the next, every term is explained once and before it is used, nothing is said twice, and no thread is dropped.</p>
        </div>
        <button className={`btn ${c ? "" : "btn-primary"}`} disabled={busy || !hasScript} title={hasScript ? "" : "The check reads the scene lists, which are not written yet"} onClick={() => act(() => api.checkCoherence(slug), "Checked")}>
          {busy ? "Claude is reading…" : c ? "Check again" : "Check the script"}
        </button>
      </div>
      {!c && <p className="muted small">Not checked yet. It runs by itself once every chapter has its scene list{snap.project.settings.checks.coherence ? "" : ", when that is switched on under Settings"}.</p>}
      {c && (
        <>
          <div className="check-verdict">
            <Chip tone={c.verdict === "one-piece" ? "good" : "bad"}>{c.verdict === "one-piece" ? "One piece" : "Seams show"}</Chip>
            {c.joins.length > 0 && <Chip tone={broken ? "bad" : "good"}>{broken ? `${broken} of ${c.joins.length} joins break` : `${c.joins.length === 1 ? "The join holds" : `All ${c.joins.length} joins hold`}`}</Chip>}
            {c.findings.length > 0 && <Chip tone={high ? "bad" : "warn"}>{`${c.findings.length} ${c.findings.length === 1 ? "thing" : "things"} to change${high ? `, ${high} serious` : ""}`}</Chip>}
            {!current && <Chip tone="warn">The script has changed since</Chip>}
            <span className="muted small">
              {c.againstScript ? "Read against the approved script · " : ""}
              {ago(c.createdAt)}
            </span>
          </div>
          <p className="clamp check-summary">{c.summary}</p>
          <details className="check-more">
            <summary>Show the findings</summary>
            <p className="small">{c.summary}</p>
            <p className="muted small">{c.thread ? `Thread: ${c.thread}` : "Thread: the video has nothing it keeps coming back to."}</p>
            {c.joins.length > 0 && (
              <Findings title="Joins between chapters" count={c.joins.length} open={broken > 0}>
                <ul className="findings">
                  {c.joins.map((j, i) => (
                    <li key={i}>
                      <strong>
                        {j.from} → {j.to}
                      </strong>{" "}
                      <Chip tone={j.holds ? "good" : "bad"}>{j.holds ? "holds" : "breaks"}</Chip>
                      {j.note && <div className="muted">{j.note}</div>}
                    </li>
                  ))}
                </ul>
              </Findings>
            )}
            {c.findings.length > 0 && (
              <ul className="findings">
                {c.findings.map((f, i) => (
                  <li key={i}>
                    <strong>{f.where}</strong> <Chip tone={SEVERITY_TONE[f.severity] ?? "quiet"}>{f.severity}</Chip> <Chip tone="quiet">{KIND_NAME[f.kind] ?? f.kind}</Chip>
                    <div>{f.problem}</div>
                    <div className="muted">Change: {f.fix}</div>
                    <SendFinding snap={snap} slug={slug} where={f.where} problem={f.problem} fix={f.fix} />
                  </li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}
    </section>
  );
}

const RATING_TONE: Record<string, string> = { kept: "good", "partly kept": "warn", "not kept": "bad" };

/** The script read for whether its answer is good: the payoff, the reveal, what a viewer could repeat, skipped steps and claims to verify. */
export function AnswerCard({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [busy, act] = useAction();
  const { check: c, current, needsConfirm } = snap.answer;
  const hasScript = snap.scenes.length > 0;
  return (
    <section className={`card check ${needsConfirm ? "check-hold" : ""}`}>
      <div className="check-head">
        <div className="grow">
          <h3>Is the answer good?</h3>
          <p className="muted small">Does the script deliver what the title promises, is there a moment worth the click, and which statements need checking.</p>
        </div>
        {needsConfirm && (
          <button className="btn" disabled={busy} onClick={() => act(() => api.confirmAnswer(slug), "Noted. The scene lists can be approved.")}>
            Build anyway
          </button>
        )}
        <button className={`btn ${c ? "" : "btn-primary"}`} disabled={busy || !hasScript} title={hasScript ? "" : "The check reads the scene lists, which are not written yet"} onClick={() => act(() => api.checkAnswer(slug), "Checked")}>
          {busy ? "Claude is reading…" : c ? "Check again" : "Check the answer"}
        </button>
      </div>
      {!c && <p className="muted small">Not checked yet. It runs only when you press the button.</p>}
      {c && (
        <>
          <div className="check-verdict">
            <Chip tone={RATING_TONE[c.payoff.rating] ?? "quiet"}>Payoff: {c.payoff.rating}</Chip>
            <Chip tone={c.reveal.found ? "good" : "warn"}>{c.reveal.found ? "Has a reveal" : "No reveal"}</Chip>
            {c.gaps.length > 0 && <Chip tone="warn">{c.gaps.length === 1 ? "1 skipped step" : `${c.gaps.length} skipped steps`}</Chip>}
            {c.claims.length > 0 && <Chip tone="warn">{c.claims.length === 1 ? "1 claim to look at" : `${c.claims.length} claims to look at`}</Chip>}
            {!current && <Chip tone="warn">The script changed since</Chip>}
            <span className="muted small">{ago(c.createdAt)}</span>
          </div>
          <p className="clamp check-summary">{c.payoff.why}</p>
          {c.confirm.length > 0 && (
            <div className={c.confirmedAt ? "muted small" : "notice notice-bad"}>
              <strong>{c.confirmedAt ? "You chose to build anyway:" : "Look at this before scenes are built:"}</strong>
              <ul>
                {c.confirm.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          )}
          <details className="check-more">
            <summary>Show the findings</summary>
            {c.payoff.promise && (
              <Findings title="Promise and payoff" open>
                <p className="small">
                  <span className="muted">Promised:</span> {c.payoff.promise}
                  <br />
                  <span className="muted">Delivered:</span> {c.payoff.answer}
                </p>
                <p className="small">{c.payoff.why}</p>
              </Findings>
            )}
            {(c.reveal.where || c.reveal.what) && (
              <Findings title={c.reveal.found ? `The reveal, ${c.reveal.where}` : "No reveal found"}>
                <p className="small">{c.reveal.what}</p>
              </Findings>
            )}
            {c.payoff.promise && (
              <Findings title="What a viewer could say afterwards" count={c.explainBack.length}>
                {c.explainBack.length ? (
                  <ul className="small">
                    {c.explainBack.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">Nothing clear enough to repeat. The explanation does not hold together yet.</p>
                )}
              </Findings>
            )}
            {c.gaps.length > 0 && (
              <Findings title="Skipped steps" count={c.gaps.length}>
                <ul className="findings">
                  {c.gaps.map((g, i) => (
                    <li key={i}>
                      <strong>{g.where}</strong> <Chip>{g.kind}</Chip>
                      <div>{g.problem}</div>
                      <div className="muted">Change: {g.fix}</div>
                      <SendFinding snap={snap} slug={slug} where={g.where} problem={g.problem} fix={g.fix} />
                    </li>
                  ))}
                </ul>
              </Findings>
            )}
            {c.claimsChecked > 0 && (
              <Findings title={`Claims: ${c.claimsChecked} read${c.againstDocuments ? " against your documents" : ""}`} count={c.claims.length}>
                {!c.againstDocuments && <p className="muted small">No documents were given, and this check cannot look anything up. It marks what it doubts; it does not confirm the rest.</p>}
                <ul className="findings">
                  {c.claims.map((claim, i) => (
                    <li key={i}>
                      <strong>{claim.where}</strong> <Chip>{claim.state}</Chip>
                      <div>{claim.claim}</div>
                      {claim.note && <div className="muted">{claim.note}</div>}
                      <SendFinding snap={snap} slug={slug} where={claim.where} problem={`This claim needs a look (${claim.state}): “${claim.claim}”${claim.note ? ` ${claim.note}` : ""}`} fix="Correct the statement, or word it so that it claims only what is certain" />
                    </li>
                  ))}
                </ul>
              </Findings>
            )}
          </details>
        </>
      )}
    </section>
  );
}

const SEVERITY_TONE: Record<string, string> = { high: "bad", medium: "warn", low: "quiet" };

/** The script read for what would make a viewer leave: the opening, the stretches that drag, the ending. */
export function RetentionCard({ snap, slug }: { snap: Snapshot; slug: string }) {
  const [busy, act] = useAction();
  const [asking, setAsking] = useState(false);
  const r = snap.retention;
  const hasScript = snap.scenes.length > 0;
  const high = r?.findings.filter((f) => f.severity === "high").length ?? 0;
  return (
    <section className="card check">
      <div className="check-head">
        <div className="grow">
          <h3>Will people keep watching?</h3>
          <p className="muted small">Where a viewer who owes the video nothing would leave: the opening, the stretches that drag, the ending.</p>
        </div>
        {!asking && (
          <>
            <button className="btn btn-quiet" disabled={busy || !hasScript} onClick={() => setAsking(true)} title="Start the check from what YouTube Studio shows for this or an earlier video">
              Add analytics numbers
            </button>
            <button className={`btn ${r ? "" : "btn-primary"}`} disabled={busy || !hasScript} title={hasScript ? "" : "The check reads the scene lists, which are not written yet"} onClick={() => act(() => api.checkRetention(slug), "Checked")}>
              {busy ? "Claude is reading…" : r ? "Check again" : "Check the script"}
            </button>
          </>
        )}
      </div>
      {asking && (
        <NotesBox
          label="Check with these numbers"
          placeholder="Numbers from YouTube Studio for this or an earlier video. For example: 42% still watching at 0:30, a drop at 1:10, average view duration 0:55 of 3:20."
          busy={busy}
          onCancel={() => setAsking(false)}
          onSend={(notes) => act(async () => (await api.checkRetention(slug, notes), setAsking(false)), "Checked")}
        />
      )}
      {!r && <p className="muted small">Not checked yet. It runs only when you press the button.</p>}
      {r && (
        <>
          <div className="check-verdict">
            <Chip tone={r.verdict === "ready" ? "good" : "bad"}>{r.verdict === "ready" ? "Ready" : "Fix first"}</Chip>
            {r.findings.length > 0 && <Chip tone={high ? "bad" : "warn"}>{`${r.findings.length} ${r.findings.length === 1 ? "thing" : "things"} to change${high ? `, ${high} serious` : ""}`}</Chip>}
            <span className="muted small">
              {r.measures.words} words in {r.measures.scenes} scenes · {ago(r.createdAt)}
            </span>
          </div>
          <p className="clamp check-summary">{r.summary}</p>
          <details className="check-more">
            <summary>Show the findings</summary>
            <p className="small">{r.summary}</p>
            <p className="muted small">
              {r.promise && (
                <>
                  Promise: {r.promise}
                  <br />
                </>
              )}
              Opens with: “{r.measures.firstSentence}”
              {r.short && (
                <>
                  <br />
                  Best Short: chapter {r.short.chapter}, opening on “{r.short.openingLine}”
                </>
              )}
            </p>
            {r.findings.length > 0 && (
              <ul className="findings">
                {r.findings.map((f, i) => (
                  <li key={i}>
                    <strong>{f.where}</strong> <Chip tone={SEVERITY_TONE[f.severity] ?? "quiet"}>{f.severity}</Chip>
                    <div>{f.problem}</div>
                    <div className="muted">Change: {f.fix}</div>
                    <SendFinding snap={snap} slug={slug} where={f.where} problem={f.problem} fix={f.fix} />
                  </li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}
    </section>
  );
}
