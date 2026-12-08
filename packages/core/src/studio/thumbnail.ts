import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { renderStill, selectComposition } from "@remotion/renderer";
import { checkSceneSource } from "../render/sceneCheck.js";
import { nowIso } from "./ids.js";
import { ffmpeg } from "./media/ffmpeg.js";
import { browser, bundleOnce, libHash, SCENE_IMPORTS, sharedHash, standaloneData, typecheckScene } from "./renderers/remotion.js";
import type { Studio } from "./studio.js";
import { getProject, projectPaths, type Project } from "./store/projects.js";

/** The frame a thumbnail is designed in. Its code is laid out on this grid, and it is judged far smaller. */
export const THUMBNAIL_SIZE = { width: 1280, height: 720 } as const;
/** A Short's cover is vertical, like the Short. */
export const SHORT_COVER_SIZE = { width: 1080, height: 1920 } as const;
/** The size YouTube recommends uploading at: "3840 x 2160 pixels for videos and 2160 x 3840 for Shorts", as JPG or PNG. */
export const THUMBNAIL_UPLOAD_SIZE = { width: 3840, height: 2160 } as const;
export const SHORT_COVER_UPLOAD_SIZE = { width: 2160, height: 3840 } as const;
/** YouTube refuses a thumbnail file larger than this. */
export const THUMBNAIL_MAX_BYTES = 50 * 1024 * 1024;

/** The size a video's thumbnail is drawn at: the shape of the video it is for. */
export function thumbnailSize(project: Pick<Project, "aspect">): { width: number; height: number } {
  return project.aspect === "9:16" ? SHORT_COVER_SIZE : project.aspect === "1:1" ? { width: 1080, height: 1080 } : THUMBNAIL_SIZE;
}

/** The size a video's thumbnail is uploaded at: the design's shape, at the resolution YouTube recommends. */
export function thumbnailUploadSize(project: Pick<Project, "aspect">): { width: number; height: number } {
  return project.aspect === "9:16" ? SHORT_COVER_UPLOAD_SIZE : project.aspect === "1:1" ? { width: 2160, height: 2160 } : THUMBNAIL_UPLOAD_SIZE;
}

/** What the image model is told about the picture's shape, and which rules it gets. */
export interface ImagePromptFormat {
  aspect: Project["aspect"];
  /** A YouTube Short: a cover, not a thumbnail beside a title. */
  short: boolean;
}

export const imagePromptFormat = (project: Pick<Project, "aspect" | "shortOf">): ImagePromptFormat => ({ aspect: project.aspect, short: project.aspect === "9:16" || Boolean(project.shortOf) });
export const THUMBNAIL_SMALL = { width: 320, height: 180 } as const;
/** The size a phone shows it at in a list. */
export const THUMBNAIL_PHONE = { width: 160, height: 90 } as const;
/** The most words a thumbnail can carry and still be read small. */
export const THUMBNAIL_MAX_WORDS = 3;

export interface Thumbnail {
  /** Counts up with every design saved. */
  version: number;
  /** The words on it, as its designer reports them. Empty when it has none. */
  text: string;
  /** One or two sentences on the idea: what it promises and why someone would click. */
  idea: string;
  /** The angle it takes on the video's promise, in a word or two: the paradox, the result, the object. */
  angle?: string;
  /** What the designer wrote for the image model: what the video is about, its hook and the feeling to leave. The design itself is left to the model. */
  imageBrief?: string;
  /** The ready-to-paste prompt for an image model such as Nano Banana: the brief, the upload title when there is one, and the studio's design rules. Put together when the design is read. */
  imagePrompt?: string;
  /** Concepts the designer considered and did not draw, a sentence each: candidates for a second thumbnail to test. */
  others?: string[];
  /** Relative to the project folder. Missing when it has not been drawn (no browser). */
  image: string | null;
  small: string | null;
  /** The drawn picture at the size YouTube recommends uploading, for the export package. Missing on a design drawn before the studio made one. */
  upload?: string | null;
  /** The code it is drawn from. Null when the video has an image prompt only. */
  source: string | null;
  updatedAt: string;
}

