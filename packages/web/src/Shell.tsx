import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";
import { Link, ModeSwitch, useAction, useLive, useMode, useRoute, type Mode } from "./ui";

/**
 * The frame every page sits in. A top bar says where you are and holds what applies to the
 * whole studio. A sidebar on the left leads to every project, to the videos waiting for a
 * review, and to the sections of the video or project that is open. A second bar under the
 * top one names the page and holds its own actions.
 *
 * A page fills the frame from the inside: what it puts in <Crumbs>, <PageBar> and
 * <SideSection> is shown in the top bar, the page bar and the sidebar.
 */
interface Slots {
  crumbs: HTMLElement | null;
  bar: HTMLElement | null;
  side: HTMLElement | null;
  /** Right under the open channel or project in the sidebar's tree, for that page's own sections. */
  nest: HTMLElement | null;
}
const SlotContext = createContext<Slots>({ crumbs: null, bar: null, side: null, nest: null });

function Into({ slot, children }: { slot: keyof Slots; children: React.ReactNode }) {
  const node = useContext(SlotContext)[slot];
  return node ? createPortal(children, node) : null;
}

/** Where the page is, shown in the top bar. */
export function Crumbs({ children }: { children: React.ReactNode }) {
  return <Into slot="crumbs">{children}</Into>;
}

/** The page's name, a line about it, and its own actions, on the bar that stays in reach under the top bar. */
export function PageBar({ title, meta, children }: { title: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <Into slot="bar">
      <h1 className="pagebar-title">{title}</h1>
      {meta && <span className="pagebar-meta muted small">{meta}</span>}
      <span className="grow" />
      {children}
    </Into>
  );
}

export interface SideItem {
  to: string;
  name: string;
  on?: boolean;
  count?: number;
  /** A quiet count says how many there are. A loud one says how many wait for the person. */
  quiet?: boolean;
}

const FOLD_KEY = "studio.side.folds";
/**
 * Which sidebar sections the person opened or closed by hand, kept on this computer. A section
 * they never touched is open when it holds the page that is open, and closed otherwise, so the
 * sidebar fits on the screen without scrolling.
 */
function useFolds(): [(id: string, holdsOpenPage: boolean) => boolean, (id: string, open: boolean) => void] {
  const [folds, setFolds] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(FOLD_KEY) ?? "{}") as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const isOpen = useCallback((id: string, holdsOpenPage: boolean) => holdsOpenPage || (folds[id] ?? false), [folds]);
  const set = useCallback((id: string, open: boolean) => {
    setFolds((f) => {
      const next = { ...f, [id]: open };
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify(next));
      } catch {
        // Kept for this visit only.
      }
      return next;
    });
  }, []);
  return [isOpen, set];
}

/** The sections of what is open, a video or a project, listed in the sidebar. */
export function SideSection({ kicker, title, groups, nested }: { kicker: string; title: string; groups: { name?: string; items: SideItem[] }[]; nested?: boolean }) {
  // A channel or a project is already in the sidebar's tree: its sections go right under it, not in a box of their own.
  if (nested) {
    return (
      <Into slot="nest">
        <div className="side-sub" aria-label={`${kicker}: ${title}`}>
          {groups.flatMap((g) => g.items).map((item) => (
            <SideLink key={item.to} {...item} />
          ))}
        </div>
      </Into>
    );
  }
  return (
    <Into slot="side">
      <div className="side-open">
        <div className="side-kicker">{kicker}</div>
        <div className="side-open-title" title={title}>
          {title}
        </div>
        {groups.map((g, i) => (
          <SideGroup key={g.name ?? i} name={g.name} items={g.items} />
        ))}
      </div>
    </Into>
  );
}

/**
 * One named group of the open video's pages, such as Set up or Finish. It folds away when the
 * open page is elsewhere, and says how many pages it holds and how many wait for the person.
 */
function SideGroup({ name, items }: { name?: string; items: SideItem[] }) {
  const [isOpen, setOpen] = useFolds();
  if (!name) {
    return (
      <div className="side-group">
        {items.map((item) => (
          <SideLink key={item.to} {...item} />
        ))}
      </div>
    );
  }
  const holds = items.some((i) => i.on);
  const open = isOpen(`group:${name}`, holds);
  const waiting = items.reduce((n, i) => n + (i.quiet ? 0 : (i.count ?? 0)), 0);
  return (
    <div className="side-group">
      <button type="button" className="side-group-name side-group-toggle" aria-expanded={open} onClick={() => !holds && setOpen(`group:${name}`, !open)} disabled={holds} title={holds ? "The open page is in this group" : open ? `Close ${name}` : `Open ${name}`}>
        <span className={`side-caret ${open ? "side-caret-open" : ""}`}>▸</span>
        <span className="grow">{name}</span>
        {!open && (waiting > 0 ? <span className="count">{waiting}</span> : <span className="side-group-count">{items.length}</span>)}
      </button>
      {open &&
        items.map((item) => (
          <SideLink key={item.to} {...item} />
        ))}
    </div>
  );
}

