import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { listen, type Stage } from "./api";

// ---------- Words for states ----------

export const STAGES: { stage: Stage; name: string }[] = [
  { stage: "outline", name: "Outline" },
  { stage: "bible", name: "Style guide" },
  { stage: "foundation", name: "Shared parts" },
  { stage: "script", name: "Script" },
  { stage: "models", name: "3D models" },
  { stage: "chapters", name: "Scene list" },
  { stage: "scenes", name: "Scenes" },
  { stage: "assembly", name: "Final video" },
];

/** The same stages as a story names them. */
export const STORY_STAGES: { stage: Stage; name: string }[] = [
  { stage: "outline", name: "Story outline" },
  { stage: "bible", name: "Story bible" },
  { stage: "foundation", name: "Cast" },
  { stage: "script", name: "Screenplay" },
  { stage: "chapters", name: "Shot list" },
  { stage: "scenes", name: "Shots" },
  { stage: "assembly", name: "Final video" },
];
export type Mode = "explainer" | "story";
export const stagesOf = (mode: string | undefined) => (mode === "story" ? STORY_STAGES : STAGES);

/** What a video's parts are called: scenes and chapters in an explainer, shots and sequences in a story. */
export function wordsOf(mode: string | undefined) {
  const story = mode === "story";
  return {
    story,
    video: story ? "story" : "video",
    Video: story ? "Story" : "Video",
    scene: story ? "shot" : "scene",
    scenes: story ? "shots" : "scenes",
    Scene: story ? "Shot" : "Scene",
    Scenes: story ? "Shots" : "Scenes",
    chapter: story ? "sequence" : "chapter",
    chapters: story ? "sequences" : "chapters",
    Chapter: story ? "Sequence" : "Chapter",
    Chapters: story ? "Sequences" : "Chapters",
    script: story ? "screenplay" : "script",
    Script: story ? "Screenplay" : "Script",
    bible: story ? "story bible" : "style guide",
    Bible: story ? "Story bible" : "Style guide",
    outline: story ? "story outline" : "outline",
    Outline: story ? "Story outline" : "Outline",
    sceneList: story ? "shot list" : "scene list",
  };
}

const MODE_KEY = "studio.mode";
const MODE_EVENT = "studio-mode";
const keptMode = (): Mode => {
  try {
    return localStorage.getItem(MODE_KEY) === "story" ? "story" : "explainer";
  } catch {
    return "explainer";
  }
};

/** Which of the studio's two modes the lists show: explainer videos, or stories. Kept on this computer. */
export function useMode(): [Mode, (mode: Mode) => void] {
  const [mode, setMode] = useState<Mode>(keptMode);
  useEffect(() => {
    const on = () => setMode(keptMode());
    window.addEventListener(MODE_EVENT, on);
    return () => window.removeEventListener(MODE_EVENT, on);
  }, []);
  return [mode, chooseMode];
}

export function chooseMode(mode: Mode) {
  try {
    if (keptMode() === mode) return;
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // Kept for this visit only.
  }
  window.dispatchEvent(new Event(MODE_EVENT));
}

export function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div className="mode-switch" role="group" aria-label="What the studio makes">
      {(
        [
          ["explainer", "Explainers"],
          ["story", "Stories"],
        ] as const
      ).map(([m, name]) => (
        <button key={m} className={`mode-btn ${mode === m ? "mode-on" : ""}`} aria-pressed={mode === m} onClick={() => onChange(m)}>
          {name}
        </button>
      ))}
    </div>
  );
}

export const SCENE_STATUS: Record<string, { label: string; tone: string }> = {
  planned: { label: "Planned", tone: "quiet" },
  spec_ready: { label: "Waiting to be built", tone: "quiet" },
  in_production: { label: "Being built", tone: "busy" },
  rendered: { label: "Rendered", tone: "quiet" },
  needs_review: { label: "Needs your review", tone: "warn" },
  approved: { label: "Approved", tone: "good" },
  stale: { label: "Out of date", tone: "warn" },
  failed: { label: "Failed", tone: "bad" },
};

export const CHAPTER_STATUS: Record<string, { label: string; tone: string }> = {
  planned: { label: "Not written yet", tone: "quiet" },
  scripting: { label: "Being written", tone: "busy" },
  script_review: { label: "Scene list needs your approval", tone: "warn" },
  in_production: { label: "In production", tone: "busy" },
  done: { label: "Done", tone: "good" },
};

