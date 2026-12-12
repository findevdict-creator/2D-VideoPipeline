import React, { useRef, useState } from "react";
import { CastSection } from "./Cast";
import { api, type Asset, type AssetSource, type Photo, type Snapshot } from "./api";
import { useConfirm, Chip, duration, useAction } from "./ui";

// ---------- Assets ----------

const ASSET_GROUPS: { name: string; kinds: string[] }[] = [
  { name: "Documents and links", kinds: ["document"] },
  { name: "Images", kinds: ["image"] },
  { name: "Video clips", kinds: ["video"] },
  { name: "Sounds and music", kinds: ["audio_sfx", "audio_music"] },
  { name: "3D models", kinds: ["model"] },
  { name: "Other files", kinds: ["font", "other"] },
];

/**
 * A video's files, or with `shared` the files of a whole project, which every video in it
 * is given a copy of. Both are added, described and marked as references the same way.
 */
export function AssetsTab({ snap, slug, shared = false, story = snap.project.mode === "story" }: { snap: Snapshot; slug: string; shared?: boolean; story?: boolean }) {
  const [busy, act] = useAction();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const upload = (files: FileList | File[]) =>
    act(async () => {
      for (const file of Array.from(files)) await api.upload(slug, file);
    }, "Added");
  const waiting = !shared && !snap.started;
  return (
    <>
      {waiting && story && (
        <p className="notice">
          Nothing has been written yet. Add your Grease Pencil files here first: the story is written for the characters, sets and props you have. Then press <strong>Start the outline</strong> above.
        </p>
      )}
      {waiting && !story && (
        <p className="notice">
          Nothing has been written yet. Add the files and links the video should be built on, then press <strong>Start the outline</strong> above. Claude reads them before it plans. To have Claude look for sources and pictures on the
          web, use the Research tab.
        </p>
      )}
      {shared && (
        <p className="muted lead">
          Files added here belong to the project. Every video in it gets a copy, now and when a new video is created, so a logo, a character sheet, a style reference or a report is added once. A video can still remove its copy, and what you
          write about a file here is written in every video.
        </p>
      )}
      <div
        className={`drop ${over ? "drop-over" : ""}`}
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
        }}
      >
        <p>
          <strong>{story ? "Drop your Grease Pencil files (.blend) here, and any images, sounds or documents the story needs" : "Drop images, video clips, sounds, 3D models or documents here"}</strong>
        </p>
        <p className="muted small">Your images and clips are shown as they are: Claude adds no credit or "AI-generated" tag to them.</p>
        <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Adding…" : "Choose files"}
        </button>
        <input ref={input} type="file" multiple hidden onChange={(e) => e.target.files?.length && upload(e.target.files).then(() => (e.target.value = ""))} />
        <details className="small drop-help">
          <summary>What each kind of file is used for</summary>
          <p className="muted">
            Use them in image and video-clip scenes, or mark one as a reference to show Claude a style, a layout or a kind of motion. A reference is a direction, not something to copy. A model made in Blender goes in as a .blend or .glb file, and 3D
            scenes can move its named parts and play its animations. Claude can also build one for a video, under the video's Shared parts. A report the video should be built on goes in as a PDF, a Word file or plain text: Claude reads it before it plans, takes its facts from it, and can show its charts.
          </p>
        </details>
      </div>
      {story && <CastSection snap={snap} story />}
      <div className="fold-cards">
        <details className="card fold-card">
          <summary>Add a link</summary>
          <AddLink slug={slug} />
        </details>
        <details className="card fold-card">
          <summary>
            AI images <Chip tone={snap.images.enabled ? "good" : "quiet"}>{snap.images.enabled ? "Allowed" : "Off"}</Chip>
          </summary>
          <GeneratedImages snap={snap} slug={slug} shared={shared} />
        </details>
        <details className="card fold-card">
          <summary>
            Photos from Unsplash <Chip tone={snap.photos.ready ? "good" : "quiet"}>{snap.photos.ready ? "Free" : "Needs a key"}</Chip>
          </summary>
          <UnsplashPhotos snap={snap} slug={slug} />
        </details>
        <details className="card fold-card">
          <summary>{shared ? "Add from a video or another project" : "Add from another video or project"}</summary>
          <CopyAssets slug={slug} />
        </details>
      </div>
      {!snap.assets.length && !story && <p className="muted">No files yet.</p>}
      {!story && <CastSection snap={snap} story={false} />}
      {ASSET_GROUPS.map((group) => {
        const assets = snap.assets.filter((a) => group.kinds.includes(a.kind));
        if (!assets.length) return null;
        return (
          <section key={group.name} className="asset-group">
            <h4>
              {group.name} <span className="muted">· {assets.length}</span>
            </h4>
            <div className="grid">
              {assets.map((asset) => (
                <AssetCard key={asset.id} asset={asset} shared={shared} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

/** Take files from a project's shared assets or from another video. Each is copied, so this video stays complete in itself. */
function CopyAssets({ slug }: { slug: string }) {
  const [busy, act] = useAction();
  const [sources, setSources] = useState<AssetSource[]>();
  const [from, setFrom] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const load = () => act(async () => setSources((await api.assetSources(slug)).sources));
  const source = sources?.find((s) => s.slug === from) ?? sources?.[0];
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  if (!sources) {
    return (
      <>
        <p className="muted small">Use a file you already added somewhere else: in another video, or in the files of any project or channel. It is copied here with its name and its notes.</p>
        <button className="btn" disabled={busy} onClick={load}>
          {busy ? "Looking…" : "Show what there is"}
        </button>
      </>
    );
  }
  if (!sources.length) return <p className="muted small">No other video or project has a file that is not here already.</p>;
  return (
    <>
      <label>
        Take from
        <select
          value={source?.slug ?? ""}
          onChange={(e) => {
            setFrom(e.target.value);
            setChosen([]);
          }}
        >
          {sources.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
              {!s.shared && s.group ? ` (${s.group})` : ""} · {s.assets.length} {s.assets.length === 1 ? "file" : "files"}
            </option>
          ))}
        </select>
      </label>
      <ul className="pick">
        {source?.assets.map((a) => (
          <li key={a.id}>
            <label className="check">
              <input type="checkbox" checked={chosen.includes(a.id)} onChange={() => toggle(a.id)} />
              {a.url ? <img src={a.url} alt="" loading="lazy" /> : <span className="pick-kind">{a.kind === "model" ? "3D" : a.kind.replace("audio_", "")}</span>}
              <span>{a.label}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="row">
        <button
          className="btn btn-primary"
          disabled={busy || !chosen.length}
          onClick={() =>
            act(async () => {
              await api.copyAssets(slug, chosen);
              setChosen([]);
              setSources((await api.assetSources(slug)).sources);
            }, "Added")
          }
        >
          {busy ? "Adding…" : chosen.length > 1 ? `Add ${chosen.length} files` : "Add the file"}
        </button>
        <button className="link" disabled={busy} onClick={() => setChosen(source?.assets.map((a) => a.id) ?? [])}>
          Choose all
        </button>
      </div>
    </>
  );
}

/** Add an article or a YouTube video by its address, as what the video is about or what it should be like. */
function AddLink({ slug }: { slug: string }) {
  const [busy, act] = useAction();
  const [url, setUrl] = useState("");
  const [use, setUse] = useState("");
  const [note, setNote] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const video = /youtu\.?be/i.test(url);
  const chosen = use || (video ? "model" : "source");
  return (
    <section>
      <p className="muted small">
        Paste the address of an article to build the video on it, or of a YouTube video to make yours like it. An article's text is fetched and kept as a document. For a YouTube video the studio gets the title,
        the thumbnail and the transcript, not the pictures: to have Claude follow how a video looks and moves, add a clip of it as a file and mark it as a reference.
      </p>
      <div className="row wrap">
        <label className="grow">
          Address
          <input value={url} placeholder="https://…" onChange={(e) => (setUrl(e.target.value), setWarnings([]))} />
        </label>
        <label>
          Use it as
          <select value={chosen} onChange={(e) => setUse(e.target.value)}>
            <option value="source">what the video is about</option>
            <option value="model">what the video should be like</option>
          </select>
        </label>
      </div>
      <label>
        What Claude should do with it
        <input value={note} placeholder={chosen === "model" ? "For example: the same fast opening and one idea per scene" : "For example: explain the three findings, leave out the history"} onChange={(e) => setNote(e.target.value)} />
      </label>
      <button
        className="btn btn-primary"
        disabled={busy || url.trim().length < 4}
        onClick={() =>
          act(async () => {
            const added = await api.addLink(slug, { url: url.trim(), use: chosen, note: note.trim() || undefined });
            setWarnings(added.warnings);
            setUrl("");
            setNote("");
            setUse("");
          }, "Added")
        }
      >
        {busy ? "Fetching…" : "Add link"}
      </button>
      {warnings.map((w) => (
        <p key={w} className="notice small">
          {w}
        </p>
      ))}
    </section>
  );
}

/** The switch that allows AI-generated images for this video, the key, and a box to ask for one. */
function GeneratedImages({ snap, slug, shared }: { snap: Snapshot; slug: string; shared: boolean }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const im = snap.images;
  const [prompt, setPrompt] = useState("");
  const [label, setLabel] = useState("");
  const [aspect, setAspect] = useState<string>(snap.project.aspect);
  const [key, setKey] = useState("");
  const [editKey, setEditKey] = useState(false);
  const needsKey = im.engine !== "mock" && !im.keyFrom;
  return (
    <section>
      <label className="check">
        <input type="checkbox" checked={im.enabled} disabled={busy} onChange={(e) => act(() => api.allowImages(slug, e.target.checked), e.target.checked ? "Generated images are allowed here" : "Generated images are off here")} />
        {shared ? "Allow making AI-generated images here, as project files" : "Allow AI-generated images in this video"}
      </label>
      <p className="muted small">
        Off: Claude draws everything in code and uses only the files you add. On: Claude may also make pictures with Google's image model ({im.model}) for image scenes, and you can ask for one here. Each image
        is charged to your Google key. Claude has made {im.madeByClaude} of at most {im.limit} for this video.
      </p>
      {im.engine === "mock" && <p className="notice small">The stand-in image engine is in use, so pictures are plain coloured placeholders and nothing is charged.</p>}
      {im.enabled && (needsKey || editKey) && (
        <div className="row wrap">
          <label className="grow">
            Google AI Studio key
            <input type="password" value={key} placeholder="Paste the key from aistudio.google.com/apikey" autoComplete="off" onChange={(e) => setKey(e.target.value)} />
          </label>
          <button className="btn btn-primary" disabled={busy || !key.trim()} onClick={() => act(async () => (await api.saveImageKey(key), setKey(""), setEditKey(false)), "Key saved")}>
            Save key
          </button>
        </div>
      )}
      {im.enabled && needsKey && <p className="muted small">The key is kept in your projects folder on this computer, not in the repository, and is sent only to Google.</p>}
      {im.enabled && !needsKey && im.engine !== "mock" && !editKey && (
        <p className="muted small">
          A key is set{im.keyFrom === "environment" ? " (GEMINI_API_KEY)" : im.keyFrom === "config" ? " (pipeline.config.json)" : ""}.{" "}
          {im.keyFrom === "studio" && (
            <>
              <button className="link" onClick={() => setEditKey(true)}>
                Change it
              </button>{" "}
              ·{" "}
              <button className="link danger" disabled={busy} onClick={async () => (await confirm("Forget the key?")) && act(() => api.saveImageKey(""), "Key removed")}>
                Forget it
              </button>
            </>
          )}
        </p>
      )}
      {im.ready && (
        <>
          <label>
            Make an image
            <textarea rows={3} value={prompt} placeholder="Describe the picture: the subject, the setting, the style and the light. For example: a watercolour of a lighthouse on a cliff at dusk, soft warm light, no text" onChange={(e) => setPrompt(e.target.value)} />
          </label>
          <div className="row wrap">
            <label>
              Name
              <input value={label} placeholder="optional" maxLength={60} onChange={(e) => setLabel(e.target.value)} />
            </label>
            <label>
              Shape
              <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
                {im.aspects.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary" disabled={busy || prompt.trim().length < 10} onClick={() => act(async () => (await api.generateImage(slug, { prompt, label: label || undefined, aspect }), setPrompt(""), setLabel("")), "Image added below")}>
              {busy ? "Generating…" : "Generate"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** Search Unsplash for real photographs and add one as an image. Free with the person's own access key. */
function UnsplashPhotos({ snap, slug }: { snap: Snapshot; slug: string }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const ph = snap.photos;
  const [w, h] = snap.project.aspect.split(":").map(Number) as [number, number];
  const [query, setQuery] = useState("");
  const [orientation, setOrientation] = useState(w > h ? "landscape" : w < h ? "portrait" : "squarish");
  const [found, setFound] = useState<{ query: string; orientation: string; page: number; pages: number; total: number; photos: Photo[] }>();
  const [adding, setAdding] = useState("");
  const [key, setKey] = useState("");
  const [editKey, setEditKey] = useState(false);
  const needsKey = ph.engine !== "mock" && !ph.keyFrom;
  const unsplash = (
    <a href={ph.unsplashUrl} target="_blank" rel="noreferrer">
      Unsplash
    </a>
  );
  const search = (q: string, o: string, page: number) =>
    act(async () => {
      const r = await api.searchPhotos(slug, { query: q, orientation: o, page });
      setFound((before) => ({ query: q, orientation: o, page: r.page, pages: r.pages, total: r.total, photos: page > 1 && before ? [...before.photos, ...r.results.filter((n) => !before.photos.some((p) => p.id === n.id))] : r.results }));
    });
  const add = (photo: Photo) => {
    setAdding(photo.id);
    return act(async () => {
      try {
        const { id } = await api.addPhoto(slug, photo.id);
        setFound((f) => f && { ...f, photos: f.photos.map((p) => (p.id === photo.id ? { ...p, assetId: id } : p)) });
      } finally {
        setAdding("");
      }
    }, "Photo added below");
  };
  return (
    <section>
      <p className="muted small">
        Real photographs from {unsplash}, for image scenes where a photo fits better than a drawing: a place, an animal, an object. They are free to use in your videos, and nothing is charged. Claude can search for them too when it plans
        and builds image scenes.
      </p>
      {ph.engine === "mock" && <p className="notice small">The stand-in photo engine is in use, so results are plain coloured placeholders and Unsplash is not asked.</p>}
      {(needsKey || editKey) && (
        <>
          <div className="row wrap">
            <label className="grow">
              Unsplash access key
              <input type="password" value={key} placeholder="Paste the Access Key of your Unsplash application" autoComplete="off" onChange={(e) => setKey(e.target.value)} />
            </label>
            <button className="btn btn-primary" disabled={busy || !key.trim()} onClick={() => act(async () => (await api.savePhotoKey(key), setKey(""), setEditKey(false)), "Key saved")}>
              Save key
            </button>
          </div>
          <p className="muted small">
            The key is free: sign in at{" "}
            <a href="https://unsplash.com/oauth/applications" target="_blank" rel="noreferrer">
              unsplash.com/oauth/applications
            </a>
            , create an application, and copy its <strong>Access Key</strong> (not the Secret key). It is kept in your projects folder on this computer, not in the repository, and is sent only to Unsplash.
          </p>
        </>
      )}
      {!needsKey && ph.engine !== "mock" && !editKey && (
        <p className="muted small">
          A key is set{ph.keyFrom === "environment" ? " (UNSPLASH_ACCESS_KEY)" : ph.keyFrom === "config" ? " (pipeline.config.json)" : ""}.{" "}
          {ph.keyFrom === "studio" && (
            <>
              <button className="link" onClick={() => setEditKey(true)}>
                Change it
              </button>{" "}
              ·{" "}
              <button className="link danger" disabled={busy} onClick={async () => (await confirm("Forget the key?")) && act(() => api.savePhotoKey(""), "Key removed")}>
                Forget it
              </button>
            </>
          )}
        </p>
      )}
      {ph.ready && (
        <>
          <form
            className="row wrap"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim().length >= 2) void search(query.trim(), orientation, 1);
            }}
          >
            <label className="grow">
              Search for a photo
              <input value={query} placeholder="What it shows, in a few plain words: lighthouse storm" onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label>
              Shape
              <select value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                <option value="landscape">wide</option>
                <option value="portrait">upright</option>
                <option value="squarish">square</option>
              </select>
            </label>
            <button className="btn btn-primary" type="submit" disabled={busy || query.trim().length < 2}>
              {busy && !adding ? "Searching…" : "Search"}
            </button>
          </form>
          {found && !found.photos.length && <p className="muted small">Nothing was found for “{found.query}”. Try fewer or plainer words.</p>}
          {found && found.photos.length > 0 && (
            <>
              <ul className="photos">
                {found.photos.map((p) => (
                  <li key={p.id}>
                    <a href={p.pageUrl} target="_blank" rel="noreferrer" title="See it on Unsplash">
                      <img src={p.thumbUrl} alt={p.description || `Photo by ${p.photographer}`} loading="lazy" style={{ background: p.color, aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : undefined }} />
                    </a>
                    <span className="muted small">
                      Photo by{" "}
                      <a href={p.photographerUrl} target="_blank" rel="noreferrer">
                        {p.photographer}
                      </a>{" "}
                      on {unsplash}
                    </span>
                    {p.assetId ? (
                      <Chip tone="good">Added</Chip>
                    ) : (
                      <button className="btn small" disabled={busy} onClick={() => add(p)}>
                        {adding === p.id ? "Adding…" : "Add"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="row">
                <span className="muted small">
                  {found.photos.length} of {found.total.toLocaleString()} photos
                </span>
                {found.page < found.pages && (
                  <button className="link small" disabled={busy} onClick={() => search(found.query, found.orientation, found.page + 1)}>
                    Show more
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** For a picture research found: where it is from, and whether Claude may show it or only look at it. */
function ResearchNote({ asset }: { asset: Asset }) {
  const confirm = useConfirm();
  const [busy, act] = useAction();
  const info = asset.research!;
  return (
    <div className="small research-note">
      <p className="muted">
        Found by research on{" "}
        <a href={info.pageUrl ?? info.url} target="_blank" rel="noreferrer">
          {info.from}
        </a>
        {info.creator ? `, by ${info.creator}` : ""}. {info.licence ? `Licence as stated there: ${info.licence}.` : "No licence is stated there."}
      </p>
      {info.lookOnly ? (
        <p className="notice">
          <strong>For looking at only.</strong> Claude sees what it shows and cannot put it in a scene.{" "}
          <button className="link" disabled={busy} onClick={async () => (await confirm("Allow this picture in the video? Do this only when you have checked that you may show it, for example because you have permission or its licence allows it.")) && act(() => api.setLookOnly(asset.id, false), "Allowed in the video")}>
            I may show it
          </button>
        </p>
      ) : (
        <p className="muted">
          It can be shown in scenes.{" "}
          <button className="link" disabled={busy} onClick={() => act(() => api.setLookOnly(asset.id, true))}>
            Keep it for looking at only
          </button>
        </p>
      )}
    </div>
  );
}

function AssetCard({ asset, shared }: { asset: Asset; shared: boolean }) {
  const confirm = useConfirm();
  const [again, setAgain] = useState<string | null>(null);
  const [docNote, setDocNote] = useState(asset.sourceNote);
  const [busy, act] = useAction();
  const [note, setNote] = useState(asset.reference?.note ?? "");
  const role = asset.reference?.role ?? "";
  const canBeReference = asset.kind === "image" || asset.kind === "video";
  const [sheet, setSheet] = useState<string | null>();
  return (
    <section className="card asset-card">
      {asset.kind === "image" && asset.url ? (
        <img className="thumb" src={asset.url} alt={asset.label} loading="lazy" />
      ) : asset.kind === "video" && asset.url ? (
        <video className="thumb" src={asset.url} controls preload="metadata" />
      ) : asset.kind.startsWith("audio") && asset.url ? (
        <audio className="audio" src={asset.url} controls preload="none" />
      ) : asset.kind === "model" && asset.previewUrl ? (
        <img className="thumb thumb-model" src={asset.previewUrl} alt={asset.label} loading="lazy" />
      ) : asset.kind === "document" && asset.previewUrl ? (
        <a href={asset.url ?? undefined} target="_blank" rel="noreferrer" title="Open the document">
          <img className="thumb thumb-page" src={asset.previewUrl} alt={asset.label} loading="lazy" />
        </a>
      ) : (
        <div className="thumb thumb-empty">{asset.kind === "model" ? "3D model" : asset.kind}</div>
      )}
      <strong>
        {asset.label} {asset.fromShared && <Chip>Shared in the project</Chip>}
      </strong>
      <span className="muted small">
        {asset.kind === "model" ? "3D model" : asset.kind.replace("audio_", "")} {asset.width ? `· ${asset.width}×${asset.height}` : ""} {asset.durationSec ? `· ${duration(asset.durationSec)}` : ""}
        {asset.document ? `· ${asset.document.pages} ${asset.document.format === "pdf" ? "page" : "part"}${asset.document.pages === 1 ? "" : "s"} · ${asset.document.words.toLocaleString()} words ` : ""}
        {asset.model ? `· ${asset.model.parts.length} parts · ${asset.model.triangles.toLocaleString()} triangles` : ""}
      </span>
      {asset.model && (
        <>
          <details className="small">
            <summary>Parts and animations</summary>
            <p>
              <span className="muted">Parts Claude can move, hide or recolour:</span> {asset.model.parts.map((p) => p.name).join(", ") || "none with a name"}
            </p>
            <p>
              <span className="muted">Animations:</span> {asset.model.animations.map((a) => `${a.name} (${a.durationSec} s)`).join(", ") || "none"}
            </p>
          </details>
          {asset.model.warnings.map((w) => (
            <p key={w} className="notice small">
              {w}
            </p>
          ))}
        </>
      )}
      {asset.kind === "video" &&
        (sheet ? (
          <a href={sheet} target="_blank" rel="noreferrer" title="One frame of each shot. Click to see it large.">
            <img className="sheet" src={sheet} alt={`Keyframes of ${asset.label}`} />
          </a>
        ) : (
          <button className="link small" disabled={busy} onClick={() => act(async () => setSheet((await api.keyframes(asset.id)).sheetUrl))}>
            {busy ? "Finding the shots…" : "Show one frame of each shot"}
          </button>
        ))}
      {asset.document && (
        <>
          {!asset.document.hasText && <p className="notice small">This PDF is pictures of pages, like a scan, with no text in it. Claude can look at its pages one by one, which is slower and less exact than reading. A copy with real text works better.</p>}
          {asset.link && (
            <p className="muted small">
              {asset.link.kind === "youtube" ? "YouTube video" : "From"} {asset.link.from ? `${asset.link.kind === "youtube" ? "by " : ""}${asset.link.from}` : ""}:{" "}
              <a href={asset.link.url} target="_blank" rel="noreferrer">
                open the original
              </a>
              {asset.link.kind === "youtube" && !asset.link.transcript ? ". Its transcript could not be fetched." : ""}
            </p>
          )}
          <label className="small">
            Use it as:
            <select value={asset.use ?? "source"} disabled={busy} onChange={(e) => act(() => api.editAsset(asset.id, { use: e.target.value }))}>
              <option value="source">what the video is about</option>
              <option value="model">what the video should be like</option>
            </select>
          </label>
          <label className="small">
            What Claude should do with it:
            <textarea
              className="small"
              rows={2}
              value={docNote}
              placeholder="For example: build the case for closing the outfall from section 3. Or: background only"
              onChange={(e) => setDocNote(e.target.value)}
              onBlur={() => docNote !== asset.sourceNote && act(() => api.editAsset(asset.id, { sourceNote: docNote }), "Saved")}
            />
          </label>
          {asset.url && (
            <a className="small" href={asset.url} target="_blank" rel="noreferrer">
              Open the document
            </a>
          )}
        </>
      )}
      {asset.fromDocument && <p className="muted small">{asset.sourceNote}</p>}
      {asset.unsplash && (
        <p className="muted small">
          Photo by{" "}
          <a href={asset.unsplash.photographerUrl} target="_blank" rel="noreferrer">
            {asset.unsplash.photographer}
          </a>{" "}
          on{" "}
          <a href={asset.unsplash.pageUrl} target="_blank" rel="noreferrer">
            Unsplash
          </a>
          . Free to use; a line of thanks is added to the video's description when you export.
        </p>
      )}
      {asset.research && asset.kind === "image" && <ResearchNote asset={asset} />}
      {asset.generated && (
        <>
          <p className="muted small" title={asset.generated.prompt}>
            Generated {asset.generated.by === "claude" ? "by Claude" : "by you"}: {asset.generated.prompt.length > 140 ? `${asset.generated.prompt.slice(0, 140)}…` : asset.generated.prompt}
          </p>
          {again === null ? (
            <button className="link small" disabled={busy} onClick={() => setAgain(asset.generated!.prompt)}>
              Generate again
            </button>
          ) : (
            <>
              <textarea className="small" rows={4} value={again} onChange={(e) => setAgain(e.target.value)} />
              <div className="row">
                <button
                  className="btn small"
                  disabled={busy || again.trim().length < 10}
                  onClick={() =>
                    act(async () => {
                      const r = await api.regenerateImage(asset.id, again);
                      setAgain(null);
                      return r;
                    }, "Generated again. Scenes that use it are marked out of date")
                  }
                >
                  {busy ? "Generating…" : "Generate"}
                </button>
                <button className="link small" disabled={busy} onClick={() => setAgain(null)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </>
      )}
      {canBeReference && (
        <label className="small">
          {shared ? "Use as a reference in every video:" : "Use as a reference for the whole video:"}
          <select value={role} disabled={busy} onChange={(e) => act(() => api.editAsset(asset.id, { reference: { role: e.target.value || null, note } }))}>
            <option value="">nothing</option>
            <option value="style">style</option>
            <option value="layout">layout</option>
            <option value="motion">motion</option>
          </select>
        </label>
      )}
      {role && (
        <input
          className="small"
          value={note}
          placeholder="What to take from it, for example: the colours, not the characters"
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (asset.reference?.note ?? "") && act(() => api.editAsset(asset.id, { reference: { role, note } }))}
        />
      )}
      <button className="link danger" disabled={busy} onClick={async () => (await confirm(shared ? `Remove “${asset.label}” from the shared assets? Videos that already have a copy keep it.` : `Remove “${asset.label}”?`)) && act(() => api.deleteAsset(asset.id))}>
        Remove
      </button>
    </section>
  );
}

