import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
import type { AssetData, CaptionPage, FootageData, OverlayData, SceneData, ShotData, VideoData } from "@pipeline/lib/types";
import { unRespell } from "../../render/project.js";
import type { Pronunciations } from "../../voice/text.js";
import type { SceneSpec } from "../model/scene.js";
import type { Studio } from "../studio.js";
import type { ModelInfo } from "../assets/gltf.js";
import { findAsset, getAsset } from "../store/assets.js";
import type { Project } from "../store/projects.js";
import { continuesFrom, type Scene, type SceneVersion } from "../store/scenes.js";
import { sceneSettings, settingsFor } from "../store/settingsLayers.js";
import { sceneTheme } from "../store/styles.js";
import { cueFrames, framesOf, type VoiceTrack } from "../voice.js";

/** Caption lines for one scene, in frames from the scene's start. */
export function captionPages(studio: Studio, track: VoiceTrack, fps: number, pronunciations: Pronunciations, combineWithinMs = settingsFor(studio).captionStyle.combineWithinMs): CaptionPage[] {
  const captions: Caption[] = unRespell(track.words, pronunciations).map((w) => ({
    text: ` ${w.text}`,
    startMs: w.startSec * 1000,
    endMs: w.endSec * 1000,
    timestampMs: ((w.startSec + w.endSec) / 2) * 1000,
    confidence: null,
  }));
  const { pages } = createTikTokStyleCaptions({ captions, combineTokensWithinMilliseconds: combineWithinMs });
  return pages.map((page) => ({
    startFrame: Math.round((page.startMs / 1000) * fps),
    endFrame: Math.round(((page.startMs + page.durationMs) / 1000) * fps),
    tokens: page.tokens.map((t) => ({ text: t.text, startFrame: Math.round((t.fromMs / 1000) * fps), endFrame: Math.round((t.toMs / 1000) * fps) })),
  }));
}

/**
 * Build what the Remotion library draws a scene from: the spec, the project's theme,
 * and the voice timings, all in frames. This object is also what the clip's cache key is
 * made from, so it holds nothing that changes between identical renders.
 */
export function buildSceneData(
  studio: Studio,
  project: Project,
  scene: Scene,
  version: SceneVersion,
  track: VoiceTrack,
  pronunciations: Pronunciations,
): VideoData {
  const spec = version.spec;
  const fps = project.fps;
  // Captions and the entrance can be set per scene. The look is the video's, or the style of the scene's chapter or of the scene itself.
  const settings = sceneSettings(studio, scene.id);
  const style = settings.captionStyle;
  const durationInFrames = framesOf(track.durationSec, fps);
  const toFrame = (sec: number) => Math.round(sec * fps);
  const cues = cueFrames(spec.cues, track, fps, pronunciations);
  const when = (at: { cue?: string; sec?: number } | undefined, fallback: number) => {
    if (at?.cue) return cues.find((c) => c.id === at.cue)?.startFrame ?? fallback;
    if (at?.sec !== undefined) return Math.min(durationInFrames - 1, toFrame(at.sec));
    return fallback;
  };

  const overlays: OverlayData[] = spec.overlays.map((o) => {
    const { at, untilSec, ...rest } = o;
    return { ...rest, startFrame: when(at, 0), endFrame: untilSec !== undefined ? Math.min(durationInFrames, toFrame(untilSec)) : null } as OverlayData;
  });

  const sceneData: SceneData = {
    id: scene.id,
    title: spec.title,
    narration: spec.narration,
    layout: spec.visual.layout,
    visualDescription: spec.visual.description,
    elements: spec.visual.elements,
    onScreenText: spec.visual.onScreenText,
    // A scene that starts from the last frame of the scene before has no entrance: a fade from the background would break the join.
    transitionIn: continuesFrom(studio, scene) ? "cut" : spec.visual.transitionIn,
    camera: spec.visual.camera,
    startFrame: 0,
    durationInFrames,
    speechStartFrame: toFrame(track.speechStartSec),
    speechEndFrame: toFrame(track.speechEndSec),
    audio: null,
    // "pin__2" is the second cue of "pin": scene code reads it as useCueFrame("pin", 1).
    cues: cues.map((c) => ({ elementId: c.id.replace(/__\d+$/, ""), cue: c.phrase, action: c.action, startFrame: c.startFrame, endFrame: c.endFrame, match: c.match })),
    words: track.words.map((w) => ({ text: w.text, startFrame: toFrame(w.startSec), endFrame: toFrame(w.endSec) })),
    kind: spec.type === "illustration" ? "illustration" : spec.type === "footage" ? "footage" : "code",
    overlays,
  };
  if (spec.assets.length) sceneData.assets = assetData(studio, project.id, spec.assets);
  if (spec.type === "illustration") sceneData.illustration = illustrationData(studio, spec, durationInFrames, when);
  if (spec.type === "footage") sceneData.footage = footageData(studio, spec, durationInFrames, fps);

  const captionsOn = settings.captions;
  return {
    title: project.title,
    fps,
    width: project.width,
    height: project.height,
    style: drawnTheme(sceneTheme(studio, scene, settings)),
    transitionFrames: Math.round(settings.transitionSec * fps),
    captionSafeArea: captionsOn && style.position === "bottom" ? (style.fontSize * 2.6 + project.height * 0.05) / project.height : 0,
    scenes: [sceneData],
    captions: {
      enabled: captionsOn,
      fontSize: style.fontSize,
      position: style.position,
      highlight: style.highlight,
      pages: captionsOn ? captionPages(studio, track, fps, pronunciations, style.combineWithinMs) : [],
    },
    music: { src: null, volume: 0 },
  };
}

