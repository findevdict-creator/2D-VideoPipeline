import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { prepareDocument } from "./documents.js";
import { newId, nowIso } from "./ids.js";
import { sniffMime } from "./images.js";
import { addLink, checkUrl, linkInfo, youtubeId, type AddLinkOptions } from "./links.js";
import type { Studio } from "./studio.js";
import { getAsset, importAsset, listAssets, updateAsset, type Asset } from "./store/assets.js";
import { getProject, longVideoOf, projectPaths, type Project } from "./store/projects.js";

/**
 * Research before the outline: Claude searches the web and proposes what the video could
 * rest on. It can only read and propose. Nothing is fetched into the video until the person
 * picks it, and each thing that is fetched keeps where it came from.
 */

export const RESEARCH_KINDS = ["article", "pdf", "youtube", "image"] as const;
export type ResearchKind = (typeof RESEARCH_KINDS)[number];

/** One thing Claude found and proposes for the video. */
export interface ResearchItem {
  id: string;
  kind: ResearchKind;
  /** The address that is fetched: the page, the PDF, the video, or the image file itself. */
  url: string;
  /** For an image: the page it is shown on, where its licence can be checked. */
  pageUrl?: string;
  title: string;
  /** The site, the channel or the publisher. */
  from: string;
  /** Why it helps this video, in a sentence. */
  why: string;
  /** For an image: its licence as the page states it, and who made it. Empty when the page states none. */
  licence: string;
  creator: string;
  /** For an image: whether the stated licence lets it be shown in a video that earns money. */
  canShow: boolean;
  status: "proposed" | "imported" | "dismissed" | "failed";
  /** The asset it became, once imported. */
  assetId?: string;
  /** Why it could not be imported, or what the person should know about how it was. */
  problem?: string;
}

export interface Research {
  version: number;
  at: string;
  /** What the person asked it to look for, if anything. */
  focus: string;
  /** What was found, as Markdown: the facts that matter, each with its source. */
  brief: string;
  /** The asset the brief was kept as, once the person kept it. */
  briefAssetId?: string;
  /** True once the person said the outline is to be written without the brief. */
  briefSkipped?: boolean;
  items: ResearchItem[];
}

/** What a research run hands over. */
export const ResearchInputSchema = z.object({
  brief: z.string().min(200).max(20_000).describe("What you found, as Markdown: the facts, numbers, dates and names that matter for this video, each followed by the address it came from, and a closing section on what could not be confirmed"),
  items: z
    .array(
      z.object({
        kind: z.enum(RESEARCH_KINDS),
        url: z.string().min(8).max(2000).describe("The address to fetch: the page, the PDF, the YouTube video, or for an image the address of the image file itself"),
        pageUrl: z.string().max(2000).optional().describe("For an image: the page that shows it and states its licence"),
        title: z.string().min(2).max(200),
        from: z.string().max(120).optional().describe("The site, the channel or the publisher"),
        why: z.string().min(10).max(400).describe("Why this helps the video, in one sentence written to the person"),
        licence: z.string().max(120).optional().describe('For an image: the licence exactly as its page states it, such as "CC BY-SA 4.0" or "Public domain". Leave it out when the page states none; never guess one'),
        creator: z.string().max(120).optional().describe("For an image: who made it, as its page says"),
      }),
    )
    .max(30),
});
export type ResearchInput = z.infer<typeof ResearchInputSchema>;

/**
 * The video whose research this is. Research is done once for a long video and its Shorts:
 * a Short reads the research of the video it lives in, and what is asked for or imported
 * from the Short lands there, from where every Short of the video gets it.
 */
export function researchHome(studio: Studio, projectId: string): Project {
  const project = getProject(studio, projectId);
  return longVideoOf(studio, project) ?? project;
}

const file = (studio: Studio, projectId: string) => projectPaths(studio, researchHome(studio, projectId)).at("research", "research.json");

