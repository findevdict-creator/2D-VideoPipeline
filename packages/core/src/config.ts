import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export type RunnerKind = "claude-cli" | "agent-sdk" | "mock";

/**
 * Voiceover settings. Defaults live here; pipeline.config.json overrides them.
 * The voice and pace in a video's brief.json override these for that one video.
 */
export const VoiceConfigSchema = z.object({
  /** "kokoro" makes real audio. "mock" writes silent audio with even word timings, for testing. */
  engine: z.enum(["kokoro", "mock"]).default("kokoro"),
  /** Default Kokoro voice. The Producer uses it unless your request asks for another. */
  voice: z.string().default("af_heart"),
  /** Base speaking speed. 1.0 is Kokoro's normal speed. */
  speed: z.number().min(0.5).max(2).default(1.0),
  /** The brief's pace multiplies the base speed by these values. */
  paceSpeed: z
    .object({ slow: z.number(), normal: z.number(), fast: z.number() })
    .default({ slow: 0.9, normal: 1.0, fast: 1.1 }),
  /**
   * Kokoro language. "auto" picks it from the voice name (af_/am_ are American English,
   * bf_/bm_ British). Also accepts en-us, en-gb, or a Kokoro language code such as "a".
   */
  language: z.string().default("auto"),
  /** Silence added before and after each scene's narration, in seconds. */
  padBeforeSec: z.number().min(0).max(5).default(0.3),
  padAfterSec: z.number().min(0).max(5).default(0.3),
  /** Sample rate of the audio files. Kokoro speaks at 24000; other rates are resampled. */
  sampleRate: z.number().int().min(8000).max(96000).default(24000),
  /** Words to respell so Kokoro says them right, relative to the repo root. */
  pronunciationsFile: z.string().default("pronunciations.json"),
  /** Where word timings come from. Only "kokoro" is available for now. */
  timing: z.enum(["kokoro"]).default("kokoro"),
  /** Python to run Kokoro with. Empty means: the one setup:voice installed, else python3 / python. */
  python: z.string().default(""),
  /** Voices rendered by the `voices` audition command. */
  auditionVoices: z
    .array(z.string())
    .default(["af_heart", "af_bella", "af_nicole", "am_michael", "am_fenrir", "bf_emma", "bm_george"]),
  auditionText: z
    .string()
    .default("Your phone knows where you are to within a few meters. Here is how GPS pulls it off."),
});
export type VoiceConfig = z.infer<typeof VoiceConfigSchema>;

/** Animation and render settings. */
export const RenderConfigSchema = z.object({
  fps: z.number().int().min(12).max(60).default(30),
  /** The short side of the final video in pixels: 1080 gives 1920x1080 for 16:9, 1080x1920 for 9:16. */
  resolution: z.number().int().min(360).max(2160).default(1080),
  /** The preview is rendered at this fraction of full size. */
  previewScale: z.number().min(0.1).max(1).default(0.5),
  /** Test frames for the Animator and your review are rendered at this fraction of full size. */
  stillScale: z.number().min(0.1).max(1).default(0.5),
  codec: z.enum(["h264", "h265", "vp8", "vp9", "prores"]).default("h264"),
  /** Quality: lower is better and bigger. */
  crf: z.number().int().min(0).max(51).default(18),
  previewCrf: z.number().int().min(0).max(51).default(30),
  /** Frames rendered at once. Empty means Remotion's default (half your CPU threads, up to 8). */
  concurrency: z.number().int().min(1).nullable().default(null),
  /** Path to a Chrome or Chrome Headless Shell. Empty means Remotion downloads its own. */
  browserExecutable: z.string().default(""),
  /**
   * The graphics card. "auto" draws frames and encodes video on it where that works and
   * falls back to the processor where it does not. "on" stops with an error instead of
   * falling back. "off" never uses it.
   */
  gpu: z.enum(["auto", "on", "off"]).default("auto"),
  /**
   * How Chrome draws. Empty follows `gpu`: your graphics card ("angle"), with software
   * drawing ("swangle") as the fallback for 3D scenes. Set it to pin one backend.
   */
  gl: z.enum(["angle", "swangle", "egl", "vulkan", "angle-egl"]).nullable().default(null),
  /** Manim scenes. */
  manim: z
    .object({
      /** Python to run Manim with. Empty means: the one setup:manim installed, else python3 / python. */
      python: z.string().default(""),
      /** How long Manim may take to draw one scene, in seconds, before it is stopped. */
      timeoutSec: z.number().int().min(10).max(3600).default(600),
      /** "auto" typesets equations with LaTeX when it is installed. "off" always shows them as plain text. */
      latex: z.enum(["auto", "off"]).default("auto"),
    })
    .prefault({}),
  /** Blender scenes. */
  blender: z
    .object({
      /** Python to run Blender with. Empty means: the one setup:blender installed, else python3 / python. */
      python: z.string().default(""),
    })
    .prefault({}),
  /** Length of each scene's entrance transition, in seconds. */
  transitionSec: z.number().min(0).max(2).default(0.4),
  /** Where final videos go, relative to the production folder. */
  outputDir: z.string().default("final"),
  captions: z
    .object({
      enabled: z.boolean().default(true),
      fontSize: z.number().int().min(16).max(160).default(54),
      position: z.enum(["bottom", "top"]).default("bottom"),
      /** Palette key or hex colour for the word being spoken. */
      highlight: z.string().default("accent"),
      /** Words spoken within this many milliseconds share a caption line. */
      combineWithinMs: z.number().int().min(200).max(5000).default(1200),
    })
    .prefault({}),
  music: z
    .object({
      /** An audio file (mp3, wav, m4a), relative to the repo root. Empty means no music. */
      file: z.string().default(""),
      volume: z.number().min(0).max(1).default(0.12),
    })
    .prefault({}),
});
export type RenderConfig = z.infer<typeof RenderConfigSchema>;