export const RUN_STATUS: Record<string, { label: string; tone: string }> = {
  queued: { label: "Waiting", tone: "quiet" },
  running: { label: "Working", tone: "busy" },
  done: { label: "Done", tone: "good" },
  failed: { label: "Failed", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "quiet" },
};

/** True for a run that stopped because the studio closed. Starting the same work again continues it. */
export function closedMidRun(run: { status: string; error?: string | null } | undefined): boolean {
  return run?.status === "failed" && /studio was closed/.test(run.error ?? "");
}

export const RUN_KIND: Record<string, string> = {
  outline: "Outline",
  bible: "Style guide",
  foundation: "Shared parts",
  script: "Script",
  chapter: "Scene list",
  scene: "Scene",
  thumbnail: "Thumbnail",
  research: "Research",
};

/** Where a video stands, as the backlog says it. */
export const PLAN: Record<string, { label: string; tone: string }> = {
  idea: { label: "Idea", tone: "quiet" },
  ready: { label: "Ready to start", tone: "warn" },
  production: { label: "In production", tone: "busy" },
  finished: { label: "Finished", tone: "good" },
};

/** Whether lists of videos are shown as cards or as rows. The choice is kept on this computer, one for each list. */
export function useView(name: string, first: "cards" | "list" = "cards"): ["cards" | "list", (view: "cards" | "list") => void] {
  const key = `studio.view.${name}`;
  const [view, setView] = useState<"cards" | "list">(() => {
    try {
      const kept = localStorage.getItem(key);
      return kept === "cards" || kept === "list" ? kept : first;
    } catch {
      return first;
    }
  });
  return [
    view,
    (next) => {
      setView(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // Kept for this visit only.
      }
    },
  ];
}

export function ViewToggle({ view, onChange }: { view: "cards" | "list"; onChange: (view: "cards" | "list") => void }) {
  return (
    <div className="view-toggle" role="group" aria-label="How the list is shown">
      {(["cards", "list"] as const).map((v) => (
        <button key={v} className={`view-btn ${view === v ? "view-on" : ""}`} aria-pressed={view === v} onClick={() => onChange(v)}>
          {v === "cards" ? "Cards" : "List"}
        </button>
      ))}
    </div>
  );
}

export const TYPE_NAME: Record<string, string> = {
  "remotion-2d": "2D animation",
  r3f: "3D",
  blender: "3D (Blender)",
  manim: "Manim",
  illustration: "Image",
  footage: "Video clip",
  cartoon: "Cartoon",
};

export function Chip({ tone = "quiet", children }: { tone?: string; children: React.ReactNode }) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}

export function duration(seconds: number | null | undefined): string {
  if (seconds == null) return "";
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return s % 60 ? `${m} min ${s % 60} s` : `${m} min`;
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}

// ---------- Messages ----------

