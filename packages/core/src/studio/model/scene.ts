import { z } from "zod";
import { SOUNDS } from "../sound/builtin.js";

export const SCENE_TYPES = ["remotion-2d", "r3f", "blender", "manim", "illustration", "footage", "cartoon"] as const;
export type SceneType = (typeof SCENE_TYPES)[number];

/** Types whose source is a code file the agent writes. The others are data only. */
export const CODE_SCENE_TYPES: SceneType[] = ["remotion-2d", "r3f", "blender", "manim", "cartoon"];

/** The two ways a 3D scene is written: for three.js, or for Blender. Which one a scene uses follows the 3D engine setting. */
export const THREE_SCENE_TYPES: SceneType[] = ["r3f", "blender"];
export const is3d = (type: string): boolean => (THREE_SCENE_TYPES as string[]).includes(type);

export const SCENE_STATUSES = [
  "planned", // in the scene list, no spec yet
  "spec_ready", // spec written and valid
  "in_production", // an agent is writing or fixing it
  "rendered", // clip and stills exist
  "needs_review", // the agent marked it ready for you
  "approved", // you approved this version
  "stale", // approved, but something it depends on changed
  "failed", // checks or renders keep failing
] as const;
export type SceneStatus = (typeof SCENE_STATUSES)[number];

/** The longest a described sound's words may be, and the longest such a sound may last. */
export const MAX_SOUND_WORDS = 200;
export const MAX_DESCRIBED_SEC = 15;
/** How long a described sound is when nobody says. */
export const DESCRIBED_SEC = 5;
/** The longest sound made while watching a scene's picture. */
export const MAX_SYNC_SEC = 12;

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,39}$/, "use a short id such as pin or signalPath");
const unit = z.number().min(0).max(1);

/** When something happens: on a cue phrase, or at a time in seconds from the scene's start. */
const When = z
  .object({ cue: id.optional(), sec: z.number().min(0).optional() })
  .refine((w) => (w.cue === undefined) !== (w.sec === undefined), "give exactly one of cue or sec");

export const CueSchema = z.object({
  id: id.describe("Scene code looks the cue up by this id, for example useCueFrame(\"pin\")"),
  phrase: z.string().min(1).describe("A short phrase copied word for word from this scene's narration"),
  action: z.string().default("").describe("What happens on screen when the phrase is spoken"),
});
export type Cue = z.infer<typeof CueSchema>;

const overlayBase = {
  at: When.optional().describe("When it appears. Leave out to show it from the start"),
  untilSec: z.number().positive().optional().describe("When it disappears. Leave out to keep it to the end"),
  color: z.string().optional().describe("A palette key such as accent, or a hex colour"),
};

/** Things drawn on top of any scene type. Positions are fractions of the frame: 0,0 is top left. */
export const OverlaySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("label"), text: z.string().min(1).max(80), x: unit, y: unit, box: z.boolean().default(true), size: z.number().min(20).max(160).optional(), ...overlayBase }),
  z.object({ kind: z.literal("arrow"), from: z.tuple([unit, unit]), to: z.tuple([unit, unit]), ...overlayBase }),
  z.object({
    kind: z.literal("callout"),
    text: z.string().min(1).max(80),
    x: unit,
    y: unit,
    target: z.tuple([unit, unit]).describe("The point the callout's line points at"),
    ...overlayBase,
  }),
  z.object({ kind: z.literal("text-card"), title: z.string().min(1).max(80), body: z.string().max(200).optional(), ...overlayBase }),
]);
export type Overlay = z.infer<typeof OverlaySchema>;

/** Who says a line when nobody in the cast does. */
export const NARRATOR = "Narrator";
export const isNarrator = (speaker: string) => speaker.trim().toLowerCase() === NARRATOR.toLowerCase();

/**
 * One spoken line of a scene with dialogue: who says it, and the words. The scene's
 * narration is its lines one after another, so everything timed to the narration (cues,
 * captions, the scene's length) works the same with one voice or several.
 */
export const LineSchema = z.object({
  speaker: z.string().trim().min(1).max(40).describe('A character of the cast by name, or "Narrator"'),
  text: z.string().trim().min(1).describe("Exactly what is said"),
  mood: z.string().max(60).optional().describe("How it is said, in a word or two, for whoever stages the shot: worried, laughing, whispering"),
});
export type Line = z.infer<typeof LineSchema>;

/** The narration a list of lines amounts to. */
export const linesText = (lines: Pick<Line, "text">[]) => lines.map((l) => l.text.trim()).join(" ");

const VisualSchema = z.object({
  description: z.string().min(5).describe("What the viewer sees, in plain words"),
  layout: z.string().default("").describe("Where things sit on screen"),
  elements: z
    .array(z.object({ id, kind: z.string(), description: z.string() }))
    .default([])
    .describe("The things on screen, for code scenes"),
  onScreenText: z.array(z.string()).default([]),
  camera: z.enum(["static", "slow-zoom-in", "slow-zoom-out", "pan"]).default("static"),
  transitionIn: z.enum(["cut", "fade", "slide", "zoom", "wipe"]).default("fade"),
});

