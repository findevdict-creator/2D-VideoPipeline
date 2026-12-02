import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { savedKey, sniffMime, storeKey, tidyKey } from "./images.js";
import { grayPng } from "./renderers/gpu.js";
import type { Studio } from "./studio.js";
import { assetUsage, importAsset, listAssets, updateAsset, type Asset } from "./store/assets.js";
import { getProject } from "./store/projects.js";

/**
 * Photographs from Unsplash: search, and add one to a project as an image asset.
 *
 * What Unsplash's API terms ask of an application, and where it is done here:
 * - Search results are shown from Unsplash's own image addresses (`thumbUrl`, `previewUrl`), not from copies.
 * - Each photo is shown with its photographer and Unsplash, both linked, with the application's name in the link.
 * - When a photo is chosen, its `download_location` is called, which is how the photographer's count goes up.
 */

type PhotosConfig = Studio["config"]["studio"]["photos"];

/** What is kept with a photo from Unsplash, under `meta.unsplash` of its asset. */
export interface PhotoInfo {
  id: string;
  photographer: string;
  /** The photographer's page on Unsplash, and the photo's own page. Both carry the application's name. */
  photographerUrl: string;
  pageUrl: string;
  by: "claude" | "you";
  at: string;
}

export const photoInfo = (asset: Pick<Asset, "meta">): PhotoInfo | undefined => asset.meta.unsplash as PhotoInfo | undefined;

/** One photo in a search result. */
export interface PhotoResult {
  id: string;
  description: string;
  width: number;
  height: number;
  /** Its average colour, shown while the picture loads. */
  color: string;
  thumbUrl: string;
  previewUrl: string;
  photographer: string;
  photographerUrl: string;
  pageUrl: string;
  /** The id of the asset, when this photo is in the project already. */
  assetId?: string;
}

export const PHOTO_ORIENTATIONS = ["landscape", "portrait", "squarish"] as const;
export type PhotoOrientation = (typeof PHOTO_ORIENTATIONS)[number];

// ---------- The key ----------

/** The Unsplash access key, and where it came from: the environment, then the key pasted in the studio, then pipeline.config.json. */
export function photoKey(studio: Studio): { key: string; from: "environment" | "studio" | "config" | null } {
  const env = tidyKey(process.env.UNSPLASH_ACCESS_KEY ?? "");
  if (env) return { key: env, from: "environment" };
  const saved = savedKey(studio, "unsplash");
  if (saved) return { key: saved, from: "studio" };
  const config = tidyKey(studio.config.studio.photos.accessKey);
  return config ? { key: config, from: "config" } : { key: "", from: null };
}

/** Keep the access key in the workspace, or forget it with an empty one. */
export function savePhotoKey(studio: Studio, key: string): void {
  storeKey(studio, "unsplash", key, "your application's page on Unsplash");
}

export interface PhotoStatus {
  /** There is a key (or the stand-in engine), so photos can be searched and added now. */
  ready: boolean;
  engine: "unsplash" | "mock";
  keyFrom: "environment" | "studio" | "config" | null;
  /** Unsplash itself, linked the way its terms ask. */
  unsplashUrl: string;
}

export function photoStatus(studio: Studio): PhotoStatus {
  const cfg = studio.config.studio.photos;
  const { from } = photoKey(studio);
  return { ready: cfg.engine === "mock" || from !== null, engine: cfg.engine, keyFrom: from, unsplashUrl: credited(cfg, "https://unsplash.com/") };
}

// ---------- Asking Unsplash ----------

/** A link back to Unsplash with the application's name on it. */
function credited(cfg: PhotosConfig, link: string): string {
  try {
    const url = new URL(link);
    url.searchParams.set("utm_source", cfg.appName);
    url.searchParams.set("utm_medium", "referral");
    return url.toString();
  } catch {
    return link;
  }
}

const NO_KEY = "There is no Unsplash access key yet. Paste one under Assets, or set UNSPLASH_ACCESS_KEY before starting the studio.";

