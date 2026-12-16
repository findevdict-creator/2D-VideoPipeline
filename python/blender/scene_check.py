"""Reads a Blender scene's code without running it and lists what the studio does not allow.

A scene may import only bpy, bmesh, mathutils, bpy_extras, numpy, math, random and
pipeline_blender, may not touch files, the network or other programs, and must define
`build(s)`. The studio owns the render settings, the frame range and the output, so a
scene that sets them is refused: the same code and narration must always give the same
clip. It needs only Python's standard library.
"""

from __future__ import annotations

import ast

ALLOWED_MODULES = ("bpy", "bmesh", "mathutils", "bpy_extras", "numpy", "math", "random", "pipeline_blender", "pipeline_asset", "pipeline_puppet")

BANNED_CALLS = {
    "open": "Scenes may not read or write files. Load a model with s.model(\"<asset id>\").",
    "exec": "Scenes may not run code from text.",
    "eval": "Scenes may not run code from text.",
    "compile": "Scenes may not run code from text.",
    "__import__": "Import modules with an import statement at the top of the file.",
    "input": "Scenes cannot ask for input.",
    "breakpoint": "Remove the breakpoint.",
    "globals": "Scenes may not reach into the interpreter.",
    "vars": "Scenes may not reach into the interpreter.",
    "getattr": "Use the attribute directly, so the check can see what the scene uses.",
    "setattr": "Set the attribute directly, so the check can see what the scene changes.",
    "print": "Remove print(); nothing reads a scene's output.",
}

# bpy.ops.<group>.<name> calls that read or write files, render, or leave the scene.
BANNED_OPS = {
    "wm": "bpy.ops.wm opens, saves and quits files. Load a model with s.model(\"<asset id>\").",
    "render": "The studio renders the scene. Do not call bpy.ops.render.",
    "import_scene": "Load a model with s.model(\"<asset id>\") instead of an import operator.",
    "export_scene": "Scenes may not write files.",
    "import_mesh": "Load a model with s.model(\"<asset id>\") instead of an import operator.",
    "export_mesh": "Scenes may not write files.",
    "image": "Scenes may not open or save image files.",
    "sound": "Sound is added when the video is assembled, not by a scene.",
    "script": "Scenes may not run other scripts.",
    "preferences": "The studio sets Blender's preferences.",
    "screen": "There is no window: the scene is rendered without one.",
}

# Attributes the studio sets itself.
STUDIO_OWNED = {
    "frame_start": "The studio sets the frame range from the narration. Read s.frames and s.last.",
    "frame_end": "The studio sets the frame range from the narration. Read s.frames and s.last.",
    "resolution_x": "The studio sets the frame size. Read s.width and s.height.",
    "resolution_y": "The studio sets the frame size. Read s.width and s.height.",
    "resolution_percentage": "The studio sets the frame size.",
    "filepath": "The studio chooses where frames are written.",
    "engine": "The render engine is chosen in the studio's settings (Eevee or Cycles), not by the scene.",
    "fps": "The studio sets the frame rate. Read s.fps.",
    "fps_base": "The studio sets the frame rate.",
    "samples": "Render samples are chosen in the studio's settings.",
    "taa_render_samples": "Render samples are chosen in the studio's settings.",
}


def _root(name: str) -> str:
    return name.split(".")[0]


def _dotted(node: ast.AST) -> str:
    parts: list[str] = []
    while isinstance(node, ast.Attribute):
        parts.append(node.attr)
        node = node.value
    if isinstance(node, ast.Name):
        parts.append(node.id)
    return ".".join(reversed(parts))


