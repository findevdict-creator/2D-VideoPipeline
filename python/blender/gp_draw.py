"""Grease Pencil cast members that Claude draws: the helper behind a drawing's build(d).

A drawing is a Python file with one function, build(d). It draws one character, prop or
set as flat Grease Pencil shapes, layer by layer, in the plane a cartoon shot's camera looks
at. The studio runs it in an empty Blender file, saves the result as a .blend file, and from
then on it is a cast member like any the person drew: it has a card, a sheet of pictures,
and waits for the person's approval before a shot may use it.

    def build(d):
        skin = d.paint("skin", fill="#F2C29B")
        coat = d.paint("coat", fill=d.colours.get("primary", "#2563EB"))
        body = d.layer("Body")
        body.shape([(-0.35, 0.5), (0.35, 0.5), (0.3, 1.3), (-0.3, 1.3)], coat, smooth=True)
        head = d.layer("Head")
        head.ellipse(0, 1.7, 0.36, 0.38, skin)
        arm = d.layer("ArmR")
        arm.box(0.42, 0.95, 0.12, 0.5, skin, round=0.06)
        with arm.look("wave"):
            arm.shape([(0.35, 1.2), (0.47, 1.15), (0.75, 1.7), (0.63, 1.75)], skin)
        d.face(eyes=[(-0.13, 1.76), (0.13, 1.76)], eye=0.07, mouth=(0.0, 1.56), mouth_width=0.2)

The rules of the picture are those of the stage (python/blender/CARTOON.md): x runs left to
right, z is up, one unit is a metre. A character stands with its feet on z = 0, centred on
x = 0, and faces right as drawn unless the card says otherwise. Layers are stacked in the
order they are made: the first is at the back.

See DRAWING.md for the whole of it.
"""

from __future__ import annotations

import math
from contextlib import contextmanager

import bpy

MOUTHS = "XABCDEFGH"
EXPRESSIONS = ("happy", "surprised", "angry", "sad")
DEFAULT_INK = "#1F2937"


def srgb(hex_colour: str, alpha: float = 1.0):
    text = hex_colour.strip().lstrip("#")
    if len(text) == 3:
        text = "".join(c * 2 for c in text)
    if len(text) != 6 or any(c not in "0123456789abcdefABCDEF" for c in text):
        raise ValueError(f'"{hex_colour}" is not a colour. Give one as "#RRGGBB".')
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4  # noqa: E731
    return (*(lin(int(text[i : i + 2], 16) / 255) for i in (0, 2, 4)), alpha)


def ellipse_points(cx: float, cz: float, rx: float, rz: float, n: int = 32, start: float = 0.0, end: float = math.tau):
    whole = end - start >= math.tau - 1e-6
    count = n if whole else n + 1
    return [(cx + rx * math.cos(start + (end - start) * i / n), cz + rz * math.sin(start + (end - start) * i / n)) for i in range(count)]


def box_points(cx: float, cz: float, w: float, h: float, round_: float = 0.0):
    if round_ <= 0:
        return [(cx - w / 2, cz - h / 2), (cx + w / 2, cz - h / 2), (cx + w / 2, cz + h / 2), (cx - w / 2, cz + h / 2)]
    r = min(round_, w / 2, h / 2)
    out = []
    for (x, z, a0) in ((cx + w / 2 - r, cz - h / 2 + r, -math.pi / 2), (cx + w / 2 - r, cz + h / 2 - r, 0.0), (cx - w / 2 + r, cz + h / 2 - r, math.pi / 2), (cx - w / 2 + r, cz - h / 2 + r, math.pi)):
        out += [(x + r * math.cos(a0 + (math.pi / 2) * i / 6), z + r * math.sin(a0 + (math.pi / 2) * i / 6)) for i in range(7)]
    return out


def smooth_points(points, closed: bool, steps: int = 6):
    """A Catmull-Rom curve through the points: the corners of a polygon become a smooth outline."""
    pts = list(points)
    if len(pts) < 3:
        return pts
    out = []
    n = len(pts)
    last = n if closed else n - 1
    for i in range(last):
        p0 = pts[(i - 1) % n] if closed or i > 0 else pts[0]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed or i + 2 < n else pts[-1]
        for k in range(steps):
            t = k / steps
            t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)))
    if not closed:
        out.append(pts[-1])
    return out


def _mirror(points):
    return [(-x, z) for x, z in reversed(points)]


class Paint:
    """A colour to draw with: an outline, a fill, or both. Made with d.paint()."""

    def __init__(self, index: int, name: str, line: str | None, fill: str | None):
        self.index = index
        self.name = name
        self.line = line
        self.fill = fill

    def __repr__(self) -> str:
        return f"Paint({self.name!r})"


