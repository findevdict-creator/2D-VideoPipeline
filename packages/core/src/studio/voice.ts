import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createSpeechEngine, type SpeechItem } from "../voice/engine.js";
import { applyPronunciations, findCueTiming, kokoroLanguage, loadPronunciations, type Pronunciations, type TimedWord } from "../voice/text.js";
import { resolveNarrator } from "./clones.js";
import { newId, nowIso } from "./ids.js";
import type { Cue } from "./model/scene.js";
import type { Studio } from "./studio.js";
import { fromRow } from "./store/mapping.js";
import { getProject, projectPaths, type Project } from "./store/projects.js";
import { currentVersion, getScene, sceneLines, sceneNarration, updateVersion, type Scene } from "./store/scenes.js";
import { speakerVoice } from "./cartoon.js";
import { sceneSettings } from "./store/settingsLayers.js";

export interface VoiceTrack {
  id: string;
  sceneId: string;
  textHash: string;
  settingsHash: string;
  spokenText: string;
  /** Relative to the project folder. */
  audioPath: string;
  durationSec: number;
  speechStartSec: number;
  speechEndSec: number;
  words: TimedWord[];
  createdAt: string;
}

export interface CueFrames {
  id: string;
  phrase: string;
  action: string;
  startFrame: number;
  endFrame: number;
  startSec: number;
  match: "exact" | "estimated";
}

const sha = (value: unknown) => createHash("sha1").update(JSON.stringify(value)).digest("hex").slice(0, 16);

/**
 * The voice for a project: its own voice and pace on top of pipeline.config.json. Narration
 * is kept per set of these, so they say everything that changes how a line sounds. For a
 * cloned voice that includes the clip and the Kokoro voice it starts from.
 */
export function voiceSettings(studio: Studio, project: Project, sceneId?: string, speakerVoice?: string) {
  const v = studio.config.voice;
  // A scene may set its own voice, pace and pauses; without any, it has its video's.
  const own = (sceneId ? sceneSettings(studio, sceneId) : project.settings).voice;
  // A character of the cast speaks in its own voice, at the scene's pace.
  const narrator = resolveNarrator(studio, speakerVoice || own.kokoroVoice || v.voice);
  return {
    engine: v.engine,
    voice: narrator.id,
    language: kokoroLanguage(v.language, narrator.kokoroVoice),
    speed: Math.round(own.speed * v.paceSpeed[own.pace] * 1000) / 1000,
    padBeforeSec: own.padBeforeSec,
    padAfterSec: own.padAfterSec,
    sampleRate: v.sampleRate,
    // Only for a clone, so narration already recorded in a Kokoro voice keeps counting as recorded.
    ...(narrator.clone ? { clone: { clip: narrator.clone.voice.clipHash, base: narrator.kokoroVoice } } : {}),
  };
}

export function getVoiceTrack(studio: Studio, id: string): VoiceTrack | undefined {
  return fromRow<VoiceTrack>(studio.db.get("SELECT * FROM voice_tracks WHERE id = ?", [id]));
}

/**
 * Record the narration of these scenes, reusing audio whose text and voice settings have
 * not changed. All missing scenes are spoken in one Kokoro run, because loading the model
 * is the slow part. Each scene's current version is pointed at its track.
 */
/**
 * With `record: false`, nothing is recorded: scenes whose narration is missing are left out of
 * the map, so a caller can tell what a render would have to record first.
 */