async function ask(cfg: PhotosConfig, key: string, url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { authorization: `Client-ID ${key}`, "accept-version": "v1" }, signal: AbortSignal.timeout(cfg.timeoutSec * 1000) });
  } catch (err) {
    const e = err as Error;
    throw new Error(e.name === "TimeoutError" ? `Unsplash did not answer within ${cfg.timeoutSec} seconds.` : `Unsplash could not be reached: ${e.message}`);
  }
  const text = await res.text();
  if (!res.ok) {
    let said = text.slice(0, 200).trim();
    try {
      const errors = (JSON.parse(text) as { errors?: string[] }).errors;
      if (errors?.length) said = errors.join(" ");
    } catch {
      // Unsplash answers a rate limit in plain text.
    }
    const limited = res.status === 429 || (res.status === 403 && /rate limit/i.test(text));
    const hint = limited
      ? " A new Unsplash application may ask 50 times an hour; the count starts again on the hour. Applying for production on your application's page raises it."
      : res.status === 401 || res.status === 403
        ? " Check the access key: it is the Access Key of your application, not the Secret key."
        : res.status === 404
          ? " That photo is not on Unsplash any more."
          : "";
    throw new Error(`Unsplash refused (${res.status}): ${said}${hint}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Unsplash answered with something that is not a photo list.");
  }
}

interface RawPhoto {
  id?: string;
  width?: number;
  height?: number;
  color?: string;
  description?: string | null;
  alt_description?: string | null;
  urls?: { raw?: string; regular?: string; small?: string; thumb?: string };
  links?: { html?: string; download_location?: string };
  user?: { name?: string; username?: string; links?: { html?: string } };
}

function result(cfg: PhotosConfig, raw: RawPhoto): PhotoResult {
  const id = String(raw.id ?? "");
  const username = raw.user?.username ?? "";
  return {
    id,
    description: String(raw.description || raw.alt_description || "").replace(/\s+/g, " ").trim().slice(0, 200),
    width: Number(raw.width) || 0,
    height: Number(raw.height) || 0,
    color: /^#[0-9a-f]{6}$/i.test(raw.color ?? "") ? raw.color! : "#888888",
    thumbUrl: String(raw.urls?.small ?? raw.urls?.thumb ?? ""),
    previewUrl: String(raw.urls?.regular ?? raw.urls?.small ?? ""),
    photographer: String(raw.user?.name || username || "Unknown"),
    photographerUrl: credited(cfg, raw.user?.links?.html ?? `https://unsplash.com/@${encodeURIComponent(username)}`),
    pageUrl: credited(cfg, raw.links?.html ?? `https://unsplash.com/photos/${encodeURIComponent(id)}`),
  };
}

// The stand-in engine: six plain pictures per page, the same for the same words.
const MOCK_ID = /^mock-([0-9a-f]{6})-(l|p|s)$/;
const MOCK_SIZE = { l: [320, 180], p: [180, 320], s: [240, 240] } as const;
function mockPhoto(id: string): { png: Buffer; raw: RawPhoto } {
  const m = MOCK_ID.exec(id);
  if (!m) throw new Error(`There is no stand-in photo with the id "${id}".`);
  const [w, h] = MOCK_SIZE[m[2] as "l" | "p" | "s"];
  const png = grayPng(w, h, [parseInt(m[1]!.slice(0, 2), 16), parseInt(m[1]!.slice(2, 4), 16), parseInt(m[1]!.slice(4, 6), 16)]);
  const url = `data:image/png;base64,${png.toString("base64")}`;
  return { png, raw: { id, width: w, height: h, color: `#${m[1]}`, description: `A stand-in photo (${m[1]})`, urls: { small: url, regular: url }, user: { name: "Stand-in Photographer", username: "stand-in" } } };
}