class Layer:
    """One layer of the drawing: a body part. Its first drawing is what it shows normally;
    `with layer.look("name"):` draws another one that a shot can switch to by that name."""

    def __init__(self, sketch: "Sketch", layer):
        self._sketch = sketch
        self._layer = layer
        self.name = layer.name
        self._frame = 1
        self._drawings: dict[int, object] = {}
        self._drawing(1)

    def _drawing(self, number: int):
        if number not in self._drawings:
            self._drawings[number] = self._layer.frames.new(number).drawing
        return self._drawings[number]

    @contextmanager
    def look(self, name: str):
        """Draw another version of this layer, as the look `name`: a pose of an arm, a frown on the brows."""
        clean = self._sketch._look_name(name)
        number = max(self._drawings) + 1
        self._drawing(number)
        self._sketch._looks.setdefault(clean, {})[self.name] = number
        before = self._frame
        self._frame = number
        try:
            yield self
        finally:
            self._frame = before

    # ---- Shapes ----

    def _stroke(self, points, paint: Paint | None, closed: bool, width: float | None, mirror: bool):
        sk = self._sketch
        paint = paint or sk.ink_paint
        if not isinstance(paint, Paint):
            raise TypeError("A shape is drawn with a paint made by d.paint(), such as skin = d.paint(\"skin\", fill=\"#F2C29B\").")
        pts = [(float(x), float(z)) for x, z in points]
        if len(pts) < 2:
            raise ValueError("A shape needs at least two points.")
        for group in (pts, _mirror(pts)) if mirror else (pts,):
            sk._add_stroke(self._drawing(self._frame), group, paint, closed, sk.line_width if width is None else width)
        return self

    def shape(self, points, paint: Paint | None = None, smooth: bool = False, width: float | None = None, mirror: bool = False):
        """A closed shape through the points, filled with the paint. `smooth` rounds its corners into a curve. `mirror` also draws its mirror image across x = 0."""
        pts = smooth_points(points, True) if smooth else list(points)
        return self._stroke(pts, paint, True, width, mirror)

    def ellipse(self, cx: float, cz: float, rx: float, rz: float, paint: Paint | None = None, width: float | None = None, mirror: bool = False):
        return self._stroke(ellipse_points(cx, cz, rx, rz), paint, True, width, mirror)

    def circle(self, cx: float, cz: float, r: float, paint: Paint | None = None, width: float | None = None, mirror: bool = False):
        return self.ellipse(cx, cz, r, r, paint, width, mirror)

    def box(self, cx: float, cz: float, w: float, h: float, paint: Paint | None = None, round: float = 0.0, width: float | None = None, mirror: bool = False):  # noqa: A002
        """A rectangle centred on (cx, cz). `round` is the radius of its corners."""
        return self._stroke(box_points(cx, cz, w, h, round), paint, True, width, mirror)

    def arc(self, cx: float, cz: float, rx: float, rz: float, start: float, end: float, paint: Paint | None = None, width: float | None = None, mirror: bool = False):
        """An open curve along an ellipse, from angle `start` to `end` in degrees (0 is to the right, 90 is up)."""
        return self._stroke(ellipse_points(cx, cz, rx, rz, 16, math.radians(start), math.radians(end)), paint, False, width, mirror)

    def line(self, points, paint: Paint | None = None, width: float | None = None, smooth: bool = False, mirror: bool = False):
        """An open line through the points, in the paint's outline colour (the ink when no paint is given)."""
        pts = smooth_points(points, False) if smooth else list(points)
        return self._stroke(pts, paint, False, width, mirror)


