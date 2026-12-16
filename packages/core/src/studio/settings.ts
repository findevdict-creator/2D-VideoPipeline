/**
 * The studio's settings as a person meets them: a catalogue of everything that can be set,
 * what each value is at a level and where it comes from, and changing it. How the layers
 * are stored and added up is in store/settingsLayers.ts.
 */
import { SCENE_TYPES, THREE_SCENE_TYPES, is3d, type SceneType } from "./model/scene.js";
import { CLAUDE_STAGES, EFFORTS, FONTS, LOOKS, PALETTE_KEYS, ProjectSettingsSchema, THREE_ENGINES, type ClaudeStage, type Effort, type ProjectSettings, type ThreeEngine } from "./model/project.js";
import { filmStyle, FILM_STYLE_IDS, isFilmStyle } from "./model/filmStyle.js";
import { blenderStatus } from "./renderers/blender.js";
import { availableSceneTypes } from "./renderers/registry.js";
import { channelVideoIds, getChannel } from "./store/channels.js";
import { getGroup } from "./store/groups.js";
import { getProject, type Project } from "./store/projects.js";
import { currentVersion, getScene, listScenes, setSceneStatus, updatePlan, type Scene } from "./store/scenes.js";
import { sceneTheme } from "./store/styles.js";
import {
  LEVELS,
  deepMerge,
  getPath,
  layersFor,
  originOf,
  readLayer,
  resolveLayers,
  sceneSettings,
  setPath,
  targetOfScene,
  channelOfVideo,
  unsetPath,
  writeLayer,
  type Level,
  type Origin,
  type SettingsTarget,
  type Tree,
} from "./store/settingsLayers.js";
import type { Studio } from "./studio.js";
import { LANGUAGES } from "./model/language.js";
import { VOICES } from "./voices.js";
import { cloneId, listClones } from "./clones.js";
import { STUDIO_DEFAULT } from "./model/filmStyle.js";

export { LEVELS, type Level, type Origin };

export interface SettingDef {
  /** Where the value lives in the settings, as a dotted path. */
  key: string;
  section: string;
  label: string;
  help: string;
  /** "style" is the film-style picker: one of the styles model/filmStyle.ts lists, chosen from a searchable list of its own. */
  kind: "choice" | "number" | "boolean" | "text" | "colour" | "list" | "style";
  /** For a choice or a list: the values, each with a line on what it means when there is one. */
  choices?: { value: string; label: string; hint?: string }[];
  /** For text: values to offer, while any other may be typed. */
  suggestions?: string[];
  /** For text: a dropdown of the usual values, each with a name, and "Other" to type any value. */
  options?: { value: string; label: string }[];
  /** One short line in plain words on what the setting does, shown under its name. The help says more. */
  cue?: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** The most specific level this can be set at. One that only makes sense for a whole video cannot be set on a scene. */
  lowest: Level;
  /** A heading inside the section that gathers settings that belong together, such as the Cycles ones under "3D scenes". */
  group?: string;
  /** Shown only while every one of these holds, so a page lists only what applies. A hidden value is kept, and applies again when it shows again. */
  when?: ShowWhen[];
}

/**
 * When a setting applies. Each is read from the values that apply at the level being shown,
 * so picking Blender Eevee on a page shows the Eevee settings there at once.
 */
export type ShowWhen =
  /** The setting at key is one of these values. */
  | { key: string; is: unknown[] }
  /** The switch at key is on. */
  | { key: string; on: true }
  /** The list at key holds this value. */
  | { key: string; has: string }
  /** The list at key holds anything. */
  | { key: string; filled: true }
  /** Any of the switches at these keys is on. */
  | { anyOn: string[] }
  /** 3D is in play: on a scene, the scene is a 3D one; on a video, the video allows 3D scenes. Projects and the studio always show it. */
  | { threeD: true };

/** Put settings under one heading of their section. */
const grouped = (group: string, defs: SettingDef[], ...when: ShowWhen[]): SettingDef[] => defs.map((d) => ({ ...d, group, when: [...(d.when ?? []), ...when] }));
/** Show settings only while a condition holds. */
const only = (when: ShowWhen[], defs: SettingDef[]): SettingDef[] => defs.map((d) => ({ ...d, when: [...(d.when ?? []), ...when] }));

const ENGINE_LABELS: Record<ThreeEngine, string> = { three: "three.js", "blender-eevee": "Blender Eevee", "blender-cycles": "Blender Cycles" };
const TYPE_LABELS: Record<SceneType, string> = { "remotion-2d": "2D animation", r3f: "3D", blender: "3D", manim: "Maths (Manim)", illustration: "Images", footage: "Video clips", cartoon: "Cartoon (characters that act)" };

const num = (key: string, section: string, label: string, help: string, lowest: Level, min: number, max: number, step = 1, unit?: string): SettingDef => ({ key, section, label, help, kind: "number", min, max, step, unit, lowest });
const bool = (key: string, section: string, label: string, help: string, lowest: Level): SettingDef => ({ key, section, label, help, kind: "boolean", lowest });
const text = (key: string, section: string, label: string, help: string, lowest: Level, suggestions?: string[]): SettingDef => ({ key, section, label, help, kind: "text", suggestions, lowest });
const choice = (key: string, section: string, label: string, help: string, lowest: Level, choices: [string, string][]): SettingDef => ({ key, section, label, help, kind: "choice", choices: choices.map(([value, l]) => ({ value, label: l })), lowest });