export const AnimatorConfigSchema = z.object({
  /** Check-and-fix rounds per scene after the first draft. */
  maxFixRounds: z.number().int().min(0).max(6).default(3),
  /** Test frames rendered per scene for each check. */
  stillsPerScene: z.number().int().min(1).max(8).default(3),
  /** Scenes animated at the same time. More is faster but uses your plan faster. */
  parallelScenes: z.number().int().min(1).max(8).default(1),
});
export type AnimatorConfig = z.infer<typeof AnimatorConfigSchema>;

/** Scene studio settings: where projects live and how much runs at once. */
export const StudioConfigSchema = z.object({
  /** Folder that holds studio.db and every project. "~" means your home folder. */
  workspace: z.string().default("~/VideoStudio"),
  /** How many of each kind of work run at the same time. */
  lanes: z
    .object({
      /** Claude runs. More is faster but uses your plan faster. */
      agents: z.number().int().min(1).max(8).default(3),
      /** Scene renders. Each one runs a browser, so memory is the limit. */
      renders: z.number().int().min(1).max(8).default(2),
      /** Voice, imports and other short jobs. */
      light: z.number().int().min(1).max(4).default(1),
    })
    .prefault({}),
  /**
   * Check-and-fix rounds a scene run gets after its first look at the still frames. When they are
   * used up, scene_stills renders no more and the run hands the scene over, saying what is still wrong.
   */
  maxFixRounds: z.number().int().min(0).max(6).default(3),
  /**
   * What Claude Code is given as its base prompt. "slim" replaces Claude Code's own long prompt,
   * which is written for programming in a terminal, with the studio's; that is fewer tokens on
   * every step of every run. "claude-code" keeps Claude Code's prompt and adds the studio's to it.
   */
  basePrompt: z.enum(["slim", "claude-code"]).default("slim"),
  /** What happens when Claude's usage limit stops a run: the studio waits and carries on by itself. */
  usageLimit: z
    .object({
      /** Minutes to wait before trying again when Claude does not say when the limit lifts. Doubles after each try that fails, up to an hour. */
      retryMinutes: z.number().positive().max(240).default(15),
      /** Tries one run gets at a limit before it is marked failed. */
      maxTries: z.number().int().min(1).max(50).default(8),
    })
    .prefault({}),
  /** Models with more triangles than this get a warning when added: they render, but slowly. */
  modelTriangleBudget: z.number().int().min(1000).default(300_000),
  /** AI image generation with Google's Gemini image models ("Nano Banana"). Each project switches it on for itself. */
  images: z
    .object({
      /** "mock" makes plain placeholder pictures and calls nobody. The stand-in runner uses it. */
      engine: z.enum(["gemini", "mock"]).default("gemini"),
      /** The image model, by its id in the Gemini API. */
      model: z.string().default("gemini-nano-banana-2.1"),
      /** Which of Google's two request styles to use. Older models may only answer to "generateContent". */
      api: z.enum(["interactions", "generateContent"]).default("interactions"),
      /** A Google AI Studio key. Better kept out of this file: set GEMINI_API_KEY, or paste the key in the studio, which keeps it in the workspace. */
      apiKey: z.string().default(""),
      endpoint: z.string().default("https://generativelanguage.googleapis.com"),
      /** "1K", "2K" or "4K". Empty leaves it to the model, which makes 1K. */
      size: z.string().default(""),
      /** The most images Claude may make for one project. Images you ask for yourself are not counted. */
      maxPerProject: z.number().int().min(0).max(1000).default(30),
      timeoutSec: z.number().positive().max(600).default(180),
    })
    .prefault({}),
  /** Photographs from Unsplash, found by searching and added as image assets. Free with your own access key. */
  photos: z
    .object({
      /** "mock" answers with plain placeholder pictures and calls nobody. The stand-in runner uses it. */
      engine: z.enum(["unsplash", "mock"]).default("unsplash"),
      /** An Unsplash access key. Better kept out of this file: set UNSPLASH_ACCESS_KEY, or paste the key in the studio, which keeps it in the workspace. */
      accessKey: z.string().default(""),
      endpoint: z.string().default("https://api.unsplash.com"),
      /** The name of your application at unsplash.com/oauth/applications. It goes into the links back to Unsplash, as its terms ask. */
      appName: z.string().default("2d-video-pipeline"),
      /** How wide a photo is stored, in pixels. Its height follows. */
      width: z.number().int().min(640).max(6000).default(2560),
      /** "high" leaves out photos that may not suit every audience. */
      contentFilter: z.enum(["low", "high"]).default("high"),
      timeoutSec: z.number().positive().max(300).default(30),
    })
    .prefault({}),
  /**
   * Sound effects a scene describes in words ("jet airliner passing overhead") instead of naming.
   * They are made by a model on this machine's graphics card, or found among Freesound's
   * public-domain sounds, once, and kept for every video in the workspace. All of it is
   * optional: without a model and without a Freesound key, described sounds are left out
   * and everything else works as before.
   */
  sounds: z
    .object({
      /**
       * Which model makes described sounds. "stable-audio" is Stable Audio Open, whose licence allows
       * commercial use below a million dollars of yearly revenue. "mmaudio" can also watch the scene's
       * picture so the sound follows it, but its weights are CC-BY-NC: not for videos that earn money.
       * "off" makes none. "mock" writes plain tones and calls nobody; the stand-in runner uses it.
       */
      engine: z.enum(["stable-audio", "mmaudio", "off", "mock"]).default("stable-audio"),
      /** The Python that npm run setup:sfx installed. Empty finds .venv-sfx in the repository. */
      python: z.string().default(""),
      /** Run the model at full precision. Half precision is the default: it is what fits a card with 8 GB. */
      fullPrecision: z.boolean().default(false),
      /** The model is stopped when one batch of sounds takes longer than this. */
      timeoutMin: z.number().positive().max(240).default(15),
      /** How long to wait for the graphics card when Blender or a voice is using it, before leaving the sounds for the next time. */
      waitForGpuMin: z.number().min(0).max(240).default(20),
      stableAudio: z
        .object({
          model: z.string().default("stabilityai/stable-audio-open-1.0"),
          steps: z.number().int().min(10).max(400).default(100),
          guidance: z.number().min(1).max(20).default(7),
        })
        .prefault({}),
      mmaudio: z
        .object({
          /** small_16k, small_44k, medium_44k, large_44k or large_44k_v2. */
          variant: z.string().default("large_44k_v2"),
          /** Where MMAudio was cloned. Empty finds .mmaudio in the repository, where setup:sfx puts it. */
          dir: z.string().default(""),
          steps: z.number().int().min(5).max(200).default(25),
          guidance: z.number().min(1).max(20).default(4.5),
        })
        .prefault({}),
      /** What every sound is asked not to be. */
      negativePrompt: z.string().default("music, speech, voice, singing, low quality"),
      /** Freesound's library, searched for public-domain (CC0) sounds when no model is installed or the model fails. Free with your own API key. */
      freesound: z
        .object({
          enabled: z.boolean().default(true),
          /** A Freesound API key. Better kept out of this file: set FREESOUND_API_KEY, or paste the key in the studio, which keeps it in the workspace. */
          apiKey: z.string().default(""),
          endpoint: z.string().default("https://freesound.org/apiv2"),
          timeoutSec: z.number().positive().max(300).default(30),
        })
        .prefault({}),
    })
    .prefault({}),
  /** Port of the local GUI server. */
  port: z.number().int().min(1024).max(65535).default(4600),
});
export type StudioConfig = z.infer<typeof StudioConfigSchema>;

