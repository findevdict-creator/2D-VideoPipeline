import { z } from "zod";
import { LANGUAGES, LANGUAGE_CODES } from "./language.js";

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a hex colour like #1A2B3C");

export const LOOKS = ["clean", "hand-drawn"] as const;
export type Look = (typeof LOOKS)[number];

/** The six colours of a video, and what each is for. */
export const PALETTE_KEYS = ["background", "surface", "primary", "secondary", "accent", "text"] as const;
export type PaletteKey = (typeof PALETTE_KEYS)[number];
export type Palette = Record<PaletteKey, string>;
export const PALETTE_USE: Record<PaletteKey, string> = {
  background: "Behind everything",
  surface: "Cards and panels",
  primary: "The main colour of what is drawn",
  secondary: "A second colour, for contrast with the main one",
  accent: "Highlights, and the word being spoken",
  text: "Titles and labels",
};

/** Ready-made colour schemes, each with strong contrast between text and background. */
export const PALETTES: { id: string; name: string; palette: Palette }[] = [
  { id: "midnight", name: "Midnight", palette: { background: "#0F172A", surface: "#1E293B", primary: "#38BDF8", secondary: "#A78BFA", accent: "#FBBF24", text: "#F8FAFC" } },
  { id: "paper", name: "Paper", palette: { background: "#FAF7F0", surface: "#FFFFFF", primary: "#2563EB", secondary: "#0F766E", accent: "#DC2626", text: "#1F2937" } },
  { id: "chalkboard", name: "Chalkboard", palette: { background: "#1F3A2E", surface: "#2A4D3D", primary: "#FDE68A", secondary: "#93C5FD", accent: "#FCA5A5", text: "#F7F7F2" } },
  { id: "sunset", name: "Sunset", palette: { background: "#2B1330", surface: "#45203F", primary: "#FF8A5B", secondary: "#F9C74F", accent: "#FF4D8D", text: "#FFF5EC" } },
  { id: "forest", name: "Forest", palette: { background: "#0E2A20", surface: "#173D2F", primary: "#6EE7B7", secondary: "#FCD34D", accent: "#FB923C", text: "#F0FDF4" } },
  { id: "mono", name: "Black and white", palette: { background: "#0A0A0A", surface: "#1C1C1C", primary: "#FFFFFF", secondary: "#A3A3A3", accent: "#FACC15", text: "#FAFAFA" } },
  { id: "pastel", name: "Pastel", palette: { background: "#FDF2F8", surface: "#FFFFFF", primary: "#7C3AED", secondary: "#DB2777", accent: "#0891B2", text: "#312E81" } },
  { id: "blueprint", name: "Blueprint", palette: { background: "#0B3C8C", surface: "#1450B4", primary: "#FFFFFF", secondary: "#9AD1FF", accent: "#FFD166", text: "#F4F9FF" } },
];

/** Fonts offered in the list. Any font installed on the computer that renders can be typed instead. */
export const FONTS = ["Inter", "Arial", "Segoe UI", "Verdana", "Trebuchet MS", "Georgia", "Times New Roman", "Courier New", "Comic Sans MS", "Impact"];

/**
 * How well two colours can be told apart, from 1 (the same) to 21 (black on white), as
 * WCAG defines it. Text needs about 4.5 against what is behind it.
 */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** What is hard to read in a palette, in plain sentences. Empty when it is fine. */
export function paletteWarnings(p: Palette): string[] {
  const out: string[] = [];
  if (contrast(p.text, p.background) < 4.5) out.push("The text colour is hard to read on the background.");
  if (contrast(p.text, p.surface) < 3) out.push("The text colour is hard to read on cards and panels.");
  for (const key of ["primary", "secondary", "accent"] as const) if (contrast(p[key], p.background) < 2) out.push(`The ${key} colour barely stands out from the background.`);
  return out;
}

