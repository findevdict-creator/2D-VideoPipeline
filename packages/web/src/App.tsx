import React, { useCallback, useEffect, useState } from "react";
import { api, listen, type GroupSnapshot, type GroupSummary, type ProjectSummary, type Snapshot } from "./api";
import { Backlog } from "./Backlog";
import { AssetsTab } from "./Assets";
import { NewVideoForm, VideoGrid } from "./NewVideo";
import { ProjectPage } from "./ProjectPage";
import { SettingsForm } from "./Settings";
import { ago, Link, Router, Toasts, useAction, useRoute } from "./ui";

export function App() {
  return (
    <Toasts>
      <Router>
        <Pages />
      </Router>
    </Toasts>
  );
}

function Pages() {
  const { path } = useRoute();
  const video = /^\/p\/([^/]+)(?:\/([a-z]+))?/.exec(path);
  const group = /^\/g\/([^/]+)(?:\/([a-z]+))?/.exec(path);
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">▶</span> Scene Studio
        </Link>
        <span className="grow" />
        <Link to="/settings" className={`topbar-link ${path === "/settings" ? "topbar-on" : ""}`}>
          Studio settings
        </Link>
      </header>
      {video ? (
        <ProjectPage key={video[1]} slug={decodeURIComponent(video[1]!)} tab={video[2]} />
      ) : group ? (
        <GroupPage key={group[1]} slug={decodeURIComponent(group[1]!)} tab={group[2]} />
      ) : path === "/settings" ? (
        <StudioSettingsPage />
      ) : (
        <HomePage />
      )}
    </>
  );
}