export function getResearch(studio: Studio, projectId: string): Research | undefined {
  try {
    return JSON.parse(fs.readFileSync(file(studio, projectId), "utf8")) as Research;
  } catch {
    return undefined;
  }
}

function write(studio: Studio, projectId: string, research: Research): Research {
  const target = file(studio, projectId);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(research, null, 2));
  const home = researchHome(studio, projectId);
  // The Shorts of the video show the same research, so their pages are told as well.
  for (const id of [home.id, ...studio.db.all<{ id: string }>("SELECT id FROM projects WHERE short_of = ?", [home.id]).map((r) => r.id)]) studio.emit("research.changed", { projectId: id });
  return research;
}

/**
 * Whether a licence, as stated, lets a picture be shown in a video that may earn money and
 * be drawn over. Public domain, CC0, CC BY and CC BY-SA do, and so do the free stock sites'
 * own licences. "Non-commercial" and "no derivatives" do not, and neither does no licence at all.
 */
export function licenceAllowsShowing(licence: string): boolean {
  const l = licence.toLowerCase().replace(/[\s_]+/g, " ").trim();
  if (!l) return false;
  if (/\bnc\b|non-?commercial|\bnd\b|no ?deriv|all rights reserved|fair use|editorial|copyright(ed)?\b(?! free)/.test(l)) return false;
  return /public domain|\bpd\b|\bpdm\b|cc ?0|cc0|creative commons zero|cc[ -]by(?:[ -]sa)?(?:[ -]\d|\b)|creative commons attribution|unsplash|pexels|pixabay|nasa|u\.?s\.? government|no known copyright/.test(l);
}

/** Addresses on this computer or the local network are never fetched on an agent's say-so. */
export function checkPublicUrl(given: string): URL {
  const url = checkUrl(given);
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const v4 = net.isIPv4(host) ? host.split(".").map(Number) : undefined;
  const local =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (v4 && (v4[0] === 10 || v4[0] === 127 || v4[0] === 0 || (v4[0] === 169 && v4[1] === 254) || (v4[0] === 172 && v4[1]! >= 16 && v4[1]! <= 31) || (v4[0] === 192 && v4[1] === 168))) ||
    (net.isIPv6(host) && (host === "::1" || host === "::" || /^f[cde]/.test(host) || host.startsWith("::ffff:")));
  if (local) throw new Error(`${url.hostname} is an address on this computer or its own network, so it is not fetched.`);
  return url;
}

/** Keep what a research run found. It replaces what the last run proposed and was not acted on; what was imported stays listed. */
export function saveResearch(studio: Studio, projectId: string, input: ResearchInput, focus = "", opts: { allowLocal?: boolean } = {}): { research: Research; dropped: string[] } {
  const before = getResearch(studio, projectId);
  const dropped: string[] = [];
  const seen = new Set<string>();
  const items: ResearchItem[] = [];
  const kept = (before?.items ?? []).filter((i) => i.status === "imported");
  for (const item of kept) seen.add(item.url);
  for (const given of input.items) {
    let url: URL;
    let pageUrl: URL | undefined;
    try {
      url = opts.allowLocal ? checkUrl(given.url) : checkPublicUrl(given.url);
      pageUrl = given.pageUrl?.trim() ? (opts.allowLocal ? checkUrl(given.pageUrl) : checkPublicUrl(given.pageUrl)) : undefined;
    } catch (err) {
      dropped.push(`"${given.title}": ${(err as Error).message}`);
      continue;
    }
    if (seen.has(url.toString())) continue;
    seen.add(url.toString());
    // A YouTube address is a video whatever the run called it, and anything else is not one.
    const kind: ResearchKind = youtubeId(url) ? "youtube" : given.kind === "youtube" ? "article" : given.kind;
    const licence = kind === "image" ? (given.licence?.trim() ?? "") : "";
    items.push({
      id: newId("rs"),
      kind,
      url: url.toString(),
      ...(pageUrl ? { pageUrl: pageUrl.toString() } : {}),
      title: given.title.trim(),
      from: given.from?.trim() || url.hostname.replace(/^www\./, ""),
      why: given.why.trim(),
      licence,
      creator: kind === "image" ? (given.creator?.trim() ?? "") : "",
      canShow: kind === "image" ? licenceAllowsShowing(licence) : true,
      status: "proposed",
    });
  }
  const research = write(studio, projectId, { version: (before?.version ?? 0) + 1, at: nowIso(), focus: focus.trim(), brief: input.brief.trim(), items: [...kept, ...items] });
  return { research, dropped };
}

