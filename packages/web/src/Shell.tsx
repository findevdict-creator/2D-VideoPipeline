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
}
const SlotContext = createContext<Slots>({ crumbs: null, bar: null, side: null });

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

/** The sections of what is open, a video or a project, listed in the sidebar. */
export function SideSection({ kicker, title, groups }: { kicker: string; title: string; groups: { name?: string; items: SideItem[] }[] }) {
  return (
    <Into slot="side">
      <div className="side-open">
        <div className="side-kicker">{kicker}</div>
        <div className="side-open-title" title={title}>
          {title}
        </div>
        {groups.map((g, i) => (
          <div key={g.name ?? i} className="side-group">
            {g.name && <div className="side-group-name">{g.name}</div>}
            {g.items.map((item) => (
              <SideLink key={item.to} {...item} />
            ))}
          </div>
        ))}
      </div>
    </Into>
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
    <SlotContext.Provider value={{ crumbs, bar, side }}>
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
        <Sidebar hidden={!open} slot={setSide} />
        <div className="shell-main">
          <div className="pagebar" ref={setBar} />
          {children}
        </div>
      </div>
    </SlotContext.Provider>
  );
}

/** Every project, the videos waiting for a review, and the sections of what is open. */
function Sidebar({ hidden, slot }: { hidden: boolean; slot: (node: HTMLElement | null) => void }) {
  const { path } = useRoute();
  const [mode] = useMode();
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
  const here =
    data?.channels.find((c) => openChannel && decodeURIComponent(openChannel[1]!) === c.slug) ??
    data?.channels.find((c) => data.groups.some((g) => g.channelId === c.id && groupOn(g))) ??
    data?.channels[0];

  return (
    <aside className="side" hidden={hidden} aria-label="The studio">
      <div className="side-scroll">
        <SideLink to="/" name="Home" on={path === "/"} icon="home" />
        <SideLink to="/setup" name="Set-up check" on={path === "/setup"} icon="check" />
        <div ref={slot} />
        <div className="side-heading">Channels and projects</div>
        {data?.channels.map((c) => {
          const projects = data.groups.filter((g) => g.channelId === c.id);
          return (
            <div key={c.id} className="side-channel">
              <SideLink to={`/c/${encodeURIComponent(c.slug)}`} name={c.name} icon="channel" count={projects.length} quiet on={openChannel ? decodeURIComponent(openChannel[1]!) === c.slug : false} />
              {projects.map((g) => (
                <SideLink key={g.id} nested to={`/g/${encodeURIComponent(g.slug)}`} name={g.name} icon="folder" count={g.videos + g.shorts} quiet on={groupOn(g)} />
              ))}
            </div>
          );
        })}
        {data && <NewProject channels={data.channels} here={here?.slug} />}
        <NewChannel />
        {waiting.length > 0 && (
          <>
            <div className="side-heading">Needs your review</div>
            {waiting.map((v) => (
              <SideLink key={v.id} to={`/p/${encodeURIComponent(v.slug)}/scenes`} name={v.title} icon="film" count={v.toReview} on={v.slug === openSlug} />
            ))}
          </>
        )}
      </div>
      {data && (
        <div className="side-foot muted small" title={data.workspace}>
          Kept in {data.workspace}
        </div>
      )}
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
      <button type="button" className="side-link side-new" onClick={() => setNaming(true)}>
        <Icon name="plus" />
        <span className="side-name">New project</span>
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
      <button type="button" className="side-link side-new" onClick={() => setNaming(true)}>
        <Icon name="plus" />
        <span className="side-name">New channel</span>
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
