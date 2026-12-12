import React, { useCallback, useEffect, useState } from "react";
import { api, type MovePreview, type SetupCheck, type ChannelSnapshot, type GroupSnapshot, type GroupSummary, type ProjectSummary, type Snapshot } from "./api";
import { Backlog } from "./Backlog";
import { AssetsTab } from "./Assets";
import { NewVideoForm, VideoGrid } from "./NewVideo";
import { ProjectPage } from "./ProjectPage";
import { SettingsForm } from "./Settings";
import { Crumbs, PageBar, Shell, SideSection } from "./Shell";
import { useConfirm, Chip, ago, Asking, Dialog, Link, Router, Toasts, useAction, useAsk, useLive, useMode, useRoute } from "./ui";

export function App() {
  return (
    <Toasts>
      <Asking>
        <Router>
          <Pages />
        </Router>
      </Asking>
    </Toasts>
  );
}

function Pages() {
  const { path } = useRoute();
  const video = /^\/p\/([^/]+)(?:\/([a-z]+))?/.exec(path);
  const group = /^\/g\/([^/]+)(?:\/([a-z]+))?/.exec(path);
  const channel = /^\/c\/([^/]+)(?:\/([a-z]+))?/.exec(path);
  const newVideo = /^\/new(?:\/([^/]+))?$/.exec(path);
  return (
    <Shell>
      {video ? (
        <ProjectPage key={video[1]} slug={decodeURIComponent(video[1]!)} tab={video[2]} />
      ) : channel ? (
        <ChannelPage key={channel[1]} slug={decodeURIComponent(channel[1]!)} tab={channel[2]} />
      ) : group ? (
        <GroupPage key={group[1]} slug={decodeURIComponent(group[1]!)} tab={group[2]} />
      ) : path === "/settings" ? (
        <StudioSettingsPage />
      ) : newVideo ? (
        <NewVideoPage key={newVideo[1] ?? ""} group={newVideo[1] ? decodeURIComponent(newVideo[1]) : undefined} />
      ) : path === "/setup" ? (
        <SetupPage />
      ) : (
        <HomePage />
      )}
    </Shell>
  );
}

// ---------- The studio's own settings ----------

function StudioSettingsPage() {
  return (
    <main className="page">
      <Crumbs>
        <Link to="/">Home</Link> <span>›</span> <span>Global settings</span>
      </Crumbs>
      <PageBar title="Global settings" meta="What every project and video follows unless it sets its own" />
      <SettingsForm level="studio" />
    </main>
  );
}

// ---------- What is installed on this computer ----------

const SETUP_STATE = { ready: { tone: "good", label: "Ready" }, "stand-in": { tone: "warn", label: "Stand-in" }, missing: { tone: "quiet", label: "Not set up" } } as const;