/** The stages as a person meets them, and what each one does. */
export const STAGE_LABELS: Record<ClaudeStage, { label: string; does: string }> = {
  research: { label: "Research", does: "Searches the web before the outline and proposes sources and pictures for you to pick from." },
  outline: { label: "Outline", does: "Plans the video: its promise, its thread and its chapters. Short, and everything after follows from it." },
  bible: { label: "Style guide", does: "Chooses the look and writes the rulebook every scene follows." },
  foundation: { label: "Shared parts", does: "Builds the components and characters that scenes share." },
  script: { label: "Script", does: "Writes the whole narration as one piece." },
  chapter: { label: "Scene planning", does: "Turns each chapter into its scene list." },
  scene: { label: "Scene building", does: "Writes and checks the code of each scene. This is where most of a video's usage goes, so it is the one to lower first." },
  thumbnail: { label: "Thumbnail", does: "Designs the thumbnail." },
  checks: { label: "Script checks", does: "The reading checks: how the chapters hang together, whether the video answers its question, and the retention check." },
  helpers: { label: "Short jobs", does: "The length recommendation, Shorts ideas, upload details and translations." },
};
const EFFORT_LABELS: Record<Effort, string> = { default: "The model's own", low: "Low", medium: "Medium", high: "High", xhigh: "Extra high", max: "Max" };
/** Model names Claude Code takes as they are, as the dropdown offers them. Any full model name may be typed too. */
const MODEL_OPTIONS = [
  { value: "opus", label: "Opus: the most capable" },
  { value: "sonnet", label: "Sonnet: quicker, uses less of your plan" },
  { value: "haiku", label: "Haiku: the quickest and lightest" },
  { value: "fable", label: "Fable" },
];
/** The stages in the order a video goes through them, gathered into the sections of the Claude tab. */
const CLAUDE_PHASES: { section: string; stages: ClaudeStage[] }[] = [
  { section: "Planning the video", stages: ["research", "outline", "script"] },
  { section: "Look and shared parts", stages: ["bible", "foundation"] },
  { section: "Building the scenes", stages: ["chapter", "scene"] },
  { section: "Checks and finishing", stages: ["checks", "thumbnail", "helpers"] },
];
/** The sections of the Claude tab. */
export const CLAUDE_SECTIONS = CLAUDE_PHASES.map((p) => p.section);
const claudeSettings = (): SettingDef[] =>
  CLAUDE_PHASES.flatMap(({ section, stages }) =>
    stages.flatMap((stage): SettingDef[] => {
      const { label, does } = STAGE_LABELS[stage];
      // One scene can be built with more thought than the rest. Every other stage belongs to a whole video.
      const lowest: Level = stage === "scene" ? "scene" : "video";
      return grouped(label, [
        { ...text(`claude.${stage}.model`, section, "Model", `${does} A model is a Claude Code name such as opus or sonnet; choose Other to type a model's full name.`, lowest), options: MODEL_OPTIONS, cue: does },
        { ...choice(`claude.${stage}.effort`, section, "Effort", "How much thinking goes into this stage. Higher is slower and uses more of your plan's limit.", lowest, EFFORTS.map((e) => [e, EFFORT_LABELS[e]])), cue: "How hard Claude thinks here. Higher is slower and uses more of your plan." },
      ]);
    }),
  );

/** What each kind of scene is, for the scene-engine list. */
const TYPE_HINTS: Record<SceneType, string> = {
  "remotion-2d": "Flat animated drawings, words, diagrams and charts. Fast to make and to render. The everyday choice.",
  manim: "Maths animations: equations that transform, graphs that draw themselves, geometry. Needs npm run setup:manim.",
  r3f: "Objects in 3D space with light and depth. Drawn by the 3D engine chosen on this tab: three.js, or Blender when it is installed.",
  blender: "Objects in 3D space with light and depth, rendered in Blender.",
  illustration: "Still pictures that move gently (zoom, pan), from your files or made by an image model.",
  footage: "Real video clips you added to the video's files, trimmed and placed in the video.",
  cartoon: "Characters that move and talk: drawn in Grease Pencil, or 3D in the cartoon look, as the Cartoon characters setting says. Needs Blender.",
};
const ENGINE_HINTS: Record<ThreeEngine, string> = {
  three: "Fast and runs on any computer. Simple light and shadow.",
  "blender-eevee": "Real light, shadow and materials. Quick, needs a graphics card.",
  "blender-cycles": "The most realistic light, and the slowest to render.",
};