function SideLink({ to, name, on, count, quiet, icon, nested }: SideItem & { icon?: IconName; nested?: boolean }) {
  return (
    <Link to={to} className={`side-link ${on ? "side-on" : ""} ${nested ? "side-nested" : ""}`}>
      {icon && <Icon name={icon} />}
      <span className="side-name">{name}</span>
      {count ? <span className={`count ${quiet ? "count-quiet" : ""}`}>{count}</span> : null}
    </Link>
  );
}

const ICONS = {
  menu: "M3 5h14M3 10h14M3 15h14",
  home: "M3 9.5 10 3l7 6.5M5 8.5V16h3.5v-4h3v4H15V8.5",
  channel: "M3 6.5h14a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1ZM7 3l3 3.5L13 3",
  folder: "M2.5 6V15a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V7.5a1 1 0 0 0-1-1H10L8.3 4.5H3.5a1 1 0 0 0-1 1Z",
  film: "M3.5 4h13a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8.5 7.5v5l4-2.5Z",
  plus: "M10 4.5v11M4.5 10h11",
  check: "M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM6.5 10l2.5 2.5 4.5-5",
  expand: "M8 5l5 5-5 5M3 4v12",
  collapse: "M12 5l-5 5 5 5M17 4v12",
  gear: "M10 12.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2ZM10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4",
} as const;
type IconName = keyof typeof ICONS;

function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

const NAV_KEY = "studio.nav";
/** The channel the sidebar shows, as last picked, kept on this computer. */
const CHANNEL_KEY = "studio.side.channel";
const NARROW = "(max-width: 900px)";

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => matchMedia(NARROW).matches);
  useEffect(() => {
    const query = matchMedia(NARROW);
    const on = () => setNarrow(query.matches);
    query.addEventListener("change", on);
    return () => query.removeEventListener("change", on);
  }, []);
  return narrow;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { path, go } = useRoute();
  const [mode, setMode] = useMode();
  const [crumbs, setCrumbs] = useState<HTMLElement | null>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [side, setSide] = useState<HTMLElement | null>(null);
  const [nest, setNest] = useState<HTMLElement | null>(null);

  // On a wide window the sidebar stays as it was left. On a narrow one it slides over the page and closes again.
  const narrow = useNarrow();
  const [kept, setKept] = useState(() => {
    try {
      return localStorage.getItem(NAV_KEY) !== "closed";
    } catch {
      return true;
    }
  });
  const [over, setOver] = useState(false);
  const open = narrow ? over : kept;
  const toggle = () => {
    if (narrow) return setOver(!over);
    setKept(!kept);
    try {
      localStorage.setItem(NAV_KEY, kept ? "closed" : "open");
    } catch {
      // Kept for this visit only.
    }
  };
  useEffect(() => setOver(false), [path]);

  // Inside a video the switch leads back to the lists, which then show the other kind.
  const choose = (next: Mode) => {
    setMode(next);
    if (path.startsWith("/p/") || path === "/settings") go("/");
  };

  return (
    <SlotContext.Provider value={{ crumbs, bar, side, nest }}>
      <header className="topbar">
        <button className="icon-btn" aria-label={open ? "Hide the sidebar" : "Show the sidebar"} aria-expanded={open} title={open ? "Hide the sidebar" : "Show the sidebar"} onClick={toggle}>
          <Icon name="menu" />
        </button>
        <Link to="/" className="brand">
          <span className="brand-mark">▶</span> <span className="brand-name">Scene Studio</span>
        </Link>
        <nav className="crumbs" aria-label="Where you are" ref={setCrumbs} />
        <ModeSwitch mode={mode} onChange={choose} />
        <Link to="/settings" className={`topbar-link ${path === "/settings" ? "topbar-on" : ""}`}>
          <Icon name="gear" /> <span className="topbar-link-name">Global settings</span>
        </Link>
      </header>
      <div className={`shell ${open ? "shell-open" : "shell-closed"}`}>
        {open && narrow && <div className="side-shade" onClick={() => setOver(false)} />}
        {/* On a wide window a closed sidebar stays as a strip of icons; on a narrow one it goes away. */}
        {!open && !narrow && <Sidebar hidden={false} rail slot={() => undefined} onExpand={toggle} onCollapse={toggle} />}
        <Sidebar hidden={!open} slot={setSide} nestSlot={setNest} onExpand={toggle} onCollapse={toggle} />
        <div className="shell-main">
          <div className="pagebar" ref={setBar} />
          {children}
        </div>
      </div>
    </SlotContext.Provider>
  );
}