/** Load something, and load it again a moment after the studio says anything changed. */
function useLive<T>(load: () => Promise<T>): [T | undefined, string | undefined, () => void] {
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

// ---------- The studio's own settings ----------

function StudioSettingsPage() {
  return (
    <main className="page">
      <nav className="crumbs">
        <Link to="/">Projects</Link> <span>›</span> <span>Studio settings</span>
      </nav>
      <h1 className="page-title">Studio settings</h1>
      <p className="muted lead">The starting point for everything you make. A project, a video or a single scene can set any of these differently on its own Settings page; whatever it does not set follows what is here.</p>
      <SettingsForm level="studio" open={["3D scenes"]} />
    </main>
  );
}

// ---------- Everything: the projects, and the videos in none ----------

function HomePage() {
  const { go } = useRoute();
  const [busy, act] = useAction();
  const load = useCallback(() => api.projects(), []);
  const [data, , refresh] = useLive(load);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const loose = data?.projects.filter((p) => !p.groupId) ?? [];
  return (
    <main className="page">
      <h1 className="page-title">Your projects</h1>
      <p className="muted lead">A project holds the videos that belong together, such as a channel or a series, and the assets they share.</p>
      <div className="grid">
        {data?.groups.map((g) => (
          <GroupCard key={g.id} group={g} />
        ))}
        {naming ? (
          <section className="card group-new">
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
            <div className="row">
              <button className="btn btn-primary" disabled={busy || name.trim().length < 2} onClick={() => act(async () => go(`/g/${encodeURIComponent((await api.createGroup({ name: name.trim(), description: about.trim() })).slug)}`))}>
                Create the project
              </button>
              <button className="btn btn-quiet" onClick={() => setNaming(false)}>
                Cancel
              </button>
            </div>
          </section>
        ) : (
          <button className="card group-add" onClick={() => setNaming(true)}>
            <span className="group-plus">+</span> New project
          </button>
        )}
      </div>

      {data && <NewVideoForm groups={data.groups} runner={data.runner} onGroupsChanged={refresh} />}

      {loose.some((v) => v.started) && (
        <>
          <h2>Videos in no project</h2>
          <p className="muted small">Open one and choose a project at the top of its page to move it there.</p>
          <VideoGrid videos={loose.filter((v) => v.started)} all={data?.projects} name="loose" />
        </>
      )}
      {data && (
        <details className="home-backlog" open={loose.some((v) => !v.started)}>
          <summary>
            Backlog of videos in no project <span className="count count-quiet">{loose.filter((v) => !v.started).length}</span>
          </summary>
          <p className="muted small">Each project has a backlog of its own, on its Backlog tab. This one is for videos that belong to none.</p>
          <Backlog videos={loose} onChanged={refresh} />
        </details>
      )}
      {data && !data.projects.length && <p className="muted">No videos yet. They are kept in {data.workspace}.</p>}
      {data && data.archived.length > 0 && <Archived videos={data.archived} onChanged={refresh} />}
    </main>
  );
}

/** The videos that were put away: each can come back, or go for good. */
function Archived({ videos, onChanged }: { videos: ProjectSummary[]; onChanged: () => void }) {
  const [busy, act] = useAction();
  return (
    <details className="archived">
      <summary>
        Archived videos <span className="count count-quiet">{videos.length}</span>
      </summary>
      <ul className="archived-list">
        {videos.map((v) => (
          <li key={v.id} className="row">
            <Link to={`/p/${encodeURIComponent(v.slug)}`} className="grow">
              {v.title}
            </Link>
            <span className="muted small">archived {v.archivedAt ? ago(v.archivedAt) : ""}</span>
            <button className="btn btn-small" disabled={busy} onClick={() => act(async () => (await api.archiveVideo(v.slug, false), onChanged()), "Restored")}>
              Restore
            </button>
            <button
              className="btn btn-small btn-quiet btn-danger"
              disabled={busy}
              onClick={() => confirm(`Delete “${v.title}” for good? Its plan, scenes, renders, exports and files are removed from this computer. This cannot be undone.`) && act(async () => (await api.deleteVideo(v.slug), onChanged()), "Video deleted")}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function GroupCard({ group }: { group: GroupSummary }) {
  const long = group.videos - group.shorts;
  return (
    <Link to={`/g/${encodeURIComponent(group.slug)}`} className="card project-card">
      <h3>{group.name}</h3>
      {group.description && <p className="clamp muted small">{group.description}</p>}
      <span className="muted small">
        {long === 1 ? "1 video" : `${long} videos`}
        {group.shorts ? ` · ${group.shorts === 1 ? "1 Short" : `${group.shorts} Shorts`}` : ""} · {group.sharedAssets === 1 ? "1 shared asset" : `${group.sharedAssets} shared assets`} · {ago(group.updatedAt)}
      </span>
    </Link>
  );
}

// ---------- One project: its videos and the assets they share ----------

const GROUP_TABS = [
  { id: "backlog", name: "Backlog" },
  { id: "videos", name: "Videos" },
  { id: "assets", name: "Shared assets" },
  { id: "settings", name: "Settings" },
] as const;

function GroupPage({ slug, tab }: { slug: string; tab?: string }) {
  const { go } = useRoute();
  const [busy, act] = useAction();
  const load = useCallback(() => api.group(slug), [slug]);
  const [data, missing, refresh] = useLive<GroupSnapshot>(load);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [adding, setAdding] = useState(false);
  if (missing) {
    return (
      <main className="page">
        <p className="notice notice-bad">{missing}</p>
        <Link to="/">Back to your projects</Link>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="page">
        <p className="muted">Loading…</p>
      </main>
    );
  }
  const { group, videos } = data;
  // A project with nothing under way yet opens on what is planned for it.
  const inWork = videos.filter((v) => v.started);
  const waiting = videos.filter((v) => !v.started);
  const current = GROUP_TABS.find((t) => t.id === tab)?.id ?? (inWork.length || !waiting.length ? "videos" : "backlog");
  const base = `/g/${encodeURIComponent(slug)}`;
  const asGroups = [{ ...group }];
  const remove = () => {
    if (!confirm(`Remove the project “${group.name}”? Its ${videos.length === 1 ? "video is" : `${videos.length} videos are`} kept, in no project. Its shared assets are removed; copies already in videos stay.`)) return;
    void act(async () => (await api.deleteGroup(slug), go("/")));
  };
  return (
    <main className="page">
      <nav className="crumbs">
        <Link to="/">Projects</Link> <span>›</span> <span>{group.name}</span>
      </nav>
      <div className="project-head">
        {editing ? (
          <div className="form group-edit">
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              What it is for
              <input value={about} onChange={(e) => setAbout(e.target.value)} />
            </label>
            <div className="row">
              <button className="btn btn-primary" disabled={busy || name.trim().length < 2} onClick={() => act(async () => (await api.updateGroup(slug, { name: name.trim(), description: about.trim() }), setEditing(false), refresh()), "Saved")}>
                Save
              </button>
              <button className="btn btn-quiet" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <span className="grow" />
              <button className="btn btn-quiet btn-danger" disabled={busy} onClick={remove}>
                Remove this project
              </button>
            </div>
          </div>
        ) : (
          <div className="row">
            <div className="grow">
              <h1>{group.name}</h1>
              <p className="muted">
                {group.description ? `${group.description} · ` : ""}
                {group.videos - group.shorts === 1 ? "1 video" : `${group.videos - group.shorts} videos`}
                {group.shorts ? ` · ${group.shorts === 1 ? "1 Short" : `${group.shorts} Shorts`}` : ""} · {group.sharedAssets === 1 ? "1 shared asset" : `${group.sharedAssets} shared assets`}
              </p>
            </div>
            <button
              className="btn btn-quiet"
              onClick={() => {
                setName(group.name);
                setAbout(group.description);
                setEditing(true);
              }}
            >
              Rename
            </button>
          </div>
        )}
      </div>
      <nav className="tabs">
        {GROUP_TABS.map((t) => (
          <Link key={t.id} to={`${base}/${t.id}`} className={`tab ${t.id === current ? "tab-on" : ""}`}>
            {t.name}
            {t.id !== "settings" && <span className="count count-quiet">{t.id === "videos" ? inWork.length : t.id === "backlog" ? waiting.length : group.sharedAssets}</span>}
          </Link>
        ))}
      </nav>
      {current === "videos" && (
        <>
          {(adding || !videos.length) && <NewVideoForm groups={asGroups} group={group.slug} runner={data.runner} />}
          <VideoGrid
            videos={inWork as ProjectSummary[]}
            all={videos as ProjectSummary[]}
            tools={
              !adding && videos.length > 0 ? (
                <>
                  <button className="btn btn-primary" onClick={() => setAdding(true)}>
                    New video in this project
                  </button>
                  <span className="muted small">A new video starts with the project's shared assets already in it.</span>
                </>
              ) : undefined
            }
          />
          {!inWork.length && waiting.length > 0 && (
            <p className="muted">
              No video is under way yet. {waiting.length === 1 ? "One is" : `${waiting.length} are`} waiting in the <Link to={`${base}/backlog`}>Backlog</Link>.
            </p>
          )}
        </>
      )}
      {current === "backlog" && <Backlog videos={videos as ProjectSummary[]} group={group.slug} onChanged={refresh} />}
      {current === "assets" && <SharedAssets slug={data.librarySlug} />}
      {current === "settings" && <SettingsForm level="project" id={group.id} open={["3D scenes"]} />}
    </main>
  );
}

/** A project's shared assets, with everything a video's own Assets tab can do. */
function SharedAssets({ slug }: { slug: string }) {
  const load = useCallback(() => api.project(slug), [slug]);
  const [snap] = useLive<Snapshot>(load);
  if (!snap) return <p className="muted">Loading…</p>;
  return <AssetsTab snap={snap} slug={slug} shared />;
}