const base = {
  title: z.string().min(1).max(120),
  purpose: z.string().default("").describe("What this scene does for the viewer"),
  narration: z.string().min(3).describe("Exactly what the narrator says. Its recording sets the scene's length"),
  lines: z.array(LineSchema).max(40).optional().describe("For a scene with dialogue: each spoken line with who says it, in order. Together they are the narration, word for word"),
  visual: VisualSchema,
  cues: z.array(CueSchema).default([]),
  sfx: z
    .array(
      z
        .object({
          sound: z.enum(SOUNDS).optional().describe("One of the studio's own sounds"),
          assetId: z.string().optional().describe("Or a sound file of the project, by its asset id"),
          describe: z
            .string()
            .trim()
            .min(3)
            .max(MAX_SOUND_WORDS)
            .optional()
            .describe('Or a sound the studio has not got, in a few plain words of what is heard: "jet airliner passing overhead, distant roar". It is made on the person\'s machine or found in a free library, once, and kept'),
          durationSec: z.number().min(1).max(MAX_DESCRIBED_SEC).optional().describe("With describe: how long the sound lasts. Left out, 5 seconds"),
          sync: z.boolean().optional().describe("With describe: make the sound while watching this scene's picture, so it follows what moves. It then starts with the scene and lasts as long as it, up to 12 seconds"),
          at: When.describe("When it is heard: on a cue, so it lands with the picture, or at a time in seconds"),
          volume: z.number().min(0).max(1).default(0.6),
        })
        .refine((s) => [s.sound, s.assetId, s.describe].filter((v) => v !== undefined).length === 1, "give exactly one of sound, assetId or describe")
        .refine((s) => s.describe !== undefined || (s.durationSec === undefined && s.sync === undefined), "durationSec and sync go with describe only"),
    )
    .max(12)
    .default([])
    .describe("Sound effects. Few, and each tied to something that happens on screen"),
  references: z
    .array(z.object({ assetId: z.string(), role: z.enum(["style", "layout", "motion"]), note: z.string().default("") }))
    .default([]),
  uses: z.array(z.object({ name: z.string(), version: z.number().int().positive() })).default([]).describe("Shared assets this scene is built on"),
  overlays: z.array(OverlaySchema).default([]),
  assets: z
    .array(z.string())
    .default([])
    .describe("Ids of project files the scene's code loads: 3D models for <Model> or s.model(), images for textures. Illustration and footage scenes name their files in their own fields instead"),
};

/** A point of interest in an image and how far the camera is zoomed in on it. */
const Focus = z.object({
  x: unit.default(0.5),
  y: unit.default(0.5),
  zoom: z.number().min(1).max(8).default(1).describe("1 shows as much of the image as fills the frame"),
});

export const IllustrationSchema = z.object({
  background: z.string().default("background").describe("Colour behind images that do not fill the frame"),
  shots: z
    .array(
      z.object({
        assetId: z.string(),
        at: When.optional().describe("When this image takes over. The first shot starts the scene"),
        fit: z.enum(["cover", "contain"]).default("cover"),
        from: Focus.prefault({}),
        to: Focus.optional().describe("Where the camera ends up by the end of the shot. Leave out for a still camera"),
      }),
    )
    .min(1),
});

export const FootageSchema = z.object({
  assetId: z.string(),
  inSec: z.number().min(0).default(0),
  outSec: z.number().positive().optional().describe("Leave out to use the clip to its end"),
  /** What to do when the clip is shorter than the narration. Longer clips are always trimmed. */
  fit: z.enum(["trim", "slow", "hold", "loop"]).default("slow"),
  minSpeed: z.number().min(0.25).max(1).default(0.7).describe("The slowest the clip may be played"),
  objectFit: z.enum(["cover", "contain"]).default("cover"),
});

export const SceneSpecSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("remotion-2d"), ...base }),
  z.object({ type: z.literal("r3f"), ...base }),
  z.object({ type: z.literal("blender"), ...base }),
  z.object({ type: z.literal("manim"), ...base }),
  z.object({ type: z.literal("illustration"), ...base, illustration: IllustrationSchema }),
  z.object({ type: z.literal("footage"), ...base, footage: FootageSchema }),
  z.object({
    type: z.literal("cartoon"),
    ...base,
    cast: z.array(z.string().min(1)).min(1).max(12).describe("Everyone and everything from the cast this shot puts on the stage, by name: the set, the characters, the props"),
  }),
]);
export type SceneSpec = z.infer<typeof SceneSpecSchema>;
export type SceneSpecInput = z.input<typeof SceneSpecSchema>;

/**
 * How a scene's picture picks up from the scene before it. "cut" starts a new picture.
 * "continue" keeps the picture the scene before ended on and carries on in it. "match"
 * starts from that same last frame and reshapes it into this scene's own picture.
 */