export function thumbnailPaths(studio: Studio, project: Pick<Project, "slug">) {
  const p = projectPaths(studio, project);
  const dir = p.at("thumbnail");
  return { dir, source: path.join(dir, "thumbnail.tsx"), meta: path.join(dir, "thumbnail.json"), work: path.join(p.work, "thumbnail") };
}

export function getThumbnail(studio: Studio, projectId: string): Thumbnail | undefined {
  const project = getProject(studio, projectId);
  const t = thumbnailPaths(studio, project);
  if (!fs.existsSync(t.meta)) return undefined;
  try {
    const meta = JSON.parse(fs.readFileSync(t.meta, "utf8")) as Thumbnail;
    const p = projectPaths(studio, project);
    const there = (rel: string | null) => (rel && fs.existsSync(p.abs(rel)) ? rel : null);
    // The prompt is put together now, so it carries the upload title as it stands today. A design from before briefs keeps the prompt it was saved with.
    const imagePrompt = meta.imageBrief ? composeImagePrompt(meta.imageBrief, uploadTitle(studio, project), imagePromptFormat(project)) : meta.imagePrompt;
    return { ...meta, image: there(meta.image), small: there(meta.small), upload: there(meta.upload ?? null), imagePrompt };
  } catch {
    return undefined;
  }
}

/** Problems that stop a thumbnail's code from being drawn. Empty when it is fine. */
export async function checkThumbnail(studio: Studio, project: Project, code: string): Promise<string[]> {
  const p = projectPaths(studio, project);
  const problems = checkSceneSource(code, { allowed: SCENE_IMPORTS["remotion-2d"], allowedPrefixes: ["@shared/"] });
  for (const hook of ["useCurrentFrame", "useCueFrame", "useCueAppear", "useCues", "useAppear", "useBetween", "useLoop", "spring"]) {
    if (new RegExp(`\\b${hook}\\s*\\(`).test(code)) problems.push(`A thumbnail is one still picture, so ${hook} has no place in it. Draw everything in its final state.`);
  }
  if (problems.length) return problems;
  const t = thumbnailPaths(studio, project);
  const probe = path.join(t.work, "check", "thumbnail.tsx");
  fs.mkdirSync(path.dirname(probe), { recursive: true });
  fs.writeFileSync(probe, code);
  try {
    return await typecheckScene(probe, path.dirname(probe), p.sharedComponents);
  } finally {
    fs.rmSync(path.dirname(probe), { recursive: true, force: true });
  }
}

/** Draw a thumbnail's code at full size and at the size it is seen at in a list. */
export async function renderThumbnail(studio: Studio, project: Project, sourceFile: string, image: string, small: string, phone?: string, upload?: string): Promise<void> {
  const p = projectPaths(studio, project);
  const t = thumbnailPaths(studio, project);
  const code = fs.readFileSync(sourceFile, "utf8");
  const entry = `// Generated by the studio. Do not edit.
import { registerRoot } from "remotion";
import { makeSceneRoot } from "@pipeline/lib";
import Thumbnail from ${JSON.stringify(sourceFile.split(path.sep).join("/"))};

registerRoot(makeSceneRoot(Thumbnail));
`;
  const key = createHash("sha1").update(JSON.stringify([code, libHash(), sharedHash(code, p.sharedComponents)])).digest("hex").slice(0, 16);
  const serveUrl = await bundleOnce(key, path.join(t.work, "bundle"), entry, p.sharedComponents);
  // A thumbnail is clean whatever the video's look: wobbling lines read as blur at stamp size.
  const base = standaloneData(project, "thumbnail", project.title, thumbnailSize(project));
  const data = { ...base, style: { ...base.style, look: "clean" as const }, assetBase: await studio.assetBase(project.slug) };
  const inputProps = { data };
  const browserExecutable = browser(studio);
  const composition = await selectComposition({ serveUrl, id: "Scene", inputProps, browserExecutable, logLevel: "error" });
  fs.mkdirSync(path.dirname(image), { recursive: true });
  await renderStill({ composition, serveUrl, inputProps, frame: 0, output: image, scale: 1, browserExecutable, logLevel: "error" });
  await renderStill({ composition, serveUrl, inputProps, frame: 0, output: small, scale: THUMBNAIL_SMALL.width / THUMBNAIL_SIZE.width, browserExecutable, logLevel: "error" });
  if (phone) await renderStill({ composition, serveUrl, inputProps, frame: 0, output: phone, scale: THUMBNAIL_PHONE.width / THUMBNAIL_SIZE.width, browserExecutable, logLevel: "error" });
  // The file that is uploaded is drawn again, larger, from the same code, so it is sharp and not a blown-up copy.
  if (upload) await renderStill({ composition, serveUrl, inputProps, frame: 0, output: upload, scale: thumbnailUploadSize(project).width / thumbnailSize(project).width, browserExecutable, logLevel: "error" });
}