export async function ensureVoice(studio: Studio, sceneIds: string[], log: (m: string) => void = () => {}, opts: { record?: boolean } = {}): Promise<Map<string, VoiceTrack>> {
  const record = opts.record ?? true;
  const out = new Map<string, VoiceTrack>();
  if (!sceneIds.length) return out;
  const scenes = sceneIds.map((id) => getScene(studio, id));
  const project = getProject(studio, scenes[0]!.projectId);
  const p = projectPaths(studio, project);
  const pronunciations = await loadPronunciations(studio.config);

  type Settings = ReturnType<typeof voiceSettings>;
  const missing: { scene: Scene; spokenText: string; textHash: string; file: string; settings: Settings; settingsHash: string }[] = [];
  const talking: Scene[] = [];
  for (const scene of scenes) {
    // A scene with more than one line, or with a line said by a character who has a voice, is recorded line by line.
    const lines = sceneLines(studio, scene);
    if (lines.length > 1 || lines.some((l) => speakerVoice(studio, project.id, l.speaker))) {
      talking.push(scene);
      continue;
    }
    const settings = voiceSettings(studio, project, scene.id);
    const settingsHash = sha(settings);
    const spokenText = applyPronunciations(sceneNarration(studio, scene), pronunciations);
    const textHash = sha(spokenText);
    const found = fromRow<VoiceTrack>(
      studio.db.get("SELECT * FROM voice_tracks WHERE scene_id = ? AND text_hash = ? AND settings_hash = ?", [scene.id, textHash, settingsHash]),
    );
    if (found && fs.existsSync(p.abs(found.audioPath))) out.set(scene.id, found);
    else missing.push({ scene, spokenText, textHash, file: path.join(p.voice(scene.id), `${textHash}-${settingsHash}.wav`), settings, settingsHash });
  }

  // Scenes that share a voice are spoken in one run; a scene with a voice of its own gets a run of its own.
  const batches = new Map<string, typeof missing>();
  for (const m of missing) batches.set(m.settingsHash, [...(batches.get(m.settingsHash) ?? []), m]);
  for (const [settingsHash, batch] of record ? batches : new Map<string, typeof missing>()) {
    const settings = batch[0]!.settings;
    const narrator = resolveNarrator(studio, settings.voice);
    log(`Recording narration for ${batch.length} scene(s) with ${narrator.clone ? `your voice "${narrator.clone.voice.name}" (${narrator.clone.engine === "chatterbox" ? "Chatterbox" : "Kokoro, re-voiced"})` : settings.voice}${settings.engine === "mock" ? " (mock voice: silent audio)" : ""}`);
    const items: SpeechItem[] = batch.map((m) => ({
      id: m.scene.id,
      text: m.spokenText,
      voice: narrator.kokoroVoice,
      lang: settings.language,
      speed: settings.speed,
      padBeforeSec: settings.padBeforeSec,
      padAfterSec: settings.padAfterSec,
      outFile: m.file,
      ...(narrator.clone ? { clone: { engine: narrator.clone.engine, referenceFile: narrator.clone.referenceFile } } : {}),
    }));
    for (const m of batch) fs.mkdirSync(path.dirname(m.file), { recursive: true });
    const result = await createSpeechEngine(studio.config).speak({ sampleRate: settings.sampleRate, items }, log);
    for (const m of batch) {
      const spoken = result.items.find((r) => r.id === m.scene.id);
      if (!spoken) throw new Error(`No audio came back for scene ${m.scene.id}`);
      const id = newId("vt");
      studio.db.run(
        `INSERT INTO voice_tracks (id, scene_id, text_hash, settings_hash, spoken_text, audio_path, duration_sec, speech_start_sec, speech_end_sec, words_json, created_at)
         VALUES (:id, :scene, :text, :settings, :spoken, :path, :dur, :start, :end, :words, :stamp)
         ON CONFLICT (scene_id, text_hash, settings_hash) DO UPDATE SET audio_path = excluded.audio_path, duration_sec = excluded.duration_sec,
           speech_start_sec = excluded.speech_start_sec, speech_end_sec = excluded.speech_end_sec, words_json = excluded.words_json`,
        {
          id,
          scene: m.scene.id,
          text: m.textHash,
          settings: settingsHash,
          spoken: m.spokenText,
          path: p.rel(m.file),
          dur: spoken.durationSec,
          start: spoken.speechStartSec,
          end: spoken.speechEndSec,
          words: JSON.stringify(spoken.words),
          stamp: nowIso(),
        },
      );
      out.set(
        m.scene.id,
        fromRow<VoiceTrack>(studio.db.get("SELECT * FROM voice_tracks WHERE scene_id = ? AND text_hash = ? AND settings_hash = ?", [m.scene.id, m.textHash, settingsHash]))!,
      );
    }
  }

  let recorded = record ? missing.length : 0;
  for (const scene of talking) {
    const made = await recordDialogue(studio, project, scene, pronunciations, log, record);
    if (!made) continue;
    out.set(scene.id, made.track);
    if (made.fresh) recorded++;
  }

  for (const scene of scenes) {
    const track = out.get(scene.id);
    if (!track) continue;
    const version = currentVersion(studio, getScene(studio, scene.id));
    const frames = framesOf(track.durationSec, project.fps);
    if (version && (version.voiceTrackId !== track.id || version.durationFrames !== frames)) {
      updateVersion(studio, version.id, { voiceTrackId: track.id, durationFrames: frames });
    }
  }
  if (recorded) studio.emit("voice.changed", { projectId: project.id });
  return out;
}

/** The silence between two lines of a dialogue, in seconds: a breath, as between two people talking. */
export const LINE_GAP_SEC = 0.28;

/**
 * Record a scene with dialogue: each line in its speaker's voice, joined into one clip.
 * The track's words carry the number of the line they belong to, so a shot knows who is
 * speaking when, and each character's mouth can follow its own words.
 */