/** The files a code scene loads, as the library's useAsset() hands them out. Ids that do not exist are left out; the check reports them. */
function assetData(studio: Studio, projectId: string, ids: string[]): Record<string, AssetData> {
  const out: Record<string, AssetData> = {};
  for (const id of ids) {
    const asset = findAsset(studio, projectId, id);
    if (!asset) continue;
    const model = asset.meta.model as ModelInfo | undefined;
    out[id] = {
      // three.js reads a .blend file's .glb copy.
      src: typeof asset.meta.glb === "string" ? asset.meta.glb : asset.path,
      kind: asset.kind,
      label: asset.label,
      width: asset.width,
      height: asset.height,
      durationSec: asset.durationSec,
      ...(model
        ? { model: { size: model.size, center: model.center, parts: model.parts.map((p) => p.name), animations: model.animations.map((a) => ({ name: a.name, durationSec: a.durationSec })) } }
        : {}),
    };
  }
  return out;
}

function illustrationData(
  studio: Studio,
  spec: Extract<SceneSpec, { type: "illustration" }>,
  durationInFrames: number,
  when: (at: { cue?: string; sec?: number } | undefined, fallback: number) => number,
) {
  const n = spec.illustration.shots.length;
  // A shot without a time of its own starts at its even share of the scene.
  const starts = spec.illustration.shots.map((s, i) => (i === 0 ? 0 : when(s.at, Math.round((durationInFrames * i) / n))));
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i]!, starts[i - 1]! + 1);
  const shots: ShotData[] = spec.illustration.shots.map((s, i) => {
    const asset = getAsset(studio, s.assetId);
    return {
      src: asset.path,
      width: asset.width ?? 1920,
      height: asset.height ?? 1080,
      startFrame: starts[i]!,
      endFrame: starts[i + 1] ?? durationInFrames,
      fit: s.fit,
      from: s.from,
      to: s.to ?? null,
    };
  });
  return { background: spec.illustration.background, shots };
}

/** Fit a clip to the scene: trim what is too long, then slow, hold or loop what is too short. */
export function fitFootage(
  f: { inSec: number; outSec?: number; fit: "trim" | "slow" | "hold" | "loop"; minSpeed: number },
  sourceSec: number | null,
  durationInFrames: number,
  fps: number,
): Pick<FootageData, "trimBeforeFrames" | "playbackRate" | "coveredFrames" | "after"> {
  const end = Math.min(f.outSec ?? Infinity, sourceSec ?? Infinity);
  const available = Number.isFinite(end) ? Math.max(0, end - f.inSec) : Infinity;
  const needed = durationInFrames / fps;
  const trimBeforeFrames = Math.round(f.inSec * fps);
  if (available >= needed) return { trimBeforeFrames, playbackRate: 1, coveredFrames: durationInFrames, after: "hold" };
  const playbackRate = f.fit === "slow" ? Math.min(1, Math.max(f.minSpeed, available / needed)) : 1;
  // Stop one frame short of the source's end, where decoders are least reliable.
  const coveredFrames = Math.max(1, Math.min(durationInFrames, Math.floor((available / playbackRate) * fps) - 1));
  return { trimBeforeFrames, playbackRate: Math.round(playbackRate * 1000) / 1000, coveredFrames, after: f.fit === "loop" ? "loop" : "hold" };
}

function footageData(studio: Studio, spec: Extract<SceneSpec, { type: "footage" }>, durationInFrames: number, fps: number): FootageData {
  const asset = getAsset(studio, spec.footage.assetId);
  return { src: asset.path, objectFit: spec.footage.objectFit, ...fitFootage(spec.footage, asset.durationSec, durationInFrames, fps) };
}

/** The part of the theme that reaches the picture. Who chose it does not, so locking the colours re-renders nothing. */
export function drawnTheme(theme: Project["settings"]["theme"]): Omit<Project["settings"]["theme"], "locked"> {
  const { locked: _locked, ...drawn } = theme;
  return drawn;
}
