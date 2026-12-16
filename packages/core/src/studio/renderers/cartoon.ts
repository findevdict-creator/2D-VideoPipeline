import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { BLENDER_DIR } from "../../paths.js";
import { findCast, lineTimes, sceneMouths, type CastMember, type LineWord } from "../cartoon.js";
import { findShared } from "../store/shared.js";
import { isNarrator, NARRATOR, type Line, type SceneType } from "../model/scene.js";
import type { Studio } from "../studio.js";
import { blenderStatus, BlenderRenderer, eeveeWorks, type BlenderEngine } from "./blender.js";
import type { RenderContext } from "./types.js";

let helperHashCache: string | undefined;

const NO_CARD = "Grease Pencil is drawn by Blender's Eevee, which needs a graphics card with working drivers. Blender found none it can draw with on this computer, so cartoon shots cannot be rendered here.";

/**
 * A cartoon shot: the person's Grease Pencil drawings on a flat stage, written in Python
 * as scene.py against python/blender/cartoon.py; or, when the cast is 3D, figures with
 * skeletons on a 3D set, against python/blender/stage3d.py. It is a Blender scene in every other
 * way: rendered to frames without a window, then given the same captions, labels and
 * entrance as every other clip. Grease Pencil is always drawn by Eevee.
 */
export class CartoonRenderer extends BlenderRenderer {
  override readonly type: SceneType = "cartoon";
  override readonly revision = "1";
  protected override readonly kind = "cartoon";

  override unavailable(studio: Studio): string | null {
    const status = blenderStatus(studio.config);
    if (!status.available) return status.why;
    return eeveeWorks(studio.config) ? null : NO_CARD;
  }

  protected override helperHash(): string {
    if (helperHashCache) return helperHashCache;
    const hash = createHash("sha1");
    for (const name of ["pipeline_blender.py", "pipeline_flat.py", "studio_blender.py", "scene_check.py", "cartoon.py", "toon.py", "stage3d.py", "pipeline_puppet.py"]) hash.update(name).update(fs.readFileSync(path.join(BLENDER_DIR, name)));
    return (helperHashCache = hash.digest("hex").slice(0, 16));
  }

  /** Whether the shot is acted by a 3D cast, and so staged in 3D. */
  private in3d(ctx: RenderContext): boolean {
    return this.cast(ctx).members.some((m) => m.card.form === "3d");
  }

  /** Grease Pencil is always drawn by Eevee. A 3D cast is drawn by Eevee where it works and by Cycles where it does not. */
  protected override engineOf(ctx: RenderContext): BlenderEngine {
    return this.in3d(ctx) && !eeveeWorks(ctx.studio.config) ? "cycles" : "eevee";
  }

  /**
   * The cartoon look is flat colour that needs no light, so a 3D cast renders well with few
   * samples and no denoising (which would soften the ink lines), whatever the 3D settings say.
   */
  protected override settingsFor(ctx: RenderContext, engine: BlenderEngine, final: boolean) {
    const base = super.settingsFor(ctx, engine, final);
    if (!this.in3d(ctx)) return base;
    return { ...base, samples: Math.min(base.samples, engine === "cycles" ? (final ? 24 : 8) : final ? 32 : 8), denoise: false, maxBounces: 2, motionBlur: false, colour: "standard" as const };
  }

  /** The lines of the shot as its recording has them. */
  private lines(ctx: RenderContext): Line[] {
    const spec = ctx.version.spec;
    return spec.lines?.length ? spec.lines : [{ speaker: NARRATOR, text: spec.narration }];
  }