async function recordDialogue(studio: Studio, project: Project, scene: Scene, pronunciations: Pronunciations, log: (m: string) => void, record = true): Promise<{ track: VoiceTrack; fresh: boolean } | undefined> {
  const p = projectPaths(studio, project);
  const lines = sceneLines(studio, scene);
  const parts = lines.map((line, i) => {
    const settings = voiceSettings(studio, project, scene.id, speakerVoice(studio, project.id, line.speaker));
    return {
      settings,
      spoken: applyPronunciations(line.text, pronunciations),
      padBeforeSec: i === 0 ? settings.padBeforeSec : LINE_GAP_SEC / 2,
      padAfterSec: i === lines.length - 1 ? settings.padAfterSec : LINE_GAP_SEC / 2,
    };
  });
  const spokenText = parts.map((part) => part.spoken).join(" ");
  const textHash = sha(parts.map((part, i) => [lines[i]!.speaker.toLowerCase(), part.spoken]));
  const settingsHash = sha({ lines: parts.map((part) => part.settings), gap: LINE_GAP_SEC });
  const lookup = () => fromRow<VoiceTrack>(studio.db.get("SELECT * FROM voice_tracks WHERE scene_id = ? AND text_hash = ? AND settings_hash = ?", [scene.id, textHash, settingsHash]));
  const found = lookup();
  if (found && fs.existsSync(p.abs(found.audioPath))) return { track: found, fresh: false };
  if (!record) return undefined;

  const file = path.join(p.voice(scene.id), `${textHash}-${settingsHash}.wav`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sampleRate = parts[0]!.settings.sampleRate;
  const items: SpeechItem[] = parts.map((part, i) => {
    const narrator = resolveNarrator(studio, part.settings.voice);
    return {
      id: `${scene.id}#${i}`,
      text: part.spoken,
      voice: narrator.kokoroVoice,
      lang: part.settings.language,
      speed: part.settings.speed,
      padBeforeSec: part.padBeforeSec,
      padAfterSec: part.padAfterSec,
      outFile: file.replace(/\.wav$/, `.line${i}.wav`),
      ...(narrator.clone ? { clone: { engine: narrator.clone.engine, referenceFile: narrator.clone.referenceFile } } : {}),
    };
  });
  const speakers = [...new Set(lines.map((l) => l.speaker))];
  log(`Recording ${lines.length} line(s) of "${scene.title}" for ${speakers.join(", ")}${parts[0]!.settings.engine === "mock" ? " (mock: silent)" : ""}...`);
  const result = await createSpeechEngine(studio.config).speak({ sampleRate, items, concat: { files: items.map((i) => i.outFile), outFile: file } }, log);
  const words: (TimedWord & { line: number })[] = [];
  let offset = 0;
  let speechStartSec = 0;
  let speechEndSec = 0;
  items.forEach((item, i) => {
    const spoken = result.items.find((r) => r.id === item.id);
    if (!spoken) throw new Error(`No audio came back for line ${i + 1} of scene ${scene.id}`);
    for (const w of spoken.words) words.push({ text: w.text, startSec: round3(offset + w.startSec), endSec: round3(offset + w.endSec), line: i });
    if (i === 0) speechStartSec = spoken.speechStartSec;
    speechEndSec = offset + spoken.speechEndSec;
    offset += spoken.durationSec;
  });
  for (const item of items) fs.rmSync(item.outFile, { force: true });
  studio.db.run(
    `INSERT INTO voice_tracks (id, scene_id, text_hash, settings_hash, spoken_text, audio_path, duration_sec, speech_start_sec, speech_end_sec, words_json, created_at)
     VALUES (:id, :scene, :text, :settings, :spoken, :path, :dur, :start, :end, :words, :stamp)
     ON CONFLICT (scene_id, text_hash, settings_hash) DO UPDATE SET audio_path = excluded.audio_path, duration_sec = excluded.duration_sec,
       speech_start_sec = excluded.speech_start_sec, speech_end_sec = excluded.speech_end_sec, words_json = excluded.words_json`,
    { id: newId("vt"), scene: scene.id, text: textHash, settings: settingsHash, spoken: spokenText, path: p.rel(file), dur: result.concat?.durationSec ?? round3(offset), start: speechStartSec, end: round3(speechEndSec), words: JSON.stringify(words), stamp: nowIso() },
  );
  return { track: lookup()!, fresh: true };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export const framesOf = (seconds: number, fps: number) => Math.max(1, Math.round(seconds * fps));

/** When each cue phrase is spoken, in frames from the scene's start. */
export function cueFrames(cues: Cue[], track: VoiceTrack, fps: number, pronunciations: Pronunciations): CueFrames[] {
  const speech = { startSec: track.speechStartSec, endSec: track.speechEndSec };
  return cues.map((cue) => {
    const t = findCueTiming(cue.phrase, track.spokenText, track.words, speech, pronunciations);
    return {
      id: cue.id,
      phrase: cue.phrase,
      action: cue.action,
      startFrame: Math.round(t.startSec * fps),
      endFrame: Math.round(t.endSec * fps),
      startSec: t.startSec,
      match: t.match,
    };
  });
}