/** The look every scene shares. Scenes read it through useTheme(). */
export const ThemeSchema = z.object({
  visualStyle: z.string().default("Clean flat vector explainer with soft shapes and clear labels"),
  palette: z
    .object({
      background: hexColor,
      surface: hexColor,
      primary: hexColor,
      secondary: hexColor,
      accent: hexColor,
      text: hexColor,
    })
    .default({
      background: "#0F172A",
      surface: "#1E293B",
      primary: "#38BDF8",
      secondary: "#A78BFA",
      accent: "#FBBF24",
      text: "#F8FAFC",
    }),
  fontFamily: z.string().default("Inter"),
  iconStyle: z.string().default("Rounded line icons, 2px stroke"),
  /** "hand-drawn" gives everything scenes draw a slight wobble that changes a few times a second. Real footage and Manim scenes keep their own look. */
  look: z.enum(LOOKS).default("clean"),
  /**
   * The film style the whole video is made in, by its id: the look its scenes are drawn to.
   * "studio-default" is the studio's own clean explainer look, which is what a video without
   * a chosen style has. See model/filmStyle.ts.
   */
  filmStyle: z.string().default("studio-default"),
  /** True once the person has chosen the colours or the font themselves. Claude then keeps both and writes the bible around them. */
  locked: z.boolean().default(false),
});
export type Theme = z.infer<typeof ThemeSchema>;

export const ASPECTS = ["16:9", "9:16", "1:1"] as const;
/**
 * What kind of video this is. An "explainer" is planned around a promise and narrated; a
 * "story" is a cartoon with a cast, a screenplay and shots, staged from Grease Pencil drawings.
 */
export const VIDEO_MODES = ["explainer", "story"] as const;
export type VideoMode = (typeof VIDEO_MODES)[number];
export const MAX_DURATION_SEC = 3600;
/** The shortest video a project can be for. */
export const MIN_DURATION_SEC = 10;

export const PROJECT_STAGES = ["outline", "bible", "foundation", "script", "models", "chapters", "scenes", "assembly", "done"] as const;
export type ProjectStage = (typeof PROJECT_STAGES)[number];

/** The engines a 3D scene can be drawn with. */
export const THREE_ENGINES = ["three", "blender-eevee", "blender-cycles"] as const;
export type ThreeEngine = (typeof THREE_ENGINES)[number];

/**
 * How Blender renders a scene. The defaults fit a graphics card with 8 GB of memory:
 * frames are rendered in tiles and textures are capped, so a 1080p frame stays well inside it.
 */
export const BlenderSettingsSchema = z.object({
  /** Cycles samples for the final video. With denoising on, more than this rarely shows. */
  cyclesSamples: z.number().int().min(1).max(4096).default(128),
  /** Cycles samples for previews and stills. */
  cyclesPreviewSamples: z.number().int().min(1).max(1024).default(24),
  eeveeSamples: z.number().int().min(1).max(1024).default(64),
  eeveePreviewSamples: z.number().int().min(1).max(256).default(16),
  /** Clean up the grain that few samples leave. */
  denoise: z.boolean().default(true),
  /** "auto" uses the graphics card when Blender finds one and the processor when it does not. "gpu" stops with an error instead of falling back. */
  device: z.enum(["auto", "gpu", "cpu"]).default("auto"),
  /** Final frames are rendered at this share of the video's size and scaled up. 100 is full size. */
  resolutionPercent: z.number().int().min(25).max(100).default(100),
  /** Textures larger than this are scaled down while rendering, which saves graphics memory. */
  textureLimit: z.enum(["off", "1024", "2048", "4096", "8192"]).default("2048"),
  /** Cycles renders a frame in tiles of this size, so a large frame fits in graphics memory. */
  tileSize: z.number().int().min(128).max(4096).default(1024),
  /** How many times light bounces in Cycles. Fewer is faster and flatter. */
  maxBounces: z.number().int().min(0).max(32).default(6),
  motionBlur: z.boolean().default(false),
  /** "standard" shows the video's colours exactly as chosen. "agx" is Blender's filmic look: softer highlights, shifted colours. */
  colour: z.enum(["standard", "agx"]).default("standard"),
  /** How long Blender may take over one scene, in minutes, before it is stopped. */
  timeoutMin: z.number().int().min(1).max(1440).default(120),
});
export type BlenderSettings = z.infer<typeof BlenderSettingsSchema>;

/**
 * Everything that can be set for a video. Each value comes from the nearest level that
 * sets it: the scene, the video, its project, the studio, pipeline.config.json, and last
 * the defaults here. See studio/settings.ts.
 */
