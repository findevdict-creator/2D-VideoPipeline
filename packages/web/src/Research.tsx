import React, { useState } from "react";
import { api, type ResearchItem, type Snapshot } from "./api";
import { DocView } from "./DocView";
import { ago, Chip, Link, useAction, useToast } from "./ui";

const GROUPS: { name: string; kinds: string[]; about: string }[] = [
  { name: "Articles and reports", kinds: ["article", "pdf"], about: "Fetched as documents the video is about. Claude takes its facts from them and from nowhere else." },
  { name: "Videos", kinds: ["youtube"], about: "Only the transcript is fetched, as a piece to be like: how it tells the subject, never its facts or wording." },
  { name: "Pictures", kinds: ["image"], about: "Fetched as images. One whose page states no open licence is kept for looking at only: Claude sees what the thing looks like and cannot put it in a scene until you allow it under Assets." },
];
const KIND: Record<string, string> = { article: "Article", pdf: "PDF", youtube: "YouTube", image: "Picture" };

/**
 * Research before the outline. Claude searches the web and proposes; nothing is fetched into
 * the video until the person ticks it and presses Import.
 */
export function ResearchTab({ snap, slug }: { snap: Snapshot; slug: string }) {
  const toast = useToast();
  const [busy, act] = useAction();
  const [focus, setFocus] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [fetching, setFetching] = useState(false);
  const { research } = snap;
  const found = research.found;
  const open = found?.items.filter((i) => i.status === "proposed" || i.status === "failed") ?? [];
  const imported = found?.items.filter((i) => i.status === "imported") ?? [];
  const dismissed = found?.items.filter((i) => i.status === "dismissed") ?? [];
  const chosen = open.filter((i) => picked.has(i.id));
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const noBrief = snap.project.description.trim().length < 10;

  const search = () =>
    act(async () => {
      await api.research(slug, focus.trim() || undefined);
      setFocus("");
      setPicked(new Set());
    });
  const bringIn = async () => {
    setFetching(true);
    await act(async () => {
      const done = await api.importResearch(slug, chosen.map((i) => i.id));
      setPicked(new Set());
      if (done.added.length) toast(`${done.added.length === 1 ? "1 file was" : `${done.added.length} files were`} added under Files.`, "good");
      if (done.failed.length) toast(`${done.failed.length === 1 ? "1 could not" : `${done.failed.length} could not`} be fetched. The reason is shown with each.`);
    });
    setFetching(false);
  };

  return (
    <>
      {research.from && (
        <p className="notice">
          This Short shares the research of its long video, <Link to={`/p/${encodeURIComponent(research.from.slug)}/research`}>{research.from.title}</Link>. What you search for or import here is kept there, and every Short of that video gets it.
        </p>
      )}
      <p className="muted lead">
        Claude searches the web for what this video could rest on: sources for its facts, the best explanations already out there, and pictures of the real thing. It only proposes. Nothing is added to the video until you tick it and press
        Import, and everything that is added keeps where it came from.
      </p>
      <section className="card">
        <h3>{found ? "Search again" : "Research this video"}</h3>
        <div className="row wrap research-ask">
          <label className="grow">
            <span>
              What to look for <span className="muted">(optional)</span>
            </span>
            <input value={focus} disabled={research.searching} placeholder="For example: the original 1934 patent, and photos of early headphones" onChange={(e) => setFocus(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !busy && !research.searching && search()} />
          </label>
          <button className="btn btn-primary" disabled={busy || research.searching || (noBrief && !focus.trim())} onClick={search}>
            {research.searching ? "Searching…" : found ? "Search again" : "Research this video"}
          </button>
        </div>
        {noBrief && !research.searching && (
          <p className="muted small">
            This video has no description yet. Write one on the <Link to={`/p/${encodeURIComponent(slug)}/brief`}>Brief</Link> tab, or say above what to look for.
          </p>
        )}
        {research.searching && (
          <p className="busy-line">
            <span className="spinner" /> Claude is searching and reading. This takes a few minutes; you can leave this page, and watch under <Link to={`/p/${encodeURIComponent(slug)}/activity`}>Activity</Link>.
          </p>
        )}
        {!research.searching && research.failed && <p className="notice notice-bad">The last search failed: {research.failed}</p>}
        {found && !research.searching && (
          <p className="muted small">
            Last searched {ago(found.at)}
            {found.focus ? `, looking for: ${found.focus}` : ""}. Searching again keeps what you imported and replaces the other proposals.
          </p>
        )}
        {snap.runner === "mock" && <p className="notice">The studio is running with the stand-in runner, which searches nothing and proposes fixed samples at example.com.</p>}
      </section>

      {found && (
        <div className="columns columns-wide">
          <div>
            <section className="card">
              <div className="row">
                <h3 className="grow">What Claude proposes</h3>
                <span className="muted small">
                  {open.length} to decide · {imported.length} imported
                </span>
              </div>
              {!found.items.length && <p className="muted">Claude proposed nothing. Search again and say what to look for.</p>}
              {GROUPS.map((group) => {
                const items = [...open, ...imported].filter((i) => group.kinds.includes(i.kind));
                if (!items.length) return null;
                return (
                  <div key={group.name} className="research-group">
                    <h4>{group.name}</h4>
                    <p className="muted small">{group.about}</p>
                    <ul className="research-list">
                      {items.map((item) => (
                        <Proposal key={item.id} item={item} picked={picked.has(item.id)} onToggle={() => toggle(item.id)} disabled={busy} />
                      ))}
                    </ul>
                  </div>
                );
              })}
              {open.length > 0 && (
                <div className="row wrap centred research-actions">
                  <button className="btn btn-primary" disabled={busy || !chosen.length} onClick={bringIn}>
                    {fetching ? "Fetching…" : chosen.length ? `Import ${chosen.length} selected` : "Import selected"}
                  </button>
                  <button className="btn" disabled={busy} onClick={() => setPicked(chosen.length === open.length ? new Set() : new Set(open.map((i) => i.id)))}>
                    {chosen.length === open.length ? "Select none" : "Select all"}
                  </button>
                  <button className="btn btn-quiet" disabled={busy || !chosen.length} onClick={() => act(async () => (await api.dismissResearch(slug, chosen.map((i) => i.id)), setPicked(new Set())))}>
                    Dismiss selected
                  </button>
                  <span className="muted small grow">Imported files appear under Files, where each can be described, marked or removed.</span>
                </div>
              )}
              {dismissed.length > 0 && (
                <details className="small research-dismissed">
                  <summary>Dismissed ({dismissed.length})</summary>
                  <ul>
                    {dismissed.map((item) => (
                      <li key={item.id}>
                        {KIND[item.kind]}:{" "}
                        <a href={item.url} target="_blank" rel="noreferrer">
                          {item.title}
                        </a>{" "}
                        <button className="link" disabled={busy} onClick={() => act(() => api.dismissResearch(slug, [item.id], false))}>
                          Bring back
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          </div>
          <div>
            <section className="card doc">
              <div className="row">
                <h3 className="grow">Research brief</h3>
                {found.briefKept ? (
                  <Chip tone="good">Kept under Files</Chip>
                ) : (
                  <>
                    {found.briefSkipped && <Chip>Left out of the outline</Chip>}
                  <button className="btn btn-small" disabled={busy} title="Adds the brief to this video's assets as a source document, so the outline and every later stage read it." onClick={() => act(() => api.keepResearchBrief(slug), "The brief is under Assets as a source")}>
                    Keep it without importing
                  </button>
                  </>
                )}
              </div>
              <p className="muted small">What Claude read, with the address each fact came from. It is kept by itself, as a source the outline is planned from, as soon as you import anything above, so there is nothing more to press. Keep it alone only when you import nothing. Check a fact at its source before the video rests on it.</p>
              <DocView id={`research-${found.version}`} markdown={found.brief} />
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function Proposal({ item, picked, onToggle, disabled }: { item: ResearchItem; picked: boolean; onToggle: () => void; disabled: boolean }) {
  const [broken, setBroken] = useState(false);
  const done = item.status === "imported";
  return (
    <li className={`research-item ${done ? "research-done" : ""}`}>
      <input type="checkbox" checked={done || picked} disabled={done || disabled} aria-label={`Import ${item.title}`} onChange={onToggle} />
      {item.kind === "image" && !broken && (
        // Shown from its own address, as a search result is. It is fetched into the video only when imported.
        <a href={item.pageUrl ?? item.url} target="_blank" rel="noreferrer" className="research-thumb">
          <img src={item.url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        </a>
      )}
      <div className="grow">
        <div className="row wrap chips">
          <a href={item.pageUrl ?? item.url} target="_blank" rel="noreferrer" className="list-title">
            {item.title}
          </a>
          <Chip>{KIND[item.kind]}</Chip>
          {done && <Chip tone="good">Imported</Chip>}
          {item.status === "failed" && <Chip tone="bad">Could not be fetched</Chip>}
          {item.kind === "image" && (item.canShow ? <Chip tone="good">{item.licence} · can be shown</Chip> : <Chip tone="warn">{item.licence || "No licence stated"} · for looking at only</Chip>)}
        </div>
        <div className="muted small">
          {item.from}
          {item.creator ? ` · by ${item.creator}` : ""}
        </div>
        <div className="small">{item.why}</div>
        {item.problem && <div className={`small ${item.status === "failed" ? "warn" : "muted"}`}>{item.problem}</div>}
      </div>
    </li>
  );
}
