import type { Studio } from "@studio/core/studio/studio";
import { blenderStatus } from "@studio/core/studio/renderers/blender";
import { manimStatus } from "@studio/core/studio/renderers/manim";
import { soundStatus } from "@studio/core/studio/sound/described";
import { photoStatus } from "@studio/core/studio/photos";

/** One thing the studio can use, whether this computer has it, what it unlocks, and how to get it. */
export interface SetupItem {
  id: string;
  name: string;
  /** Installed and working, a stand-in in its place, or missing. */
  state: "ready" | "stand-in" | "missing";
  /** What it is, in a few words: the version, or the engine in use. */
  detail: string;
  /** What it makes possible. */
  unlocks: string;
  /** What to run, or where to go, to get it. Empty when nothing is needed. */
  how: string;
  /** Needed for every video, or only for some. */
  needed: boolean;
}

/**
 * Everything the studio can use on this computer, in the order a new person would set it up:
 * what is there, what each one unlocks, and the command that installs what is missing.
 */
export function setupCheck(studio: Studio): { items: SetupItem[]; ready: number; total: number } {
  const cfg = studio.config;
  const items: SetupItem[] = [];
  const runner = cfg.runner as string;
  items.push({
    id: "claude",
    name: "Claude",
    state: runner === "mock" ? "stand-in" : "ready",
    detail: runner === "mock" ? "The stand-in runner: plans and scenes are fixed samples" : `Claude Code (${runner})`,
    unlocks: "Writing the outline, style guide, script and scene lists, and building every scene.",
    how: runner === "mock" ? "Start the studio without --runner mock, with Claude Code installed and signed in." : "",
    needed: true,
  });
  const voiceEngine = cfg.voice.engine as string;
  items.push({
    id: "voice",
    name: "Narration voice",
    state: voiceEngine === "mock" ? "stand-in" : "ready",
    detail: voiceEngine === "mock" ? "The stand-in voice: narration is silent" : voiceEngine,
    unlocks: "Spoken narration, voice samples, and the timing of every scene to its words.",
    how: voiceEngine === "mock" ? "npm run setup:voice" : "",
    needed: true,
  });
  const blender = blenderStatus(cfg);
  items.push({
    id: "blender",
    name: "Blender",
    state: blender.available ? "ready" : "missing",
    detail: blender.available ? `Blender ${blender.version ?? ""}`.trim() : "Not installed",
    unlocks: "3D models built for a video, 3D scenes rendered in Blender, and Grease Pencil stories.",
    how: blender.available ? "" : "npm run setup:blender",
    needed: false,
  });
  const manim = manimStatus(cfg);
  items.push({
    id: "manim",
    name: "Manim",
    state: manim.available ? "ready" : "missing",
    detail: manim.available ? `Manim ${manim.version}${manim.latex ? ", with LaTeX" : ", without LaTeX"}` : "Not installed",
    unlocks: "Maths scenes: equations, graphs and geometry drawn the way Manim draws them.",
    how: manim.available ? "" : "npm run setup:manim",
    needed: false,
  });
  const sound = soundStatus(studio);
  items.push({
    id: "sounds",
    name: "Sound effects",
    state: sound.engine === "mock" ? "stand-in" : sound.ready ? "ready" : "missing",
    detail: sound.engine === "mock" ? "The stand-in engine: a sound is a plain tone" : sound.ready ? `${sound.engineName}${sound.freesoundReady ? " and Freesound" : ""}` : "No sound model and no Freesound key",
    unlocks: "The pops, clicks and whooshes scenes put on their cues.",
    how: sound.ready && sound.engine !== "mock" ? "" : `${sound.setup}, or add a Freesound key under Global settings → Voice and sound`,
    needed: false,
  });
  const photos = photoStatus(studio);
  items.push({
    id: "photos",
    name: "Photo search",
    state: photos.engine === "mock" ? "stand-in" : photos.ready ? "ready" : "missing",
    detail: photos.engine === "mock" ? "The stand-in engine" : photos.ready ? "Unsplash" : "No Unsplash key",
    unlocks: "Research that proposes free photos for a video.",
    how: photos.ready && photos.engine !== "mock" ? "" : "Add an Unsplash key on a video's Research page, or set UNSPLASH_ACCESS_KEY.",
    needed: false,
  });
  const browser = process.env.REMOTION_BROWSER_EXECUTABLE;
  items.push({
    id: "render",
    name: "Rendering",
    state: "ready",
    detail: browser ? `Using the browser at ${browser}` : "Remotion downloads its own browser the first time it renders",
    unlocks: "Turning scenes into clips and joining them into the video.",
    how: "",
    needed: true,
  });
  return { items, ready: items.filter((i) => i.state === "ready").length, total: items.length };
}
