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

export { LEVELS, type Level, type Origin };

export interface SettingDef {
  /** Where the value lives in the settings, as a dotted path. */
  key: string;
  section: string;
  label: string;
  help: string;
  /** "style" is the film-style picker: one of the styles model/filmStyle.ts lists, chosen from a searchable list of its own. */
  kind: "choice" | "number" | "boolean" | "text" | "colour" | "list" | "style";
  choices?: { value: string; label: string }[];
  /** For text: values to offer, while any other may be typed. */
  suggestions?: string[];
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
const TYPE_LABELS: Record<SceneType, string> = { "remotion-2d": "2D animation", r3f: "3D", blender: "3D", manim: "Maths (Manim)", illustration: "Images", footage: "Video clips", cartoon: "Cartoon (Grease Pencil)" };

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
/** Model names Claude Code takes as they are. Any full model name may be typed too. */
const MODEL_ALIASES = ["opus", "sonnet", "haiku", "fable"];
const claudeSettings = (): SettingDef[] =>
  CLAUDE_STAGES.flatMap((stage): SettingDef[] => {
    const { label, does } = STAGE_LABELS[stage];
    // One scene can be built with more thought than the rest. Every other stage belongs to a whole video.
    const lowest: Level = stage === "scene" ? "scene" : "video";
    return grouped(label, [
      text(`claude.${stage}.model`, "Claude", "Model", does, lowest, MODEL_ALIASES),
      choice(`claude.${stage}.effort`, "Claude", "Effort", "How much thinking goes into this stage. Higher is slower and uses more of your plan's limit.", lowest, EFFORTS.map((e) => [e, EFFORT_LABELS[e]])),
    ]);
  });

/** Everything that can be set, in the order the settings pages show it. */
export const SETTINGS: SettingDef[] = [
  ...claudeSettings(),

  // 3D: the engine first, then only the settings of the engine chosen.
  ...only([{ threeD: true }], [
    ...grouped("Engine", [
      choice("three.engine", "3D scenes", "3D engine", "What draws a scene that has 3D in it. three.js is fast and runs anywhere. Blender gives real light, shadow and materials: Eevee is quick and needs a graphics card, Cycles is the most realistic and the slowest. A scene already built for one family is built again when you switch to the other.", "scene", THREE_ENGINES.map((e) => [e, ENGINE_LABELS[e]])),
    ]),
    ...grouped("Blender", [
      num("three.blender.resolutionPercent", "3D scenes", "Blender picture size", "Final frames are rendered at this share of the video's size and scaled up. 100 is full size; 75 renders almost twice as fast.", "scene", 25, 100, 5, "%"),
      choice("three.blender.textureLimit", "3D scenes", "Largest texture", "Textures larger than this are scaled down while rendering, which saves graphics memory. 2048 suits a card with 8 GB.", "scene", [["off", "No limit"], ["1024", "1024 px"], ["2048", "2048 px"], ["4096", "4096 px"], ["8192", "8192 px"]]),
      bool("three.blender.motionBlur", "3D scenes", "Motion blur", "Blur what moves fast, as a camera would.", "scene"),
      choice("three.blender.colour", "3D scenes", "Colour look", "Standard shows the video's colours exactly as chosen, so a Blender scene matches the scenes around it. AgX is Blender's filmic look.", "scene", [["standard", "Standard"], ["agx", "AgX (filmic)"]]),
      num("three.blender.timeoutMin", "3D scenes", "Time limit for one scene", "Blender is stopped when one scene takes longer than this. The frames it finished are kept.", "scene", 1, 1440, 1, "min"),
    ], { key: "three.engine", is: ["blender-eevee", "blender-cycles"] }),
    ...grouped("Eevee", [
      num("three.blender.eeveeSamples", "3D scenes", "Eevee samples, final video", "More samples give smoother edges and softer shadows.", "scene", 1, 1024),
      num("three.blender.eeveePreviewSamples", "3D scenes", "Eevee samples, previews", "For previews and still frames.", "scene", 1, 256),
    ], { key: "three.engine", is: ["blender-eevee"] }),
    ...grouped("Cycles", [
      num("three.blender.cyclesSamples", "3D scenes", "Cycles samples, final video", "More samples give a cleaner picture and take longer. With denoising on, 128 is plenty for most scenes.", "scene", 1, 4096),
      num("three.blender.cyclesPreviewSamples", "3D scenes", "Cycles samples, previews", "For previews and the still frames Claude checks. Low on purpose, so a preview is quick.", "scene", 1, 1024),
      bool("three.blender.denoise", "3D scenes", "Denoise", "Cleans up the grain that few samples leave. Leave on unless a picture looks smeared.", "scene"),
      choice("three.blender.device", "3D scenes", "Render on", "Auto uses the graphics card when Blender finds one and the processor when it does not. Graphics card stops with an error instead of falling back.", "scene", [["auto", "Auto"], ["gpu", "Graphics card"], ["cpu", "Processor"]]),
      num("three.blender.tileSize", "3D scenes", "Tile size", "Cycles renders a frame in tiles of this size so it fits in graphics memory. Smaller uses less memory.", "scene", 128, 4096, 128, "px"),
      num("three.blender.maxBounces", "3D scenes", "Light bounces", "How many times light bounces. Fewer is faster and flatter.", "scene", 0, 32),
    ], { key: "three.engine", is: ["blender-cycles"] }),
  ]),

  text("voice.kokoroVoice", "Voice", "Narrator", "A Kokoro voice such as af_heart or bm_george, or clone.<name> for a voice you cloned.", "scene", VOICES.map((v) => v.id)),
  choice("voice.pace", "Voice", "Pace", "How fast the narrator speaks.", "scene", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]),
  num("voice.speed", "Voice", "Base speed", "1.0 is the voice's normal speed. The pace multiplies it.", "scene", 0.5, 2, 0.05),
  num("voice.padBeforeSec", "Voice", "Pause before", "Silence before each scene's narration.", "scene", 0, 5, 0.05, "s"),
  num("voice.padAfterSec", "Voice", "Pause after", "Silence after each scene's narration.", "scene", 0, 5, 0.05, "s"),