export interface SavedThumbnail {
  thumbnail: Thumbnail;
  /** Full paths of the two pictures, when they were drawn. */
  image?: string;
  small?: string;
  /** The picture at phone size. It is for judging the design and is not kept in the design's record. */
  phone?: string;
  /** Why it could not be drawn, when the code is saved but no picture came out. */
  drawProblem?: string;
}

/**
 * Save a thumbnail design and draw it. Each save replaces the design; the picture gets a
 * new file name, so a browser never shows the old one.
 */
export async function saveThumbnail(studio: Studio, projectId: string, input: { /** The code to draw it from. Left out, the design is its words, its idea and its image prompt. */ code?: string; text?: string; idea?: string; angle?: string; others?: string[]; imageBrief?: string }): Promise<SavedThumbnail> {
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const t = thumbnailPaths(studio, project);
  const earlier = getThumbnail(studio, projectId);
  const version = (earlier?.version ?? 0) + 1;
  fs.mkdirSync(t.dir, { recursive: true });
  const code = input.code?.trim() ? input.code : undefined;
  if (code) fs.writeFileSync(t.source, code);
  // A design that is no longer drawn keeps no code and no picture from an earlier one.
  else fs.rmSync(t.source, { force: true });
  const image = path.join(t.dir, `thumbnail-v${version}.png`);
  const small = path.join(t.dir, `thumbnail-v${version}-small.png`);
  const phone = path.join(t.dir, `thumbnail-v${version}-phone.png`);
  const upload = path.join(t.dir, `thumbnail-v${version}-upload.png`);
  let drawProblem: string | undefined;
  // The stand-in runner is for trying the flow without a browser, so it goes without pictures unless one is set.
  const draws = Boolean(code) && !(studio.config.runner === "mock" && !studio.config.render.browserExecutable);
  if (draws) {
    try {
      await renderThumbnail(studio, project, t.source, image, small, phone, upload);
    } catch (err) {
      drawProblem = (err as Error).message.split("\n")[0];
    }
  }
  const drawn = draws && !drawProblem;
  const thumbnail: Thumbnail = {
    version,
    text: input.text?.trim() ?? "",
    idea: input.idea?.trim() ?? "",
    angle: input.angle?.trim() || undefined,
    // A save without a brief keeps the one the design had: the brief is about the video, which has not changed.
    imageBrief: input.imageBrief?.trim() || earlier?.imageBrief,
    others: (input.others ?? []).map((o) => o.trim()).filter(Boolean).slice(0, 3),
    image: drawn ? p.rel(image) : null,
    small: drawn ? p.rel(small) : null,
    upload: drawn ? p.rel(upload) : null,
    source: code ? p.rel(t.source) : null,
    updatedAt: nowIso(),
  };
  fs.writeFileSync(t.meta, JSON.stringify(thumbnail, null, 2) + "\n");
  if (drawn || !code) {
    for (const name of fs.readdirSync(t.dir)) if (/^thumbnail-v\d+(-small|-phone|-upload)?\.png$/.test(name) && !name.startsWith(`thumbnail-v${version}`)) fs.rmSync(path.join(t.dir, name), { force: true });
  }
  studio.emit("project.updated", { projectId });
  return { thumbnail, ...(drawn ? { image, small, phone } : {}), ...(drawProblem ? { drawProblem } : {}) };
}

