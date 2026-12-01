import React, { useEffect, useMemo, useState } from "react";
import { Markdown } from "./markdown";
import { splitSections } from "./sections";

/** The first words of a section, as plain text, for the line shown while it is closed. */
function preview(body: string): string {
  const text = body
    .split("\n")
    .map((l) => l.replace(/^\s*(#{1,4}|[-*>]|\d+[.)])\s+/, "").replace(/[*_`]/g, "").trim())
    .filter(Boolean)
    .join(" · ");
  return text.length > 150 ? `${text.slice(0, 150).trimEnd()}…` : text;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * A planning document by section: a line per section with its first words, opened on a
 * click. A short document is shown whole. `id` keeps which sections are open apart from
 * the document's text, so a new version does not close what the person was reading.
 */
export function DocView({ id, markdown }: { id: string; markdown: string }) {
  const { intro, sections } = useMemo(() => splitSections(markdown), [markdown]);
  // The first section is the one to read first; the rest are a click away.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => setOpen({}), [id]);
  if (sections.length < 3 || words(markdown) < 220) return <Markdown text={markdown} />;
  const isOpen = (i: number) => open[i] ?? i === 0;
  const all = sections.every((_, i) => isOpen(i));
  const setAll = (value: boolean) => setOpen(Object.fromEntries(sections.map((_, i) => [i, value])));
  return (
    <div className="doc-view">
      {intro && <Markdown text={intro} />}
      <div className="row doc-tools">
        <span className="muted small grow">
          {sections.length} sections · {words(markdown).toLocaleString()} words
        </span>
        <button className="link small" onClick={() => setAll(!all)}>
          {all ? "Close all" : "Open all"}
        </button>
      </div>
      {sections.map((s, i) => (
        <section key={i} className={`doc-section ${isOpen(i) ? "doc-open" : ""}`}>
          <button className="doc-head" aria-expanded={isOpen(i)} onClick={() => setOpen((o) => ({ ...o, [i]: !isOpen(i) }))}>
            <span className="doc-arrow">{isOpen(i) ? "▾" : "▸"}</span>
            <span className="doc-title">{s.title}</span>
            {!isOpen(i) && <span className="doc-preview muted small">{preview(s.body)}</span>}
          </button>
          {isOpen(i) && (s.body ? <Markdown text={s.body} /> : <p className="muted small">Nothing under this heading.</p>)}
        </section>
      ))}
    </div>
  );
}
