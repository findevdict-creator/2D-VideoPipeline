"""The cartoon look for Blender: flat toon shading, ink outlines, and colour grades.

Three things live here, shared by Blender scenes (pipeline_blender), the 3D cast kit
(pipeline_puppet) and the 3D cartoon stage (stage3d):

- `toon_material(colour)`: a material in two or three flat bands of one colour, lit by a
  fixed light direction worked out in the material itself. It needs no lamps, looks the
  same in Eevee and Cycles, shows the colour exactly as chosen where it is lit, and renders
  fast, because nothing is sampled but the colour.
- `add_outline(obj)`: an ink line around a shape, as a shell a little larger than it whose
  inside faces are hidden (the "inverted hull"). Works in Eevee and Cycles alike.
- `apply_grade(file, grade)`: changes the colours of a rendered frame, such as sepia or
  black and white for a flashback. Done on the picture, so it works with any engine.
"""

from __future__ import annotations

import bpy

# Where the toon light comes from: in front, to the left and above, as a key light would.
LIGHT = (-0.45, -0.62, 0.64)
# The bands of shade, darkest first: (where the band starts, how much of the colour it keeps).
BANDS = {
    2: [(0.0, 0.62), (0.32, 1.0)],
    3: [(0.0, 0.5), (0.18, 0.76), (0.5, 1.0)],
}
INK = (0.018, 0.014, 0.016, 1.0)

_cache: dict[tuple, object] = {}


def _link(tree, a, b):
    tree.links.new(a, b)


def toon_material(rgba, name: str = "toon", shades: int = 2, light=LIGHT, shadow: float | None = None, glow: float = 0.0):
    """
    A flat cartoon material of one colour. `shades` is 2 or 3 bands. `shadow` is how much of
    the colour the darkest band keeps (0.62 by default for two bands). `glow` lifts the dark
    bands toward the full colour, for something that gives off light.
    """
    rgba = tuple(rgba) if len(rgba) == 4 else (*rgba, 1.0)
    key = ("toon", tuple(round(c, 4) for c in rgba), shades, tuple(light), shadow, glow)
    if key in _cache and _cache[key].name in bpy.data.materials:
        return _cache[key]
    bands = [list(b) for b in BANDS.get(shades, BANDS[2])]
    if shadow is not None:
        bands[0][1] = shadow
    if glow:
        bands = [[at, keep + (1 - keep) * glow] for at, keep in bands]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    geo = tree.nodes.new("ShaderNodeNewGeometry")
    direction = tree.nodes.new("ShaderNodeCombineXYZ")
    for i, v in enumerate(light):
        direction.inputs[i].default_value = v
    norm = tree.nodes.new("ShaderNodeVectorMath")
    norm.operation = "NORMALIZE"
    dot = tree.nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    # From -1..1 to 0..1, so the side turned away still gets the darkest band.
    half = tree.nodes.new("ShaderNodeMath")
    half.operation = "MULTIPLY_ADD"
    half.inputs[1].default_value = 0.5
    half.inputs[2].default_value = 0.5
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    elements = ramp.color_ramp.elements
    while len(elements) > 1:
        elements.remove(elements[-1])
    elements[0].position = 0.0
    elements[0].color = (bands[0][1],) * 3 + (1.0,)
    for at, keep in bands[1:]:
        e = elements.new(at)
        e.color = (keep,) * 3 + (1.0,)
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["A"].default_value = rgba
    emit = tree.nodes.new("ShaderNodeEmission")
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    _link(tree, direction.outputs[0], norm.inputs[0])
    _link(tree, geo.outputs["Normal"], dot.inputs[0])
    _link(tree, norm.outputs[0], dot.inputs[1])
    _link(tree, dot.outputs["Value"], half.inputs[0])
    _link(tree, half.outputs[0], ramp.inputs["Fac"])
    _link(tree, ramp.outputs["Color"], mix.inputs["B"])
    _link(tree, mix.outputs["Result"], emit.inputs["Color"])
    _link(tree, emit.outputs[0], out.inputs["Surface"])
    mat.diffuse_color = rgba
    _cache[key] = mat
    return mat


def flat_material(rgba, name: str = "flat"):
    """One colour, exactly, with no shading at all: for eyes, mouths, signs and skies."""
    rgba = tuple(rgba) if len(rgba) == 4 else (*rgba, 1.0)
    key = ("flat", tuple(round(c, 4) for c in rgba))
    if key in _cache and _cache[key].name in bpy.data.materials:
        return _cache[key]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    emit = tree.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = rgba
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    _link(tree, emit.outputs[0], out.inputs["Surface"])
    mat.diffuse_color = rgba
    _cache[key] = mat
    return mat


def outline_material(rgba=INK):
    """The ink of an outline. Its shell's faces that point at the camera are see-through."""
    rgba = tuple(rgba) if len(rgba) == 4 else (*rgba, 1.0)
    key = ("ink", tuple(round(c, 4) for c in rgba))
    if key in _cache and _cache[key].name in bpy.data.materials:
        return _cache[key]
    mat = bpy.data.materials.new("toon-ink")
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    geo = tree.nodes.new("ShaderNodeNewGeometry")
    emit = tree.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = rgba
    clear = tree.nodes.new("ShaderNodeBsdfTransparent")
    mix = tree.nodes.new("ShaderNodeMixShader")
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    _link(tree, geo.outputs["Backfacing"], mix.inputs["Fac"])
    _link(tree, emit.outputs[0], mix.inputs[1])
    _link(tree, clear.outputs[0], mix.inputs[2])
    _link(tree, mix.outputs[0], out.inputs["Surface"])
    mat.use_backface_culling = True
    try:
        mat.surface_render_method = "DITHERED"
    except (AttributeError, TypeError):
        pass
    mat.diffuse_color = rgba
    _cache[key] = mat
    return mat


