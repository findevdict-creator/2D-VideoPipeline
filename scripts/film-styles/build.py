"""
Build packages/core/src/studio/model/filmStyles.data.ts from the adapted style presets and
the palettes taken from each style's poster.

    python3 -I scripts/film-styles/palettes.py <lemo-opuscar clone> palettes.json
    python3 -I scripts/film-styles/build.py palettes.json <presets dir> \
        packages/core/src/studio/model/filmStyles.data.ts

The presets themselves (the prose of each style's guide) were written once, by adapting each
style's own guide to this studio, as scripts/film-styles/adaptation-brief.md sets out. This
script only joins them to their palettes and writes the data module, so re-running it is how
a palette or a preset edit reaches the studio.
"""

import json
import os
import sys

HEADER = '''/**
 * The film-style presets, generated data. Each is one look a video can be made in:
 * what its surfaces, lines, colour, type, motion and cuts should be, as the stages that
 * plan and build a video are told it, with a six-colour palette taken from the style's
 * own reference film.
 *
 * Adapted from the style guides of Lemo-Opuscar by Lemomo (LemoLab)
 * (https://github.com/lemomo-ai/lemo-opuscar), CC BY-NC 4.0
 * (https://creativecommons.org/licenses/by-nc/4.0/); changed for this studio, where every
 * scene is drawn in code. See STYLE-CREDITS.md. Written by scripts/film-styles/build.py;
 * do not edit by hand.
 */
import type { FilmStyle } from "./filmStyle.js";

export const FILM_STYLE_DATA: FilmStyle[] = '''

ORDER = ["id", "name", "nameCn", "group", "logline", "suits", "look", "fontFamily", "sceneTypes", "palette", "guide"]


def main(palettes_path: str, presets_dir: str, out_path: str) -> None:
    palettes = json.load(open(palettes_path))
    styles = []
    for name in sorted(os.listdir(presets_dir)):
        if not name.endswith(".json"):
            continue
        preset = json.load(open(os.path.join(presets_dir, name)))
        preset["palette"] = palettes[preset["id"]]["palette"]
        styles.append({k: preset[k] for k in ORDER if k in preset})
    styles.sort(key=lambda s: (s["group"], s["name"]))
    with open(out_path, "w") as out:
        out.write(HEADER + json.dumps(styles, ensure_ascii=False, indent=2) + ";\n")
    print(f"{len(styles)} styles written to {out_path}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