/** What is kept with an asset that came from research, under `meta.research`. */
export interface ResearchInfo {
  url: string;
  pageUrl?: string;
  from: string;
  licence?: string;
  creator?: string;
  /** True for a picture whose licence does not clearly allow showing it: Claude may look at it and may not put it in a scene. */
  lookOnly?: boolean;
  importedAt: string;
}

export const researchInfo = (asset: Pick<Asset, "meta">): ResearchInfo | undefined => asset.meta.research as ResearchInfo | undefined;

/** Whether a picture is only to be looked at: found on the web, with no licence that clearly allows showing it. */
export const lookOnly = (asset: Pick<Asset, "meta">): boolean => researchInfo(asset)?.lookOnly === true;

/** The person says they may show the picture after all, or takes that back. */
export function setLookOnly(studio: Studio, assetId: string, value: boolean): Asset {
  const asset = getAsset(studio, assetId);
  const info = researchInfo(asset);
  if (!info) throw new Error("Only a picture that came from research carries this mark.");
  return updateAsset(studio, asset.id, { meta: { research: { ...info, lookOnly: value } } });
}

const MAX_IMAGE_BYTES = 40 * 1024 * 1024;
const AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";
const EXT: Record<string, string> = { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp" };

async function fetchBytes(url: URL, allowLocal: boolean): Promise<{ type: string; body: Buffer; url: string }> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { "user-agent": AGENT, accept: "image/png,image/jpeg,image/webp,image/*;q=0.8,text/html;q=0.5" }, redirect: "follow", signal: AbortSignal.timeout(40_000) });
  } catch (err) {
    const e = err as Error;
    throw new Error(e.name === "TimeoutError" ? `${url.hostname} did not answer within 40 seconds.` : `${url.hostname} could not be reached: ${(e.cause as Error | undefined)?.message ?? e.message}`);
  }
  // A redirect must not lead somewhere the first address would not have been allowed to be.
  if (!allowLocal && res.url) checkPublicUrl(res.url);
  if (!res.ok) throw new Error(`${url.hostname} answered ${res.status} for the picture.`);
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_IMAGE_BYTES) throw new Error("The picture is larger than 40 MB, so it was not kept.");
  return { type: (res.headers.get("content-type") ?? "").toLowerCase(), body, url: res.url || url.toString() };
}

/** The picture a page names as its own, for when the address given was the page and not the file. */
function pictureOnPage(html: string, base: string): URL | undefined {
  const found = /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]*content=["']([^"']+)["']/i.exec(html)?.[1] ?? /<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i.exec(html)?.[1];
  if (!found) return undefined;
  try {
    return new URL(found.replace(/&amp;/g, "&"), base);
  } catch {
    return undefined;
  }
}