class Sketch:
    """What build(d) draws with. `d.colours` is the video's palette by name, and `d.style` the name of its look."""

    def __init__(self, name: str, role: str, palette: dict | None = None, style: str = ""):
        self.name = name
        self.role = role
        self.colours = dict(palette or {})
        self.style = style
        self.ink = DEFAULT_INK
        self.line_width = 0.012
        self.facing = "right"
        self.data = bpy.data.grease_pencils.new(name)
        self.obj = bpy.data.objects.new(name, self.data)
        bpy.context.scene.collection.objects.link(self.obj)
        self._paints: dict[str, Paint] = {}
        self._layers: dict[str, Layer] = {}
        self._looks: dict[str, dict[str, int]] = {}
        self._mouth: dict | None = None
        self._blink: dict | None = None
        self._spots: list[tuple[str, float, float]] = []
        self._strokes = 0
        self._ink_paint: Paint | None = None

    # ---- Colours ----

    @property
    def ink_paint(self) -> Paint:
        if self._ink_paint is None:
            self._ink_paint = self.paint("ink", line=self.ink, fill=None)
        return self._ink_paint

    def paint(self, name: str, fill: str | None = None, line: str | None = "ink") -> Paint:
        """A colour to draw with. `fill` fills closed shapes; `line` is the outline, the ink by default, None for no outline."""
        if name in self._paints:
            return self._paints[name]
        line_colour = self.ink if line == "ink" else line
        if fill is None and line_colour is None:
            raise ValueError(f'The paint "{name}" has neither a fill nor a line, so it draws nothing.')
        mat = bpy.data.materials.new(f"{self.name}-{name}")
        bpy.data.materials.create_gpencil_data(mat)
        gp = mat.grease_pencil
        if line_colour:
            gp.color = srgb(line_colour)
        if fill:
            gp.fill_color = srgb(fill)
        self.data.materials.append(mat)
        paint = Paint(len(self.data.materials) - 1, name, line_colour, fill)
        self._paints[name] = paint
        return paint

    # ---- Layers ----

    def layer(self, name: str) -> Layer:
        """A new layer, in front of the ones before it. Name it for the part it is: Body, Head, ArmR, Hat."""
        if not isinstance(name, str) or not name.strip():
            raise ValueError("A layer needs a name, such as Body or ArmR.")
        if name in self._layers:
            return self._layers[name]
        if name in ("Eyes", "Mouth") and self.role == "character":
            raise ValueError(f'The layer "{name}" is made by d.face(), which draws the eyes and the nine mouth shapes for lip-sync. Call d.face() instead, or name your layer differently, such as "{name}Detail".')
        layer = self.data.layers.new(name)
        # Flat colour, as drawn: scene lights do not shade it.
        layer.use_lights = False
        made = Layer(self, layer)
        self._layers[name] = made
        return made

    def spot(self, name: str, x: float, z: float = 0.0) -> None:
        """For a set: a named place where a character can stand."""
        self._spots.append((name, float(x), float(z)))

    def _look_name(self, name: str) -> str:
        clean = str(name).strip().lower().replace(" ", "-")
        import re

        if not re.fullmatch(r"[a-z][a-z0-9-]{0,29}", clean):
            raise ValueError(f'"{name}" is not a usable look name. Use lower case, such as happy, wave or arm-up.')
        return clean

    def _add_stroke(self, drawing, points, paint: Paint, closed: bool, width: float):
        drawing.add_strokes([len(points)])
        stroke = drawing.strokes[len(drawing.strokes) - 1]
        stroke.cyclic = closed
        stroke.material_index = paint.index
        # Since Blender 5.3 a stroke says for itself whether it has a line and a fill.
        if paint.fill and closed:
            stroke.fill_id = len(drawing.strokes)
            stroke.fill_opacity = 1.0
        stroke.hide_stroke = not paint.line
        for point, (x, z) in zip(stroke.points, points):
            point.position = (x, 0.0, z)
            point.radius = max(0.001, float(width))
            point.opacity = 1.0
        self._strokes += 1

    # ---- The face: eyes that blink and a mouth that speaks ----

    def face(
        self,
        eyes,
        mouth,
        eye: float = 0.07,
        mouth_width: float = 0.2,
        eye_white: str = "#FFFFFF",
        pupil: str | None = None,
        mouth_inside: str = "#3B1220",
        tongue: str = "#F87171",
        expressions=EXPRESSIONS,
        look: str | None = None,
    ) -> None:
        """Draw the eyes and the mouth on two layers of their own, in front of everything drawn so far.

        `eyes` is the centre of each eye, [(x, z), ...]; `eye` their radius. `mouth` is the
        centre of the mouth and `mouth_width` its width when spoken wide. The eyes get an
        open, a half-shut and a shut drawing, for blinking, and one drawing for each of
        `expressions` (happy, surprised, angry, sad), which become looks of the same name.
        The mouth gets the nine shapes lip-sync uses, X and A to H. `look` turns the pupils
        towards "left" or "right"; it defaults to the way the figure faces.
        """
        if self._mouth is not None:
            raise ValueError("d.face() is called once.")
        if self.role != "character":
            raise ValueError("Only a character has a face that speaks. A prop or a set is drawn with layers alone.")
        centres = [(float(x), float(z)) for x, z in eyes]
        if not 1 <= len(centres) <= 4:
            raise ValueError("Give each eye's centre: eyes=[(x, z), (x, z)].")
        mx, mz = float(mouth[0]), float(mouth[1])
        ink = self.ink_paint
        white = self.paint("eye-white", fill=eye_white)
        dark = self.paint("pupil", fill=pupil or self.ink, line=None)
        inside = self.paint("mouth-inside", fill=mouth_inside, line=None)
        teeth = self.paint("teeth", fill="#FFFFFF", line=None)
        tongue_p = self.paint("tongue", fill=tongue, line=None)
        side = 1 if (look or self.facing) != "left" else -1
        lw = max(0.006, eye * 0.16)

        def blank_layer(name):
            layer = self.data.layers.new(name)
            layer.use_lights = False
            return layer

        eyes_layer = blank_layer("Eyes")
        kinds = ["open", "half", "shut", *[e for e in expressions if e in EXPRESSIONS]]
        for number, kind in enumerate(kinds, start=1):
            d = eyes_layer.frames.new(number).drawing
            for x, z in centres:
                inner = 1 if x < sum(c[0] for c in centres) / len(centres) else -1  # towards the nose
                if kind == "open":
                    self._add_stroke(d, ellipse_points(x, z, eye * 0.85, eye), white, True, lw)
                    self._add_stroke(d, ellipse_points(x + side * eye * 0.25, z - eye * 0.05, eye * 0.42, eye * 0.5), dark, True, lw)
                elif kind == "half":
                    self._add_stroke(d, ellipse_points(x, z - eye * 0.35, eye * 0.85, eye * 0.5), white, True, lw)
                    self._add_stroke(d, ellipse_points(x + side * eye * 0.25, z - eye * 0.4, eye * 0.4, eye * 0.3), dark, True, lw)
                elif kind == "shut":
                    self._add_stroke(d, ellipse_points(x, z - eye * 0.1, eye * 0.85, eye * 0.35, 12, math.pi, math.tau), ink, False, lw * 1.3)
                elif kind == "happy":
                    self._add_stroke(d, ellipse_points(x, z - eye * 0.35, eye * 0.85, eye * 0.75, 12, 0.0, math.pi), ink, False, lw * 1.3)
                elif kind == "surprised":
                    self._add_stroke(d, ellipse_points(x, z + eye * 0.1, eye * 1.0, eye * 1.2), white, True, lw)
                    self._add_stroke(d, ellipse_points(x, z + eye * 0.1, eye * 0.28, eye * 0.32), dark, True, lw)
                elif kind in ("angry", "sad"):
                    self._add_stroke(d, ellipse_points(x, z, eye * 0.85, eye), white, True, lw)
                    self._add_stroke(d, ellipse_points(x + side * eye * 0.2, z - eye * 0.15, eye * 0.42, eye * 0.48), dark, True, lw)
                    # A lid across the top of the eye, low on the inside for anger and on the outside for sadness.
                    tilt = eye * (0.55 if kind == "angry" else -0.55) * inner
                    lid = [(x - eye * 1.05, z + eye * 0.55 - tilt), (x + eye * 1.05, z + eye * 0.55 + tilt)]
                    self._add_stroke(d, lid, ink, False, lw * 1.8)
            if kind in EXPRESSIONS:
                self._looks.setdefault(kind, {})["Eyes"] = number

        s = mouth_width / 0.26
        mouth_layer = blank_layer("Mouth")
        for number, shape in enumerate(MOUTHS, start=1):
            d = mouth_layer.frames.new(number).drawing
            line_w = 0.018 * s
            if shape == "X":
                self._add_stroke(d, [(mx - 0.10 * s, mz + 0.01 * s), (mx, mz - 0.02 * s), (mx + 0.10 * s, mz + 0.01 * s)], ink, False, line_w)
            elif shape == "A":
                self._add_stroke(d, [(mx - 0.12 * s, mz), (mx + 0.12 * s, mz)], ink, False, line_w * 1.2)
            elif shape == "B":
                self._add_stroke(d, ellipse_points(mx, mz, 0.13 * s, 0.05 * s), inside, True, line_w)
                self._add_stroke(d, box_points(mx, mz, 0.19 * s, 0.045 * s), teeth, True, line_w)
            elif shape == "C":
                self._add_stroke(d, ellipse_points(mx, mz, 0.12 * s, 0.085 * s), inside, True, line_w)
                self._add_stroke(d, box_points(mx, mz + 0.05 * s, 0.15 * s, 0.03 * s), teeth, True, line_w)
            elif shape == "D":
                self._add_stroke(d, ellipse_points(mx, mz - 0.02 * s, 0.14 * s, 0.13 * s), inside, True, line_w)
                self._add_stroke(d, box_points(mx, mz + 0.07 * s, 0.16 * s, 0.03 * s), teeth, True, line_w)
                self._add_stroke(d, ellipse_points(mx, mz - 0.1 * s, 0.075 * s, 0.035 * s), tongue_p, True, line_w)
            elif shape == "E":
                self._add_stroke(d, ellipse_points(mx, mz, 0.085 * s, 0.095 * s), inside, True, line_w)
            elif shape == "F":
                self._add_stroke(d, ellipse_points(mx, mz, 0.05 * s, 0.06 * s), inside, True, line_w)
            elif shape == "G":
                self._add_stroke(d, ellipse_points(mx, mz, 0.11 * s, 0.045 * s), inside, True, line_w)
                self._add_stroke(d, box_points(mx, mz + 0.02 * s, 0.14 * s, 0.03 * s), teeth, True, line_w)
                self._add_stroke(d, [(mx - 0.11 * s, mz - 0.03 * s), (mx + 0.11 * s, mz - 0.03 * s)], ink, False, line_w)
            elif shape == "H":
                self._add_stroke(d, ellipse_points(mx, mz, 0.11 * s, 0.09 * s), inside, True, line_w)
                self._add_stroke(d, ellipse_points(mx, mz + 0.03 * s, 0.055 * s, 0.045 * s), tongue_p, True, line_w)
        self._mouth = {"layer": "Mouth", "shapes": {shape: n for n, shape in enumerate(MOUTHS, start=1)}}
        self._blink = {"layer": "Eyes", "open": 1, "shut": 3}

    # ---- When build(d) has run ----

    def _bounds(self):
        xs, zs = [], []
        for layer in self.data.layers:
            for frame in layer.frames:
                if int(frame.frame_number) != 1:
                    continue
                attr = frame.drawing.attributes.get("position")
                if attr is None or not len(attr.data):
                    continue
                flat = [0.0] * (len(attr.data) * 3)
                attr.data.foreach_get("vector", flat)
                xs += flat[0::3]
                zs += flat[2::3]
        if not xs:
            return None
        return (min(xs), min(zs), max(xs), max(zs))

    def finish(self) -> tuple[list[str], list[str], dict]:
        """Problems that stop it being saved, warnings to look at, and what the card says."""
        problems: list[str] = []
        warnings: list[str] = []
        if not self._strokes:
            return ["build(d) drew nothing. Make a layer with d.layer() and draw shapes on it."], [], {}
        box = self._bounds()
        width = box[2] - box[0] if box else 0.0
        height = box[3] - box[1] if box else 0.0
        if self.role == "character":
            if height < 0.3 or height > 8:
                problems.append(f"The character is {height:.2f} m tall. Draw it about as tall as it is meant to be on the stage, in metres: a grown person about 1.8, a child about 1.2, a small animal 0.4 to 0.8.")
            if self._mouth is None:
                warnings.append("The character has no face from d.face(), so its mouth cannot follow its lines and it does not blink.")
        if self.role != "set" and box:
            if abs(box[1]) > 0.05:
                warnings.append(f"The lowest point is at z = {box[1]:.2f}. A figure stands with its feet on z = 0.")
            centre = (box[0] + box[2]) / 2
            if abs(centre) > max(0.15, width * 0.25):
                warnings.append(f"The figure is centred on x = {centre:.2f}. Draw it centred on x = 0.")
        if self.role == "set" and width < 6:
            warnings.append(f"The set is {width:.1f} m wide. A set is a backdrop, usually 12 to 24 m wide so the camera never sees its edge.")
        for name, number_by_layer in self._looks.items():
            for layer_name, number in number_by_layer.items():
                layer = self._layers.get(layer_name)
                if layer is not None and number in layer._drawings and not len(layer._drawings[number].strokes):
                    problems.append(f'The look "{name}" draws nothing on the layer "{layer_name}". Draw its shapes inside "with {layer_name.lower()}.look("{name}"):".')
        hints = {
            "object": self.obj.name,
            "role": self.role,
            "facing": self.facing,
            "mouth": self._mouth,
            "blink": self._blink,
            "looks": self._looks,
            "size": [round(width, 3), round(height, 3)],
            "layers": [layer.name for layer in self.data.layers],
            "strokes": self._strokes,
        }
        for name, x, z in self._spots:
            spot = bpy.data.objects.new(f"spot.{name}", None)
            spot.location = (x, 0, z)
            spot.empty_display_size = 0.3
            bpy.context.scene.collection.objects.link(spot)
        return problems, warnings, hints
