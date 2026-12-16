import path from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root: the folder that holds packages/, python/ and node_modules/. */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** The Remotion library that scenes import as "@pipeline/lib". */
export const LIB_DIR = path.join(REPO_ROOT, "packages", "lib");
export const LIB_INDEX = path.join(LIB_DIR, "src", "index.ts");
/** The 3D half of the library, imported as "@pipeline/lib/three". */
export const LIB_THREE = path.join(LIB_DIR, "src", "three", "index.ts");
export const LIB_README = path.join(LIB_DIR, "README.md");
/** How to lay out a scene so it looks designed: read by every run that draws. */
export const DESIGN_GUIDE = path.join(LIB_DIR, "guides", "scene-design.md");
/** How to design a thumbnail that gets clicked: read by thumbnail runs. */
export const THUMBNAIL_GUIDE = path.join(LIB_DIR, "guides", "thumbnail-design.md");
/** How to plan and write a video people click and keep watching: read by the runs that plan and write, and by the retention check. */
export const RETENTION_GUIDE = path.join(LIB_DIR, "guides", "retention.md");
/** The guide for a YouTube Short: its script, title and cover. For a Short it wins over the retention guide. */
export const SHORTS_GUIDE = path.join(LIB_DIR, "guides", "shorts.md");
export const LIB_README_3D = path.join(LIB_DIR, "README-3D.md");
export const LIB_EXAMPLE_3D = path.join(LIB_DIR, "examples", "ExampleScene3D.tsx");
export const LIB_EXAMPLE = path.join(LIB_DIR, "examples", "ExampleScene.tsx");
export const LIB_TSCONFIG = path.join(LIB_DIR, "tsconfig.json");

/** Python helpers: Kokoro text-to-speech, and what Manim scenes build on. */
export const PYTHON_DIR = path.join(REPO_ROOT, "python");
export const MANIM_DIR = path.join(PYTHON_DIR, "manim");
export const MANIM_README = path.join(MANIM_DIR, "README.md");
export const MANIM_EXAMPLE = path.join(MANIM_DIR, "example_scene.py");
/** What Blender scenes build on, and the program that runs them. */
export const BLENDER_DIR = path.join(PYTHON_DIR, "blender");
export const BLENDER_README = path.join(BLENDER_DIR, "README.md");
export const BLENDER_EXAMPLE = path.join(BLENDER_DIR, "example_scene.py");
export const BLENDER_FLAT_EXAMPLE = path.join(BLENDER_DIR, "example_flat.py");
/** How Claude builds a 3D asset in Blender, and an example of one. */
export const ASSETS_README = path.join(BLENDER_DIR, "ASSETS.md");
export const ASSET_EXAMPLE = path.join(BLENDER_DIR, "example_asset.py");
/** What a cartoon shot builds on: the flat stage for Grease Pencil drawings. */
export const CARTOON_README = path.join(BLENDER_DIR, "CARTOON.md");
export const CARTOON_EXAMPLE = path.join(BLENDER_DIR, "example_cartoon.py");
/** How Claude draws a Grease Pencil cast member, and an example of one. */
export const DRAWING_README = path.join(BLENDER_DIR, "DRAWING.md");
export const DRAWING_EXAMPLE = path.join(BLENDER_DIR, "example_drawing.py");
/** How 3D cast members are built (pipeline_puppet.py), and an example of one. */
export const PUPPET_README = path.join(BLENDER_DIR, "PUPPETS.md");
export const PUPPET_EXAMPLE = path.join(BLENDER_DIR, "example_puppet.py");
/** How a cartoon shot is staged with a 3D cast (stage3d.py), and an example of one. */
export const CARTOON3D_README = path.join(BLENDER_DIR, "CARTOON3D.md");
export const CARTOON3D_EXAMPLE = path.join(BLENDER_DIR, "example_cartoon3d.py");
/** How the studio writes a story: a cartoon with a cast, a screenplay and shots. */
export const STORY_GUIDE = path.join(LIB_DIR, "guides", "story.md");