export interface PhotoSearch {
  query: string;
  page?: number;
  perPage?: number;
  orientation?: PhotoOrientation;
}

/** Search Unsplash. With a project, the photos it already holds are marked. */
export async function searchPhotos(studio: Studio, search: PhotoSearch, projectId?: string): Promise<{ results: PhotoResult[]; total: number; pages: number; page: number }> {
  const cfg = studio.config.studio.photos;
  const query = search.query.replace(/\s+/g, " ").trim().slice(0, 200);
  if (query.length < 2) throw new Error("Say what the photo should show, in a word or more.");
  const page = Math.min(Math.max(Math.round(search.page ?? 1), 1), 200);
  const perPage = Math.min(Math.max(Math.round(search.perPage ?? 12), 1), 30);
  if (search.orientation && !PHOTO_ORIENTATIONS.includes(search.orientation)) throw new Error(`A photo's shape is one of: ${PHOTO_ORIENTATIONS.join(", ")}.`);

  let found: { results: PhotoResult[]; total: number; pages: number };
  if (cfg.engine === "mock") {
    const shape = search.orientation === "portrait" ? "p" : search.orientation === "squarish" ? "s" : "l";
    const results = Array.from({ length: Math.min(perPage, 6) }, (_, i) => {
      const hash = createHash("sha256").update(`${query}#${page}#${i}`).digest("hex").slice(0, 6);
      return result(cfg, mockPhoto(`mock-${hash}-${shape}`).raw);
    });
    found = { results, total: 18, pages: 3 };
  } else {
    const { key } = photoKey(studio);
    if (!key) throw new Error(NO_KEY);
    const url = new URL(`${cfg.endpoint.replace(/\/+$/, "")}/search/photos`);
    url.searchParams.set("query", query);
    url.searchParams.set("page", String(page));
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("content_filter", cfg.contentFilter);
    if (search.orientation) url.searchParams.set("orientation", search.orientation);
    const answer = (await ask(cfg, key, url.toString())) as { total?: number; total_pages?: number; results?: RawPhoto[] };
    found = { results: (answer.results ?? []).filter((r) => r?.id && r.urls).map((r) => result(cfg, r)), total: Number(answer.total) || 0, pages: Number(answer.total_pages) || 0 };
  }
  if (projectId) {
    const have = new Map(listAssets(studio, getProject(studio, projectId).id, "image").map((a) => [photoInfo(a)?.id, a.id]));
    for (const r of found.results) if (have.has(r.id)) r.assetId = have.get(r.id);
  }
  return { ...found, page };
}

// ---------- Adding a photo to a project ----------

const EXT: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };
const MAX_PHOTO_BYTES = 60 * 1024 * 1024;

/** Photos are fetched from Unsplash's own image servers only, or from the endpoint the config names. */
function imageAddress(cfg: PhotosConfig, raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Unsplash gave no address for the photo's file.");
  }
  const own = new URL(cfg.endpoint);
  const atUnsplash = url.protocol === "https:" && (url.hostname === "unsplash.com" || url.hostname.endsWith(".unsplash.com"));
  if (!atUnsplash && url.origin !== own.origin) throw new Error(`The photo's file is at ${url.hostname}, which is not Unsplash, so it was not fetched.`);
  return url;
}

export interface AddPhotoOptions {
  photoId: string;
  /** The name it gets under Assets. Left out: what Unsplash says the photo shows. */
  label?: string;
  by: "claude" | "you";
}

/**
 * Add one Unsplash photo to a project's assets, with who took it. A photo the project
 * already holds is returned as it is, and Unsplash is not asked again.
 */