  bool("captions", "Captions", "Show captions", "Burn the narration into the picture as captions.", "scene"),
  ...only([{ key: "captions", on: true }], [
  num("captionStyle.fontSize", "Captions", "Size", "The caption text's size in a 1080p frame.", "scene", 16, 160, 1, "px"),
  choice("captionStyle.position", "Captions", "Position", "Where captions sit in the frame.", "scene", [["bottom", "Bottom"], ["top", "Top"]]),
  text("captionStyle.highlight", "Captions", "Spoken-word colour", "The colour of the word being spoken: one of the video's colours by name (accent, primary, secondary, text) or a hex colour.", "scene", ["accent", "primary", "secondary", "text"]),
  num("captionStyle.combineWithinMs", "Captions", "Words per line", "Words spoken within this many milliseconds share a caption line. Higher gives longer lines.", "scene", 200, 5000, 100, "ms"),
  ]),

  ...grouped("Style", [
  {
    key: "theme.filmStyle",
    section: "Look",
    label: "Style",
    help: "The look the video is made in: its surfaces, lines, colour, type, motion and cuts. A style brings its own six colours, font and line style, and the scenes are drawn to it. A chapter or a scene can be made in another style, chosen on the Scenes tab. \"Studio default\" is the studio's own clean explainer look.",
    kind: "style",
    lowest: "video",
  },
  choice("theme.look", "Look", "Line style", "Clean, or hand-drawn with a slight wobble. A chosen style sets this itself.", "video", LOOKS.map((l) => [l, l === "hand-drawn" ? "Hand-drawn" : "Clean"])),
  text("theme.fontFamily", "Look", "Font", "The font every scene uses. Setting it here keeps Claude from choosing another.", "video", [...FONTS]),
  bool("styles.suggestPerChapter", "Look", "Suggest a style for each chapter", "Claude tags each chapter (maths, history, mystery...) and suggests a film style for it, at most three in the video: with the outline, or with the style guide from the script when the outline did not. You confirm or change them on the Style guide page before anything is drawn.", "video"),
  bool("styles.shareAccentAndFont", "Look", "Mixed styles keep the video's accent and font", "A chapter or scene in another style keeps that style's own ground and colours but uses the video's accent colour and font, so the parts read as one video. Off, it takes the style's own six colours and font.", "video"),
  ]),
  ...grouped("Colours", PALETTE_KEYS.map((k): SettingDef => ({ key: `theme.palette.${k}`, section: "Look", label: `Colour: ${k}`, help: "One of the video's six colours. Setting it here keeps Claude from choosing another.", kind: "colour", lowest: "video" }))),
  ...grouped("How scenes are drawn", [
  text("theme.visualStyle", "Look", "Visual style", "One sentence on how scenes are drawn.", "video"),
  text("theme.iconStyle", "Look", "Icon style", "One sentence on how icons are drawn.", "video"),
  num("transitionSec", "Look", "Scene entrance", "How long each scene takes to come in.", "scene", 0, 2, 0.05, "s"),
  ]),