ASSET_WORDS = (
    ("Scenes may", "An asset may"),
    ("Scenes cannot", "An asset cannot"),
    ("Load a model with s.model(\"<asset id>\").", "The studio saves the asset itself."),
    ("Load a model with s.model(\"<asset id>\") instead of an import operator.", "Build the asset from Blender's own shapes, curves and modifiers."),
    ("Load a model with s.model(\"<asset id>\") instead of an import operator", "Build the asset from Blender's own shapes, curves and modifiers"),
    ("nothing reads a scene's output", "nothing reads an asset's output"),
    ("Sound is added when the video is assembled, not by a scene.", "An asset has no sound."),
    ("the scene is rendered without one", "the asset is built without one"),
    ("Set keyframes with s.key(), s.move() or keyframe_insert(), and the studio plays them.", "Set an animation's keys with anim.key(), anim.move() or anim.spin()."),
    ("The studio renders the scene.", "The studio renders the asset's previews."),
)


def check_source(code: str, cue_ids: list[str] | None = None, subject: str = "scene") -> list[str]:
    """`subject` is "scene" for a Blender scene, "asset" for a 3D asset's build(a)."""
    problems = _check(code, cue_ids)
    if subject != "asset":
        return problems
    out = []
    for text in problems:
        for scene_words, asset_words in ASSET_WORDS:
            text = text.replace(scene_words, asset_words)
        text = text.replace("The file must define build(s): the function the studio calls to set up the scene.", "The file must define build(a): the function the studio calls to build the asset.")
        text = text.replace("build takes exactly one argument, the studio object: def build(s):", "build takes exactly one argument, the kit: def build(a):")
        out.append(text)
    return out


def _check(code: str, cue_ids: list[str] | None = None) -> list[str]:
    try:
        tree = ast.parse(code)
    except SyntaxError as err:
        return [f"line {err.lineno}: syntax error: {err.msg}"]

    problems: list[str] = []
    add = lambda node, text: problems.append(f"line {getattr(node, 'lineno', '?')}: {text}")  # noqa: E731

    build = None
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name == "build":
            build = node
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if _root(alias.name) not in ALLOWED_MODULES:
                    add(node, f'"import {alias.name}" is not allowed. Scenes may import only: {", ".join(ALLOWED_MODULES)}.')
        elif isinstance(node, ast.ImportFrom):
            if node.level or _root(node.module or "") not in ALLOWED_MODULES:
                add(node, f'"from {"." * node.level}{node.module or ""} import ..." is not allowed. Scenes may import only: {", ".join(ALLOWED_MODULES)}.')
        elif isinstance(node, ast.Call):
            if isinstance(node.func, ast.Name) and node.func.id in BANNED_CALLS:
                add(node, BANNED_CALLS[node.func.id])
            name = _dotted(node.func)
            if name.startswith("bpy.ops."):
                group = name.split(".")[2] if name.count(".") >= 2 else ""
                if group in BANNED_OPS:
                    add(node, BANNED_OPS[group])
            if name.endswith(".frame_set") and not name.startswith("s."):
                add(node, "Do not step through frames. Set keyframes with s.key(), s.move() or keyframe_insert(), and the studio plays them.")
            # A cue id given as text is checked against the spec, so a typo is found before anything is rendered.
            if cue_ids is not None and isinstance(node.func, ast.Attribute) and node.func.attr == "cue" and node.args:
                first = node.args[0]
                if isinstance(first, ast.Constant) and isinstance(first.value, str) and first.value not in cue_ids:
                    add(node, f'There is no cue with the id "{first.value}". The cues are: {", ".join(cue_ids) or "none"}.')
        elif isinstance(node, (ast.Assign, ast.AugAssign, ast.AnnAssign)):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            for target in targets:
                if isinstance(target, ast.Attribute) and target.attr in STUDIO_OWNED:
                    owner = _dotted(target.value)
                    if "render" in owner or "scene" in owner or "cycles" in owner or "eevee" in owner:
                        add(node, STUDIO_OWNED[target.attr])
        elif isinstance(node, ast.Attribute) and node.attr in ("__class__", "__globals__", "__builtins__", "__subclasses__", "__dict__"):
            add(node, "Scenes may not reach into the interpreter.")

    if build is None:
        problems.append("The file must define build(s): the function the studio calls to set up the scene.")
    elif len(build.args.args) != 1:
        add(build, "build takes exactly one argument, the studio object: def build(s):")
    return problems