async function importImage(studio: Studio, projectId: string, item: ResearchItem, allowLocal: boolean): Promise<Asset> {
  const check = (u: string) => (allowLocal ? checkUrl(u) : checkPublicUrl(u));
  let got = await fetchBytes(check(item.url), allowLocal);
  let mime = sniffMime(got.body);
  if (!mime && (got.type.includes("html") || got.body.subarray(0, 200).toString("latin1").toLowerCase().includes("<html"))) {
    const picture = pictureOnPage(got.body.toString("utf8"), got.url);
    if (!picture) throw new Error("That address is a page, not a picture, and the page names no picture of its own. Open it, save the picture and add it under Files.");
    got = await fetchBytes(check(picture.toString()), allowLocal);
    mime = sniffMime(got.body);
  }
  if (!mime || !EXT[mime]) throw new Error("What came back is not a PNG, JPEG or WebP picture. Open the page, save the picture and add it under Files.");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-research-"));
  try {
    const tmp = path.join(dir, `${item.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "picture"}${EXT[mime]}`);
    fs.writeFileSync(tmp, got.body);
    const where = item.pageUrl ?? item.url;
    const note = [
      `Found by research on ${item.from}: ${where}`,
      item.creator ? `By ${item.creator}.` : "",
      item.licence ? `Licence as stated there: ${item.licence}.` : "No licence is stated there.",
      item.canShow ? "" : "Kept for looking at only: check that you may show it before you allow it in the video.",
    ]
      .filter(Boolean)
      .join(" ");
    const asset = await importAsset(studio, projectId, tmp, { label: item.title.slice(0, 80), kind: "image", sourceNote: note.slice(0, 500) });
    // The same file added by hand before is the person's own and keeps what it says.
    if (researchInfo(asset) || asset.sourceNote !== note.slice(0, 500)) return asset;
    const info: ResearchInfo = { url: item.url, pageUrl: item.pageUrl, from: item.from, licence: item.licence, creator: item.creator, lookOnly: !item.canShow, importedAt: nowIso() };
    return updateAsset(studio, asset.id, { meta: { research: info } });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export interface ImportOptions {
  /** For tests: allow addresses on this computer, and say where YouTube is. */
  allowLocal?: boolean;
  youtubeBase?: AddLinkOptions["youtubeBase"];
}

/**
 * Fetch the proposals the person picked into the video's assets. Each is tried by itself:
 * one that fails says why and the rest still arrive. Returns the assets that were added.
 */
export async function importResearch(studio: Studio, givenProjectId: string, itemIds: string[], opts: ImportOptions = {}): Promise<{ research: Research; added: Asset[]; failed: { title: string; problem: string }[] }> {
  // Asked for from a Short, it is fetched into the long video, which hands it to all of its Shorts.
  const projectId = researchHome(studio, givenProjectId).id;
  let research = getResearch(studio, projectId);
  if (!research) throw new Error("There is no research for this video yet.");
  const added: Asset[] = [];
  const failed: { title: string; problem: string }[] = [];
  for (const id of itemIds) {
    const item = research.items.find((i) => i.id === id);
    if (!item || item.status === "imported") continue;
    try {
      if (!opts.allowLocal) checkPublicUrl(item.url);
      let asset: Asset;
      let problem: string | undefined;
      if (item.kind === "image") {
        asset = await importImage(studio, projectId, item, opts.allowLocal === true);
      } else {
        const already = listAssets(studio, projectId, "document").find((a) => linkInfo(a)?.url === item.url);
        if (already) asset = already;
        else {
          const got = await addLink(studio, projectId, { url: item.url, note: item.why, youtubeBase: opts.youtubeBase });
          asset = got.asset;
          if (got.thumbnail) added.push(got.thumbnail);
          problem = got.warnings.join(" ") || undefined;
          if (!researchInfo(asset)) asset = updateAsset(studio, asset.id, { meta: { research: { url: item.url, from: item.from, importedAt: nowIso() } satisfies ResearchInfo } });
        }
      }
      added.push(asset);
      Object.assign(item, { status: "imported", assetId: asset.id, problem });
    } catch (err) {
      const problem = (err as Error).message;
      Object.assign(item, { status: "failed", problem });
      failed.push({ title: item.title, problem });
    }
    // Written after each one, so a page that is open sees them arrive, and closing the studio loses none.
    research = write(studio, projectId, research);
  }
  // Choosing what to import is choosing to build on this research, so its brief, with the address each fact came from, is kept with it.
  const assets = new Set(listAssets(studio, projectId).map((a) => a.id));
  if (added.length && research.brief && !(research.briefAssetId && assets.has(research.briefAssetId)) && !research.briefSkipped) {
    await keepBrief(studio, projectId);
    research = getResearch(studio, projectId) ?? research;
  }
  return { research, added, failed };
}

/**
 * What research found that the person has not decided on yet: proposals neither imported nor
 * dismissed, and a brief neither kept nor left out. The outline waits for these, so that it is
 * planned with what the person chose and not written past it.
 */
export function researchPending(studio: Studio, givenProjectId: string): { proposals: number; brief: boolean } {
  // A Short's outline waits on the research of its long video, where every decision about it is kept.
  const projectId = researchHome(studio, givenProjectId).id;
  const research = getResearch(studio, projectId);
  if (!research) return { proposals: 0, brief: false };
  const assets = new Set(listAssets(studio, projectId).map((a) => a.id));
  // Something imported and later removed from the assets is a proposal again, as the Research tab shows it.
  const proposals = research.items.filter((i) => i.status === "proposed" || (i.status === "imported" && !(i.assetId && assets.has(i.assetId)))).length;
  const kept = Boolean(research.briefAssetId && assets.has(research.briefAssetId));
  return { proposals, brief: Boolean(research.brief) && !kept && !research.briefSkipped };
}

/** The person starts the outline without what is still undecided: open proposals are dismissed and the brief is left out. Both can be taken back on the Research tab. */
export function skipPendingResearch(studio: Studio, givenProjectId: string): Research | undefined {
  const projectId = researchHome(studio, givenProjectId).id;
  const research = getResearch(studio, projectId);
  if (!research) return undefined;
  const pending = researchPending(studio, projectId);
  if (!pending.proposals && !pending.brief) return research;
  const assets = new Set(listAssets(studio, projectId).map((a) => a.id));
  for (const item of research.items) {
    if (item.status === "imported" && !(item.assetId && assets.has(item.assetId))) delete item.assetId;
    else if (item.status !== "proposed") continue;
    item.status = "dismissed";
    delete item.problem;
  }
  return write(studio, projectId, { ...research, ...(pending.brief ? { briefSkipped: true } : {}) });
}

/** Put proposals aside, or bring them back. */
export function dismissResearch(studio: Studio, projectId: string, itemIds: string[], dismissed = true): Research {
  const research = getResearch(studio, projectId);
  if (!research) throw new Error("There is no research for this video yet.");
  for (const item of research.items) {
    if (!itemIds.includes(item.id) || item.status === "imported") continue;
    item.status = dismissed ? "dismissed" : "proposed";
    delete item.problem;
  }
  return write(studio, projectId, research);
}

/**
 * Keep the brief as a document of the video, marked as a source, so the outline and every
 * later stage read it like any document the person gave. The person does this; a run cannot.
 */
export async function keepBrief(studio: Studio, projectId: string): Promise<Asset> {
  const research = getResearch(studio, projectId);
  if (!research?.brief) throw new Error("There is no research brief for this video yet.");
  const project = researchHome(studio, projectId);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-research-"));
  try {
    const tmp = path.join(dir, `research-brief-v${research.version}.md`);
    fs.writeFileSync(tmp, `# Research brief: ${project.title}\n\n${research.brief}\n`);
    let asset = await importAsset(studio, project.id, tmp, { label: "Research brief", kind: "document", sourceNote: "What Claude found on the web for this video, kept by you. Check a fact against its source before the video rests on it." });
    asset = updateAsset(studio, asset.id, { meta: { use: "source", research: { url: "", from: "Research", importedAt: nowIso() } satisfies ResearchInfo } });
    await prepareDocument(studio, asset).catch(() => {});
    write(studio, projectId, { ...research, briefAssetId: asset.id, briefSkipped: false });
    return asset;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