/**
 * The parts of making a video that Claude does, each of which can run on its own model and at
 * its own effort. The first seven are the kinds of run; "checks" is the reading checks
 * (coherence, answer, retention) and "helpers" the short jobs (a length recommendation, Shorts
 * ideas, upload details, translations).
 */
export const CLAUDE_STAGES = ["research", "outline", "bible", "foundation", "script", "chapter", "scene", "thumbnail", "checks", "helpers"] as const;
export type ClaudeStage = (typeof CLAUDE_STAGES)[number];
/** Claude Code's effort levels, as its --effort flag takes them. "default" passes none, which leaves it to the model. */
export const EFFORTS = ["default", "low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORTS)[number];
/**
 * What each stage runs on when nobody chose. The outline, the bible and the script are short
 * and decide everything after them, so they get the most thought. Building scenes is where
 * most of a video's usage goes, so it runs at medium.
 */
export const CLAUDE_DEFAULTS: Record<ClaudeStage, { model: string; effort: Effort }> = {
  research: { model: "opus", effort: "medium" },
  outline: { model: "opus", effort: "high" },
  bible: { model: "opus", effort: "high" },
  foundation: { model: "opus", effort: "medium" },
  script: { model: "opus", effort: "high" },
  chapter: { model: "opus", effort: "medium" },
  scene: { model: "opus", effort: "medium" },
  thumbnail: { model: "opus", effort: "medium" },
  checks: { model: "opus", effort: "high" },
  helpers: { model: "sonnet", effort: "medium" },
};
const ClaudeStageSchema = (stage: ClaudeStage) =>
  z
    .object({
      /** A Claude Code model alias such as "opus" or "sonnet", or a model's full name. Empty leaves it to Claude Code. */
      model: z.string().max(100).default(CLAUDE_DEFAULTS[stage].model),
      effort: z.enum(EFFORTS).default(CLAUDE_DEFAULTS[stage].effort),
    })
    .prefault({});

export const ProjectSettingsSchema = z.object({
  /** The model and effort each stage of the work runs with. See studio/runs/claudeOptions.ts. */
  claude: z.object(Object.fromEntries(CLAUDE_STAGES.map((s) => [s, ClaudeStageSchema(s)])) as Record<ClaudeStage, ReturnType<typeof ClaudeStageSchema>>).prefault({}),
  voice: z
    .object({
      kokoroVoice: z.string().default("af_heart"),
      pace: z.enum(["slow", "normal", "fast"]).default("normal"),
      /** Base speaking speed, which the pace multiplies. 1.0 is the voice's normal speed. */
      speed: z.number().min(0.5).max(2).default(1.0),
      /** Silence before and after each scene's narration, in seconds. */
      padBeforeSec: z.number().min(0).max(5).default(0.3),
      padAfterSec: z.number().min(0).max(5).default(0.3),
      /**
       * How loud the narration is in the mix. 1 is the standard level, at which the finished
       * video measures what YouTube plays at; every clip is brought to it whichever engine spoke.
       */
      volume: z.number().min(0.25).max(2).default(1),
    })
    .prefault({}),
  theme: ThemeSchema.prefault({}),
  tone: z.string().default("Friendly, curious and clear"),
  audience: z.string().default("Curious general viewers"),
  captions: z.boolean().default(true),
  /** How the captions look. */
  captionStyle: z
    .object({
      fontSize: z.number().int().min(16).max(160).default(54),
      position: z.enum(["bottom", "top"]).default("bottom"),
      /** Palette key or hex colour for the word being spoken. */
      highlight: z.string().default("accent"),
      /** Words spoken within this many milliseconds share a caption line. */
      combineWithinMs: z.number().int().min(200).max(5000).default(1200),
    })
    .prefault({}),
  /** Length of each scene's entrance, in seconds. */
  transitionSec: z.number().min(0).max(2).default(0.4),
  music: z
    .object({
      assetId: z.string().nullable().default(null),
      /** How loud the music is while the narrator speaks. */
      volume: z.number().min(0).max(1).default(0.12),
      /** Lower the music under the voice and bring it back up in pauses. Off: it stays at `volume` throughout. */
      duck: z.boolean().default(true),
      /** How loud the music is where nobody speaks, when `duck` is on. */
      gapVolume: z.number().min(0).max(1).default(0.4),
    })
    .prefault({}),
  /** Sound effects: the ones scenes name in their specs. Switching them off keeps them in the specs and leaves them out of the sound. */
  sfx: z
    .object({
      enabled: z.boolean().default(true),
      volume: z.number().min(0).max(2).default(1),
      /** Turn longer effects (a described sound, a sound file) down while the narrator speaks. The short built-in sounds are left alone: they are meant to land on a word. */
      duck: z.boolean().default(true),
      /** How much of such an effect is left under the voice, as a share of its level in the pauses. */
      underVoice: z.number().min(0).max(1).default(0.4),
    })
    .prefault({}),
  /** AI-generated images. Off unless the person allows it for this video, because each image costs money. */
  images: z
    .object({
      enabled: z.boolean().default(false),
      /** The most images Claude may make for one video. Images you ask for yourself are not counted. */
      maxPerVideo: z.number().int().min(0).max(1000).default(30),
    })
    .prefault({}),
  /** Which scene types the planner may choose from. Types this machine cannot build are left out when it asks. */
  sceneTypes: z.array(z.string()).default(["remotion-2d", "r3f", "manim", "illustration", "footage"]),
  /**
   * Make every scene of the video in Blender: titles, words, diagrams, charts and equations
   * as well as 3D, with cartoon shots for drawn characters. Off, Blender draws only the 3D
   * scenes, and only when the 3D engine is one of its own.
   */
  blenderOnly: z.boolean().default(false),
  /**
   * How the characters of cartoon shots are made: "drawn", flat Grease Pencil drawings on a
   * flat stage; or "3d", figures built from simple shapes with a skeleton, in the cartoon look
   * (toon shading and ink outlines), acted on a 3D set with a moving camera.
   */
  cartoon: z.object({ cast: z.enum(["drawn", "3d"]).default("drawn") }).prefault({}),
  /** 3D scenes: which engine draws them, and how Blender renders when it is the one. */
  three: z.object({ engine: z.enum(THREE_ENGINES).default("three"), blender: BlenderSettingsSchema.prefault({}) }).prefault({}),
  /** Picture quality of clips. For crf, lower is better and bigger. */
  quality: z
    .object({
      crf: z.number().int().min(0).max(51).default(18),
      previewCrf: z.number().int().min(0).max(51).default(30),
      /** Previews are rendered at this share of full size. */
      previewScale: z.number().min(0.1).max(1).default(0.5),
      /** Still frames for review are rendered at this share of full size. */
      stillScale: z.number().min(0.1).max(1).default(0.5),
      /** Still frames Claude looks at per scene when it asks for none in particular. */
      stillsPerScene: z.number().int().min(1).max(8).default(3),
    })
    .prefault({}),
  /**
   * Narration in more languages. The video is rendered once; each language gets an audio
   * file of the video's exact length, to upload as an extra audio track. See studio/dub.ts.
   */
  languages: z
    .object({
      /** The languages to make, by code. */
      codes: z.array(z.enum(LANGUAGE_CODES)).default([]),
      /** Who speaks each language: a Kokoro voice of that language, or clone.<name> for a cloned voice. */
      voices: z.object(Object.fromEntries(LANGUAGES.map((l) => [l.code, z.string().default(l.voices[0]!)]))).prefault({}),
      /** A line that runs longer than its scene is spoken up to this much faster before it is shortened. */
      maxSpeedUp: z.number().min(1).max(1.5).default(1.15),
      /** Words that stay as they are in every language: names, formulas, what the picture shows as text. Separated by commas. */
      keepTerms: z.string().default(""),
      /** How the translation should read, in a sentence. */
      style: z.string().default(""),
      /** Write a subtitle file for each language. */
      subtitles: z.boolean().default(true),
      /** Translate the upload title and description for each language. */
      uploadDetails: z.boolean().default(true),
      /** The kind of audio file written. */
      format: z.enum(["m4a", "mp3", "wav"]).default("m4a"),
    })
    .prefault({}),
  /**
   * A video made in more than one film style: chapters, and scenes, that have a style of their
   * own. See store/styles.ts.
   */
  styles: z
    .object({
      /** When the outline is written, Claude tags each chapter (maths, history...) and suggests a style for it, which the person confirms. */
      suggestPerChapter: z.boolean().default(false),
      /** A chapter or scene in another style keeps the video's accent colour and font, so the styles read as one video. Off, it takes the style's own six colours and font. */
      shareAccentAndFont: z.boolean().default(true),
    })
    .prefault({}),
  thumbnail: z
    .object({
      /** Also draw the thumbnail in code, as a picture. Off, the video gets its image prompt only. */
      draw: z.boolean().default(false),
    })
    .prefault({}),
  /** What goes into every upload, whatever the video. */
  upload: z
    .object({
      /** The channel's own closing lines for every description: what the channel is and links to its playlists. Empty adds nothing. */
      descriptionFooter: z.string().max(1000).default(""),
    })
    .prefault({}),
  /**
   * The channel's intro and outro, chosen on the channel's page, and where they are used. A
   * project or a video can switch either off for itself. See studio/channelBumpers.ts.
   */
  branding: z
    .object({
      /** Open each video with the channel's intro. */
      intro: z.boolean().default(true),
      /** Close each video with the channel's outro. */
      outro: z.boolean().default(true),
      /** Also on Shorts. Off by default: a Short has a second or two to hold someone. */
      onShorts: z.boolean().default(false),
      /** How long an intro or outro that is a picture stays on screen. A clip plays for its own length. */
      pictureSec: z.number().min(0.5).max(15).default(3),
      /** A clip longer than this is cut, so a wrong file cannot double a video's length. */
      maxClipSec: z.number().min(1).max(60).default(20),
    })
    .prefault({}),
  /** What a new set of Shorts starts from. */
  shorts: z.object({ count: z.number().int().min(1).max(10).default(3), lengthSec: z.number().int().min(15).max(180).default(45) }).prefault({}),
  /** The rules the script checks apply. */
  checks: z
    .object({
      /** Read the whole narration for how the chapters hang together, as soon as every scene list is written. */
      coherence: z.boolean().default(true),
      /** Hold back building scenes while the answer check has found something serious that nobody has accepted. */
      answerGate: z.boolean().default(true),
      /** Report stalling phrases: greetings, "in this video", recaps, calls to subscribe. */
      stallPhrases: z.boolean().default(true),
      /** A scene with more words than this over one picture is reported as long. 0 switches the rule off. */
      longSceneWords: z.number().int().min(0).max(400).default(60),
      /** The most words a thumbnail may carry. */
      thumbnailMaxWords: z.number().int().min(0).max(10).default(3),
      /** Refuse a thumbnail that repeats a word of the upload title. */
      thumbnailNoTitleWords: z.boolean().default(true),
    })
    .prefault({}),
});
export type ProjectSettings = z.infer<typeof ProjectSettingsSchema>;

export const NewProjectSchema = z.object({
  title: z.string().min(2).max(120).optional(),
  description: z.string().min(10, "Describe the video in at least a sentence"),
  aspect: z.enum(ASPECTS).default("16:9"),
  mode: z.enum(VIDEO_MODES).default("explainer"),
  targetDurationSec: z.number().int().min(MIN_DURATION_SEC, `A video is at least ${MIN_DURATION_SEC} seconds long`).max(MAX_DURATION_SEC, `A video is at most ${MAX_DURATION_SEC / 60} minutes long`).default(180),
  fps: z.number().int().min(12).max(60).optional(),
  /** Settings this video sets for itself. Any part may be given; what is left out is inherited. */
  settings: z.record(z.string(), z.unknown()).optional(),
  /** The project to put the video in, by id or slug. Its shared assets are copied into the video. */
  groupId: z.string().min(1).optional(),
});
export type NewProject = z.input<typeof NewProjectSchema>;

/** A video noted in the backlog. A title is enough; the description can wait until the video is started. */
export const BacklogEntrySchema = NewProjectSchema.extend({
  title: z.string().trim().min(2, "Give the video a title").max(120),
  description: z.string().max(20_000).default(""),
});

/** The engine a scene's 3D is drawn with: a video made only in Blender never draws with three.js. */
export function effectiveEngine(settings: Pick<ProjectSettings, "blenderOnly" | "three">): ThreeEngine {
  return settings.blenderOnly && settings.three.engine === "three" ? "blender-eevee" : settings.three.engine;
}
