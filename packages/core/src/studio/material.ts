import { documentUse } from "./documents.js";
import { getResearch, lookOnly, researchInfo } from "./research.js";
import type { Studio } from "./studio.js";
import { listAssets } from "./store/assets.js";

/**
 * What the person gave a video to be built from, counted: documents (the research brief and
 * what research imported among them), pictures, clips, sounds and 3D models. The outline is
 * planned around it when there is any, and from the description alone when there is none.
 */
export interface Material {
  /** Documents the video is about, and documents it should be like. */
  sources: number;
  models: number;
  /** Whether the research brief the person kept is among the sources. */
  brief: boolean;
  /** How many of the files came from research. */
  fromResearch: number;
  images: number;
  /** Pictures found on the web that may be looked at and not shown. They are counted in `images` too. */
  lookOnly: number;
  clips: number;
  sounds: number;
  models3d: number;
  /** True when there is nothing: the outline is then planned from the description alone. */
  none: boolean;
}

export function videoMaterial(studio: Studio, projectId: string): Material {
  const assets = listAssets(studio, projectId);
  const briefId = getResearch(studio, projectId)?.briefAssetId;
  const documents = assets.filter((a) => a.kind === "document");
  const count = (...kinds: string[]) => assets.filter((a) => kinds.includes(a.kind)).length;
  const m = {
    sources: documents.filter((a) => documentUse(a) === "source").length,
    models: documents.filter((a) => documentUse(a) === "model").length,
    brief: Boolean(briefId && documents.some((a) => a.id === briefId)),
    fromResearch: assets.filter((a) => researchInfo(a)).length,
    images: count("image"),
    lookOnly: assets.filter((a) => a.kind === "image" && lookOnly(a)).length,
    clips: count("video"),
    sounds: count("audio_sfx", "audio_music"),
    models3d: count("model"),
  };
  return { ...m, none: documents.length + m.images + m.clips + m.sounds + m.models3d === 0 };
}

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The material as a phrase, such as "3 documents (the research brief you kept among them), 2 images and 1 video clip". Empty when there is none. */
export function describeMaterial(m: Material): string {
  const docs = m.sources + m.models;
  const parts = [
    docs ? `${n(docs, "document", "documents")}${m.brief ? (docs === 1 ? " (the research brief the person kept)" : " (the research brief the person kept among them)") : ""}` : "",
    m.images ? `${n(m.images, "image", "images")}${m.lookOnly ? ` (${m.lookOnly} for looking at only)` : ""}` : "",
    m.clips ? n(m.clips, "video clip", "video clips") : "",
    m.sounds ? n(m.sounds, "sound", "sounds") : "",
    m.models3d ? n(m.models3d, "3D model", "3D models") : "",
  ].filter(Boolean);
  if (parts.length < 2) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