/** Everything that can be set, in the order the settings pages show it. */
export const SETTINGS: SettingDef[] = [
  // ---------- Writing ----------
  { ...text("tone", "Writing", "Tone of the narration", "How the narrator sounds, in a few words. Claude writes every line in this tone, and the retention check reads the script with it in mind. Examples: friendly, curious and clear; calm and serious; fast and funny.", "video", ["Friendly, curious and clear", "Calm and serious", "Energetic and fun", "Dry and witty", "Warm storyteller"]), cue: "How the narrator sounds: friendly, serious, funny..." },
  { ...text("audience", "Writing", "Who the video is for", "The viewer Claude writes for. It decides which words need explaining, how fast the ideas come and which examples are used. Examples: curious general viewers; high-school students; engineers.", "video", ["Curious general viewers", "High-school students", "University students", "Professionals in the field", "Children aged 8 to 12"]), cue: "The viewer Claude writes for, so it knows what to explain." },

  { ...bool("checks.coherence", "Script checks", "Check how the chapters hang together", "As soon as every scene list is written, the whole narration is read for weak joins between chapters, terms used before they are explained, repeats and dropped threads.", "video"), cue: "Runs by itself once every chapter has its scenes." },
  { ...bool("checks.answerGate", "Script checks", "Hold scenes back after a failed answer check", "When the answer check finds that the video does not deliver its promise, ask before scenes are built.", "video"), cue: "Asks you before building when the answer check finds a broken promise." },
  { ...bool("checks.stallPhrases", "Script checks", "Report stalling phrases", "Greetings, \"in this video\", recaps and calls to subscribe.", "video"), cue: "Flags greetings, \"in this video\", recaps and calls to subscribe." },
  { ...num("checks.longSceneWords", "Script checks", "Long scene, in words", "A scene with more words than this over one picture is reported. 0 switches the rule off.", "video", 0, 400, 5), cue: "A scene longer than this is flagged. 0 turns it off." },
  ...grouped("Thumbnail rules", [
    { ...num("checks.thumbnailMaxWords", "Script checks", "Most words on a thumbnail", "A thumbnail with more words is refused.", "video", 0, 10), cue: "A thumbnail with more words is refused." },
    { ...bool("checks.thumbnailNoTitleWords", "Script checks", "Thumbnail may not repeat the title", "Refuse a thumbnail that repeats a word of the upload title.", "video"), cue: "The thumbnail's words must add to the title, not repeat it." },
  ]),

  // ---------- Voice ----------
  { ...text("voice.kokoroVoice", "Voice", "Narrator", "Who reads the narration: one of the built-in voices, or a voice you cloned on the video's Voice page.", "scene"), options: VOICES.map((v) => ({ value: v.id, label: `${v.name} (${v.accent} ${v.gender})` })), cue: "Who reads the narration." },
  { ...choice("voice.pace", "Voice", "Pace", "How fast the narrator speaks.", "scene", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]), cue: "How fast the narrator speaks." },
  { ...num("voice.speed", "Voice", "Base speed", "1.0 is the voice's normal speed. The pace multiplies it.", "scene", 0.5, 2, 0.05), cue: "Fine-tunes the speed. 1 is the voice's own." },
  { ...num("voice.padBeforeSec", "Voice", "Pause before", "Silence before each scene's narration.", "scene", 0, 5, 0.05, "s"), cue: "Silence before each scene's narration." },
  { ...num("voice.padAfterSec", "Voice", "Pause after", "Silence after each scene's narration.", "scene", 0, 5, 0.05, "s"), cue: "Silence after each scene's narration." },
  { ...num("voice.volume", "Voice", "Voice volume", "1 is the standard level: every narration is evened out to it and the finished video measures -14 LUFS, which is what YouTube plays at. Raise or lower it to taste.", "video", 0.25, 2, 0.05), cue: "1 is YouTube's standard loudness." },

  // ---------- Sound ----------
  ...grouped("Music", [
    { ...num("music.volume", "Sound", "Music volume under the voice", "From 0 to 1.", "video", 0, 1, 0.01), cue: "From 0 (silent) to 1 (full)." },
    { ...bool("music.duck", "Sound", "Lower music under the voice", "Bring the music up in pauses and down while the narrator speaks.", "video"), cue: "Music dips while the narrator speaks." },
    ...only([{ key: "music.duck", on: true }], [{ ...num("music.gapVolume", "Sound", "Music volume in pauses", "From 0 to 1. Used when the music is lowered under the voice.", "video", 0, 1, 0.01), cue: "How loud the music comes back between lines." }]),
  ]),
  ...grouped("Sound effects", [
    { ...bool("sfx.enabled", "Sound", "Sound effects", "Play the sound effects scenes name.", "video"), cue: "Whooshes, clicks and ambience that scenes ask for." },
    ...only([{ key: "sfx.enabled", on: true }], [
      { ...num("sfx.volume", "Sound", "Sound effects volume", "1 is as scenes set them.", "video", 0, 2, 0.05), cue: "1 is as scenes set them." },
      { ...bool("sfx.duck", "Sound", "Lower longer effects under the voice", "An effect longer than a second, such as an engine or rain, is turned down while the narrator speaks and comes back in the pauses. Pops and clicks are left alone.", "video"), cue: "Rain or engine noise dips while the narrator speaks." },
      ...only([{ key: "sfx.duck", on: true }], [{ ...num("sfx.underVoice", "Sound", "Effects left under the voice", "From 0 to 1: how much of a longer effect stays while the narrator speaks.", "video", 0, 1, 0.05), cue: "How much of a long effect stays under the voice." }]),
    ]),
  ]),

  // ---------- Look ----------
  ...grouped("Style", [
    {
      key: "theme.filmStyle",
      section: "Look",
      label: "Style",
      help: "The look the video is made in: its surfaces, lines, colour, type, motion and cuts. A style brings its own six colours, font and line style, and the scenes are drawn to it. A chapter or a scene can be made in another style, chosen on the Scenes tab. \"Studio default\" is the studio's own clean explainer look.",
      cue: "The overall look. A style brings its own colours, font and lines.",
      kind: "style",
      lowest: "video",
    },
    { ...choice("theme.look", "Look", "Line style", "Clean, or hand-drawn with a slight wobble. A chosen style sets this itself.", "video", LOOKS.map((l) => [l, l === "hand-drawn" ? "Hand-drawn" : "Clean"])), cue: "Clean lines, or hand-drawn with a slight wobble." },
    { ...text("theme.fontFamily", "Look", "Font", "The font every scene uses. Setting it here keeps Claude from choosing another. Choose Other to type the name of a font installed on this computer or added to the video's files.", "video"), options: FONTS.map((f) => ({ value: f, label: f })), cue: "The font every scene uses." },
    { ...bool("styles.suggestPerChapter", "Look", "Suggest a style for each chapter", "Claude tags each chapter (maths, history, mystery...) and suggests a film style for it, at most three in the video: with the outline, or with the style guide from the script when the outline did not. You confirm or change them on the Style guide page before anything is drawn.", "video"), cue: "Claude may propose a different style per chapter, for you to confirm." },
    { ...bool("styles.shareAccentAndFont", "Look", "Mixed styles keep the video's accent and font", "A chapter or scene in another style keeps that style's own ground and colours but uses the video's accent colour and font, so the parts read as one video. Off, it takes the style's own six colours and font.", "video"), cue: "Chapters in another style still share the video's accent colour and font." },
  ]),
  ...grouped("Colours", PALETTE_KEYS.map((k): SettingDef => ({ key: `theme.palette.${k}`, section: "Look", label: `Colour: ${k}`, help: "One of the video's six colours. Setting it here keeps Claude from choosing another.", cue: "Set it to keep Claude from choosing another.", kind: "colour", lowest: "video" }))),
  // Only the studio's own look reads these sentences: a chosen style describes its drawing itself.
  ...grouped("Drawing notes for the Studio default style", [
    { ...text("theme.visualStyle", "Look", "How scenes are drawn", "A sentence that tells Claude how to draw, used only while the style is \"Studio default\". Any other style describes its own drawing, so this is hidden then. Claude rewrites it when it writes the style guide, so you rarely need to change it. Example: clean flat vector shapes with soft shadows and clear labels.", "video"), cue: "One sentence for Claude on how to draw, such as \"flat shapes with clear labels\"." },
    { ...text("theme.iconStyle", "Look", "How icons are drawn", "A sentence that tells Claude how to draw icons, used only while the style is \"Studio default\". Example: rounded line icons with a 2px stroke.", "video"), cue: "One sentence for Claude on icons, such as \"rounded line icons\"." },
  ], { key: "theme.filmStyle", is: [STUDIO_DEFAULT, undefined] }),
  ...grouped("Motion", [{ ...num("transitionSec", "Look", "Scene entrance", "How long each scene takes to come in.", "scene", 0, 2, 0.05, "s"), cue: "How long each scene takes to come in." }]),

  // ---------- Scene engines ----------
  { ...bool("blenderOnly", "Scene engines", "Make every scene in Blender", "Every scene of the video is made and rendered in Blender, not only the 3D ones: titles, words, diagrams, charts, graphs and equations too, with one light, camera and look throughout, and drawn characters as Grease Pencil cartoon shots. Manim and the 2D engine are not used, and the studio adds only the captions. Renders take longer than 2D scenes. Needs Blender (npm run setup:blender); equations are typeset when LaTeX is installed. Turning it on sets the 3D engine to Blender Eevee if it was three.js, and scenes already built another way are built again in Blender.", "video"), cue: "One engine for the whole video: everything is drawn and lit in Blender. Slower to render." },
  // Made only in Blender, every scene is a Blender scene, so there is nothing to choose from.
  ...only([{ key: "blenderOnly", is: [false, undefined] }], [{ key: "sceneTypes", section: "Scene engines", label: "Engines Claude may use", help: "The kinds of scene the planner chooses from, scene by scene. Tick only the ones you want; at least one stays ticked. 3D covers both three.js and Blender: the 3D engine below decides which.", cue: "Claude picks one of these for each scene.", kind: "list", choices: SCENE_TYPES.filter((t) => t !== "blender").map((t) => ({ value: t, label: TYPE_LABELS[t], hint: TYPE_HINTS[t] })), lowest: "video" } as SettingDef]),
  {
    ...choice("cartoon.cast", "Scene engines", "Cartoon characters", "How the characters of cartoon shots and stories are made. Drawn: flat Grease Pencil drawings on a flat stage, which needs Eevee and so a graphics card. 3D: figures Claude builds from simple shapes with a skeleton, drawn in the cartoon look (flat colour and ink outlines) on a 3D set, with a jaw that talks, poses and gestures, and a camera that can go round them; it renders with Eevee or, without a graphics card, with Cycles. Chosen before the cast is made: a member already made stays as it is.", "video", [["drawn", "Drawn (Grease Pencil, 2D)"], ["3d", "3D (Blender, cartoon look)"]]),
    choices: [
      { value: "drawn", label: "Drawn (Grease Pencil, 2D)", hint: "Flat drawings on a flat stage. Needs a graphics card." },
      { value: "3d", label: "3D (Blender, cartoon look)", hint: "Toon-shaded figures with skeletons on a 3D set, like a 3D cartoon." },
    ],
    cue: "Flat drawn characters, or 3D cartoon characters on a 3D set.",
  },
  ...grouped("Generated pictures", [
    { ...bool("images.enabled", "Scene engines", "AI-generated images", "Let Claude make images with your Google key. Each image costs money.", "video"), cue: "Claude may make pictures with your Google key. Each one costs money." },
    ...only([{ key: "images.enabled", on: true }], [{ ...num("images.maxPerVideo", "Scene engines", "Most generated images per video", "Images you ask for yourself are not counted.", "video", 0, 1000), cue: "A cap on what one video may spend on pictures." }]),
  ]),

  // 3D: the engine first, then only the settings of the engine chosen.
  ...only([{ threeD: true }], [
    ...grouped("Engine", [
      { ...choice("three.engine", "3D scenes", "3D engine", "What draws a scene that has 3D in it. three.js is fast and runs anywhere. Blender gives real light, shadow and materials: Eevee is quick and needs a graphics card, Cycles is the most realistic and the slowest. A scene already built for one family is built again when you switch to the other.", "scene", THREE_ENGINES.map((e) => [e, ENGINE_LABELS[e]])), choices: THREE_ENGINES.map((e) => ({ value: e, label: ENGINE_LABELS[e], hint: ENGINE_HINTS[e] })), cue: "What draws the 3D scenes." },
    ]),
    ...grouped("Blender", [
      { ...num("three.blender.resolutionPercent", "3D scenes", "Blender picture size", "Final frames are rendered at this share of the video's size and scaled up. 100 is full size; 75 renders almost twice as fast.", "scene", 25, 100, 5, "%"), cue: "Lower renders faster. 100 is full size." },
      { ...choice("three.blender.textureLimit", "3D scenes", "Largest texture", "Textures larger than this are scaled down while rendering, which saves graphics memory. 2048 suits a card with 8 GB.", "scene", [["off", "No limit"], ["1024", "1024 px"], ["2048", "2048 px"], ["4096", "4096 px"], ["8192", "8192 px"]]), cue: "Saves graphics memory. 2048 suits an 8 GB card." },
      { ...bool("three.blender.motionBlur", "3D scenes", "Motion blur", "Blur what moves fast, as a camera would.", "scene"), cue: "Blur what moves fast, as a camera would." },
      { ...choice("three.blender.colour", "3D scenes", "Colour look", "Standard shows the video's colours exactly as chosen, so a Blender scene matches the scenes around it. AgX is Blender's filmic look.", "scene", [["standard", "Standard"], ["agx", "AgX (filmic)"]]), cue: "Standard matches the other scenes. AgX looks filmic." },
      { ...num("three.blender.timeoutMin", "3D scenes", "Time limit for one scene", "Blender is stopped when one scene takes longer than this. The frames it finished are kept.", "scene", 1, 1440, 1, "min"), cue: "Blender stops a scene that takes longer." },
    ], { key: "three.engine", is: ["blender-eevee", "blender-cycles"] }),
    ...grouped("Eevee", [
      { ...num("three.blender.eeveeSamples", "3D scenes", "Eevee samples, final video", "More samples give smoother edges and softer shadows.", "scene", 1, 1024), cue: "More is smoother and slower." },
      { ...num("three.blender.eeveePreviewSamples", "3D scenes", "Eevee samples, previews", "For previews and still frames.", "scene", 1, 256), cue: "Kept low so previews are quick." },
    ], { key: "three.engine", is: ["blender-eevee"] }),
    ...grouped("Cycles", [
      { ...num("three.blender.cyclesSamples", "3D scenes", "Cycles samples, final video", "More samples give a cleaner picture and take longer. With denoising on, 128 is plenty for most scenes.", "scene", 1, 4096), cue: "More is cleaner and slower. 128 is plenty with denoising." },
      { ...num("three.blender.cyclesPreviewSamples", "3D scenes", "Cycles samples, previews", "For previews and the still frames Claude checks. Low on purpose, so a preview is quick.", "scene", 1, 1024), cue: "Kept low so previews are quick." },
      { ...bool("three.blender.denoise", "3D scenes", "Denoise", "Cleans up the grain that few samples leave. Leave on unless a picture looks smeared.", "scene"), cue: "Removes grain. Leave on." },
      { ...choice("three.blender.device", "3D scenes", "Render on", "Auto uses the graphics card when Blender finds one and the processor when it does not. Graphics card stops with an error instead of falling back.", "scene", [["auto", "Auto"], ["gpu", "Graphics card"], ["cpu", "Processor"]]), cue: "Auto picks the graphics card when there is one." },
      { ...num("three.blender.tileSize", "3D scenes", "Tile size", "Cycles renders a frame in tiles of this size so it fits in graphics memory. Smaller uses less memory.", "scene", 128, 4096, 128, "px"), cue: "Smaller uses less graphics memory." },
      { ...num("three.blender.maxBounces", "3D scenes", "Light bounces", "How many times light bounces. Fewer is faster and flatter.", "scene", 0, 32), cue: "Fewer is faster and flatter." },
    ], { key: "three.engine", is: ["blender-cycles"] }),
  ]),

  // ---------- Languages ----------
  { key: "languages.codes", section: "Languages", label: "Narrate also in", help: "The video is rendered once. Each language ticked here gets its own audio file of the video's exact length, with the same music and sound effects, to add to the video on YouTube as another audio track.", cue: "Each language gets its own audio track for YouTube.", kind: "list", choices: LANGUAGES.map((l) => ({ value: l.code, label: l.name })), lowest: "video" },
  // A language's voice shows once the language is ticked; the rest once any is.
  ...grouped("Voices", LANGUAGES.map((l): SettingDef => ({ ...text(`languages.voices.${l.code}`, "Languages", `${l.name} voice`, `Who speaks ${l.name}: a Kokoro voice of that language, or a voice you cloned.`, "scene"), options: l.voices.map((v) => ({ value: v, label: v })), cue: `Who speaks ${l.name}.`, when: [{ key: "languages.codes", has: l.code }] }))),
  ...grouped("Translation", [
    { ...num("languages.maxSpeedUp", "Languages", "Fastest a line may be sped up", "A translated line that runs longer than its scene is first spoken faster, up to this much. 1.15 is hard to notice. Past it, Claude shortens the line instead.", "scene", 1, 1.5, 0.01, "x"), cue: "Past this, Claude shortens the line instead." },
    { ...text("languages.keepTerms", "Languages", "Words kept as they are", "Names, formulas and words the picture shows as text, separated by commas. They are said the same in every language.", "scene"), cue: "Names and terms never translated, separated by commas." },
    { ...text("languages.style", "Languages", "How translations should read", "One sentence for the translator, such as: everyday spoken Hindi, with common English technical words kept.", "scene"), cue: "One sentence for the translator." },
  ], { key: "languages.codes", filled: true }),
  ...grouped("Files", [
    { ...bool("languages.subtitles", "Languages", "Translated subtitles", "Write a subtitle file (.srt) for each language.", "video"), cue: "A subtitle file for each language." },
    { ...bool("languages.uploadDetails", "Languages", "Translated title and description", "Translate the upload title and description for each language, when they have been written.", "video"), cue: "Translate the upload title and description too." },
    { ...choice("languages.format", "Languages", "Audio file", "M4A is small and is what YouTube takes. WAV is uncompressed.", "video", [["m4a", "M4A (AAC)"], ["mp3", "MP3"], ["wav", "WAV"]]), cue: "M4A is what YouTube takes." },
  ], { key: "languages.codes", filled: true }),

  // ---------- Output: what the finished files are like ----------
  { ...bool("captions", "Captions", "Show captions", "Burn the narration into the picture as captions.", "scene"), cue: "Words of the narration shown on the picture." },
  ...only([{ key: "captions", on: true }], [
    { ...num("captionStyle.fontSize", "Captions", "Size", "The caption text's size in a 1080p frame.", "scene", 16, 160, 1, "px"), cue: "Text size in a 1080p frame." },
    { ...choice("captionStyle.position", "Captions", "Position", "Where captions sit in the frame.", "scene", [["bottom", "Bottom"], ["top", "Top"]]), cue: "Where captions sit." },
    { ...text("captionStyle.highlight", "Captions", "Spoken-word colour", "The colour of the word being spoken: one of the video's colours by name or a hex colour.", "scene"), options: [{ value: "accent", label: "Accent colour" }, { value: "primary", label: "Primary colour" }, { value: "secondary", label: "Secondary colour" }, { value: "text", label: "Text colour" }], cue: "The word being spoken lights up in this colour." },
    { ...num("captionStyle.combineWithinMs", "Captions", "Words per line", "Words spoken within this many milliseconds share a caption line. Higher gives longer lines.", "scene", 200, 5000, 100, "ms"), cue: "Higher gives longer caption lines." },
  ]),

  ...grouped("Final video", [{ ...num("quality.crf", "Quality", "Final video quality (CRF)", "Lower is better and bigger. 18 is visually lossless for most pictures.", "video", 0, 51), cue: "Lower is sharper and bigger. 18 looks lossless." }]),
  ...grouped("Previews", [
    { ...num("quality.previewCrf", "Quality", "Preview quality (CRF)", "Lower is better and bigger.", "video", 0, 51), cue: "Lower is sharper and bigger." },
    { ...num("quality.previewScale", "Quality", "Preview size", "Previews are rendered at this share of full size. At 1 with the same CRF as the final video, a preview is reused for the final video instead of being rendered again.", "video", 0.1, 1, 0.05), cue: "Share of full size. At 1, previews are reused for the final video." },
  ]),
  ...grouped("Still frames Claude checks", [
    { ...num("quality.stillScale", "Quality", "Still frame size", "Still frames for review are rendered at this share of full size.", "video", 0.1, 1, 0.05), cue: "Share of full size." },
    { ...num("quality.stillsPerScene", "Quality", "Still frames per check", "How many frames Claude looks at when it checks a scene.", "video", 1, 8), cue: "More catches more mistakes and takes longer." },
  ]),

  { ...bool("branding.intro", "Intro and outro", "Open with the channel's intro", "The picture or clip chosen as the intro on the channel's page plays before the first scene. Switch it off for a project or a video that should start straight away.", "video"), cue: "The channel's intro plays before the first scene." },
  { ...bool("branding.outro", "Intro and outro", "Close with the channel's outro", "The picture or clip chosen as the outro on the channel's page plays after the last scene.", "video"), cue: "The channel's outro plays after the last scene." },
  ...only([{ anyOn: ["branding.intro", "branding.outro"] }], [
    { ...bool("branding.onShorts", "Intro and outro", "Also on Shorts", "A Short has a second or two to hold someone, so the intro and outro are left off Shorts unless this is on.", "video"), cue: "Usually off: a Short has a second to hold someone." },
    { ...num("branding.pictureSec", "Intro and outro", "A picture stays for", "How long an intro or outro that is a picture, such as the channel's logo, is shown. A clip plays for its own length.", "video", 0.5, 15, 0.5, "s"), cue: "How long a logo picture is shown." },
    { ...num("branding.maxClipSec", "Intro and outro", "Longest clip", "An intro or outro clip longer than this is cut at this length.", "video", 1, 60, 1, "s"), cue: "A longer clip is cut here." },
  ]),

  { ...num("shorts.lengthSec", "Shorts", "Length of each Short", "From 15 to 180 seconds. How many Shorts to make is chosen each time you make a set, on the video's Shorts page.", "video", 15, 180, 5, "s"), cue: "How long a Short made from a video runs." },

  { ...bool("thumbnail.draw", "Thumbnail and upload", "Also draw the thumbnail", "Every video gets a prompt to paste into an image model such as Nano Banana. Switched on, Claude also draws the thumbnail itself as a picture, which takes a few minutes longer.", "video"), cue: "Besides the prompt, Claude draws the thumbnail itself." },
  { ...text("upload.descriptionFooter", "Thumbnail and upload", "Ends every description", "Your channel's own closing lines, such as one sentence on what the channel is and links to its playlists. They are added under the chapter times of every description, so each upload points to more of your videos. Empty adds nothing.", "video"), cue: "Closing lines added to every YouTube description." },

  ...claudeSettings(),
];