  text("tone", "Writing", "Tone", "How the narration sounds.", "video"),
  text("audience", "Writing", "Audience", "Who the video is written for.", "video"),

  ...grouped("Narration", [
  num("voice.volume", "Sound", "Voice volume", "1 is the standard level: every narration is evened out to it and the finished video measures -14 LUFS, which is what YouTube plays at. Raise or lower it to taste.", "video", 0.25, 2, 0.05),
  ]),
  ...grouped("Music", [
  num("music.volume", "Sound", "Music volume under the voice", "From 0 to 1.", "video", 0, 1, 0.01),
  bool("music.duck", "Sound", "Lower music under the voice", "Bring the music up in pauses and down while the narrator speaks.", "video"),
  ...only([{ key: "music.duck", on: true }], [num("music.gapVolume", "Sound", "Music volume in pauses", "From 0 to 1. Used when the music is lowered under the voice.", "video", 0, 1, 0.01)]),
  ]),
  ...grouped("Sound effects", [
  bool("sfx.enabled", "Sound", "Sound effects", "Play the sound effects scenes name.", "video"),
  ...only([{ key: "sfx.enabled", on: true }], [
  num("sfx.volume", "Sound", "Sound effects volume", "1 is as scenes set them.", "video", 0, 2, 0.05),
  bool("sfx.duck", "Sound", "Lower longer effects under the voice", "An effect longer than a second, such as an engine or rain, is turned down while the narrator speaks and comes back in the pauses. Pops and clicks are left alone.", "video"),
  ...only([{ key: "sfx.duck", on: true }], [num("sfx.underVoice", "Sound", "Effects left under the voice", "From 0 to 1: how much of a longer effect stays while the narrator speaks.", "video", 0, 1, 0.05)]),
  ]),
  ]),

  bool("blenderOnly", "Scenes", "Make every scene in Blender", "Every scene of the video is made and rendered in Blender, not only the 3D ones: titles, words, diagrams, charts, graphs and equations too, with one light, camera and look throughout, and drawn characters as Grease Pencil cartoon shots. Manim and the 2D engine are not used, and the studio adds only the captions. Renders take longer than 2D scenes. Needs Blender (npm run setup:blender); equations are typeset when LaTeX is installed. Turning it on sets the 3D engine to Blender Eevee if it was three.js, and scenes already built another way are built again in Blender.", "video"),
  // Made only in Blender, every scene is a Blender scene, so there is nothing to choose from.
  ...only([{ key: "blenderOnly", is: [false, undefined] }], [{ key: "sceneTypes", section: "Scenes", label: "Scene types Claude may use", help: "The kinds of scene the planner chooses from. 3D covers both three.js and Blender: the 3D engine above decides which.", kind: "list", choices: SCENE_TYPES.filter((t) => t !== "blender").map((t) => ({ value: t, label: TYPE_LABELS[t] })), lowest: "video" } as SettingDef]),
  bool("images.enabled", "Scenes", "AI-generated images", "Let Claude make images with your Google key. Each image costs money.", "video"),
  ...only([{ key: "images.enabled", on: true }], [num("images.maxPerVideo", "Scenes", "Most generated images per video", "Images you ask for yourself are not counted.", "video", 0, 1000)]),