export const TRANSITIONS = ["cut", "continue", "match"] as const;
export type Transition = (typeof TRANSITIONS)[number];

/** The first idea of a scene, from the scene list: enough to plan with, not enough to build. */
export const ScenePlanSchema = z.object({
  title: z.string().min(1).max(120),
  type: z.enum(SCENE_TYPES),
  purpose: z.string().default(""),
  narration: z.string().min(3),
  lines: z.array(LineSchema).max(40).optional().describe("For a scene with dialogue: each spoken line with who says it. Together they are the narration, word for word"),
  visualIdea: z.string().default("").describe("One or two sentences on what the viewer sees: what is there and what changes"),
  endsOn: z.string().default("").describe("The scene's last frame: what is on screen when it ends, and where each thing sits. The next scene starts from it when it continues this picture"),
  transition: z
    .enum(TRANSITIONS)
    .default("cut")
    .describe('How the picture picks up from the scene before: "cut" for a new picture, "continue" when the same picture carries on, "match" when the last frame of the scene before reshapes into this one'),
  /** The pages of the project's documents this scene's facts come from, when it has any. */
  sources: z
    .array(z.object({ assetId: z.string(), page: z.number().int().min(1), note: z.string().max(200).optional().describe("What was taken from the page, such as the figure quoted") }))
    .max(6)
    .optional()
    .describe("Where this scene's facts come from: pages of the documents project_get lists"),
  /** The 3D models the script names for this scene's words: the scene loads each of them. */
  models: z
    .array(z.string().regex(/^[A-Z][A-Za-z0-9]{1,39}$/))
    .max(6)
    .optional()
    .describe("The 3D models the script names for this scene's words, by name. The scene loads each of them; a scene with models is of type r3f or blender"),
  /** Sound effects asked for when the scene was planned: by the person in their own script, or by the planner for something with a sound of its own. */
  sounds: z
    .array(
      z.object({
        cue: z.string().trim().min(2).max(MAX_SOUND_WORDS).describe('What is heard, in a few plain words: "jet airliner passing overhead"'),
        at: z.string().trim().max(120).optional().describe('When: "start", "end", seconds from the scene\'s start as a number, or the words of the narration it lands on'),
        volume: z.number().min(0).max(1).optional().describe("From 0 to 1. Left out, the usual 0.6"),
      }),
    )
    .max(4)
    .optional()
    .describe("Sound effects heard in this scene. Only for something that has a sound of its own in the world: an engine, rain, a door, a crowd"),
  /** In a Short built from the long video's scenes: the number of the source scene this one is redrawn from. */
  from: z.number().int().min(1).max(60).optional().describe("Only in a Short built from scenes of its long video: the number of the source scene this scene is redrawn from, as your task lists them"),
});
export type ScenePlan = z.infer<typeof ScenePlanSchema>;
export type ScenePlanInput = z.input<typeof ScenePlanSchema>;

const normalise = (text: string) => text.toLowerCase().replace(/[^a-z0-9\s]/g, "").replace(/\s+/g, " ").trim();

/** Checks a schema cannot express. Asset checks need the database and live in scenes/validate.ts. */
export function checkSpec(spec: SceneSpec): string[] {
  const problems: string[] = [];
  const narration = normalise(spec.narration);
  const seen = new Set<string>();
  for (const cue of spec.cues) {
    if (seen.has(cue.id)) problems.push(`cues: the id "${cue.id}" is used twice`);
    seen.add(cue.id);
    if (!narration.includes(normalise(cue.phrase))) {
      problems.push(`cues.${cue.id}: "${cue.phrase}" is not a word-for-word phrase from the narration`);
    }
  }
  const whens: { where: string; at?: { cue?: string; sec?: number } }[] = [
    ...spec.overlays.map((o, i) => ({ where: `overlays.${i}`, at: o.at })),
    ...spec.sfx.map((s, i) => ({ where: `sfx.${i}`, at: s.at })),
    ...(spec.type === "illustration" ? spec.illustration.shots.map((s, i) => ({ where: `illustration.shots.${i}`, at: s.at })) : []),
  ];
  for (const w of whens) {
    if (w.at?.cue && !seen.has(w.at.cue)) problems.push(`${w.where}: there is no cue with the id "${w.at.cue}"`);
  }
  if (spec.lines?.length && normalise(linesText(spec.lines)) !== narration) {
    problems.push("lines: the lines, one after another, must be the narration word for word. Change both together.");
  }
  if (spec.type === "footage" && spec.footage.outSec !== undefined && spec.footage.outSec <= spec.footage.inSec) {
    problems.push("footage: outSec must be after inSec");
  }
  return problems;
}

/** Parse and check a spec. Returns the spec with defaults filled in, or the problems. */
export function parseSpec(raw: unknown): { ok: true; spec: SceneSpec } | { ok: false; problems: string[] } {
  const parsed = SceneSpecSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  }
  const problems = checkSpec(parsed.data);
  return problems.length ? { ok: false, problems } : { ok: true, spec: parsed.data };
}