const FileConfigSchema = z.object({
  studio: z.record(z.string(), z.unknown()).optional(),
  runner: z.enum(["claude-cli", "agent-sdk", "mock"]).optional(),
  model: z.string().optional(),
  productionsDir: z.string().optional(),
  maxDirectorRounds: z.number().int().min(1).max(5).optional(),
  voice: VoiceConfigSchema.partial().optional(),
  render: z.record(z.string(), z.unknown()).optional(),
  animator: AnimatorConfigSchema.partial().optional(),
  /**
   * Defaults for anything that can also be set in the studio at its levels (global,
   * project, video, scene), in the same shape: for example {"three": {"engine": "blender-cycles"}}.
   * What the studio's own settings page changes wins over this file.
   */
  settings: z.record(z.string(), z.unknown()).optional(),
});

export interface PipelineConfig {
  /** How agents are run. claude-cli uses your Claude Code login; agent-sdk uses ANTHROPIC_API_KEY. */
  runner: RunnerKind;
  /** Model for every agent of the original pipeline, for example "opus" (default) or "sonnet". */
  model?: string;
  /**
   * A model asked for with --model or PIPELINE_MODEL. In the studio it replaces the model of
   * every stage, whatever the settings say. Efforts stay as set.
   */
  modelOverride?: string;
  /**
   * "model" from pipeline.config.json. In the studio it is the model of every stage that no
   * level of the settings sets, in place of the built-in ones.
   */
  fileModel?: string;
  /** Where production folders are created. */
  productionsDir: string;
  /** How many Director review rounds an agent gets before the work goes to you. */
  maxDirectorRounds: number;
  /** How many times an agent may retry when its file fails validation. */
  maxFixAttempts: number;
  /** Path to the claude executable for the claude-cli runner. */
  claudeBin: string;
  /** The repo root, where pipeline.config.json and pronunciations.json live. */
  rootDir: string;
  voice: VoiceConfig;
  render: RenderConfig;
  animator: AnimatorConfig;
  studio: StudioConfig;
  /** Defaults for the studio's layered settings, as given under "settings" in the config file. */
  settings: Record<string, unknown>;
  /**
   * Only for the test suite: videos go without a script stage, so tests about something else
   * stay short. Never read from the config file or the environment; every real video writes
   * and approves its full script.
   */
  skipScriptStage?: boolean;
}