def add_outline(obj, thickness: float = 0.012, rgba=INK):
    """Draw an ink line around a mesh. `thickness` is in metres: 0.012 suits a figure about 1.8 m tall."""
    if obj.type != "MESH" or thickness <= 0:
        return None
    for mod in obj.modifiers:
        if mod.type == "SOLIDIFY" and mod.name == "toon-outline":
            mod.thickness = thickness
            return mod
    mats = obj.data.materials
    if not len(mats):
        mats.append(toon_material((0.8, 0.8, 0.8, 1.0)))
    ink = outline_material(rgba)
    if ink.name not in [m.name for m in mats if m]:
        mats.append(ink)
    index = [m.name if m else "" for m in mats].index(ink.name)
    mod = obj.modifiers.new("toon-outline", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_rim = False
    mod.use_quality_normals = True
    mod.material_offset = index
    return mod


def toon_paint(obj, rgba, outline: float = 0.012, shades: int = 2, **kwargs):
    """Give a mesh (and every mesh under it) one toon material and, unless outline is 0, an ink line."""
    mat = toon_material(rgba, shades=shades, **kwargs)
    for o in [obj, *obj.children_recursive]:
        if getattr(o, "type", None) != "MESH":
            continue
        o.data.materials.clear()
        o.data.materials.append(mat)
        for mod in [m for m in o.modifiers if m.name == "toon-outline"]:
            o.modifiers.remove(mod)
        if outline > 0:
            add_outline(o, outline)
    return mat


def make_toon(objects, outline: float = 0.012):
    """
    Turn the materials already on these meshes into toon materials of their colours, and
    give each mesh an ink line. For models made the plain way that a cartoon should show.
    """
    for obj in objects:
        if obj.type != "MESH":
            continue
        mats = obj.data.materials
        for i, mat in enumerate(list(mats)):
            if mat is None or mat.name.startswith(("toon", "flat")):
                continue
            rgba = tuple(mat.diffuse_color)
            if mat.use_nodes:
                shader = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if shader and not shader.inputs["Base Color"].is_linked:
                    rgba = tuple(shader.inputs["Base Color"].default_value)
            mats[i] = toon_material(rgba)
        if outline > 0 and not any(m.name == "toon-outline" for m in obj.modifiers):
            add_outline(obj, outline)


# ---------- Grades ----------

# Each grade as a 3x3 matrix on the picture's colours, then a tint the result is pulled toward.
GRADES = {
    "none": None,
    "sepia": {"matrix": ((0.393, 0.769, 0.189), (0.349, 0.686, 0.168), (0.272, 0.534, 0.131)), "lift": 0.04, "contrast": 0.92},
    "mono": {"matrix": ((0.2126, 0.7152, 0.0722),) * 3, "lift": 0.02, "contrast": 1.08},
    "faded": {"matrix": ((0.72, 0.22, 0.06), (0.12, 0.8, 0.08), (0.1, 0.2, 0.7)), "lift": 0.1, "contrast": 0.82},
    "warm": {"matrix": ((1.08, 0.04, 0.0), (0.02, 1.0, 0.0), (0.0, 0.02, 0.86)), "lift": 0.0, "contrast": 1.0},
    "cool": {"matrix": ((0.88, 0.02, 0.04), (0.0, 0.98, 0.06), (0.0, 0.06, 1.1)), "lift": 0.0, "contrast": 1.0},
    "night": {"matrix": ((0.3, 0.2, 0.05), (0.15, 0.4, 0.1), (0.15, 0.3, 0.75)), "lift": 0.02, "contrast": 0.95},
}
GRADE_WORDS = {
    "sepia": "brown old-photograph tones, for a flashback or the past",
    "mono": "black and white",
    "faded": "washed-out, faded colour, for a memory",
    "warm": "warmer, golden",
    "cool": "colder, blue",
    "night": "dark and blue, for night",
}


def apply_grade(file: str, grade: str, strength: float = 1.0, vignette: float = 0.0) -> None:
    """Change the colours of one rendered picture in place."""
    import numpy as np

    spec = GRADES.get(grade)
    if spec is None and vignette <= 0:
        return
    image = bpy.data.images.load(file, check_existing=False)
    try:
        w, h = image.size
        channels = image.channels
        pixels = np.empty(w * h * channels, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        px = pixels.reshape(h, w, channels)
        rgb = px[:, :, :3]
        if spec is not None:
            graded = rgb @ np.array(spec["matrix"], dtype=np.float32).T
            graded = (graded - 0.5) * spec["contrast"] + 0.5 + spec["lift"]
            rgb = rgb + (np.clip(graded, 0.0, 1.0) - rgb) * max(0.0, min(1.0, strength))
        if vignette > 0:
            ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
            d = np.sqrt(((xs / w) - 0.5) ** 2 + ((ys / h) - 0.5) ** 2) / 0.7071
            rgb = rgb * (1.0 - vignette * np.clip(d - 0.35, 0.0, 1.0)[:, :, None] ** 1.5 * 1.6)
        px[:, :, :3] = np.clip(rgb, 0.0, 1.0)
        image.pixels.foreach_set(px.reshape(-1))
        image.filepath_raw = file
        image.file_format = "PNG"
        image.save()
    finally:
        bpy.data.images.remove(image)
