"""Draws a small sample cast as Grease Pencil files, for trying story mode and for the tests:

    python make_sample_cast.py <folder>

writes pip.blend and bo.blend (two characters) and meadow.blend (a set). Each character is
built the way the studio reads one best: one Grease Pencil object, a layer per body part,
and a drawing per keyframe on the layers that swap (Mouth, Eyes, ArmR). It also carries two
saved animations, "Wave" and "Bounce".

The mouth drawings sit on frames 1 to 9 of the layer "Mouth", in the order of the nine
mouth shapes lip-sync uses: X (rest), A (closed), B (teeth), C (open), D (wide open),
E (round), F (pucker), G (teeth on lip), H (tongue).
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

import bpy

MOUTHS = "XABCDEFGH"


def srgb(hex_colour: str, alpha: float = 1.0):
    text = hex_colour.lstrip("#")
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4  # noqa: E731
    return (*(lin(int(text[i : i + 2], 16) / 255) for i in (0, 2, 4)), alpha)


class Pen:
    """Draws closed shapes and lines into a Grease Pencil object, in the XZ plane that a 2D camera looks at."""

    def __init__(self, name: str):
        self.data = bpy.data.grease_pencils.new(name)
        self.obj = bpy.data.objects.new(name, self.data)
        bpy.context.scene.collection.objects.link(self.obj)
        self._materials: dict[str, int] = {}
        self._fills: dict[int, bool] = {}
        self._lines: dict[int, bool] = {}

    def material(self, name: str, line: str | None, fill: str | None) -> int:
        if name in self._materials:
            return self._materials[name]
        mat = bpy.data.materials.new(f"{self.data.name}-{name}")
        bpy.data.materials.create_gpencil_data(mat)
        gp = mat.grease_pencil
        if line:
            gp.color = srgb(line)
        if fill:
            gp.fill_color = srgb(fill)
        self.data.materials.append(mat)
        self._materials[name] = len(self.data.materials) - 1
        self._fills[self._materials[name]] = fill is not None
        self._lines[self._materials[name]] = line is not None
        return self._materials[name]

    def layer(self, name: str):
        layer = self.data.layers.new(name)
        # Flat colour, as drawn: scene lights do not shade it.
        layer.use_lights = False
        return layer

    def stroke(self, drawing, points, material: int, closed: bool = True, width: float = 0.02):
        drawing.add_strokes([len(points)])
        stroke = drawing.strokes[len(drawing.strokes) - 1]
        stroke.cyclic = closed
        stroke.material_index = material
        # Since Blender 5.3 a stroke says for itself whether it has a line and a fill.
        if self._fills[material] and closed:
            stroke.fill_id = len(drawing.strokes)
            stroke.fill_opacity = 1.0
        stroke.hide_stroke = not self._lines[material]
        for point, (x, z) in zip(stroke.points, points):
            point.position = (x, 0.0, z)
            point.radius = width
            point.opacity = 1.0
        return stroke


def ellipse(cx: float, cz: float, rx: float, rz: float, n: int = 28, start: float = 0.0, end: float = math.tau):
    return [(cx + rx * math.cos(start + (end - start) * i / n), cz + rz * math.sin(start + (end - start) * i / n)) for i in range(n + (0 if end - start >= math.tau - 1e-6 else 1))]


def box(cx: float, cz: float, w: float, h: float):
    return [(cx - w / 2, cz - h / 2), (cx + w / 2, cz - h / 2), (cx + w / 2, cz + h / 2), (cx - w / 2, cz + h / 2)]


def mouth_shapes(pen: Pen, layer, cx: float, cz: float, s: float, dark: int, line: int, teeth: int, tongue: int):
    """The nine mouth drawings, on frames 1 to 9."""
    for number, shape in enumerate(MOUTHS, start=1):
        d = layer.frames.new(number).drawing
        if shape == "X":  # at rest: a small relaxed line
            pen.stroke(d, [(cx - 0.10 * s, cz), (cx, cz - 0.015 * s), (cx + 0.10 * s, cz)], line, closed=False, width=0.018 * s)
        elif shape == "A":  # closed, for P, B, M
            pen.stroke(d, [(cx - 0.13 * s, cz), (cx + 0.13 * s, cz)], line, closed=False, width=0.022 * s)
        elif shape == "B":  # slightly open, teeth together
            pen.stroke(d, ellipse(cx, cz, 0.14 * s, 0.05 * s), dark)
            pen.stroke(d, box(cx, cz, 0.20 * s, 0.045 * s), teeth)
        elif shape == "C":  # open
            pen.stroke(d, ellipse(cx, cz, 0.13 * s, 0.09 * s), dark)
            pen.stroke(d, box(cx, cz + 0.055 * s, 0.16 * s, 0.03 * s), teeth)
        elif shape == "D":  # wide open
            pen.stroke(d, ellipse(cx, cz, 0.15 * s, 0.15 * s), dark)
            pen.stroke(d, box(cx, cz + 0.10 * s, 0.17 * s, 0.035 * s), teeth)
            pen.stroke(d, ellipse(cx, cz - 0.09 * s, 0.08 * s, 0.04 * s), tongue)
        elif shape == "E":  # rounded
            pen.stroke(d, ellipse(cx, cz, 0.09 * s, 0.10 * s), dark)
        elif shape == "F":  # puckered, for OO and W
            pen.stroke(d, ellipse(cx, cz, 0.05 * s, 0.06 * s), dark)
        elif shape == "G":  # top teeth on the lower lip, for F and V
            pen.stroke(d, ellipse(cx, cz, 0.12 * s, 0.045 * s), dark)
            pen.stroke(d, box(cx, cz + 0.02 * s, 0.15 * s, 0.035 * s), teeth)
            pen.stroke(d, [(cx - 0.12 * s, cz - 0.03 * s), (cx + 0.12 * s, cz - 0.03 * s)], line, closed=False, width=0.018 * s)
        elif shape == "H":  # tongue up, for L
            pen.stroke(d, ellipse(cx, cz, 0.12 * s, 0.10 * s), dark)
            pen.stroke(d, ellipse(cx, cz + 0.03 * s, 0.06 * s, 0.05 * s), tongue)


def key_layer(data, layer_name: str, prop: str, keys: list[tuple[int, tuple]]):
    layer = data.layers[layer_name]
    for frame, value in keys:
        setattr(layer, prop, value)
        layer.keyframe_insert(prop, frame=frame)


def save_action(data, name: str):
    """Keep what was just keyed as a named action, and leave the character without animation."""
    action = data.animation_data.action
    action.name = name
    action.use_fake_user = True
    data.animation_data.action = None


def character(name: str, body: str, accent: str, tall: float = 1.0) -> bpy.types.Object:
    pen = Pen(name)
    ink = "#1F2937"
    line = pen.material("line", ink, None)
    skin = pen.material("body", ink, body)
    shirt = pen.material("accent", ink, accent)
    white = pen.material("white", ink, "#FFFFFF")
    dark = pen.material("dark", None, "#3B1220")
    teeth = pen.material("teeth", None, "#FFFFFF")
    tongue = pen.material("tongue", None, "#F87171")
    pupil = pen.material("pupil", None, ink)
    h = tall

    legs = pen.layer("Legs").frames.new(1).drawing
    pen.stroke(legs, box(-0.18, 0.25 * h, 0.16, 0.5 * h), skin)
    pen.stroke(legs, box(0.18, 0.25 * h, 0.16, 0.5 * h), skin)
    pen.stroke(legs, ellipse(-0.22, 0.04, 0.17, 0.07), shirt)
    pen.stroke(legs, ellipse(0.22, 0.04, 0.17, 0.07), shirt)

    arm_l = pen.layer("ArmL").frames.new(1).drawing
    pen.stroke(arm_l, box(-0.52, 0.85 * h, 0.14, 0.55), skin)

    torso = pen.layer("Body").frames.new(1).drawing
    pen.stroke(torso, ellipse(0, 0.95 * h, 0.42, 0.52 * h), shirt)

    # The right arm swaps between three drawings: down, pointing, raised.
    arm_r = pen.layer("ArmR")
    pen.stroke(arm_r.frames.new(1).drawing, box(0.52, 0.85 * h, 0.14, 0.55), skin)
    pen.stroke(arm_r.frames.new(2).drawing, box(0.72, 1.12 * h, 0.55, 0.14), skin)
    pen.stroke(arm_r.frames.new(3).drawing, [(0.42, 1.15 * h), (0.56, 1.10 * h), (0.80, 1.72 * h), (0.66, 1.77 * h)], skin)

    head_z = 1.78 * h
    head = pen.layer("Head").frames.new(1).drawing
    pen.stroke(head, ellipse(0, head_z, 0.46, 0.44), skin)

    # Eyes: open, half shut, shut, happy, surprised.
    eyes = pen.layer("Eyes")
    for number, kind in enumerate(["open", "half", "shut", "happy", "surprised"], start=1):
        d = eyes.frames.new(number).drawing
        for side in (-1, 1):
            x = side * 0.17
            z = head_z + 0.08
            if kind == "open":
                pen.stroke(d, ellipse(x, z, 0.085, 0.10), white)
                pen.stroke(d, ellipse(x + 0.02, z, 0.04, 0.05), pupil)
            elif kind == "half":
                pen.stroke(d, ellipse(x, z, 0.085, 0.05), white)
                pen.stroke(d, ellipse(x + 0.02, z, 0.04, 0.035), pupil)
            elif kind == "shut":
                pen.stroke(d, [(x - 0.085, z), (x + 0.085, z)], line, closed=False)
            elif kind == "happy":
                pen.stroke(d, ellipse(x, z - 0.03, 0.085, 0.07, n=10, start=0, end=math.pi), line, closed=False)
            else:
                pen.stroke(d, ellipse(x, z, 0.10, 0.13), white)
                pen.stroke(d, ellipse(x, z, 0.03, 0.04), pupil)

    mouth_shapes(pen, pen.layer("Mouth"), 0.0, head_z - 0.17, 1.0, dark, line, teeth, tongue)

    # Two saved animations, as a person would make them: keys on layer transforms.
    data = pen.data
    key_layer(data, "ArmR", "rotation", [(0, (0, 0, 0)), (6, (0, -0.35, 0)), (12, (0, 0.35, 0)), (18, (0, -0.35, 0)), (24, (0, 0, 0))])
    save_action(data, "Wave")
    for part in ("Head", "Eyes", "Mouth", "Body", "ArmL", "ArmR"):
        key_layer(data, part, "translation", [(0, (0, 0, 0)), (6, (0, 0, 0.12)), (12, (0, 0, 0))])
    save_action(data, "Bounce")
    for layer in data.layers:
        layer.translation = (0, 0, 0)
        layer.rotation = (0, 0, 0)
    return pen.obj


def meadow() -> None:
    pen = Pen("Meadow")
    sky = pen.material("sky", None, "#BAE6FD")
    sun = pen.material("sun", None, "#FDE68A")
    far = pen.material("hills-far", None, "#86EFAC")
    near = pen.material("hills-near", None, "#4ADE80")
    ground = pen.material("ground", None, "#22C55E")
    trunk = pen.material("trunk", None, "#92400E")
    leaves = pen.material("leaves", "#166534", "#16A34A")

    d = pen.layer("Sky").frames.new(1).drawing
    pen.stroke(d, box(0, 4.5, 24, 13), sky)
    pen.stroke(d, ellipse(5.5, 6.6, 0.8, 0.8), sun)
    d = pen.layer("Hills").frames.new(1).drawing
    pen.stroke(d, ellipse(-5, 0.6, 7, 2.6), far)
    pen.stroke(d, ellipse(5, 0.4, 8, 2.2), far)
    pen.stroke(d, ellipse(0, 0.2, 6, 1.6), near)
    d = pen.layer("Ground").frames.new(1).drawing
    pen.stroke(d, box(0, -1.6, 24, 3.6), ground)
    d = pen.layer("Tree").frames.new(1).drawing
    pen.stroke(d, box(-5.2, 1.2, 0.4, 2.4), trunk)
    pen.stroke(d, ellipse(-5.2, 3.0, 1.4, 1.3), leaves)

    # Named places where characters stand: empties called spot.<name>.
    for name, x in (("left", -3.0), ("centre", 0.0), ("right", 3.0)):
        spot = bpy.data.objects.new(f"spot.{name}", None)
        spot.location = (x, 0, 0)
        spot.empty_display_size = 0.3
        bpy.context.scene.collection.objects.link(spot)


def save(path: Path) -> None:
    bpy.context.scene.render.fps = 24
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def main(folder: str) -> None:
    out = Path(folder)
    out.mkdir(parents=True, exist_ok=True)
    for name, body, accent, tall in (("Pip", "#FDBA74", "#38BDF8", 1.0), ("Bo", "#C4B5FD", "#F472B6", 1.25)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        character(name, body, accent, tall)
        save(out / f"{name.lower()}.blend")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    meadow()
    save(out / "meadow.blend")
    print(f"Wrote pip.blend, bo.blend and meadow.blend to {out}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