/**
 * The designed thumbnail as a JPEG at `output`, for an export package, at the size YouTube
 * recommends (3840 by 2160, or 2160 by 3840 for a Short) and under its 50 MB limit. False
 * when there is none to copy.
 */
export async function copyThumbnail(studio: Studio, projectId: string, output: string): Promise<boolean> {
  const thumbnail = getThumbnail(studio, projectId);
  if (!thumbnail?.image) return false;
  const project = getProject(studio, projectId);
  const p = projectPaths(studio, project);
  const size = thumbnailUploadSize(project);
  // A design drawn before the studio made an upload picture is enlarged, which is softer but the size YouTube asks for.
  const from = p.abs(thumbnail.upload ?? thumbnail.image);
  for (const quality of ["2", "5", "10"]) {
    await ffmpeg(["-y", "-i", from, "-vf", `scale=${size.width}:${size.height}:flags=lanczos`, "-frames:v", "1", "-q:v", quality, output]);
    if (fs.statSync(output).size <= THUMBNAIL_MAX_BYTES) break;
  }
  return true;
}

/** Words too common to count as repeating the title. */
const SMALL_WORDS = new Set(["the", "and", "for", "why", "how", "what", "with", "from", "that", "this", "your", "you", "are", "was", "not", "can", "did", "does", "has", "have", "its", "into", "than", "then", "who", "when", "one", "just"]);

const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * What stops a thumbnail's words from doing their job: too many of them, or a word the
 * title already says, since the title is printed right under the thumbnail.
 */
export function checkThumbnailText(text: string, title: string | null, rules: { thumbnailMaxWords: number; thumbnailNoTitleWords: boolean } = { thumbnailMaxWords: THUMBNAIL_MAX_WORDS, thumbnailNoTitleWords: true }): string[] {
  const problems: string[] = [];
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length > rules.thumbnailMaxWords) problems.push(rules.thumbnailMaxWords === THUMBNAIL_MAX_WORDS ? `The thumbnail has ${words.length} words. Three is the most that can be read at the size thumbnails are seen at; cut it down.` : `The thumbnail has ${words.length} words. This video allows at most ${rules.thumbnailMaxWords}; cut it down.`);
  if (title && rules.thumbnailNoTitleWords) {
    const inTitle = new Set(wordsIn(title).filter((w) => w.length > 2 && !SMALL_WORDS.has(w)));
    const repeated = [...new Set(wordsIn(text).filter((w) => inTitle.has(w)))];
    if (repeated.length) problems.push(`The thumbnail repeats "${repeated.join('", "')}" from the title "${title}", which is printed right under it. Use words that add what the title does not say.`);
  }
  return problems;
}

/**
 * The design rules every image prompt ends with, in the image model's own terms. They are the
 * thumbnail guide's rules, from the evidence and the packaging expert it cites. The model is
 * given the video and these rules and decides the rest: the subject, the words, the colours
 * and the layout.
 */
export const IMAGE_PROMPT_RULES = [
  "One idea only, understood in under two seconds, and still clear when the image is shown 160 pixels wide on a phone.",
  "Compose on the rule of thirds. Picture the frame cut into a three-by-three grid by two vertical and two horizontal lines. The subject sits on the right vertical line, never in the dead centre, and the part of it the eye should land on sits where that line crosses the upper horizontal line. The left two thirds stay open for the words, or for empty background when there are none. Anything that looks or points, looks or points into that open side.",
  "One subject, large, filling about half the frame, caught in the middle of an action so the still picture feels as if it is moving. Never a group. A face only if the video is about a person, and then with a real, readable emotion, not an exaggerated shocked face.",
  "Words: none, or at most three. If you use words, they add intrigue or stakes and do not give the answer away. Set them huge, in heavy bold sans-serif capitals with a thick dark outline, in the open left side of the frame opposite the subject, starting top-left and never across the subject, spelled correctly. No other text anywhere in the image.",
  "Background: dark, or one solid colour. Plain and empty, with no scene, texture or pattern.",
  "At most three colours, far apart, with hard contrast. One striking accent colour, such as red, used once, on the thing the eye should land on.",
  "If one detail matters most, one thick arrow in the accent colour points exactly at it.",
  "Cover the words in your mind: the picture alone must still say what the video is about. Then remove everything that is not needed.",
  "Show something concrete and leave one thing open: the moment just before the answer, not the answer.",
  "Be honest. Show only what the video is really about, and ask rather than claim.",
  "Bold simple shapes, clean edges, a bright rim light that separates the subject from the background, no fine detail.",
  "Keep the bottom-right corner plain background, because YouTube prints the video's length there.",
] as const;