/** Every project, the videos waiting for a review, and the sections of what is open. */
function Sidebar({ hidden, slot, nestSlot, rail, onExpand, onCollapse }: { hidden: boolean; slot: (node: HTMLElement | null) => void; nestSlot?: (node: HTMLElement | null) => void; rail?: boolean; onExpand: () => void; onCollapse: () => void }) {
  const { path, go } = useRoute();
  const [mode] = useMode();
  const [picked, setPicked] = useState(() => {
    try {
      return localStorage.getItem(CHANNEL_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const load = useCallback(() => api.projects(), []);
  const [data] = useLive(load);
  const story = mode === "story";

  // Shorts live inside their long video, and wait for reviews of their own.
  const videos = new Map((data?.projects ?? []).flatMap((p) => [p, ...p.shortList]).map((v) => [v.id, v]));
  const waiting = [...videos.values()].filter((v) => v.toReview > 0);
  const openVideo = /^\/p\/([^/]+)/.exec(path);
  const openGroup = /^\/g\/([^/]+)/.exec(path);
  const openChannel = /^\/c\/([^/]+)/.exec(path);
  const openSlug = openVideo ? decodeURIComponent(openVideo[1]!) : undefined;
  // A video that is open marks the project it belongs to.
  const groupOfVideo = openSlug ? [...videos.values()].find((v) => v.slug === openSlug)?.groupId : undefined;
  const groupOn = (g: { id: string; slug: string }) => (openGroup ? decodeURIComponent(openGroup[1]!) === g.slug : false) || groupOfVideo === g.id;
  // The open channel, the channel of the open project, or of the open video's project: new projects go there.
  // The sidebar shows one channel at a time: the one that is open, else the one picked last.
  const here =
    data?.channels.find((c) => openChannel && decodeURIComponent(openChannel[1]!) === c.slug) ??
    data?.channels.find((c) => data.groups.some((g) => g.channelId === c.id && groupOn(g))) ??
    data?.channels.find((c) => c.slug === picked) ??
    data?.channels[0];
  const pick = (slug: string) => {
    setPicked(slug);
    try {
      localStorage.setItem(CHANNEL_KEY, slug);
    } catch {
      // Kept for this visit only.
    }
    go(`/c/${encodeURIComponent(slug)}`);
  };

  const channelPageOn = Boolean(here && openChannel && decodeURIComponent(openChannel[1]!) === here.slug);
  const [isOpen, setOpen] = useFolds();
  if (rail) {
    return (
      <aside className="side side-rail" aria-label="The studio">
        <div className="side-scroll">
          <button type="button" className="side-link side-rail-btn" title="Show the sidebar" aria-label="Show the sidebar" onClick={onExpand}>
            <Icon name="expand" />
          </button>
          <Link to="/" className={`side-link side-rail-btn ${path === "/" ? "side-on" : ""}`}>
            <span title="Home">
              <Icon name="home" />
            </span>
          </Link>
          <Link to="/setup" className={`side-link side-rail-btn ${path === "/setup" ? "side-on" : ""}`}>
            <span title="Set-up check">
              <Icon name="check" />
            </span>
          </Link>
          {here && (
            <Link to={`/c/${encodeURIComponent(here.slug)}`} className={`side-link side-rail-btn ${openChannel && decodeURIComponent(openChannel[1]!) === here.slug ? "side-on" : ""}`}>
              <span title={here.name}>
                <Icon name="channel" />
              </span>
            </Link>
          )}
          {waiting.length > 0 && (
            <span className="side-rail-count count" title={`${waiting.length} waiting for your review`}>
              {waiting.length}
            </span>
          )}
        </div>
      </aside>
    );
  }
  return (
    <aside className="side" hidden={hidden} aria-label="The studio">
      <div className="side-scroll">
        <SideLink to="/" name="Home" on={path === "/"} icon="home" />
        <SideLink to="/setup" name="Set-up check" on={path === "/setup"} icon="check" />
        <div ref={slot} />
        <div className="side-heading">Channel</div>
        {data && here && (
          <div className="side-channel-pick">
            {data.channels.length > 1 && (
              <select aria-label="Channel shown in the sidebar" value={here.slug} onChange={(e) => pick(e.target.value)}>
                {data.channels.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        {data && here && (
          <div className="side-channel">
            <SideLink to={`/c/${encodeURIComponent(here.slug)}`} name={data.channels.length > 1 ? "Channel page" : here.name} icon="channel" on={channelPageOn} />
            {channelPageOn && <div ref={nestSlot} />}
            {data.groups
              .filter((g) => g.channelId === here.id)
              .map((g) => {
                const pageOn = openGroup ? decodeURIComponent(openGroup[1]!) === g.slug : false;
                return (
                  <React.Fragment key={g.id}>
                    <SideLink nested to={`/g/${encodeURIComponent(g.slug)}`} name={g.name} icon="folder" count={g.videos + g.shorts} quiet on={groupOn(g)} />
                    {pageOn && <div ref={nestSlot} className="side-sub-group" />}
                  </React.Fragment>
                );
              })}
          </div>
        )}
        <div className="side-new-row">
          {data && <NewProject channels={data.channels} here={here?.slug} />}
          <NewChannel />
        </div>
        {waiting.length > 0 && (
          <>
            <button type="button" className="side-heading side-heading-toggle" aria-expanded={isOpen("review", false)} onClick={() => setOpen("review", !isOpen("review", false))}>
              <span className={`side-caret ${isOpen("review", false) ? "side-caret-open" : ""}`}>▸</span>
              <span className="grow">Needs your review</span>
              <span className="count">{waiting.length}</span>
            </button>
            {isOpen("review", false) &&
              waiting.map((v) => (
                <SideLink key={v.id} to={`/p/${encodeURIComponent(v.slug)}/scenes`} name={v.title} icon="film" count={v.toReview} on={v.slug === openSlug} />
              ))}
          </>
        )}
      </div>
      <div className="side-foot muted small">
        <button type="button" className="side-collapse" onClick={onCollapse} title="Make the sidebar a narrow strip of icons">
          <Icon name="collapse" /> Collapse
        </button>
        {data && (
          <span className="side-where" title={data.workspace}>
            Kept in {data.workspace}
          </span>
        )}
      </div>
    </aside>
  );
}

/** Make a project from the sidebar, on any page: a name, what it is for, and it opens. */
function NewProject({ channels, here }: { channels: { slug: string; name: string }[]; here?: string }) {
  const { go } = useRoute();
  const [busy, act] = useAction();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [channel, setChannel] = useState("");
  const close = () => (setNaming(false), setName(""), setAbout(""), setChannel(""));
  if (!naming) {
    return (
      <button type="button" className="side-link side-new" onClick={() => setNaming(true)} title="Make a new project">
        <Icon name="plus" />
        <span className="side-name">Project</span>
      </button>
    );
  }
  const ready = !busy && name.trim().length >= 2;
  const create = () =>
    act(async () => {
      const made = await api.createGroup({ name: name.trim(), description: about.trim(), channel: channel || here });
      close();
      go(`/g/${encodeURIComponent(made.slug)}`);
    });
  return (
    <form
      className="side-new-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void create();
      }}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <label>
        Name
        <input value={name} autoFocus placeholder="For example: Physics channel" onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        <span>
          What it is for <span className="muted">(optional)</span>
        </span>
        <input value={about} onChange={(e) => setAbout(e.target.value)} />
      </label>
      {channels.length > 1 && (
        <label>
          Channel
          <select value={channel || here || ""} onChange={(e) => setChannel(e.target.value)}>
            {channels.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="row">
        <button type="submit" className="btn btn-primary btn-small" disabled={!ready}>
          Create
        </button>
        <button type="button" className="btn btn-quiet btn-small" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** Make a channel from the sidebar: a name, what it is about, and it opens. */
function NewChannel() {
  const { go } = useRoute();
  const [busy, act] = useAction();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const close = () => (setNaming(false), setName(""));
  if (!naming) {
    return (
      <button type="button" className="side-link side-new" onClick={() => setNaming(true)} title="Make a new channel">
        <Icon name="plus" />
        <span className="side-name">Channel</span>
      </button>
    );
  }
  const ready = !busy && name.trim().length >= 2;
  const create = () =>
    act(async () => {
      const made = await api.createChannel({ name: name.trim() });
      close();
      go(`/c/${encodeURIComponent(made.slug)}`);
    });
  return (
    <form
      className="side-new-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void create();
      }}
      onKeyDown={(e) => e.key === "Escape" && close()}
    >
      <label>
        Channel name
        <input value={name} autoFocus placeholder="For example: Maths in motion" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row">
        <button type="submit" className="btn btn-primary btn-small" disabled={!ready}>
          Create
        </button>
        <button type="button" className="btn btn-quiet btn-small" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