export async function addPhoto(studio: Studio, projectId: string, opts: AddPhotoOptions): Promise<{ asset: Asset; added: boolean }> {
  const project = getProject(studio, projectId);
  const cfg = studio.config.studio.photos;
  const photoId = opts.photoId.trim();
  if (!/^[A-Za-z0-9_-]{3,60}$/.test(photoId)) throw new Error("That is not the id of an Unsplash photo. Take the id from a search result.");
  const existing = listAssets(studio, project.id, "image").find((a) => photoInfo(a)?.id === photoId);
  if (existing) return { asset: existing, added: false };

  let raw: RawPhoto;
  let data: Buffer;
  if (cfg.engine === "mock") {
    const mock = mockPhoto(photoId);
    raw = mock.raw;
    data = mock.png;
  } else {
    const { key } = photoKey(studio);
    if (!key) throw new Error(NO_KEY);
    const base = cfg.endpoint.replace(/\/+$/, "");
    raw = (await ask(cfg, key, `${base}/photos/${encodeURIComponent(photoId)}`)) as RawPhoto;
    if (!raw?.urls?.raw) throw new Error("Unsplash gave no address for the photo's file.");
    // Unsplash's terms: using a photo is reported at its download_location, which counts it for the photographer.
    const report = raw.links?.download_location ?? `${base}/photos/${encodeURIComponent(photoId)}/download`;
    await ask(cfg, key, new URL(report).origin === new URL(base).origin ? report : `${base}/photos/${encodeURIComponent(photoId)}/download`);

    const file = imageAddress(cfg, raw.urls.raw);
    file.searchParams.set("w", String(cfg.width));
    file.searchParams.set("fit", "max");
    file.searchParams.set("fm", "jpg");
    file.searchParams.set("q", "85");
    let res: Response;
    try {
      res = await fetch(file, { signal: AbortSignal.timeout(cfg.timeoutSec * 2000) });
    } catch (err) {
      throw new Error(`The photo's file could not be fetched: ${(err as Error).message}`);
    }
    if (!res.ok) throw new Error(`The photo's file could not be fetched (${res.status}).`);
    imageAddress(cfg, res.url || file.toString());
    data = Buffer.from(await res.arrayBuffer());
    if (data.length > MAX_PHOTO_BYTES) throw new Error("The photo's file is larger than 60 MB, so it was not kept.");
  }
  const mime = sniffMime(data);
  if (!mime) throw new Error("What Unsplash sent is not a PNG, JPEG or WebP picture.");

  const r = result(cfg, { ...raw, id: photoId });
  const info: PhotoInfo = { id: photoId, photographer: r.photographer, photographerUrl: r.photographerUrl, pageUrl: r.pageUrl, by: opts.by, at: new Date().toISOString() };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-photo-"));
  try {
    const tmp = path.join(tmpDir, `unsplash-${photoId}${EXT[mime]}`);
    fs.writeFileSync(tmp, data);
    const label = (opts.label?.trim() || r.description || `Photo by ${r.photographer}`).slice(0, 60);
    let asset = await importAsset(studio, project.id, tmp, { label, kind: "image", sourceNote: `Photo by ${r.photographer} on Unsplash${r.description ? `: ${r.description}` : ""}`.slice(0, 500) });
    // The same file added by hand before keeps its name; who took it is noted either way.
    if (!photoInfo(asset)) asset = updateAsset(studio, asset.id, { meta: { unsplash: info } });
    return { asset, added: true };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * A line for the video's description that thanks the photographers of the Unsplash photos
 * its scenes show. Empty when the video shows none. Unsplash's licence does not demand it; it asks for it.
 */
export function photoCredits(studio: Studio, projectId: string): string {
  const names: string[] = [];
  let photos = 0;
  for (const asset of listAssets(studio, getProject(studio, projectId).id, "image")) {
    const info = photoInfo(asset);
    if (!info || !assetUsage(studio, asset.id).length) continue;
    photos++;
    if (!names.includes(info.photographer)) names.push(info.photographer);
  }
  if (!names.length) return "";
  const list = names.length > 8 ? `${names.slice(0, 8).join(", ")} and others` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]!;
  return `${photos > 1 ? "Photos" : "Photo"} by ${list} on Unsplash (https://unsplash.com)`;
}