/** What the studio can use on this computer, what each part unlocks, and how to set up what is missing. */
function SetupPage() {
  const [check, setCheck] = useState<SetupCheck>();
  const [busy, act] = useAction();
  useEffect(() => void api.setupCheck().then(setCheck), []);
  return (
    <main className="page">
      <Crumbs>
        <Link to="/">Home</Link> <span>›</span> <span>Set-up check</span>
      </Crumbs>
      <PageBar title="Set-up check" meta={check ? `${check.ready} of ${check.total} ready` : "Looking…"}>
        <button className="btn" disabled={busy} onClick={() => act(async () => setCheck(await api.recheckSetup()), "Checked again")}>
          Check again
        </button>
      </PageBar>
      <p className="muted lead">
        What this computer has for making videos. The first two are needed for every video; the rest unlock kinds of scene and sound, and the studio works without them. Run a command in the studio's folder, then press Check again. The voice
        and Claude are read when the studio starts, so restart it after setting those up.
      </p>
      {check && (
        <div className="setup-list">
          {check.items.map((i) => (
            <section key={i.id} className="card setup-item">
              <div className="row centred">
                <h3 className="grow">{i.name}</h3>
                {i.needed && <span className="muted small">Needed</span>}
                <Chip tone={SETUP_STATE[i.state].tone}>{SETUP_STATE[i.state].label}</Chip>
              </div>
              <p className="muted small">{i.detail}</p>
              <p>{i.unlocks}</p>
              {i.how && (
                <p className="small">
                  To set it up:{" "}
                  {i.how.startsWith("npm ") ? (
                    <>
                      <code>{i.how.split(", or ")[0]}</code>
                      {i.how.includes(", or ") ? `, or ${i.how.split(", or ").slice(1).join(", or ")}` : ""}
                    </>
                  ) : (
                    i.how
                  )}
                </p>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

// ---------- A new video, on a page of its own ----------

/** The new-video form alone on its page, for a project when one is named, so nothing else competes with it. */
function NewVideoPage({ group }: { group?: string }) {
  const load = useCallback(() => api.projects(), []);
  const [data, , refresh] = useLive(load);
  const [mode] = useMode();
  const story = mode === "story";
  const inGroup = group ? data?.groups.find((g) => g.slug === group) : undefined;
  const back = inGroup ? `/g/${encodeURIComponent(inGroup.slug)}` : "/";
  return (
    <main className="page">
      <Crumbs>
        <Link to="/">Home</Link> <span>›</span>
        {inGroup && (
          <>
            <Link to={back}>{inGroup.name}</Link> <span>›</span>
          </>
        )}
        <span>{story ? "New story" : "New video"}</span>
      </Crumbs>
      <PageBar title={story ? "New story" : "New video"} meta={inGroup ? `In ${inGroup.name}` : undefined}>
        <Link to={back} className="btn btn-quiet">
          Cancel
        </Link>
      </PageBar>
      {data && <NewVideoForm key={mode} mode={mode} groups={inGroup ? [inGroup] : data.groups} group={inGroup?.slug} runner={data.runner} onGroupsChanged={refresh} />}
    </main>
  );
}

// ---------- Everything: the projects, and the videos in none ----------

function HomePage() {
  const load = useCallback(() => api.projects(), []);
  const [data, , refresh] = useLive(load);
  const [mode] = useMode();
  const story = mode === "story";
  const loose = data?.projects.filter((p) => !p.groupId && p.mode === mode) ?? [];
  const mine = data?.projects.filter((p) => p.mode === mode && !p.shortOf).length ?? 0;
  return (
    <main className="page">
      <Crumbs>
        <span>Home</span>
      </Crumbs>
      <PageBar title={story ? "Your stories" : "Home"} meta={data ? `${data.groups.length === 1 ? "1 project" : `${data.groups.length} projects`} · ${mine === 1 ? `1 ${story ? "story" : "video"}` : `${mine} ${story ? "stories" : "videos"}`}` : undefined}>
        <Link to="/new" className="btn btn-primary">
          {story ? "New story" : "New video"}
        </Link>
      </PageBar>
      <p className="muted lead">
        {story
          ? "Story mode makes cartoons from your own Grease Pencil drawings: a cast you approve, a screenplay with voices, and shots staged in Blender. A project holds the stories that belong together and the cast they share. Start one with “New project” in the sidebar."
          : "A channel holds your projects, and a project holds the videos that belong together, such as a series, and the files they share. A channel's logo, intro and outro go into every video of it. Start a project with “New project” in the sidebar."}
      </p>
      {data?.channels.map((c) => {
        const projects = data.groups.filter((g) => g.channelId === c.id);
        // With one channel and nothing in it there is nothing to group yet.
        if (data.channels.length === 1 && !projects.length) return null;
        return (
          <section key={c.id} className="channel-block">
            <div className="row channel-block-head">
              <h2>
                <Link to={`/c/${encodeURIComponent(c.slug)}`}>{c.name}</Link>
              </h2>
              <span className="muted small">
                {c.projects === 1 ? "1 project" : `${c.projects} projects`}
                {c.intro || c.outro ? ` · ${[c.intro && "intro", c.outro && "outro"].filter(Boolean).join(" and ")} on every video` : ""}
              </span>
            </div>
            {projects.length > 0 ? (
              <div className="grid">
                {projects.map((g) => (
                  <GroupCard key={g.id} group={g} />
                ))}
              </div>
            ) : (
              <p className="muted small">No project in this channel yet. Make one with “New project” in the sidebar while the channel is open.</p>
            )}
          </section>
        );
      })}

      {loose.some((v) => v.started) && (
        <>
          <h2>{story ? "Stories in no project" : "Videos in no project"}</h2>
          <p className="muted small">Open one and choose a project at the top of its page to move it there.</p>
          <VideoGrid videos={loose.filter((v) => v.started)} all={data?.projects} name="loose" />
        </>
      )}
      {data && (
        <details className="home-backlog" open={loose.some((v) => !v.started)}>
          <summary>
            Backlog of {story ? "stories" : "videos"} in no project <span className="count count-quiet">{loose.filter((v) => !v.started).length}</span>
          </summary>
          <p className="muted small">Each project has a backlog of its own, on its Backlog tab. This one is for videos that belong to none.</p>
          <Backlog videos={loose} mode={mode} onChanged={refresh} />
        </details>
      )}
      {data && !data.projects.some((p) => p.mode === mode) && <p className="muted">{story ? "No stories yet" : "No videos yet"}. They are kept in {data.workspace}.</p>}
      {data && data.archived.length > 0 && <Archived videos={data.archived} onChanged={refresh} />}
    </main>
  );
}

/** The videos that were put away: each can come back, or go for good. */
function Archived({ videos, onChanged }: { videos: ProjectSummary[]; onChanged: () => void }) {
  const confirm = useConfirm();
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
              onClick={async () => (await confirm(`Delete “${v.title}” for good? Its plan, scenes, renders, exports and files are removed from this computer. This cannot be undone.`)) && act(async () => (await api.deleteVideo(v.slug), onChanged()), "Video deleted")}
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
  const [mode] = useMode();
  const story = mode === "story";
  // Each mode counts its own kind: stories in story mode, explainers otherwise.
  const long = story ? group.stories : group.videos - group.stories;
  const noun = story ? ["story", "stories"] : ["video", "videos"];
  return (
    <Link to={`/g/${encodeURIComponent(group.slug)}`} className="card project-card">
      <h3>{group.name}</h3>
      {group.description && <p className="clamp muted small">{group.description}</p>}
      <span className="muted small">
        {long === 1 ? `1 ${noun[0]}` : `${long} ${noun[1]}`}
        {group.shorts ? ` · ${group.shorts === 1 ? "1 Short" : `${group.shorts} Shorts`}` : ""} · {group.sharedAssets === 1 ? "1 project file" : `${group.sharedAssets} project files`} · {ago(group.updatedAt)}
      </span>
    </Link>
  );
}

// ---------- One project: its videos and the assets they share ----------

const GROUP_TABS = [
  { id: "backlog", name: "Backlog" },
  { id: "videos", name: "Videos" },
  { id: "assets", name: "Project files" },
  { id: "settings", name: "Settings" },
] as const;

function GroupPage({ slug, tab }: { slug: string; tab?: string }) {
  const confirm = useConfirm();
  const { go } = useRoute();
  const [busy, act] = useAction();
  const load = useCallback(() => api.group(slug), [slug]);
  const [data, missing, refresh] = useLive<GroupSnapshot>(load);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [moving, setMoving] = useState(false);
  const [mode] = useMode();
  if (missing) {
    return (
      <main className="page">
        <p className="notice notice-bad">{missing}</p>
        <Link to="/">Back to Home</Link>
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
  const { group } = data;
  // The lists show the kind of video the studio is switched to: explainers, or stories.
  const videos = data.videos.filter((v) => v.mode === mode);
  const story = mode === "story";
  // A project with nothing under way yet opens on what is planned for it.
  const inWork = videos.filter((v) => v.started);
  const waiting = videos.filter((v) => !v.started);
  const current = GROUP_TABS.find((t) => t.id === tab)?.id ?? (inWork.length || !waiting.length ? "videos" : "backlog");
  const base = `/g/${encodeURIComponent(slug)}`;
  // The same sections in the sidebar and, while it is hidden, as tabs.
  const tabs = GROUP_TABS.map((t) => ({
    id: t.id,
    name: story && t.id === "videos" ? "Stories" : story && t.id === "assets" ? "Shared cast and files" : t.name,
    count: t.id === "settings" ? undefined : t.id === "videos" ? inWork.length : t.id === "backlog" ? waiting.length : group.sharedAssets,
  }));
  const remove = async () => {
    if (!(await confirm(`Remove the project “${group.name}”? Its ${data.videos.length === 1 ? "video is" : `${data.videos.length} videos are`} kept, in no project. Its project files are removed; copies already in videos stay.`))) return;
    void act(async () => (await api.deleteGroup(slug), go("/")));
  };
  return (
    <main className="page">
      <Crumbs>
        <Link to="/">Home</Link> <span>›</span> <Link to={`/c/${encodeURIComponent(data.channel.slug)}`}>{data.channel.name}</Link> <span>›</span> <span>{group.name}</span>
      </Crumbs>
      <PageBar title={group.name} meta={`${group.description ? `${group.description} · ` : ""}${story ? (group.stories === 1 ? "1 story" : `${group.stories} stories`) : group.videos - group.stories === 1 ? "1 video" : `${group.videos - group.stories} videos`}${group.shorts ? ` · ${group.shorts === 1 ? "1 Short" : `${group.shorts} Shorts`}` : ""} · ${group.sharedAssets === 1 ? "1 project file" : `${group.sharedAssets} project files`}`}>
        <button className="btn btn-quiet" onClick={() => setMoving(true)} title={`In the channel ${data.channel.name}`}>
          Move to channel
        </button>
        {!editing && (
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
        )}
      </PageBar>
      {moving && <MoveToChannel group={group.slug} name={group.name} current={data.channel.slug} channels={data.channels} onClose={() => setMoving(false)} onMoved={refresh} />}
      <SideSection kicker="This project" title={group.name} groups={[{ items: tabs.map((t) => ({ to: `${base}/${t.id}`, name: t.name, on: t.id === current, count: t.count, quiet: true })) }]} />
      {editing && (
        <div className="project-head">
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
        </div>
      )}
      <nav className="tabs">
        {tabs.map((t) => (
          <Link key={t.id} to={`${base}/${t.id}`} className={`tab ${t.id === current ? "tab-on" : ""}`}>
            {t.name}
            {t.count !== undefined && <span className="count count-quiet">{t.count}</span>}
          </Link>
        ))}
      </nav>
      {current === "videos" && (
        <>
          {!videos.length && (
            <section className="card empty-start">
              <h3>{story ? "No stories in this project yet" : "No videos in this project yet"}</h3>
              <p className="muted">{story ? "A new story starts with the project's shared cast already in it." : "A new video starts with the project's files already in it."}</p>
              <Link to={`/new/${encodeURIComponent(group.slug)}`} className="btn btn-primary">
                {story ? "New story in this project" : "New video in this project"}
              </Link>
            </section>
          )}
          <VideoGrid
            videos={inWork as ProjectSummary[]}
            all={videos as ProjectSummary[]}
            tools={
              videos.length > 0 ? (
                <>
                  <Link to={`/new/${encodeURIComponent(group.slug)}`} className="btn btn-primary">
                    {story ? "New story in this project" : "New video in this project"}
                  </Link>
                  <span className="muted small">{story ? "A new story starts with the project's shared cast already in it." : "A new video starts with the project's files already in it."}</span>
                </>
              ) : undefined
            }
          />
          {!inWork.length && waiting.length > 0 && (
            <p className="muted">
              {story ? "No story is under way yet." : "No video is under way yet."} {waiting.length === 1 ? "One is" : `${waiting.length} are`} waiting in the <Link to={`${base}/backlog`}>Backlog</Link>.
            </p>
          )}
        </>
      )}
      {current === "backlog" && <Backlog videos={videos as ProjectSummary[]} group={group.slug} mode={mode} onChanged={refresh} />}
      {current === "assets" && <SharedAssets slug={data.librarySlug} story={story} />}
      {current === "settings" && <SettingsForm level="project" id={group.id} />}
    </main>
  );
}

/**
 * Move a project to another channel. Before anything moves, it says what changes: the
 * settings, the intro and outro, the files the videos are given and the old channel's files
 * no scene uses, which can be taken out. With one channel, it offers to make a second.
 */
function MoveToChannel({ group, name, current, channels, onClose, onMoved }: { group: string; name: string; current: string; channels: { slug: string; name: string }[]; onClose: () => void; onMoved: () => void }) {
  const [busy, act] = useAction();
  const others = channels.filter((c) => c.slug !== current);
  const [to, setTo] = useState(others[0]?.slug ?? "");
  const [newName, setNewName] = useState("");
  const [preview, setPreview] = useState<MovePreview>();
  const [drop, setDrop] = useState(true);
  useEffect(() => {
    setPreview(undefined);
    if (to) void api.previewMove(group, to).then(setPreview).catch(() => undefined);
  }, [group, to]);
  const make = () =>
    act(async () => {
      const made = await api.createChannel({ name: newName.trim() });
      setTo(made.slug);
      setNewName("");
      onMoved();
    }, "Channel made");
  const move = () =>
    act(async () => {
      const done = await api.moveGroup(group, to, drop);
      onMoved();
      onClose();
      return done;
    }, `Moved to ${preview?.to.name ?? "the channel"}`);
  const p = preview;
  const swap = (what: string, slot?: { from: string | null; to: string | null }) => (!slot || slot.from === slot.to ? null : <li>{what}: {slot.from ?? "none"} becomes {slot.to ?? "none"}.</li>);
  return (
    <Dialog title={`Move “${name}” to another channel`} onClose={onClose} wide>
      {others.length === 0 && !to ? (
        <>
          <p>This is your only channel. Make a second one to move the project there.</p>
          <div className="row">
            <input value={newName} placeholder="Name of the new channel" onChange={(e) => setNewName(e.target.value)} />
            <button className="btn btn-primary" disabled={busy || newName.trim().length < 2} onClick={() => void make()}>
              Make the channel
            </button>
          </div>
        </>
      ) : (
        <>
          <label>
            Move to
            <select value={to} disabled={busy} onChange={(e) => setTo(e.target.value)}>
              {channels
                .filter((c) => c.slug !== current)
                .map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          {!p ? (
            <p className="muted">Working out what changes…</p>
          ) : (
            <>
              <p>
                Its {p.videos === 1 ? "video moves" : `${p.videos} videos move`} with it, Shorts included. From now on:
              </p>
              <ul>
                {swap("Intro", p.intro)}
                {swap("Outro", p.outro)}
                {p.settings.length ? (
                  <li>
                    {p.settings.length === 1 ? "One setting differs" : `${p.settings.length} settings differ`}: {p.settings.slice(0, 6).map((s) => `${s.label} (${s.from} becomes ${s.to})`).join("; ")}
                    {p.settings.length > 6 ? "; and more" : ""}.
                  </li>
                ) : (
                  <li>The two channels set the same settings, so nothing changes there.</li>
                )}
                {p.adds.length > 0 && <li>Every video is given the channel's files: {p.adds.join(", ")}.</li>}
                {p.intro.from === p.intro.to && p.outro.from === p.outro.to && !p.adds.length && <li>{p.to.name} has no intro, outro or files of its own yet.</li>}
              </ul>
              {p.unused.length > 0 && (
                <label className="check">
                  <input type="checkbox" checked={drop} onChange={(e) => setDrop(e.target.checked)} /> Take {p.from.name}'s files out of the videos where no scene uses them: {p.unused.join(", ")}
                </label>
              )}
              {p.used.length > 0 && <p className="muted small">Kept, because scenes use them: {p.used.join(", ")}.</p>}
              {p.exported > 0 && <p className="notice small">{p.exported === 1 ? "1 video was" : `${p.exported} videos were`} exported before. An export keeps the intro and outro it was made with: export again to change them.</p>}
            </>
          )}
          <div className="row dialog-actions">
            <button className="btn btn-quiet" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={busy || !p} onClick={() => void move()}>
              Move to {p?.to.name ?? "the channel"}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/** A project's shared assets, with everything a video's own Assets tab can do. */
function SharedAssets({ slug, story }: { slug: string; story?: boolean }) {
  const load = useCallback(() => api.project(slug), [slug]);
  const [snap] = useLive<Snapshot>(load);
  if (!snap) return <p className="muted">Loading…</p>;
  return <AssetsTab snap={snap} slug={slug} shared story={story} />;
}

// ---------- One channel: its projects, its assets, its intro and outro ----------

const CHANNEL_TABS = [
  { id: "projects", name: "Projects" },
  { id: "branding", name: "Intro and outro" },
  { id: "assets", name: "Channel files" },
  { id: "settings", name: "Settings" },
] as const;

function ChannelPage({ slug, tab }: { slug: string; tab?: string }) {
  const confirm = useConfirm();
  const { go } = useRoute();
  const [busy, act] = useAction();
  const load = useCallback(() => api.channel(slug), [slug]);
  const [data, missing, refresh] = useLive<ChannelSnapshot>(load);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  if (missing) {
    return (
      <main className="page">
        <p className="notice notice-bad">{missing}</p>
        <Link to="/">Back to Home</Link>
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
  const { channel } = data;
  const current = CHANNEL_TABS.find((t) => t.id === tab)?.id ?? "projects";
  const base = `/c/${encodeURIComponent(slug)}`;
  const tabs = CHANNEL_TABS.map((t) => ({ ...t, count: t.id === "projects" ? channel.projects : t.id === "assets" ? channel.assets : undefined }));
  const remove = async () => {
    if (!(await confirm(`Remove the channel “${channel.name}”? Its files, intro and outro are removed. Copies already in videos stay.`))) return;
    void act(async () => (await api.deleteChannel(slug), go("/")), "Channel removed");
  };
  return (
    <main className="page">
      <Crumbs>
        <Link to="/">Home</Link> <span>›</span> <span>{channel.name}</span>
      </Crumbs>
      <PageBar title={channel.name} meta={`${channel.description ? `${channel.description} · ` : ""}${channel.projects === 1 ? "1 project" : `${channel.projects} projects`} · ${channel.videos === 1 ? "1 video" : `${channel.videos} videos`} · ${channel.assets === 1 ? "1 file" : `${channel.assets} files`}`}>
        {!editing && (
          <button
            className="btn btn-quiet"
            onClick={() => {
              setName(channel.name);
              setAbout(channel.description);
              setEditing(true);
            }}
          >
            Rename
          </button>
        )}
      </PageBar>
      <SideSection kicker="This channel" title={channel.name} groups={[{ items: tabs.map((t) => ({ to: `${base}/${t.id}`, name: t.name, on: t.id === current, count: t.count, quiet: true })) }]} />
      {editing && (
        <div className="project-head">
          <div className="form group-edit">
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              What it is about
              <input value={about} onChange={(e) => setAbout(e.target.value)} />
            </label>
            <div className="row">
              <button className="btn btn-primary" disabled={busy || name.trim().length < 2} onClick={() => act(async () => { const made = await api.updateChannel(slug, { name: name.trim(), description: about.trim() }); setEditing(false); if (made.slug !== slug) go(`/c/${encodeURIComponent(made.slug)}/${current}`); else refresh(); }, "Saved")}>
                Save
              </button>
              <button className="btn btn-quiet" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <span className="grow" />
              {!channel.first && (
                <button className="btn btn-quiet btn-danger" disabled={busy || channel.projects > 0} title={channel.projects ? "Move its projects to another channel first" : undefined} onClick={remove}>
                  Remove this channel
                </button>
              )}
            </div>
            {channel.first && <p className="muted small">This is your first channel. Videos in no project belong to it, so it stays; rename it as you like.</p>}
          </div>
        </div>
      )}
      <nav className="tabs">
        {tabs.map((t) => (
          <Link key={t.id} to={`${base}/${t.id}`} className={`tab ${t.id === current ? "tab-on" : ""}`}>
            {t.name}
            {t.count !== undefined && <span className="count count-quiet">{t.count}</span>}
          </Link>
        ))}
      </nav>
      {current === "projects" &&
        (data.groups.length ? (
          <div className="grid">
            {data.groups.map((g) => (
              <GroupCard key={g.id} group={g} />
            ))}
          </div>
        ) : (
          <p className="muted">No project in this channel yet. Make one with “New project” in the sidebar, or move one here from its page.</p>
        ))}
      {current === "branding" && <Branding data={data} slug={slug} onChanged={refresh} />}
      {current === "assets" && (
        <>
          <p className="muted small">Pictures, fonts and other files added here are copied into every video of the channel, so a scene can show the logo. Video clips stay here: they are for the intro and outro.</p>
          <SharedAssets slug={data.librarySlug} />
        </>
      )}
      {current === "settings" && <SettingsForm level="channel" id={channel.id} />}
    </main>
  );
}

/** The channel's intro and outro: which picture or clip opens and closes every video. */
function Branding({ data, slug, onChanged }: { data: ChannelSnapshot; slug: string; onChanged: () => void }) {
  const [busy, act] = useAction();
  const base = `/c/${encodeURIComponent(slug)}`;
  const slots = [
    { slot: "intro" as const, name: "Intro", does: "Plays before the first scene of every video in this channel.", chosen: data.channel.intro },
    { slot: "outro" as const, name: "Outro", does: "Plays after the last scene: a place for the logo, a subscribe card or what to watch next.", chosen: data.channel.outro },
  ];
  return (
    <>
      <p className="muted small">
        Choose a picture, such as the logo, or a short clip from the <Link to={`${base}/assets`}>channel files</Link>. They are joined on whenever a whole video is put together or exported. A picture stays on screen for a few seconds and a clip plays for its own length; both are set under <Link to={`${base}/settings`}>Settings</Link>, Output, where a project or a single video can also leave them off. Shorts go without unless you switch them on there.
      </p>
      <div className="bumper-grid">
        {slots.map(({ slot, name, does, chosen }) => (
          <div key={slot} className="card bumper-card">
            <h3>{name}</h3>
            <p className="muted small">{does}</p>
            <div className="bumper-preview">
              {chosen ? chosen.kind === "video" ? <video src={chosen.url ?? undefined} controls muted preload="metadata" /> : <img src={chosen.url ?? undefined} alt={chosen.label} /> : <span className="muted small">None</span>}
            </div>
            <label>
              {name} from
              <select value={chosen?.id ?? ""} disabled={busy} onChange={(e) => void act(async () => (await api.setBumper(slug, slot, e.target.value || null), onChanged()), e.target.value ? `${name} chosen` : `No ${slot}`)}>
                <option value="">None</option>
                {data.bumperChoices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} ({a.kind === "video" ? `clip${a.durationSec ? `, ${a.durationSec.toFixed(1)}s` : ""}` : "picture"})
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
      {!data.bumperChoices.length && (
        <p className="notice">
          The channel has no picture or clip yet. Add the logo or an intro clip under <Link to={`${base}/assets`}>Channel files</Link>, then choose it here.
        </p>
      )}
    </>
  );
}