/**
 * The rules for a Short's cover. A cover is vertical, is never seen in the Shorts feed itself,
 * and is shown small in a grid of other covers with the phone's buttons and labels over its
 * edges, so the middle of the frame is all that can be counted on.
 */
export const IMAGE_PROMPT_RULES_SHORT = [
  "One idea only, understood in under two seconds, and still clear when the image is shown small in a grid of other vertical covers on a phone.",
  "Compose on the rule of thirds, upright. Picture the frame cut into a three-by-three grid by two vertical and two horizontal lines. The words sit on the upper horizontal line and the part of the subject the eye should land on sits on the lower horizontal line, so that nothing important is in the dead centre and the two do not touch.",
  "One subject, large, centred between the left and right edges, caught in the middle of an action so the still picture feels as if it is moving. Never a group. A face only if the video is about a person, and then with a real, readable emotion, not an exaggerated shocked face.",
  "Words: none, or at most three. If you use words, they add intrigue or stakes and do not give the answer away. Set them huge, in heavy bold sans-serif capitals with a thick dark outline, centred above the subject in the upper middle of the frame, on one or two lines, spelled correctly. No other text anywhere in the image.",
  "Keep everything that matters, the subject, the words and any arrow, inside the middle of the frame: leave the top fifth, the bottom fifth and a strip down the right edge as plain background, because the app puts its buttons and labels there and a grid may crop them.",
  "Background: dark, or one solid colour. Plain and empty, with no scene, texture or pattern.",
  "At most three colours, far apart, with hard contrast. One striking accent colour, such as red, used once, on the thing the eye should land on.",
  "If one detail matters most, one thick arrow in the accent colour points exactly at it.",
  "Cover the words in your mind: the picture alone must still say what the video is about. Then remove everything that is not needed.",
  "Show something concrete and leave one thing open: the moment just before the answer, not the answer.",
  "Be honest. Show only what the video is really about, and ask rather than claim.",
  "Bold simple shapes, clean edges, a bright rim light that separates the subject from the background, no fine detail.",
] as const;

/** The upload title as it stands, read from the project's own file. Null when it is not written. */
function uploadTitle(studio: Studio, project: Pick<Project, "slug">): string | null {
  try {
    const title = JSON.parse(fs.readFileSync(projectPaths(studio, project).at("youtube.json"), "utf8")).title;
    return typeof title === "string" && title.trim() ? title.trim() : null;
  } catch {
    return null;
  }
}

/**
 * The whole prompt the person pastes into an image model: the canvas, the brief on the
 * video, the freedom the model has, and the rules it must keep. It works by itself, in an
 * empty chat with nothing added.
 */