  ...grouped("Final video", [
  num("quality.crf", "Quality", "Final video quality (CRF)", "Lower is better and bigger. 18 is visually lossless for most pictures.", "video", 0, 51),
  ]),
  ...grouped("Previews", [
  num("quality.previewCrf", "Quality", "Preview quality (CRF)", "Lower is better and bigger.", "video", 0, 51),
  num("quality.previewScale", "Quality", "Preview size", "Previews are rendered at this share of full size. At 1 with the same CRF as the final video, a preview is reused for the final video instead of being rendered again.", "video", 0.1, 1, 0.05),
  ]),
  ...grouped("Still frames Claude checks", [
  num("quality.stillScale", "Quality", "Still frame size", "Still frames for review are rendered at this share of full size.", "video", 0.1, 1, 0.05),
  num("quality.stillsPerScene", "Quality", "Still frames per check", "How many frames Claude looks at when it checks a scene.", "video", 1, 8),
  ]),

  { key: "languages.codes", section: "Languages", label: "Narrate also in", help: "The video is rendered once. Each language ticked here gets its own audio file of the video's exact length, with the same music and sound effects, to add to the video on YouTube as another audio track.", kind: "list", choices: LANGUAGES.map((l) => ({ value: l.code, label: l.name })), lowest: "video" },
  // A language's voice shows once the language is ticked; the rest once any is.
  ...grouped("Voices", LANGUAGES.map((l): SettingDef => ({ ...text(`languages.voices.${l.code}`, "Languages", `${l.name} voice`, `Who speaks ${l.name}: a Kokoro voice of that language, or clone.<name> for a voice you cloned.`, "scene", l.voices), when: [{ key: "languages.codes", has: l.code }] }))),
  ...grouped("Translation", [
  num("languages.maxSpeedUp", "Languages", "Fastest a line may be sped up", "A translated line that runs longer than its scene is first spoken faster, up to this much. 1.15 is hard to notice. Past it, Claude shortens the line instead.", "scene", 1, 1.5, 0.01, "x"),
  text("languages.keepTerms", "Languages", "Words kept as they are", "Names, formulas and words the picture shows as text, separated by commas. They are said the same in every language.", "scene"),
  text("languages.style", "Languages", "How translations should read", "One sentence for the translator, such as: everyday spoken Hindi, with common English technical words kept.", "scene"),
  ], { key: "languages.codes", filled: true }),
  ...grouped("Files", [
  bool("languages.subtitles", "Languages", "Translated subtitles", "Write a subtitle file (.srt) for each language.", "video"),
  bool("languages.uploadDetails", "Languages", "Translated title and description", "Translate the upload title and description for each language, when they have been written.", "video"),
  choice("languages.format", "Languages", "Audio file", "M4A is small and is what YouTube takes. WAV is uncompressed.", "video", [["m4a", "M4A (AAC)"], ["mp3", "MP3"], ["wav", "WAV"]]),
  ], { key: "languages.codes", filled: true }),

  bool("thumbnail.draw", "Thumbnail", "Also draw the thumbnail", "Every video gets a prompt to paste into an image model such as Nano Banana. Switched on, Claude also draws the thumbnail itself as a picture, which takes a few minutes longer.", "video"),
  text("upload.descriptionFooter", "Upload", "Ends every description", "Your channel's own closing lines, such as one sentence on what the channel is and links to its playlists. They are added under the chapter times of every description, so each upload points to more of your videos. Empty adds nothing.", "video"),

