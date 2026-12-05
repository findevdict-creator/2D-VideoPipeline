import { lookOnly } from "../research.js";
import { is3d, type SceneSpec } from "../model/scene.js";
import type { Studio } from "../studio.js";
import { findAsset } from "../store/assets.js";

/** The longest file that may be used as a sound effect. */
export const MAX_SFX_SEC = 15;

/**
 * Checks that need the database: every asset a spec names must exist in the project
 * and be the right kind of file. Returned as plain sentences an agent can act on.
 */
export function checkSpecAssets(studio: Studio, projectId: string, spec: SceneSpec): string[] {
  const problems: string[] = [];
  const need = (assetId: string, kinds: string[], where: string) => {
    const asset = findAsset(studio, projectId, assetId);
    if (!asset) problems.push(`${where}: there is no asset with the id "${assetId}" in this project. Use asset_list to see what exists.`);
    else if (!kinds.includes(asset.kind)) problems.push(`${where}: asset "${assetId}" is ${article(asset.kind)}, but this needs ${kinds.map(article).join(" or ")}`);
    else if (lookOnly(asset)) problems.push(`${where}: "${asset.label}" was found on the web without a licence that clearly allows showing it, so it is for looking at only and cannot be in a scene. Draw the thing, or use a picture the person may show`);
    return asset;
  };

  spec.references.forEach((r, i) => need(r.assetId, ["image", "video"], `references.${i}`));
  spec.sfx.forEach((s, i) => {
    const asset = s.assetId ? need(s.assetId, ["audio_sfx", "audio_music"], `sfx.${i}`) : undefined;
    if (asset && (asset.durationSec ?? 0) > MAX_SFX_SEC) problems.push(`sfx.${i}: "${asset.label}" is ${Math.round(asset.durationSec!)}s long. A sound effect is at most ${MAX_SFX_SEC}s; a longer file is music`);
  });
  spec.assets.forEach((assetId, i) => {
    const asset = need(assetId, ["model", "image"], `assets.${i}`);
    if (asset?.kind === "model" && !is3d(spec.type)) problems.push(`assets.${i}: "${asset.label}" is a 3D model, which only a 3D scene (type r3f or blender) can show`);
    if (spec.type === "manim") problems.push(`assets.${i}: a Manim scene draws everything itself and cannot load project files. Remove "assets", or use another scene type for this file`);
  });

  if (spec.type === "illustration") {
    spec.illustration.shots.forEach((s, i) => need(s.assetId, ["image"], `illustration.shots.${i}`));
  }
  if (spec.type === "footage") {
    const asset = need(spec.footage.assetId, ["video"], "footage");
    const length = asset?.durationSec;
    if (asset && length != null) {
      if (spec.footage.inSec >= length) problems.push(`footage: inSec ${spec.footage.inSec} is past the end of the clip, which is ${length.toFixed(1)}s long`);
      if (spec.footage.outSec !== undefined && spec.footage.outSec > length + 0.05) {
        problems.push(`footage: outSec ${spec.footage.outSec} is past the end of the clip, which is ${length.toFixed(1)}s long`);
      }
    }
  }
  return problems;
}

/** Text that credits a picture or says how it was made, rather than explaining what it shows. */
const CREDIT = new RegExp(
  [
    "©|\\(c\\)\\s",
    "^\\s*(image|photo|picture|video|footage|clip|illustration|art|artwork)?\\s*(credits?|source|courtesy|attribution)\\s*[:–-]",
    "\\bcourtesy of\\b",
    "\\b(image|photo|picture|video|footage|clip|illustration|art|artwork)\\s+(by|credit|credits|source|courtesy)\\b",
    "\\b(ai|a\\.i\\.)[\\s-]*(generated|made|created)\\b",
    "\\b(generated|made|created)\\s+(by|with|using)\\s+(ai|a\\.i\\.|midjourney|dall|gemini|imagen|sora|veo|runway|stable diffusion|firefly|flux|nano banana)",
    "\\bstock\\s+(photo|image|footage|video)\\b",
  ].join("|"),
  "i",
);

/**
 * The person's images and clips are shown as they are. An overlay that credits one, names
 * where it came from or says it was made with AI is refused, unless the person's own review
 * note asked for a credit. Returned as plain sentences an agent can act on.
 */
export function checkNoCredits(spec: SceneSpec, reviewNotes = ""): string[] {
  if (spec.type !== "illustration" && spec.type !== "footage") return [];
  if (/credit|attribut|source|watermark/i.test(reviewNotes)) return [];
  const problems: string[] = [];
  spec.overlays.forEach((o, i) => {
    const text = o.kind === "arrow" ? "" : o.kind === "text-card" ? `${o.title} ${o.body ?? ""}` : o.text;
    if (CREDIT.test(text)) problems.push(`overlays.${i}: "${text.trim()}" credits the ${spec.type === "footage" ? "clip" : "image"} or says how it was made. The person's files are shown as they are, with no credit, source line or "AI-generated" tag. Remove this overlay`);
  });
  return problems;
}

const article = (kind: string) =>
  ({ image: "an image", video: "a video", audio_sfx: "a sound effect", audio_music: "a music file", model: "a 3D model", font: "a font", other: "another kind of file" })[kind] ?? kind;