interface Toast {
  id: number;
  tone: "bad" | "good";
  text: string;
}
const ToastContext = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function Toasts({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((text: string, tone: Toast["tone"] = "bad") => {
    const id = next.current++;
    setToasts((all) => [...all.slice(-3), { id, tone, text }]);
    setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), tone === "bad" ? 9000 : 4000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`} onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// ---------- Dialogs: asking before something that cannot be undone ----------

/** A window over the page, closed with Escape or a click outside it. */
export function Dialog({ title, onClose, children, wide }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className={`dialog ${wide ? "dialog-wide" : ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        <h3>{title}</h3>
        {children}
      </section>
    </div>
  );
}

/** A "More" button whose menu holds what is used rarely, or cannot be undone, away from the everyday buttons. */
export function MoreMenu({ children, label = "More" }: { children: React.ReactNode; label?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => ref.current?.open && !ref.current.contains(e.target as Node) && ref.current.removeAttribute("open");
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);
  return (
    <details className="more-menu" ref={ref}>
      <summary className="btn btn-quiet">{label} ▾</summary>
      <div className="more-items" onClick={() => ref.current?.removeAttribute("open")}>
        {children}
      </div>
    </details>
  );
}

export interface Ask {
  title: string;
  /** What happens, in a sentence or a few lines. Each string is a paragraph. */
  body: React.ReactNode | string[];
  /** The words on the button that goes ahead, such as "Delete for good". */
  yes: string;
  no?: string;
  /** A red button, for what removes something. */
  danger?: boolean;
}
const AskContext = createContext<(ask: Ask) => Promise<boolean>>(async () => false);
/** Ask the person before going on, in the studio's own window. Resolves to true when they go ahead. */
export const useAsk = () => useContext(AskContext);

/**
 * A drop-in for the browser's confirm(), in the studio's own window. The first sentence is the
 * question, the rest the explanation; a question that deletes or removes gets a red button named
 * after what it does.
 */
export function useConfirm() {
  const ask = useAsk();
  return useCallback(
    (text: string) => {
      const [first, ...rest] = text.split("\n\n");
      const cut = /^(.+?[?])\s+(.*)$/s.exec(first!);
      const title = cut ? cut[1]! : first!;
      const body = [...(cut ? [cut[2]!] : []), ...rest];
      const verb = /^(Delete|Remove|Forget|Reopen|Approve|Allow|Make|Put|Stop|Start)\b/.exec(title)?.[1];
      const danger = verb === "Delete" || verb === "Remove" || verb === "Forget";
      return ask({ title, body: body.length ? body : [], yes: verb === "Delete" && /for good/.test(title) ? "Delete for good" : (verb ?? "Continue"), danger });
    },
    [ask],
  );
}

export function Asking({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<(Ask & { answer: (yes: boolean) => void }) | null>(null);
  const ask = useCallback((a: Ask) => new Promise<boolean>((resolve) => setOpen({ ...a, answer: resolve })), []);
  const close = (yes: boolean) => {
    open?.answer(yes);
    setOpen(null);
  };
  return (
    <AskContext.Provider value={ask}>
      {children}
      {open && (
        <Dialog title={open.title} onClose={() => close(false)}>
          {Array.isArray(open.body) ? open.body.filter(Boolean).map((line, i) => <p key={i}>{line}</p>) : open.body}
          <div className="row dialog-actions">
            <button className="btn btn-quiet" onClick={() => close(false)}>
              {open.no ?? "Cancel"}
            </button>
            <button className={`btn ${open.danger ? "btn-danger-solid" : "btn-primary"}`} autoFocus onClick={() => close(true)}>
              {open.yes}
            </button>
          </div>
        </Dialog>
      )}
    </AskContext.Provider>
  );
}

/** Wrap a request: shows that it is under way and puts a failure where the person will see it. */
export function useAction(): [boolean, (work: () => Promise<unknown>, done?: string) => Promise<boolean>] {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (work: () => Promise<unknown>, done?: string) => {
      setBusy(true);
      try {
        await work();
        if (done) toast(done, "good");
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : String(err));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return [busy, run];
}

// ---------- Getting around ----------

const RouteContext = createContext<{ path: string; go: (path: string) => void }>({ path: "/", go: () => {} });
export const useRoute = () => useContext(RouteContext);

export function Router({ children }: { children: React.ReactNode }) {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onPop = () => setPath(location.pathname);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const go = useCallback((to: string) => {
    history.pushState(null, "", to);
    setPath(to);
  }, []);
  return <RouteContext.Provider value={{ path, go }}>{children}</RouteContext.Provider>;
}

export function Link({ to, className, children }: { to: string; className?: string; children: React.ReactNode }) {
  const { go } = useRoute();
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}

/** A box for saying what should change, with the button that sends it. */
export function NotesBox({ label, placeholder, busy, onSend, onCancel }: { label: string; placeholder: string; busy: boolean; onSend: (notes: string) => void; onCancel?: () => void }) {
  const [notes, setNotes] = useState("");
  return (
    <div className="notes">
      <textarea value={notes} placeholder={placeholder} rows={3} onChange={(e) => setNotes(e.target.value)} autoFocus />
      <div className="row">
        <button className="btn" disabled={busy || !notes.trim()} onClick={() => onSend(notes.trim())}>
          {label}
        </button>
        {onCancel && (
          <button className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}

/** Load something, and load it again a moment after the studio says anything changed. */
export function useLive<T>(load: () => Promise<T>): [T | undefined, string | undefined, () => void] {
  const [data, setData] = useState<T>();
  const [missing, setMissing] = useState<string>();
  const refresh = useCallback(() => {
    load().then(setData, (err) => setMissing(err instanceof Error ? err.message : String(err)));
  }, [load]);
  useEffect(() => {
    refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = listen(() => {
      timer ??= setTimeout(() => {
        timer = undefined;
        refresh();
      }, 800);
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [refresh]);
  return [data, missing, refresh];
}