/**
 * The settings pages show the sections as tabs, a few related sections to a tab, so that
 * no page is a long list. Every section belongs to exactly one tab. Each tab says in a
 * line what it is for.
 */
export const SETTING_TABS: { id: string; name: string; about: string; sections: string[] }[] = [
  { id: "writing", name: "Writing", about: "How the script sounds, who it is for, and the checks it is read against.", sections: ["Writing", "Script checks"] },
  { id: "voice", name: "Voice", about: "Who narrates and how.", sections: ["Voice"] },
  { id: "scenes", name: "Style and scenes", about: "The style, colours and font scenes are drawn in, and what they are made with: 2D, maths, 3D, pictures, clips or cartoons.", sections: ["Look", "Scene engines", "3D scenes"] },
  { id: "sound", name: "Music and effects", about: "The music under the voice and the sound effects.", sections: ["Sound"] },
  { id: "languages", name: "Languages", about: "Extra audio tracks in other languages.", sections: ["Languages"] },
  { id: "output", name: "Output", about: "What the finished files are like: captions, quality, intro and outro, Shorts, thumbnail and upload.", sections: ["Captions", "Quality", "Intro and outro", "Shorts", "Thumbnail and upload"] },
  { id: "claude", name: "Claude", about: "Which Claude model does each step of the work, and how hard it thinks.", sections: CLAUDE_SECTIONS },
];