export type ConfigOverrides = Partial<Omit<PipelineConfig, "voice" | "render" | "animator" | "studio">> & {
  studio?: Partial<Omit<StudioConfig, "images" | "photos" | "sounds">> & {
    images?: Partial<StudioConfig["images"]>;
    photos?: Partial<StudioConfig["photos"]>;
    sounds?: Partial<Omit<StudioConfig["sounds"], "freesound" | "stableAudio" | "mmaudio">> & { freesound?: Partial<StudioConfig["sounds"]["freesound"]>; stableAudio?: Partial<StudioConfig["sounds"]["stableAudio"]>; mmaudio?: Partial<StudioConfig["sounds"]["mmaudio"]> };
  };
  voice?: Partial<VoiceConfig>;
  render?: Partial<RenderConfig>;
  animator?: Partial<AnimatorConfig>;
};

const RUNNERS: RunnerKind[] = ["claude-cli", "agent-sdk", "mock"];

/**
 * Settings come from, lowest to highest priority: built-in defaults,
 * pipeline.config.json (or the file in PIPELINE_CONFIG), environment variables,
 * then command-line flags.
 */
export function loadConfig(overrides: ConfigOverrides = {}): PipelineConfig {
  const rootDir = path.resolve(overrides.rootDir ?? ".");
  const configFile = path.resolve(rootDir, process.env.PIPELINE_CONFIG ?? "pipeline.config.json");
  const file = readConfigFile(configFile);

  const envRunner = process.env.PIPELINE_RUNNER as RunnerKind | undefined;
  const runner = overrides.runner ?? envRunner ?? file.runner ?? "claude-cli";
  if (!RUNNERS.includes(runner)) {
    throw new Error(`Unknown runner "${runner}". Use one of: ${RUNNERS.join(", ")}`);
  }

  const voice = VoiceConfigSchema.parse({
    ...file.voice,
    // The mock runner also fakes the voice, so the whole flow can be tried without Python.
    ...(runner === "mock" ? { engine: "mock" } : {}),
    ...(process.env.PIPELINE_PYTHON ? { python: process.env.PIPELINE_PYTHON } : {}),
    ...(process.env.PIPELINE_VOICE_ENGINE ? { engine: process.env.PIPELINE_VOICE_ENGINE } : {}),
    ...overrides.voice,
  });

  const render = RenderConfigSchema.parse({
    ...file.render,
    ...(process.env.REMOTION_BROWSER_EXECUTABLE ? { browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE } : {}),
    ...(process.env.REMOTION_GL ? { gl: process.env.REMOTION_GL } : {}),
    ...(process.env.STUDIO_GPU ? { gpu: process.env.STUDIO_GPU } : {}),
    ...(process.env.MANIM_PYTHON ? { manim: { ...((file.render?.manim as object | undefined) ?? {}), python: process.env.MANIM_PYTHON } } : {}),
    ...(process.env.BLENDER_PYTHON ? { blender: { ...((file.render?.blender as object | undefined) ?? {}), python: process.env.BLENDER_PYTHON } } : {}),
    ...overrides.render,
  });
  const animator = AnimatorConfigSchema.parse({ ...file.animator, ...overrides.animator });
  const studio = StudioConfigSchema.parse({
    ...file.studio,
    ...(process.env.STUDIO_WORKSPACE ? { workspace: process.env.STUDIO_WORKSPACE } : {}),
    ...(process.env.STUDIO_PORT ? { port: Number(process.env.STUDIO_PORT) } : {}),
    ...overrides.studio,
    images: {
      ...((file.studio?.images as object | undefined) ?? {}),
      // The stand-in runner costs nothing anywhere, so it does not call Google either.
      ...(runner === "mock" ? { engine: "mock" } : {}),
      ...(process.env.STUDIO_IMAGE_ENGINE ? { engine: process.env.STUDIO_IMAGE_ENGINE } : {}),
      ...(overrides.studio?.images ?? {}),
    },
    photos: {
      ...((file.studio?.photos as object | undefined) ?? {}),
      // The stand-in runner calls nobody, so it does not call Unsplash either.
      ...(runner === "mock" ? { engine: "mock" } : {}),
      ...(process.env.STUDIO_PHOTO_ENGINE ? { engine: process.env.STUDIO_PHOTO_ENGINE } : {}),
      ...(overrides.studio?.photos ?? {}),
    },
    sounds: {
      ...((file.studio?.sounds as object | undefined) ?? {}),
      // The stand-in runner calls nobody and starts no model.
      ...(runner === "mock" ? { engine: "mock" } : {}),
      ...(process.env.STUDIO_SOUND_ENGINE ? { engine: process.env.STUDIO_SOUND_ENGINE } : {}),
      ...(overrides.studio?.sounds ?? {}),
    },
  });

  return {
    runner,
    skipScriptStage: overrides.skipScriptStage === true,
    // Pinned so a Claude Code default that needs extra usage credits does not stop the run.
    model: overrides.model ?? process.env.PIPELINE_MODEL ?? file.model ?? "opus",
    modelOverride: (overrides.modelOverride ?? overrides.model ?? process.env.PIPELINE_MODEL) || undefined,
    fileModel: (overrides.fileModel ?? file.model) || undefined,
    productionsDir: path.resolve(
      rootDir,
      overrides.productionsDir ?? process.env.PIPELINE_PRODUCTIONS_DIR ?? file.productionsDir ?? "productions",
    ),
    maxDirectorRounds:
      overrides.maxDirectorRounds ?? Number(process.env.PIPELINE_DIRECTOR_ROUNDS ?? file.maxDirectorRounds ?? 2),
    maxFixAttempts: overrides.maxFixAttempts ?? 2,
    claudeBin: overrides.claudeBin ?? process.env.CLAUDE_BIN ?? "claude",
    rootDir,
    voice,
    render,
    animator,
    studio,
    settings: { ...(file.settings ?? {}), ...(overrides.settings ?? {}) },
  };
}

function readConfigFile(file: string): z.infer<typeof FileConfigSchema> {
  if (!existsSync(file)) return {};
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${(err as Error).message}`);
  }
  const parsed = FileConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`${file} has invalid settings: ${issues}`);
  }
  return parsed.data;
}
