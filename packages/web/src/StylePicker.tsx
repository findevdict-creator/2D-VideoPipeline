import React, { useEffect, useMemo, useState } from "react";
import { filmStylesApi, type FilmStyleCard } from "./api";

const DEFAULT_ID = "studio-default";

/** The styles, loaded once per page and shared by every picker on it. */
let cached: Promise<{ group: string; styles: FilmStyleCard[] }[]> | undefined;
export function loadStyles() {
  cached ??= filmStylesApi.list().then((r) => r.groups);
  return cached;
}

/** The six colours of a style, as a row of small blocks. */
export function StyleSwatches({ style, title }: { style: FilmStyleCard; title?: string }) {
  const order = ["background", "surface", "primary", "secondary", "accent", "text"] as const;
  return (
    <span className="style-swatches" title={title ?? `${style.name}: ${order.map((k) => style.palette[k]).join(", ")}`} aria-hidden="true">
      {order.map((k) => (
        <span key={k} className="style-swatch" style={{ background: style.palette[k] }} />
      ))}
    </span>
  );
}

/**
 * Choose the look a video is made in. The list is long, so it is searched by name (English
 * or Chinese), by what the style suits and by its description, and it stays grouped by
 * family. The studio's own look is first and is what a video has unless a style is picked.
 */
export function StylePicker({
  value,
  onChange,
  disabled,
  id,
  inherit,
  compact,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  id?: string;
  /** For a chapter or a scene: what an empty value follows, such as "the video's style (Blueprint)". Offered first in the list, and chosen with "". */
  inherit?: string;
  /** Leave out the line on the chosen style under the button. */
  compact?: boolean;
}) {
  const [groups, setGroups] = useState<{ group: string; styles: FilmStyleCard[] }[]>();
  const [failed, setFailed] = useState<string>();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    void loadStyles().then(setGroups, (err: unknown) => setFailed(err instanceof Error ? err.message : String(err)));
  }, []);

  const all = useMemo(() => (groups ?? []).flatMap((g) => g.styles), [groups]);
  const chosen = all.find((s) => s.id === value);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups ?? [];
    const hit = (s: FilmStyleCard) => [s.name, s.nameCn, s.group, s.logline, ...s.suits].join(" ").toLowerCase().includes(q);
    return (groups ?? []).map((g) => ({ ...g, styles: g.styles.filter(hit) })).filter((g) => g.styles.length);
  }, [groups, query]);
  const count = found.reduce((n, g) => n + g.styles.length, 0);

  if (failed) return <p className="notice notice-bad small">The styles could not be loaded: {failed}</p>;
  if (!groups) return <p className="muted small">Loading the styles…</p>;

  return (
    <div className="style-picker">
      <button type="button" id={id} className="btn style-chosen" disabled={disabled} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {chosen ? <StyleSwatches style={chosen} /> : null}
        <span className="style-chosen-name">{chosen?.name ?? (inherit && !value ? `Same as ${inherit}` : value)}</span>
        <span className="muted small grow">{!chosen ? "" : chosen.id !== DEFAULT_ID ? chosen.group : "The studio's own clean explainer look"}</span>
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {chosen && !compact && <p className="muted small style-logline">{chosen.logline}</p>}
      {open && (
        <div className="style-list card">
          <input className="input-text" type="search" value={query} placeholder={`Search ${all.length} styles: chalkboard, paper-cut, 水墨, maps…`} autoFocus onChange={(e) => setQuery(e.target.value)} />
          {inherit && value && !query.trim() && (
            <button
              type="button"
              className="style-option"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              <span className="style-option-name">Same as {inherit}</span>
              <span className="muted small style-option-line">Stop using a style of its own here.</span>
            </button>
          )}
          {!count && <p className="muted small">No style matches “{query.trim()}”.</p>}
          {found.map((g) => (
            <section key={g.group} className="style-group">
              <h4>{g.group}</h4>
              <div className="style-options">
                {g.styles.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`style-option ${s.id === value ? "style-option-on" : ""}`}
                    aria-pressed={s.id === value}
                    onClick={() => {
                      onChange(s.id);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    <StyleSwatches style={s} />
                    <span className="style-option-name">
                      {s.name}
                      {s.nameCn ? <span className="muted"> · {s.nameCn}</span> : null}
                    </span>
                    <span className="muted small style-option-line">{s.logline}</span>
                    <span className="muted small">
                      {s.look === "hand-drawn" ? "Hand-drawn · " : ""}
                      {s.suits.join(", ")}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