const DEF = new Map(SETTINGS.map((d) => [d.key, d]));
const rank = (level: Level) => LEVELS.indexOf(level);

/** A level and what it is the level of. The studio needs no id. */
export interface SettingsScope {
  level: Level;
  /** A channel's, project's, video's or scene's id. A channel, project or video may also be named by its slug. */
  id?: string;
}

interface Resolved {
  scope: Required<SettingsScope>;
  target: SettingsTarget;
  /** What the person calls it. */
  name: string;
}

function resolveScope(studio: Studio, scope: SettingsScope): Resolved {
  if (scope.level === "studio") return { scope: { level: "studio", id: "" }, target: {}, name: "the studio" };
  if (!scope.id) throw new Error(`Say which ${scope.level} the settings are for.`);
  if (scope.level === "channel") {
    const channel = getChannel(studio, scope.id);
    return { scope: { level: "channel", id: channel.id }, target: { channelId: channel.id }, name: `the channel "${channel.name}"` };
  }
  if (scope.level === "project") {
    const group = getGroup(studio, scope.id);
    return { scope: { level: "project", id: group.id }, target: { channelId: group.channelId, groupId: group.id }, name: `the project "${group.name}"` };
  }
  if (scope.level === "video") {
    const project = getProject(studio, scope.id);
    return { scope: { level: "video", id: project.id }, target: { channelId: channelOfVideo(studio, project.id), groupId: project.groupId, projectId: project.id }, name: `the video "${project.title}"` };
  }
  const scene = getScene(studio, scope.id);
  return { scope: { level: "scene", id: scene.id }, target: targetOfScene(studio, scene.id), name: `the scene "${scene.title}"` };
}