  bool("branding.intro", "Intro and outro", "Open with the channel's intro", "The picture or clip chosen as the intro on the channel's page plays before the first scene. Switch it off for a project or a video that should start straight away.", "video"),
  bool("branding.outro", "Intro and outro", "Close with the channel's outro", "The picture or clip chosen as the outro on the channel's page plays after the last scene.", "video"),
  ...only([{ anyOn: ["branding.intro", "branding.outro"] }], [
    bool("branding.onShorts", "Intro and outro", "Also on Shorts", "A Short has a second or two to hold someone, so the intro and outro are left off Shorts unless this is on.", "video"),
    num("branding.pictureSec", "Intro and outro", "A picture stays for", "How long an intro or outro that is a picture, such as the channel's logo, is shown. A clip plays for its own length.", "video", 0.5, 15, 0.5, "s"),
    num("branding.maxClipSec", "Intro and outro", "Longest clip", "An intro or outro clip longer than this is cut at this length.", "video", 1, 60, 1, "s"),
  ]),

  num("shorts.count", "Shorts", "How many Shorts", "What a new set of Shorts starts from.", "video", 1, 10),
  num("shorts.lengthSec", "Shorts", "Length of each Short", "From 15 to 180 seconds.", "video", 15, 180, 5, "s"),

  bool("checks.coherence", "Checks", "Check how the chapters hang together", "As soon as every scene list is written, the whole narration is read for weak joins between chapters, terms used before they are explained, repeats and dropped threads.", "video"),
  bool("checks.answerGate", "Checks", "Hold scenes back after a failed answer check", "When the answer check finds that the video does not deliver its promise, ask before scenes are built.", "video"),
  bool("checks.stallPhrases", "Checks", "Report stalling phrases", "Greetings, \"in this video\", recaps and calls to subscribe.", "video"),
  num("checks.longSceneWords", "Checks", "Long scene, in words", "A scene with more words than this over one picture is reported. 0 switches the rule off.", "video", 0, 400, 5),
  num("checks.thumbnailMaxWords", "Checks", "Most words on a thumbnail", "A thumbnail with more words is refused.", "video", 0, 10),
  bool("checks.thumbnailNoTitleWords", "Checks", "Thumbnail may not repeat the title", "Refuse a thumbnail that repeats a word of the upload title.", "video"),
];

/**
 * The settings pages show the sections as tabs, a few related sections to a tab, so that
 * no page is a long list. Every section belongs to exactly one tab.
 */
export const SETTING_TABS: { id: string; name: string; sections: string[] }[] = [
  { id: "voice", name: "Voice and sound", sections: ["Voice", "Sound"] },
  { id: "look", name: "Look", sections: ["Look", "Captions"] },
  { id: "writing", name: "Writing", sections: ["Writing", "Script", "Checks"] },
  { id: "scenes", name: "Scenes", sections: ["Scenes", "3D scenes"] },
  { id: "languages", name: "Languages", sections: ["Languages"] },
  { id: "output", name: "Output", sections: ["Quality", "Intro and outro", "Thumbnail", "Upload", "Shorts"] },
  { id: "claude", name: "Claude", sections: ["Claude"] },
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
  tabs: { id: string; name: string; sections: string[] }[];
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
  const settings = SETTINGS.filter((d) => rank(d.lowest) >= rank(r.scope.level)).map((d): SettingValue => {
    const isOwn = getPath(own, d.key) !== undefined;
    return { ...d, value: getPath(all, d.key), origin: originOf(layers, d.key), own: isOwn, inherited: getPath(without, d.key), inheritedFrom: originOf(above, d.key), ...showsHere(d, ctx) };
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

/** The scene types the planner may choose from in a video: the ones allowed and buildable here, with one type for 3D. */
export function allowedSceneTypes(studio: Studio, project: Pick<Project, "settings">): SceneType[] {
  const available = availableSceneTypes(studio);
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
  return availableSceneTypes(studio).filter((t) => t === "cartoon" || t === "remotion-2d");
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