  /** Everyone the shot names, with who is missing or not approved yet. */
  protected cast(ctx: RenderContext): { members: CastMember[]; problems: string[] } {
    const spec = ctx.version.spec;
    const names = spec.type === "cartoon" ? spec.cast : [];
    const members: CastMember[] = [];
    const problems: string[] = [];
    for (const name of names) {
      const member = findCast(ctx.studio, ctx.project.id, name);
      if (!member) {
        // A shared 2D part is drawn in React for 2D scenes; a cartoon shot needs a Grease Pencil drawing of it.
        const shared = findShared(ctx.studio, ctx.project.id, name);
        problems.push(
          shared && shared.kind !== "model"
            ? `cast: "${shared.name}" is a shared 2D part, not a Grease Pencil drawing, so a cartoon shot cannot put it on a stage. The person can have Claude draw it as a cast member under Cast ("Draw it after a shared part"), approve it, and build this shot again.`
            : `cast: there is nobody and nothing called "${name}" in this video's cast. cast_list shows who there is. The person can add a Grease Pencil file, or have Claude draw one, under Cast.`,
        );
      }
      else if (!member.card.approved) problems.push(`cast: the person has not approved ${member.card.name}'s card yet, so it cannot go on a stage.`);
      else members.push(member);
    }
    const forms = new Set(members.map((m) => m.card.form));
    if (forms.size > 1) problems.push(`cast: ${members.filter((m) => m.card.form === "3d").map((m) => m.card.name).join(", ")} ${members.filter((m) => m.card.form === "3d").length === 1 ? "is" : "are"} 3D and ${members.filter((m) => m.card.form !== "3d").map((m) => m.card.name).join(", ")} drawn: one shot is staged either flat or in 3D, so its cast is all drawn or all 3D.`);
    for (const line of this.lines(ctx)) {
      if (isNarrator(line.speaker)) continue;
      const member = findCast(ctx.studio, ctx.project.id, line.speaker);
      if (!member || member.card.role !== "character") problems.push(`lines: "${line.speaker}" speaks in this shot and is not a character of the cast. A line is said by a character, by name, or by "${NARRATOR}".`);
    }
    return { members, problems: [...new Set(problems)] };
  }

  protected override sceneData(ctx: RenderContext): Record<string, unknown> {
    const fps = ctx.data.fps;
    const lines = this.lines(ctx);
    const words = ctx.track.words as LineWord[];
    const cast: Record<string, { file: string; sha: string; card: unknown }> = {};
    for (const m of this.cast(ctx).members) cast[m.card.name] = { file: m.file, sha: m.sha, card: m.card };
    // A speaker is known to the stage by the name the cast gives it, however the line spells it.
    const named = lines.map((l) => ({ ...l, speaker: findCast(ctx.studio, ctx.project.id, l.speaker)?.card.name ?? l.speaker }));
    return {
      ...super.sceneData(ctx),
      cast,
      lines: lineTimes(named, words, ctx.track).map((l) => ({ speaker: l.speaker, text: l.text, ...(l.mood ? { mood: l.mood } : {}), startFrame: Math.round(l.startSec * fps), endFrame: Math.round(l.endSec * fps) })),
      mouths: sceneMouths(named, words, fps),
    };
  }

  override async check(ctx: RenderContext, notes: string[] = []): Promise<string[]> {
    // A 3D cast needs only Blender; drawings need Eevee as well.
    const why = this.in3d(ctx) ? blenderStatus(ctx.studio.config).why : this.unavailable(ctx.studio);
    if (why) return [`${why} Until then, this shot cannot be built.`];
    const { problems } = this.cast(ctx);
    if (problems.length) return problems;
    return super.check(ctx, notes);
  }

  override async cacheInputs(ctx: RenderContext) {
    const base = await super.cacheInputs(ctx);
    // A cartoon is always drawn by Eevee, so the 3D engine setting and the Cycles settings do not decide its picture.
    const b = ctx.settings.three.blender;
    if (this.in3d(ctx)) return { ...base, cast: this.cast(ctx).members.map((m) => [m.sha, m.card]) };
    return { ...base, engine: "eevee", settings: { eeveeSamples: b.eeveeSamples, eeveePreviewSamples: b.eeveePreviewSamples, resolutionPercent: b.resolutionPercent, motionBlur: b.motionBlur }, cast: this.cast(ctx).members.map((m) => [m.sha, m.card]) };
  }
}