export interface SettingValue extends SettingDef {
  /** The value that applies here. */
  value: unknown;
  /** The level it comes from. */
  origin: Origin;
  /** True when it is set at this very level. */
  own: boolean;
  /** What it would be without this level's own value: what "use inherited" goes back to. */
  inherited: unknown;
  inheritedFrom: Origin;
  /** False while a setting it depends on makes it not apply here, such as the Cycles settings while the engine is Eevee. */
  shown: boolean;
  /** For a hidden setting: when it shows, in a few words, such as "the 3D engine is Blender Cycles". */
  showsWhen?: string;
}

export interface SettingsView {
  level: Level;
  id: string;
  name: string;
  settings: SettingValue[];
  /** The tabs the settings are shown in, each with its sections in order. Only tabs that hold a setting shown at this level. */
  tabs: { id: string; name: string; about: string; sections: string[] }[];
  /** The levels above this one, nearest first, for showing where values come from. */
  parents: { level: Level; id: string; name: string }[];
  blender: BlenderView;
  /** The model the studio was started with (--model or PIPELINE_MODEL), which replaces every stage's model while it runs. */
  modelOverride: string | null;
}

export interface BlenderView {
  available: boolean;
  version: string | null;
  cards: string[];
  why: string | null;
  /** How to install it. */
  setup: string;
}

export function blenderView(studio: Studio): BlenderView {
  const s = blenderStatus(studio.config);
  return { available: s.available, version: s.version, cards: s.cards.map((c) => `${c.name} (${c.kind})`), why: s.why, setup: "npm run setup:blender" };
}

/** What a condition looks at besides the values: the level shown, and on a scene, its type. */
interface ShowContext {
  level: Level;
  values: Tree;
  sceneType?: string;
}

