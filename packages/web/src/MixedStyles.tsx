import React, { useEffect, useState } from "react";
import { api, type Snapshot } from "./api";
import { loadStyles, StylePicker } from "./StylePicker";
import { useAction } from "./ui";

/**
 * A video made in more than one film style: a chapter, or one scene, can be made in a style
 * of its own. The parts in other styles keep the video's accent and font unless that is
 * switched off under Settings.
 */

/** The names of the styles by id, once they are loaded. */
export function useStyleNames(): Map<string, string> {
  const [names, setNames] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    void loadStyles().then((groups) => setNames(new Map(groups.flatMap((g) => g.styles.map((s) => [s.id, s.name] as const)))));
  }, []);
  return names;
}

const listOf = (n: (number | string)[], one: string, many: string) => (n.length === 1 ? `${one} ${n[0]}` : `${many} ${n.slice(0, -1).join(", ")} and ${n.at(-1)}`);

/** Which styles the video is made in, and where each is used. Shown only when there is more than one, or Claude is to suggest them. */
export function StylesSummary({ snap }: { snap: Snapshot }) {
  const names = useStyleNames();
  const { used, max, mixable, suggest } = snap.filmStyles;
  if (!mixable || (used.length < 2 && !suggest)) return null;
  return (
    <p className="muted small mixed-summary">
      {used.length > 1 ? (
        <>
          Made in {used.length} styles:{" "}
          {used.map((u, i) => (
            <span key={u.id}>
              {i > 0 ? " · " : ""}
              <strong>{names.get(u.id) ?? u.id}</strong>
              {i === 0 ? " (the video's own)" : ""}
              {u.chapters.length ? `, ${listOf(u.chapters, "chapter", "chapters")}` : ""}
              {u.scenes.length ? `, ${listOf(u.scenes, "scene", "scenes")}` : ""}
            </span>
          ))}
          . At most {max}.
        </>
      ) : (
        <>Claude suggests a style for each chapter when it writes the outline, at most {max} in the video. You can change any of them here before anything is drawn.</>
      )}
    </p>
  );
}

/** A chapter's tag and style, which the person confirms or changes. */
export function ChapterStyle({ snap, chapter }: { snap: Snapshot; chapter: Snapshot["chapters"][number] }) {
  const names = useStyleNames();
  const [busy, act] = useAction();
  const [tag, setTag] = useState(chapter.styleTag ?? "");
  useEffect(() => setTag(chapter.styleTag ?? ""), [chapter.styleTag]);
  if (!snap.filmStyles.mixable) return null;
  const video = names.get(snap.filmStyles.video) ?? snap.filmStyles.video;
  const save = (style: string | null, nextTag?: string | null) =>
    act(async () => {
      const r = await api.setChapterStyle(chapter.id, style, nextTag);
      return r;
    }, "Chapter style saved");
  return (
    <div className="chapter-style row wrap centred">
      <span className="muted small nowrap">Style of this {snap.project.mode === "story" ? "sequence" : "chapter"}</span>
      <input
        className="input-text chapter-tag"
        value={tag}
        placeholder="Topic, such as Maths"
        aria-label={`What kind of part chapter ${chapter.position} is`}
        title="What kind of part this chapter is, such as Maths or History"
        disabled={busy}
        onChange={(e) => setTag(e.target.value)}
        onBlur={() => tag !== (chapter.styleTag ?? "") && void save(chapter.filmStyle ?? null, tag.trim() || null)}
      />
      <div className="grow">
        <StylePicker compact value={chapter.filmStyle ?? ""} inherit={`the video (${video})`} disabled={busy} onChange={(id) => void save(id || null)} />
      </div>
    </div>
  );
}

/** One scene's style, when it overrides its chapter's. */
export function SceneStyle({ snap, sceneId }: { snap: Snapshot; sceneId: string }) {
  const names = useStyleNames();
  const [busy, act] = useAction();
  const card = snap.scenes.find((s) => s.id === sceneId);
  if (!card || !snap.filmStyles.mixable) return null;
  const chapter = snap.chapters.find((c) => c.id === card.chapterId);
  const follows = names.get(chapter?.style ?? snap.filmStyles.video) ?? chapter?.style ?? "";
  return (
    <>
      <h4>Style</h4>
      <StylePicker
        compact
        value={card.ownStyle ?? ""}
        inherit={`its chapter (${follows})`}
        disabled={busy}
        onChange={(id) => void act(() => api.setSceneStyle(sceneId, id || null), id ? "This scene now has a style of its own" : "This scene follows its chapter again")}
      />
      <p className="muted small">A scene in another style keeps the video's accent and font, and is joined to the scene before it with a cut. A scene already drawn is built again in the new style.</p>
    </>
  );
}
