/**
 * Film styles: the look a whole video is made in.
 *
 * A style is a written guide, not code. It says what the ground, the lines, the colour, the
 * type, the motion and the cuts of this video are, and the stages that plan and build the
 * video are told it: the bible writes its rulebook from it, the shared parts and the scenes
 * are drawn to it, and the scene lists describe pictures that suit it. The words the person
 * approves are never touched by a style.
 *
 * "Studio default" is the look the studio has always had, and is what every video starts
 * with, so nothing changes for a video that was made before styles existed.
 *
 * The 99 others are adapted from the style guides of Lemo-Opuscar by Lemomo (LemoLab)
 * (https://github.com/lemomo-ai/lemo-opuscar), under CC BY-NC 4.0; see STYLE-CREDITS.md at
 * the root of this repository for the credit and the licence.
 */
import type { SceneType } from "./scene.js";
import { FILM_STYLE_DATA } from "./filmStyles.data.js";
import type { Look, Palette } from "./project.js";

/** What a style asks of each part of a scene. Every field is plain prose, addressed to whoever builds the picture. */
export interface FilmStyleGuide {
  /** What the look is, and the one or two things it is explicitly not. */
  essence: string;
  /** Ground, line weight, edges, texture, how shapes are built. */
  surfaceAndLine: string;
  /** How colour is used, and what each of the six colours does in this style. */
  colour: string;
  typography: string;
  /** How things enter and leave, speed, easing, what never moves. */
  motion: string;
  /** How one scene joins the next, in the studio's own terms: continue, match, cut. */
  transitions: string;
  /** Framing and camera moves. Left out for a style that asks nothing particular. */
  camera?: string;
  /** What makes this style look wrong. */
  avoid: string;
}

export interface FilmStyle {
  id: string;
  /** What the person calls it. */
  name: string;
  /** Its Chinese name, so a person who knows the style by that name can find it. */
  nameCn: string;
  /** The family it is shown under in the picker, such as "Sketch & Board". */
  group: string;
  /** One sentence on the look, for the picker. */
  logline: string;
  /** The subjects it suits, a word or two each. */
  suits: string[];
  look: Look;
  fontFamily: string;
  /** The scene types that suit it, most suitable first. Advice to the planner, not a restriction. */
  sceneTypes: SceneType[];
  /** The six colours, taken from the style's own reference film. */
  palette: Palette;
  guide: FilmStyleGuide;
}

/** The look the studio has always had. A video is made in it unless a style is chosen. */
export const STUDIO_DEFAULT = "studio-default";

/** The group "Studio default" is shown under, first in the picker. */
export const STUDIO_DEFAULT_GROUP = "Studio";

export const STUDIO_DEFAULT_STYLE: FilmStyle = {
  id: STUDIO_DEFAULT,
  name: "Studio default",
  nameCn: "",
  group: STUDIO_DEFAULT_GROUP,
  logline: "The studio's own clean explainer look: flat vector shapes, soft edges, clear labels. Claude chooses the colours.",
  suits: ["Any explainer"],
  look: "clean",
  fontFamily: "Inter",
  sceneTypes: ["remotion-2d", "r3f", "manim", "illustration", "footage"],
  palette: { background: "#0F172A", surface: "#1E293B", primary: "#38BDF8", secondary: "#A78BFA", accent: "#FBBF24", text: "#F8FAFC" },
  guide: {
    essence: "The studio's own look: a clean flat vector explainer with soft shapes and clear labels.",
    surfaceAndLine: "Flat shapes on a plain ground, rounded line icons at an even stroke weight.",
    colour: "The six colours of the video, chosen for this video by whoever writes the bible.",
    typography: "One sans-serif family, large type, few words.",
    motion: "Things enter and move as the narration names them, eased, nothing bouncing.",
    transitions: "Continue a picture while the words stay on one thing; cut on a new subject.",
    avoid: "Clutter, small type, more than one focal point.",
  },
};

/** Every style a video can be made in: the studio's own look first, then the 99 adapted ones. */
export const FILM_STYLES: FilmStyle[] = [STUDIO_DEFAULT_STYLE, ...FILM_STYLE_DATA];

const BY_ID = new Map(FILM_STYLES.map((s) => [s.id, s]));

export const FILM_STYLE_IDS: string[] = FILM_STYLES.map((s) => s.id);

/** The style of that id, or the studio's own look when the id is unknown, so an old or hand-edited value never stops a video. */
export function filmStyle(id: string | undefined): FilmStyle {
  return (id ? BY_ID.get(id) : undefined) ?? STUDIO_DEFAULT_STYLE;
}

/** True for every style but the studio's own look. */
export function isFilmStyle(id: string | undefined): boolean {
  return Boolean(id) && id !== STUDIO_DEFAULT && BY_ID.has(id!);
}

/** The styles by group, in the order the picker shows them: the studio's own look first, then the families in alphabetical order. */
export function filmStyleGroups(): { group: string; styles: FilmStyle[] }[] {
  const groups = new Map<string, FilmStyle[]>();
  for (const style of FILM_STYLES) {
    const list = groups.get(style.group) ?? [];
    list.push(style);
    groups.set(style.group, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === STUDIO_DEFAULT_GROUP ? -1 : b === STUDIO_DEFAULT_GROUP ? 1 : a.localeCompare(b)))
    .map(([group, styles]) => ({ group, styles: styles.slice().sort((x, y) => x.name.localeCompare(y.name)) }));
}

/** What the picker needs: everything but the guide, which only the makers of the video read. */
export type FilmStyleCard = Omit<FilmStyle, "guide">;

export function filmStyleCards(): { group: string; styles: FilmStyleCard[] }[] {
  return filmStyleGroups().map(({ group, styles }) => ({ group, styles: styles.map(({ guide: _guide, ...card }) => card) }));
}

/** The whole guide as prose, under headings, for whoever is told to follow the style. */
export function filmStyleBrief(style: FilmStyle): string {
  const lines = [
    `The look: ${style.guide.essence}`,
    `Surfaces and line: ${style.guide.surfaceAndLine}`,
    `Colour: ${style.guide.colour}`,
    `Type: ${style.guide.typography}`,
    `Motion: ${style.guide.motion}`,
    `Joins between scenes: ${style.guide.transitions}`,
    ...(style.guide.camera ? [`Framing: ${style.guide.camera}`] : []),
    `Never: ${style.guide.avoid}`,
  ];
  return lines.join("\n");
}