const labelOf = (key: string) => DEF.get(key)?.label ?? key;
const choiceLabel = (key: string, value: unknown) => DEF.get(key)?.choices?.find((c) => c.value === value)?.label ?? String(value);
const orList = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`);

/** Whether one condition holds, and if not, when it would, in words. */
function holds(w: ShowWhen, ctx: ShowContext): { ok: boolean; text: string } {
  if ("threeD" in w) {
    // A video made only in Blender renders every scene there, so Blender's settings always apply.
    const allBlender = Boolean(getPath(ctx.values, "blenderOnly"));
    if (ctx.level === "scene") return { ok: allBlender || (ctx.sceneType !== undefined && is3d(ctx.sceneType)), text: "the scene is a 3D one" };
    if (ctx.level === "video") {
      const types = getPath(ctx.values, "sceneTypes");
      return { ok: allBlender || (Array.isArray(types) && types.some((t) => is3d(String(t)))), text: "3D is ticked in the scene types, or every scene is made in Blender" };
    }
    return { ok: true, text: "" };
  }
  if ("anyOn" in w) return { ok: w.anyOn.some((k) => Boolean(getPath(ctx.values, k))), text: `${orList(w.anyOn.map((k) => `"${labelOf(k)}"`))} is on` };
  const value = getPath(ctx.values, w.key);
  const name = labelOf(w.key);
  if ("is" in w) return { ok: w.is.includes(value), text: `the ${name.charAt(0).toLowerCase()}${name.slice(1)} is ${orList(w.is.map((v) => choiceLabel(w.key, v)))}` };
  if ("on" in w) return { ok: Boolean(value), text: `"${name}" is on` };
  if ("has" in w) return { ok: Array.isArray(value) && value.includes(w.has), text: `their language is ticked in "${name}"` };
  return { ok: Array.isArray(value) && value.length > 0, text: `a language is ticked in "${name}"` };
}

/** Whether a setting applies with these values, and if not, the first reason. */
export function showsHere(def: SettingDef, ctx: ShowContext): { shown: boolean; showsWhen?: string } {
  for (const w of def.when ?? []) {
    const h = holds(w, ctx);
    if (!h.ok) return { shown: false, showsWhen: h.text };
  }
  return { shown: true };
}

/** Every setting that can be set at a level, with its value there and where the value comes from. */
export function describeSettings(studio: Studio, scope: SettingsScope): SettingsView {
  const r = resolveScope(studio, scope);
  const layers = layersFor(studio, r.target);
  const above = layers.slice(0, -1);
  const own = layers[layers.length - 1]!.values;
  const all = resolveLayers(layers) as unknown as Tree;
  const without = resolveLayers(above) as unknown as Tree;
  const ctx: ShowContext = { level: r.scope.level, values: all, sceneType: r.scope.level === "scene" ? getScene(studio, r.scope.id).type : undefined };
  const clones = listClones(studio).map((c) => ({ value: cloneId(c.slug), label: `${c.name} (your cloned voice)` }));
  const settings = SETTINGS.filter((d) => rank(d.lowest) >= rank(r.scope.level)).map((d): SettingValue => {
    const isOwn = getPath(own, d.key) !== undefined;
    // The narrator dropdowns also offer the voices cloned on this computer.
    const withClones = d.options && (d.key === "voice.kokoroVoice" || d.key.startsWith("languages.voices.")) ? { options: [...d.options, ...clones] } : {};
    return { ...d, ...withClones, value: getPath(all, d.key), origin: originOf(layers, d.key), own: isOwn, inherited: getPath(without, d.key), inheritedFrom: originOf(above, d.key), ...showsHere(d, ctx) };
  });
  const parents: SettingsView["parents"] = [];
  if (r.scope.level === "scene" && r.target.projectId) parents.push({ level: "video", id: r.target.projectId, name: getProject(studio, r.target.projectId).title });
  if ((r.scope.level === "scene" || r.scope.level === "video") && r.target.groupId) parents.push({ level: "project", id: r.target.groupId, name: getGroup(studio, r.target.groupId).name });
  const channelId = r.scope.level === "channel" ? null : r.target.channelId;
  if (channelId) parents.push({ level: "channel", id: channelId, name: getChannel(studio, channelId).name });
  if (r.scope.level !== "studio") parents.push({ level: "studio", id: "", name: "Studio" });
  const used = new Set(settings.filter((s) => s.shown).map((s) => s.section));
  const tabs = SETTING_TABS.map((t) => ({ ...t, sections: t.sections.filter((section) => used.has(section)) })).filter((t) => t.sections.length);
  return { level: r.scope.level, id: r.scope.id, name: r.name, settings, tabs, parents, blender: blenderView(studio), modelOverride: studio.config.modelOverride ?? null };
}

// ---------- 3D engine and scene types ----------

/**
 * The scene type a 3D scene is written as under an engine: "blender" for the two Blender
 * engines when Blender is installed here, "r3f" otherwise, so a video can still be built
 * on a machine without Blender.
 */
export function threeTypeFor(studio: Studio, engine: ThreeEngine): SceneType {
  return engine !== "three" && availableSceneTypes(studio).includes("blender") ? "blender" : "r3f";
}

/**
 * The scene types this machine can build for a video. Cartoon shots of a 3D cast need only
 * Blender; a drawn cast needs Eevee as well, which the renderer's own check asks for.
 */
export function buildableSceneTypes(studio: Studio, project: Pick<Project, "settings">): SceneType[] {
  const available = availableSceneTypes(studio);
  if (project.settings.cartoon?.cast === "3d" && available.includes("blender") && !available.includes("cartoon")) return [...available, "cartoon"];
  return available;
}

/** The scene types the planner may choose from in a video: the ones allowed and buildable here, with one type for 3D. */
export function allowedSceneTypes(studio: Studio, project: Pick<Project, "settings">): SceneType[] {
  const available = buildableSceneTypes(studio, project);
  // Made only in Blender: Blender scenes for everything, and cartoon shots where this machine can draw Grease Pencil.
  if (blenderOnly(studio, project.settings)) return available.filter((t) => t === "blender" || t === "cartoon");
  const wanted = project.settings.sceneTypes;
  const three = wanted.some(is3d) ? threeTypeFor(studio, project.settings.three.engine) : undefined;
  return available.filter((t) => (is3d(t) ? t === three : wanted.includes(t)));
}

/**
 * The scene types of a video by its mode. A story is told in cartoon shots, with 2D
 * animation for a title card or words on screen; an explainer has the types its settings
 * allow, which may include cartoon shots for a host character.
 */
export function sceneTypesFor(studio: Studio, project: Pick<Project, "settings" | "mode">): SceneType[] {
  if (project.mode !== "story") return allowedSceneTypes(studio, project);
  return buildableSceneTypes(studio, project).filter((t) => t === "cartoon" || t === "remotion-2d");
}

/**
 * Whether a video is made only in Blender: the person asked for it, and Blender is set up
 * here. Without Blender the video is made the usual way, and the video's page says why.
 */
export function blenderOnly(studio: Studio, settings: Pick<ProjectSettings, "blenderOnly">): boolean {
  return Boolean(settings.blenderOnly) && availableSceneTypes(studio).includes("blender");
}

/** For a scene written for another engine than its settings now ask for: the type it should become. */
export function engineSwitch(studio: Studio, scene: Pick<Scene, "id" | "type">): SceneType | undefined {
  const settings = sceneSettings(studio, scene.id);
  // In a video made only in Blender, every scene not drawn by Blender becomes a Blender scene.
  if (blenderOnly(studio, settings)) return scene.type === "blender" || scene.type === "cartoon" ? undefined : "blender";
  if (!is3d(scene.type)) return undefined;
  const wanted = threeTypeFor(studio, settings.three.engine);
  return wanted === scene.type ? undefined : wanted;
}

// ---------- Changing ----------

export interface SettingsChange {
  /** Values to set at this level, by key. */
  set?: Record<string, unknown>;
  /** Keys to stop setting at this level, so they are inherited again. */
  clear?: string[];
}

export interface ChangeResult {
  view: SettingsView;
  /** Scenes whose picture the change made out of date. They are rendered again from the video's page. */
  stale: string[];
  /** 3D scenes that have to be built again because the engine family changed. */
  rebuild: string[];
}

/** What of a scene's settings reaches its picture. Two scenes with the same fingerprint draw the same. */
function pictureOf(studio: Studio, scene: Scene, s: ProjectSettings): string {
  const blender = scene.type === "blender";
  // The theme the scene is drawn with, which for a scene in another style than the video's is that style's.
  const { locked: _locked, ...theme } = sceneTheme(studio, scene, s);
  return JSON.stringify([theme, s.captions, s.captions ? s.captionStyle : null, s.transitionSec, blender ? [s.three.engine, { ...s.three.blender, device: null, timeoutMin: null }] : null]);
}

function scenesUnder(studio: Studio, r: Resolved): Scene[] {
  if (r.scope.level === "scene") return [getScene(studio, r.scope.id)];
  const videos =
    r.scope.level === "video"
      ? [r.scope.id]
      : r.scope.level === "channel"
        ? channelVideoIds(studio, r.scope.id)
        : studio.db.all<{ id: string }>(`SELECT id FROM projects WHERE kind = 'video'${r.scope.level === "project" ? " AND group_id = ?" : ""}`, r.scope.level === "project" ? [r.scope.id] : []).map((v) => v.id);
  return videos.flatMap((id) => listScenes(studio, id));
}

const NEEDS_LOCK = (key: string) => key.startsWith("theme.palette.") || key === "theme.fontFamily";

/**
 * Change settings at one level. Values are checked against what the setting allows; a
 * change that would leave the settings invalid changes nothing. Scenes whose picture the
 * change affects are marked out of date, and 3D scenes that now belong to the other family
 * of engine are marked for building again.
 */
export function changeSettings(studio: Studio, scope: SettingsScope, change: SettingsChange): ChangeResult {
  const r = resolveScope(studio, scope);
  const check = (key: string) => {
    const def = DEF.get(key);
    if (!def) throw new Error(`There is no setting called "${key}".`);
    if (rank(def.lowest) < rank(r.scope.level)) throw new Error(`"${def.label}" is set for a whole ${def.lowest}, not for one ${r.scope.level}.`);
    return def;
  };
  let own = readLayer(studio, r.scope.level, r.scope.id);
  for (const key of change.clear ?? []) {
    check(key);
    own = unsetPath(own, key);
  }
  for (const [key, value] of Object.entries(change.set ?? {})) {
    const def = check(key);
    if (value === undefined || value === null) throw new Error(`"${def.label}" needs a value. To go back to the inherited one, clear it.`);
    own = setPath(own, key, def.kind === "colour" && typeof value === "string" ? value.toUpperCase() : value);
  }
  // Colours and a font chosen by a person are kept by Claude when it writes the bible.
  const chosen = ["theme.fontFamily", ...PALETTE_KEYS.map((k) => `theme.palette.${k}`)].some((k) => getPath(own, k) !== undefined);
  if (Object.keys(change.set ?? {}).some(NEEDS_LOCK)) own = setPath(own, "theme.locked", true);
  else if (!chosen && (change.clear ?? []).some(NEEDS_LOCK)) own = unsetPath(own, "theme.locked");

  const above = layersFor(studio, r.target).slice(0, -1);
  const merged = above.reduce<Tree>((tree, layer) => deepMerge(tree, layer.values), {});
  // A film style brings its own colours, font and line style, so choosing one sets them here
  // too. Colours and a font the person chose themselves outrank it and are left alone. Going
  // back to the studio's own look stops setting them, so Claude chooses them again.
  if ("theme.filmStyle" in (change.set ?? {}) || (change.clear ?? []).includes("theme.filmStyle")) {
    const style = filmStyle((getPath(own, "theme.filmStyle") ?? getPath(merged, "theme.filmStyle")) as string | undefined);
    const personsColours = Boolean(getPath(own, "theme.locked") ?? getPath(merged, "theme.locked"));
    const paletteKeys = PALETTE_KEYS.map((k) => `theme.palette.${k}`);
    if (isFilmStyle(style.id)) {
      own = setPath(own, "theme.look", style.look);
      if (!personsColours) {
        own = setPath(own, "theme.fontFamily", style.fontFamily);
        for (const k of PALETTE_KEYS) own = setPath(own, `theme.palette.${k}`, style.palette[k].toUpperCase());
      }
    } else {
      own = unsetPath(own, "theme.look");
      if (!personsColours) for (const key of ["theme.fontFamily", ...paletteKeys]) own = unsetPath(own, key);
    }
  }
  // A video made only in Blender draws its 3D there too: three.js becomes Eevee, at the same level.
  if ((change.set ?? {})["blenderOnly"] === true && ((getPath(own, "three.engine") ?? getPath(merged, "three.engine") ?? "three") as ThreeEngine) === "three") own = setPath(own, "three.engine", "blender-eevee");
  const parsed = ProjectSettingsSchema.safeParse(deepMerge(merged, own));
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    const key = issue.path.join(".");
    // A problem inside a list is named by the list's setting.
    const def = DEF.get(key) ?? SETTINGS.find((d) => key.startsWith(`${d.key}.`));
    throw new Error(`${def?.label ?? key}: ${issue.message}`);
  }
  if (!parsed.data.sceneTypes.length) throw new Error("At least one scene type has to stay allowed.");

  const scenes = scenesUnder(studio, r);
  const before = new Map(scenes.map((s) => [s.id, pictureOf(studio, s, sceneSettings(studio, s.id))]));
  writeLayer(studio, r.scope.level, r.scope.id, own);

  const stale: string[] = [];
  const rebuild: string[] = [];
  for (const scene of scenes) {
    const switchTo = engineSwitch(studio, scene);
    if (switchTo) {
      if (!currentVersion(studio, scene)) {
        // Nothing is built yet, so the plan simply names the other type.
        updatePlan(studio, scene.id, { type: switchTo });
        continue;
      }
      if (scene.status === "in_production") continue;
      setSceneStatus(studio, scene.id, "stale", is3d(scene.type) && is3d(switchTo) ? `The 3D engine is now ${ENGINE_LABELS[sceneSettings(studio, scene.id).three.engine]}. Build this scene again to draw it there.` : "This video is now made only in Blender. Build this scene again to draw it there.");
      rebuild.push(scene.id);
      continue;
    }
    if (pictureOf(studio, scene, sceneSettings(studio, scene.id)) === before.get(scene.id)) continue;
    if (!["rendered", "needs_review", "approved"].includes(scene.status)) continue;
    setSceneStatus(studio, scene.id, "stale", "Settings that change this scene's picture were changed.");
    stale.push(scene.id);
  }
  studio.emit("settings.changed", { projectId: r.target.projectId ?? null, targetId: r.scope.id || null, data: { level: r.scope.level } });
  return { view: describeSettings(studio, r.scope), stale, rebuild };
}

/**
 * Choose the film style of a project, a video or the studio. The style's own colours, font
 * and line style come with it, so this is how a style is set everywhere: the new-video form,
 * the settings pages and the tests all go through here.
 */
export function setFilmStyle(studio: Studio, scope: SettingsScope, id: string): ChangeResult {
  if (!FILM_STYLE_IDS.includes(id)) throw new Error(`There is no style called "${id}".`);
  return changeSettings(studio, scope, { set: { "theme.filmStyle": id } });
}

/**
 * Make values that are set at one project, video or scene the global ones: each is set for
 * the studio and no longer set here, so this level follows the studio like everything else.
 * A level in between that sets the same thing (the video's project, the scene's video)
 * stops setting it too, or the value here would change. Other videos that set their own
 * value keep it.
 */
export function promoteSettings(studio: Studio, scope: SettingsScope, keys: string[]): ChangeResult {
  const r = resolveScope(studio, scope);
  if (r.scope.level === "studio") throw new Error("These are the global settings already.");
  const own = readLayer(studio, r.scope.level, r.scope.id);
  const set: Record<string, unknown> = {};
  for (const key of new Set(keys)) {
    const def = DEF.get(key);
    if (!def) throw new Error(`There is no setting called "${key}".`);
    const value = getPath(own, key);
    if (value !== undefined) set[key] = value;
  }
  const moved = Object.keys(set);
  if (!moved.length) throw new Error(`None of these is set for ${r.name}, so there is nothing to make global.`);
  const stale = new Set<string>();
  const rebuild = new Set<string>();
  const run = (at: SettingsScope, change: SettingsChange) => {
    const result = changeSettings(studio, at, change);
    result.stale.forEach((id) => stale.add(id));
    result.rebuild.forEach((id) => rebuild.add(id));
  };
  // Set globally first: a value the settings refuse stops here, before anything is changed.
  run({ level: "studio" }, { set });
  const between: SettingsScope[] = [];
  if (r.scope.level === "scene" && r.target.projectId) between.push({ level: "video", id: r.target.projectId });
  if (r.scope.level !== "project" && r.scope.level !== "channel" && r.target.groupId) between.push({ level: "project", id: r.target.groupId });
  const channelId = r.scope.level === "channel" ? null : r.target.channelId;
  if (channelId) between.push({ level: "channel", id: channelId });
  for (const at of [r.scope, ...between]) {
    const layer = readLayer(studio, at.level, at.id);
    const clear = moved.filter((key) => getPath(layer, key) !== undefined);
    if (clear.length) run(at, { clear });
  }
  return { view: describeSettings(studio, r.scope), stale: [...stale], rebuild: [...rebuild] };
}

export { THREE_SCENE_TYPES, ENGINE_LABELS };
