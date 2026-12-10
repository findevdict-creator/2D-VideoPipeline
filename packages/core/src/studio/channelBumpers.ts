/**
 * A channel's intro and outro: the picture or clip, chosen on the channel's page, that opens
 * and closes each of its videos. Each is made once into a clip of the video's own size, frame
 * rate and sound format, and kept, so putting the video together only joins it on.
 *
 * Whether a video gets them is a setting (branding.*), so a project or one video can leave
 * either out. A chapter preview never has them: it is a piece of a video, not the video.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { ffmpeg, probe } from "./media/ffmpeg.js";
import type { Studio } from "./studio.js";
import { bumperAsset, findChannelLibrary, getChannel, type BumperSlot } from "./store/channels.js";
import { projectPaths, type Project } from "./store/projects.js";
import { channelOfVideo } from "./store/settingsLayers.js";

export interface Bumper {
  slot: BumperSlot;
  /** Full path of the clip, made to the video's size and frame rate, with a sound track. */
  file: string;
  frames: number;
  /** What the person calls it: the asset's name. */
  label: string;
}

export interface Bumpers {
  intro?: Bumper;
  outro?: Bumper;
}

/** Whether a video takes its channel's intro and outro at all, by its settings. */
export function wantsBumpers(project: Pick<Project, "kind" | "shortOf" | "aspect" | "settings">): { intro: boolean; outro: boolean } {
  const b = project.settings.branding;
  const short = Boolean(project.shortOf) || project.aspect === "9:16";
  if (project.kind !== "video" || (short && !b.onShorts)) return { intro: false, outro: false };
  return { intro: b.intro, outro: b.outro };
}

/**
 * The intro and outro a video gets, each ready to join on. Missing when the channel has
 * none, the settings leave it out, or the file is gone.
 */
export async function bumpersFor(studio: Studio, project: Project, log: (message: string) => void = () => {}): Promise<Bumpers> {
  const wanted = wantsBumpers(project);
  if (!wanted.intro && !wanted.outro) return {};
  const channelId = channelOfVideo(studio, project.id);
  if (!channelId) return {};
  const channel = getChannel(studio, channelId);
  const library = findChannelLibrary(studio, channel.id);
  if (!library) return {};
  const out: Bumpers = {};
  for (const slot of ["intro", "outro"] as const) {
    if (!wanted[slot]) continue;
    const asset = bumperAsset(studio, channel, slot);
    if (!asset) continue;
    const source = projectPaths(studio, library).abs(asset.path);
    if (!fs.existsSync(source)) {
      log(`The channel's ${slot}, "${asset.label || asset.originalName}", is no longer on this computer, so the video goes without it.`);
      continue;
    }
    const made = await bumperClip(studio, project, source, asset.kind === "image", path.join(projectPaths(studio, library).work, "bumpers"));
    out[slot] = { slot, ...made, label: asset.label || asset.originalName };
  }
  return out;
}

/** A picture or clip made into a clip of the video's size, frame rate and sound format. Kept until the file or the video's frame changes. */
async function bumperClip(studio: Studio, project: Project, source: string, picture: boolean, dir: string): Promise<{ file: string; frames: number }> {
  const { width, height, fps } = project;
  const b = project.settings.branding;
  const info = picture ? undefined : await probe(source);
  const seconds = picture ? b.pictureSec : Math.min(info?.durationSec ?? b.pictureSec, b.maxClipSec);
  const frames = Math.max(1, Math.round(seconds * fps));
  const crf = project.settings.quality.crf;
  const fill = backgroundOf(project);
  const stat = fs.statSync(source);
  const key = createHash("sha256")
    .update(JSON.stringify({ source, size: stat.size, mtime: stat.mtimeMs, width, height, fps, frames, crf, fill, v: 1 }))
    .digest("hex")
    .slice(0, 16);
  const file = path.join(dir, `${key}.mp4`);
  // A clip may end a frame short of its rounded length: what counts is what the file holds.
  const counted = async () => ({ file, frames: (await probe(file)).frames ?? frames });
  if (fs.existsSync(file)) return counted();
  fs.mkdirSync(dir, { recursive: true });
  const partial = `${file}.part.mp4`;
  const input = picture ? ["-loop", "1", "-framerate", String(fps), "-i", source] : ["-i", source];
  const silence = ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000"];
  const hasSound = Boolean(info?.hasAudio);
  // Fitted inside the frame without stretching; what it does not cover is the video's background colour.
  const fit = fitFilter(width, height, fill);
  await ffmpeg([
    "-y",
    ...input,
    ...silence,
    "-filter_complex",
    `[0:v]${fit}[v];${hasSound ? "[0:a]aresample=48000,aformat=channel_layouts=stereo[a0];[a0][1:a]amix=inputs=2:duration=first:normalize=0,apad[a]" : "[1:a]anull[a]"}`,
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-r",
    String(fps),
    "-frames:v",
    String(frames),
    "-t",
    (frames / fps).toFixed(3),
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    String(crf),
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-ar",
    "48000",
    "-ac",
    "2",
    partial,
  ]);
  fs.renameSync(partial, file);
  return counted();
}

/**
 * A picture fitted inside a frame, centred, with `fill` around it. Remotion's own ffmpeg has
 * few filters and no "pad", so the frame is made with "rotate" by no angle, which centres
 * the picture in a frame of any size and fills the rest. Sizes are kept even, as H.264 wants.
 */
export function fitFilter(width: number, height: number, fill = "black"): string {
  return `scale=w='2*trunc(min(${width}/iw,${height}/ih)*iw/2)':h='2*trunc(min(${width}/iw,${height}/ih)*ih/2)',rotate=a=0:ow=${width}:oh=${height}:c=${fill},format=yuv420p`;
}

/** The colour around a picture that does not fill the frame: the video's background, or black. */
function backgroundOf(project: Project): string {
  const palette = (project.settings.theme as { palette?: Partial<Record<string, string>> }).palette;
  const colour = palette?.background;
  return colour && /^#[0-9a-f]{6}$/i.test(colour) ? `0x${colour.slice(1)}` : "black";
}