export function composeImagePrompt(brief: string, title: string | null, format: ImagePromptFormat = { aspect: "16:9", short: false }): string {
  // YouTube recommends 3840 by 2160 for a video and 2160 by 3840 for a Short, and takes JPG or PNG up to 50 MB.
  const LARGEST = "or the largest size you can make in that shape";
  const LARGE = `4K (2160 by 2160 pixels), ${LARGEST}`;
  const canvas =
    format.aspect === "9:16"
      ? `Create a ${format.short ? "cover image for a YouTube Short" : "vertical video thumbnail image"}, 9:16 vertical (portrait, taller than wide), 4K (2160 by 3840 pixels), ${LARGEST}.`
      : format.aspect === "1:1"
        ? `Create a video thumbnail image, 1:1 square, ${LARGE}.`
        : `Create a YouTube thumbnail image, 16:9 widescreen, 4K (3840 by 2160 pixels), ${LARGEST}.`;
  const lines = [canvas, "", "THE VIDEO", brief.trim()];
  if (title) lines.push(format.short ? `The Short's title is "${title}". YouTube shows it with the cover, so do not repeat any of its words in the image.` : `The video's title is "${title}". YouTube prints it right under the thumbnail, so do not repeat any of its words in the image.`);
  const vertical = format.aspect === "9:16";
  // The corner where YouTube prints a video's length exists only on a 16:9 thumbnail.
  const rules = vertical ? IMAGE_PROMPT_RULES_SHORT : format.aspect === "1:1" ? IMAGE_PROMPT_RULES.filter((r) => !r.includes("bottom-right corner")) : IMAGE_PROMPT_RULES;
  lines.push(
    "",
    "YOUR JOB",
    `Design the ${format.short ? "cover" : "thumbnail"} yourself. You choose the subject, the words (or no words), the colours and the layout. Pick the single idea most likely to make this viewer stop scrolling and ${format.short ? "tap" : "click"}, and that the video honestly delivers. Then make the image, ${vertical ? "upright in 9:16, " : ""}following every rule below.`,
    "",
    "RULES",
    ...rules.map((r, i) => `${i + 1}. ${r}`),
  );
  return lines.join("\n");
}

/**
 * What a brief must be for an image model to design the thumbnail from it: it says what the
 * video is about, stands by itself, and leaves the design to the model.
 */
export function checkImageBrief(brief: string): string[] {
  const problems: string[] = [];
  const p = brief.trim();
  const count = p.split(/\s+/).filter(Boolean).length;
  if (!p) return ['Every thumbnail design comes with its brief for the image model. Give "imageBrief": what the video is about, its hook, who it is for and the feeling the thumbnail should leave, written as the thumbnail guide\'s section "The image prompt" says.'];
  if (count < 30) problems.push("The brief is too short for an image model that knows nothing about the video. Say what the video is about, the question it answers, what its first seconds show, who it is for and the feeling the thumbnail should leave.");
  if (count > 170) problems.push(`The brief has ${count} words. Keep it under 150: it describes the video, and the rules are added for you.`);
  if (!/\bvideo (is )?(about|on|that|explaining|which|asks|answers|shows)\b/i.test(p)) problems.push('The brief does not say what the video is about. Begin with "The video is about".');
  const outside = /\b(attached|reference image|uploaded|as before|see above|the previous|shared component|thumbnail\.tsx|useTheme)\b/i.exec(p);
  if (outside) problems.push(`The brief points at "${outside[0]}", which the image model cannot see. The person pastes the prompt into an empty chat and adds nothing: describe it in words instead.`);
  // The model decides the design. A brief that fixes the words, the colours or the layout takes that away.
  if (/#[0-9a-f]{6}\b/i.test(p)) problems.push("The brief fixes a colour by its hex value. Leave the colours to the image model: the rules it is given already ask for a solid background and one accent colour.");
  if (/\b(the|these|exact) (word|words|text)\s+"[^"]+"/i.test(p) || /"[^"a-z]{3,}"/.test(p)) problems.push("The brief dictates the words on the thumbnail. Leave them to the image model: describe the hook and the feeling, and let it find the words.");
  if (/\b(top|bottom)-(left|right)\b|\b\d{2} ?(percent|%) of the frame\b|\btilted \d+ degrees\b/i.test(p)) problems.push("The brief dictates the layout. Leave where things sit and how large they are to the image model; the rules it is given cover that.");
  return problems;
}

/** The image prompt as a text file at `output`, for an export package. False when there is none. */
export function writeImagePrompt(studio: Studio, projectId: string, output: string): boolean {
  const prompt = getThumbnail(studio, projectId)?.imagePrompt;
  if (!prompt) return false;
  fs.writeFileSync(output, prompt + "\n");
  return true;
}
