# Where the film styles come from

The studio offers 100 looks a video can be made in: the studio's own clean explainer look, and 99 **film styles**.

Those 99 are **adapted from the style guides of [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) by Lemomo (LemoLab)**, which are licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). **They have been changed.** Each of that library's guides was written for a toolkit that draws films its own way; here each one was rewritten as a short preset for this studio, where every scene is a React, three.js, Blender or Manim scene drawn in code: what survives is the look (surfaces and line, colour, type, motion, the joins between scenes, the pitfalls), in this studio's own words and much shortened. Nothing of that library's code, films, posters or stills is in this repository.

Two of the styles were contributed to that library by other authors, and keep their own credit:

- **Memphis Diorama** by EianLu, in Lemo-Opuscar by Lemomo (LemoLab)
- **Crayon World 3D** by 2nd1st, in Lemo-Opuscar by Lemomo (LemoLab)

## The six colours of a style

Each style's palette was measured from that style's own poster picture in the same library (those pictures are [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); some of them contain third-party material that keeps its own licence). Only the six resulting colour values are kept here, each adjusted until text is readable on the background: no picture of theirs is copied into this repository. `scripts/film-styles/palettes.py` is how they were measured.

## What this means for use

CC BY-NC 4.0 allows sharing and adapting for **non-commercial** purposes, with credit. On top of it, that library's licence gives anyone permission to read, follow, copy and adapt its guides to make their own films, commercial films included, and to include adapted versions in the project files delivered for such a film.

Any other commercial use — in particular putting the guides, whole, in part or adapted, into a product or service run for commercial advantage — needs a commercial licence from LemoLab (lemomo.studio@gmail.com). The presets in `packages/core/src/studio/model/filmStyles.data.ts` are adapted guides, so that applies to them.

Videos you make with this studio are yours either way.

## Files

- `packages/core/src/studio/model/filmStyle.ts` — what a style is, and the studio's own look.
- `packages/core/src/studio/model/filmStyles.data.ts` — the 99 presets (generated).
- `scripts/film-styles/` — how the data file is built, and the brief each guide was adapted under.
