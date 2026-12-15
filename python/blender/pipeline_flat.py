"""What a Blender scene draws flat things with: words, shapes, arrows, charts, graphs,
equations and pictures, so that a whole video can be made in Blender, not only its 3D
scenes.

The Studio object of pipeline_blender has every call here. A scene that is a diagram or
a title rather than a 3D set starts with `s.flat()`: the camera then looks straight at
the frame, without perspective, and every call takes places on screen the way the spec's
overlays do, as fractions of the frame from the top left: (0, 0) is the top left corner,
(1, 1) the bottom right, (0.5, 0.5) the centre. Sizes of words and round things are
shares of the frame's height; widths of boxes and charts are shares of its width, heights
shares of its height.

Flat things are drawn in the video's colours exactly as chosen: they glow with their own
colour, so lights and shadows do not change them. The same calls work in a 3D scene too,
where they are lit like everything else and placed with `location=` in metres.
"""

from __future__ import annotations

import hashlib
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

# A Blender font is a file. These are the files the studio's fonts are kept in on Windows, macOS and Linux.
_FONT_FILES = {
    "inter": (["Inter-Regular", "Inter_18pt-Regular", "InterVariable", "Inter", "Inter-Medium"], ["Inter-Bold", "Inter_18pt-Bold", "Inter-SemiBold", "InterVariable", "Inter"]),
    "arial": (["arial", "Arial", "LiberationSans-Regular"], ["arialbd", "Arial Bold", "LiberationSans-Bold"]),
    "segoeui": (["segoeui", "Segoe UI"], ["segoeuib", "Segoe UI Bold"]),
    "verdana": (["verdana", "Verdana", "DejaVuSans"], ["verdanab", "Verdana Bold", "DejaVuSans-Bold"]),
    "trebuchetms": (["trebuc", "Trebuchet MS"], ["trebucbd", "Trebuchet MS Bold"]),
    "georgia": (["georgia", "Georgia", "DejaVuSerif"], ["georgiab", "Georgia Bold", "DejaVuSerif-Bold"]),
    "timesnewroman": (["times", "Times New Roman", "LiberationSerif-Regular"], ["timesbd", "Times New Roman Bold", "LiberationSerif-Bold"]),
    "couriernew": (["cour", "Courier New", "LiberationMono-Regular"], ["courbd", "Courier New Bold", "LiberationMono-Bold"]),
    "comicsansms": (["comic", "Comic Sans MS"], ["comicbd", "Comic Sans MS Bold"]),
    "impact": (["impact", "Impact"], ["impact", "Impact"]),
}
_FONT_EXTS = (".ttf", ".otf", ".TTF", ".OTF")


def _font_dirs() -> list[Path]:
    dirs: list[Path] = []
    if sys.platform == "win32":
        dirs.append(Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts")
        if os.environ.get("LOCALAPPDATA"):
            dirs.append(Path(os.environ["LOCALAPPDATA"]) / "Microsoft" / "Windows" / "Fonts")
    elif sys.platform == "darwin":
        dirs += [Path.home() / "Library" / "Fonts", Path("/Library/Fonts"), Path("/System/Library/Fonts"), Path("/System/Library/Fonts/Supplemental")]
    else:
        dirs += [Path.home() / ".local" / "share" / "fonts", Path.home() / ".fonts", Path("/usr/local/share/fonts"), Path("/usr/share/fonts")]
    return [d for d in dirs if d.is_dir()]


_font_index: dict[str, Path] | None = None


def _all_fonts() -> dict[str, Path]:
    """Every font file on this computer, by its name without the extension, in lower case."""
    global _font_index
    if _font_index is None:
        _font_index = {}
        for folder in _font_dirs():
            for root, _dirs, files in os.walk(folder):
                for name in files:
                    if name.endswith(_FONT_EXTS):
                        _font_index.setdefault(Path(name).stem.lower(), Path(root) / name)
    return _font_index


def find_font(family: str, bold: bool = False) -> Path | None:
    """The file of a font family on this computer, such as "Inter" or "Georgia", or None."""
    key = re.sub(r"[^a-z0-9]", "", family.lower())
    files = _all_fonts()
    regular, heavy = _FONT_FILES.get(key, ([], []))
    for stem in (heavy if bold else regular):
        found = files.get(stem.lower())
        if found:
            return found
    # Any other family: a file named after it, the bold or regular one first.
    squashed = {re.sub(r"[^a-z0-9]", "", stem): path for stem, path in files.items()}
    for suffix in (["bold", "bd", "b", "semibold"] if bold else ["regular", "", "medium", "book"]):
        if key + suffix in squashed:
            return squashed[key + suffix]
    if shutil.which("fc-match"):
        try:
            out = subprocess.run(["fc-match", "-f", "%{file}|%{family}", f"{family}:{'bold' if bold else 'regular'}"], capture_output=True, text=True, timeout=10).stdout
            file, _, matched = out.partition("|")
            if file and key in re.sub(r"[^a-z0-9]", "", matched.lower()):
                return Path(file)
        except (OSError, subprocess.SubprocessError):
            pass
    return None


# ---------- Equations ----------

def latex_available() -> bool:
    """Whether equations can be typeset here: LaTeX and dvisvgm are installed, and the studio has not switched them off."""
    if os.environ.get("STUDIO_BLENDER_LATEX") == "off":
        return False
    return bool(shutil.which("latex")) and bool(shutil.which("dvisvgm"))


def typeset(tex: str) -> tuple[Path | None, str]:
    """
    A LaTeX expression as an SVG file whose glyphs are paths, kept between runs. Returns the
    file, or None with what went wrong.
    """
    digest = hashlib.sha1(tex.encode("utf8")).hexdigest()[:16]
    folder = Path(tempfile.gettempdir()) / "studio-blender-tex"
    folder.mkdir(parents=True, exist_ok=True)
    svg = folder / f"{digest}.svg"
    if svg.exists() and svg.stat().st_size > 0:
        return svg, ""
    work = Path(tempfile.mkdtemp(prefix="tex-", dir=folder))
    (work / "eq.tex").write_text(
        "\\documentclass{article}\n\\usepackage{amsmath}\n\\usepackage{amssymb}\n\\pagestyle{empty}\n\\begin{document}\n"
        f"$\\displaystyle {tex}$\n\\end{{document}}\n",
        encoding="utf8",
    )
    try:
        run = subprocess.run(["latex", "-interaction=nonstopmode", "-halt-on-error", "eq.tex"], cwd=work, capture_output=True, text=True, timeout=120)
        if run.returncode != 0 or not (work / "eq.dvi").exists():
            error = next((line[2:].strip() for line in run.stdout.splitlines() if line.startswith("! ")), "LaTeX could not typeset it")
            return None, error
        run = subprocess.run(["dvisvgm", "--no-fonts", "--exact-bbox", "eq.dvi", "-o", "eq.svg"], cwd=work, capture_output=True, text=True, timeout=120)
        if run.returncode != 0 or not (work / "eq.svg").exists():
            return None, "dvisvgm could not turn it into a drawing"
        shutil.move(str(work / "eq.svg"), str(svg))
        return svg, ""
    except (OSError, subprocess.SubprocessError) as err:
        return None, str(err)
    finally:
        shutil.rmtree(work, ignore_errors=True)


# The same plain-text stand-in Manim scenes show when LaTeX is not installed (see python/manim/pipeline_manim.py).
_SYMBOLS = {
    "times": "×", "cdot": "·", "div": "÷", "pm": "±", "mp": "∓", "leq": "≤", "le": "≤", "geq": "≥", "ge": "≥", "neq": "≠", "ne": "≠",
    "approx": "≈", "equiv": "≡", "sim": "~", "propto": "∝", "to": "→", "rightarrow": "→", "leftarrow": "←", "Rightarrow": "⇒",
    "Leftarrow": "⇐", "leftrightarrow": "↔", "implies": "⇒", "iff": "⇔", "infty": "∞", "partial": "∂", "nabla": "∇", "sum": "Σ",
    "prod": "Π", "int": "∫", "angle": "∠", "triangle": "△", "circ": "°", "degree": "°", "ldots": "…", "cdots": "…", "dots": "…",
    "in": "∈", "notin": "∉", "subset": "⊂", "cup": "∪", "cap": "∩", "forall": "∀", "exists": "∃", "perp": "⊥", "parallel": "∥",
    "alpha": "α", "beta": "β", "gamma": "γ", "delta": "δ", "epsilon": "ε", "varepsilon": "ε", "zeta": "ζ", "eta": "η", "theta": "θ",
    "iota": "ι", "kappa": "κ", "lambda": "λ", "mu": "μ", "nu": "ν", "xi": "ξ", "pi": "π", "rho": "ρ", "sigma": "σ", "tau": "τ",
    "upsilon": "υ", "phi": "φ", "varphi": "φ", "chi": "χ", "psi": "ψ", "omega": "ω", "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ",
    "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ", "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω", "quad": "  ", "qquad": "    ",
    "left": "", "right": "", "displaystyle": "", "limits": "", "big": "", "Big": "", "bigg": "", "Bigg": "",
}
_SUPER = str.maketrans("0123456789+-=()ni", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ")
_SUB = str.maketrans("0123456789+-=()aeoxhklmnpst", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₕₖₗₘₙₚₛₜ")
_WRAPPERS = ("text", "mathrm", "mathbf", "mathit", "mathsf", "mathtt", "textbf", "textit", "textrm", "operatorname", "boldsymbol", "mathbb", "mathcal", "vec", "hat", "bar", "overline", "underline")


def _group(text: str, start: int) -> tuple[str, int]:
    while start < len(text) and text[start] == " ":
        start += 1
    if start >= len(text):
        return "", start
    if text[start] == "{":
        depth = 0
        for i in range(start, len(text)):
            if text[i] == "{":
                depth += 1
            elif text[i] == "}":
                depth -= 1
                if depth == 0:
                    return text[start + 1 : i], i + 1
        return text[start + 1 :], len(text)
    if text[start] == "\\":
        match = re.match(r"\\[A-Za-z]+|\\.", text[start:])
        end = start + (match.end() if match else 1)
        return text[start:end], end
    return text[start], start + 1


def _wrap(text: str) -> str:
    return f"({text})" if re.search(r"[+\-−/ ]", text.strip()) and not re.fullmatch(r"\(.*\)", text.strip()) else text


def _script(text: str, table: dict, marker: str) -> str:
    converted = text.translate(table)
    if all(ch not in text or ch in "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₕₖₗₘₙₚₛₜ" for ch in converted) and text:
        return converted
    return f"{marker}{_wrap(text)}"


def to_plain(tex: str) -> str:
    """A LaTeX expression as plain text with Unicode symbols: what is shown when LaTeX is not installed."""
    out: list[str] = []
    i = 0
    while i < len(tex):
        ch = tex[i]
        if ch == "\\":
            match = re.match(r"\\([A-Za-z]+)", tex[i:])
            if not match:
                nxt = tex[i + 1] if i + 1 < len(tex) else ""
                out.append(" " if nxt in "\\,;:! " else nxt)
                i += 2
                continue
            name = match.group(1)
            i += match.end()
            if name in ("frac", "dfrac", "tfrac"):
                top, i = _group(tex, i)
                bottom, i = _group(tex, i)
                out.append(f"{_wrap(to_plain(top))}/{_wrap(to_plain(bottom))}")
            elif name == "sqrt":
                inner, i = _group(tex, i)
                plain = to_plain(inner)
                out.append(f"√{plain}" if len(plain) == 1 else f"√({plain})")
            elif name in _WRAPPERS:
                inner, i = _group(tex, i)
                out.append(to_plain(inner))
            elif name in ("begin", "end"):
                _, i = _group(tex, i)
            elif name in _SYMBOLS:
                out.append(_SYMBOLS[name])
            else:
                out.append(name)
        elif ch in "^_":
            inner, i = _group(tex, i + 1)
            out.append(_script(to_plain(inner), _SUPER if ch == "^" else _SUB, ch))
        elif ch == "{":
            inner, i = _group(tex, i)
            out.append(to_plain(inner))
        elif ch in "}&$":
            i += 1
        elif ch == "~":
            out.append(" ")
            i += 1
        else:
            out.append(ch)
            i += 1
    return re.sub(r" {3,}", "  ", "".join(out)).strip(" ") or " "


# ---------- Charts ----------

class Axes:
    """A pair of axes drawn by s.axes(). point() turns a value into a place on screen; plot() draws a function."""

    def __init__(self, studio, root, at, w, h, x_range, y_range):
        self.s = studio
        self.root = root
        self.at, self.w, self.h = at, w, h
        self.x_range, self.y_range = x_range, y_range

    def point(self, x: float, y: float) -> tuple[float, float]:
        """Where the value (x, y) is on screen, as fractions of the frame for any other call."""
        (x0, x1), (y0, y1) = self.x_range[:2], self.y_range[:2]
        left, bottom = self.at[0] - self.w / 2, self.at[1] + self.h / 2
        return (left + (x - x0) / (x1 - x0) * self.w, bottom - (y - y0) / (y1 - y0) * self.h)

    def plot(self, fn, colour="accent", width: float = 0.008, samples: int = 120, x_range=None, name: str = "plot"):
        """Draw y = fn(x) over the axes as a line, clipped to the axes. Show it with s.show(curve, "<cue>", how="draw")."""
        x0, x1 = (x_range or self.x_range)[:2]
        y0, y1 = sorted(self.y_range[:2])
        points = []
        for i in range(samples + 1):
            x = x0 + (x1 - x0) * i / samples
            try:
                y = float(fn(x))
            except (ValueError, ZeroDivisionError, OverflowError):
                continue
            if math.isfinite(y) and y0 - 1e-9 <= y <= y1 + 1e-9:
                points.append(self.point(x, y))
        if len(points) < 2:
            raise ValueError("The function has fewer than two points inside the axes. Widen y_range or change x_range.")
        curve = self.s.path(points, colour=colour, width=width, name=name)
        curve.parent = self.root
        return curve

    def dot(self, x: float, y: float, colour="accent", r: float = 0.012, name: str = "dot"):
        """A dot at the value (x, y)."""
        obj = self.s.circle(self.point(x, y), r=r, colour=colour, name=name)
        obj.parent = self.root
        return obj


class Chart:
    """What s.bar_chart() and s.pie_chart() return: the whole chart (root) and its pieces, in order."""

    def __init__(self, root, pieces, labels, values, kind: str):
        self.kind = kind
        self.root = root
        self.pieces = pieces
        self.labels = labels
        self.values = values


class FlatKit:
    """The calls for flat things. Mixed into the Studio object of pipeline_blender."""

    # The frame's short side, in Blender units, when the camera is flat.
    SHORT_SIDE = 9.0

    def _kit_init(self):
        self._flat = False
        self._layer = 0
        self._per_frame: list = []
        self.warnings: list[str] = []
        self._fonts: dict[tuple, object] = {}
        self._plain_equations: list[str] = []
        short = min(self.width, self.height)
        self.frame_w = self.SHORT_SIDE * self.width / short
        self.frame_h = self.SHORT_SIDE * self.height / short

    # ---------- The flat camera ----------

    def flat(self, colour="background"):
        """
        Make this a flat scene: the camera looks straight at the frame without perspective,
        and places are fractions of the frame from the top left. Call it first.
        """
        self._flat = True
        cam = self.camera
        for c in list(cam.constraints):
            cam.constraints.remove(c)
        cam.data.type = "ORTHO"
        cam.data.sensor_fit = "AUTO"
        cam.data.ortho_scale = max(self.frame_w, self.frame_h)
        cam.data.clip_start = 0.1
        cam.data.clip_end = 200
        cam.location = (0, -50, 0)
        cam.rotation_euler = (math.radians(90), 0, 0)
        self.background(colour)
        return cam

    def place(self, x: float, y: float, depth: float | None = None) -> Vector:
        """A place on screen (fractions of the frame from the top left) as a point in Blender, on the flat stage."""
        return Vector(((x - 0.5) * self.frame_w, self._next_layer() if depth is None else depth, (0.5 - y) * self.frame_h))

    def _next_layer(self) -> float:
        # Each new flat thing sits a hair closer to the camera, so what is made later is drawn on top.
        self._layer += 1
        return -0.002 * self._layer

    def pan(self, at, centre=(0.5, 0.5), zoom: float = 1.0, ease: str = "smooth"):
        """Move a flat camera: at a moment, look at a place on screen, zoomed in `zoom` times. Two pans make it travel."""
        if not self._flat:
            raise RuntimeError("s.pan() moves the flat camera. Call s.flat() first, or use s.shot() in a 3D scene.")
        x = (centre[0] - 0.5) * self.frame_w
        z = (0.5 - centre[1]) * self.frame_h
        frame = self.key(self.camera, "location", at, (x, -50, z), ease)
        self.camera.data.ortho_scale = max(self.frame_w, self.frame_h) / max(zoom, 0.05)
        self.camera.data.keyframe_insert("ortho_scale", frame=frame)
        return frame

    # ---------- Materials ----------

    def flat_material(self, colour="primary", alpha: float = 1.0, name: str | None = None):
        """
        A material that shows its colour exactly, unlit, and can fade and be wiped on: what
        every flat thing is drawn with.
        """
        self._materials += 1
        mat = bpy.data.materials.new(name or f"flat-{self._materials}")
        mat.use_nodes = True
        rgba = self.colour(colour)
        mat.diffuse_color = rgba
        try:
            mat.surface_render_method = "BLENDED"
        except (AttributeError, TypeError):
            pass
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        nodes.clear()
        out = nodes.new("ShaderNodeOutputMaterial")
        emit = nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = rgba
        emit.inputs["Strength"].default_value = 1.0
        clear = nodes.new("ShaderNodeBsdfTransparent")
        mix = nodes.new("ShaderNodeMixShader")
        # How much shows: its alpha times how far it has been wiped on.
        a = nodes.new("ShaderNodeValue")
        a.name = a.label = "studio-alpha"
        a.outputs[0].default_value = alpha * rgba[3]
        reveal = nodes.new("ShaderNodeValue")
        reveal.name = reveal.label = "studio-reveal"
        reveal.outputs[0].default_value = 1.0
        coords = nodes.new("ShaderNodeTexCoord")
        split = nodes.new("ShaderNodeSeparateXYZ")
        # edge = clamp((reveal * 1.06 - x) / 0.06): 0 before the wipe has reached a point, 1 after.
        grow = nodes.new("ShaderNodeMath")
        grow.operation = "MULTIPLY"
        grow.inputs[1].default_value = 1.06
        ahead = nodes.new("ShaderNodeMath")
        ahead.operation = "SUBTRACT"
        soft = nodes.new("ShaderNodeMath")
        soft.operation = "DIVIDE"
        soft.use_clamp = True
        soft.inputs[1].default_value = 0.06
        both = nodes.new("ShaderNodeMath")
        both.operation = "MULTIPLY"
        both.use_clamp = True
        links.new(coords.outputs["Generated"], split.inputs[0])
        links.new(reveal.outputs[0], grow.inputs[0])
        links.new(grow.outputs[0], ahead.inputs[0])
        links.new(split.outputs[0], ahead.inputs[1])
        links.new(ahead.outputs[0], soft.inputs[0])
        links.new(soft.outputs[0], both.inputs[0])
        links.new(a.outputs[0], both.inputs[1])
        links.new(both.outputs[0], mix.inputs[0])
        links.new(clear.outputs[0], mix.inputs[1])
        links.new(emit.outputs[0], mix.inputs[2])
        links.new(mix.outputs[0], out.inputs["Surface"])
        return mat

    def _surface(self, colour, alpha: float = 1.0, **lit):
        return self.flat_material(colour, alpha) if self._flat or lit.pop("flat", False) else self.material(colour, **lit)

    def _give(self, obj, mat):
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        return obj

    def _link(self, obj, parent=None):
        self.scene.collection.objects.link(obj)
        if parent is not None:
            obj.parent = parent
        return obj

    def group(self, name: str = "group", at=None, location=None):
        """An empty object to hang several things under, so they move, grow and fade as one."""
        empty = bpy.data.objects.new(name, None)
        empty.empty_display_size = 0.2
        if location is not None:
            empty.location = location
        elif at is not None:
            empty.location = self.place(*at, depth=0)
        return self._link(empty)

    # ---------- Words ----------

    def _font(self, family: str | None, bold: bool):
        family = family or self.data["style"].get("fontFamily") or "Inter"
        key = (family, bold)
        if key not in self._fonts:
            file = find_font(family, bold) or (find_font(family, False) if bold else None)
            if file is None:
                self.warnings.append(f'The font "{family}" was not found on this computer, so Blender\'s own font is used. Install it, or choose a font this computer has.')
                self._fonts[key] = None
            else:
                self._fonts[key] = bpy.data.fonts.load(str(file), check_existing=True)
        return self._fonts[key]

    def text(
        self,
        body: str,
        at=(0.5, 0.5),
        size: float = 0.07,
        colour="text",
        align: str = "center",
        valign: str = "center",
        bold: bool = False,
        font: str | None = None,
        width: float | None = None,
        line_height: float = 1.1,
        depth: float = 0.0,
        location=None,
        name: str = "text",
    ):
        """
        Words on screen, in the video's font. `size` is the height of a line as a share of
        the frame's height: 0.05 a label, 0.07 a sentence, 0.11 a title. `align` is "left",
        "center" or "right" about `at`; `width` (a share of the frame's width) wraps long
        lines. `depth` gives the letters thickness, for a 3D scene.
        """
        curve = bpy.data.curves.new(name, "FONT")
        curve.body = body
        loaded = self._font(font, bold)
        if loaded is not None:
            curve.font = loaded
            curve.font_bold = loaded
        curve.size = size * self.frame_h if location is None else size
        curve.space_line = line_height
        curve.align_x = {"left": "LEFT", "center": "CENTER", "centre": "CENTER", "right": "RIGHT", "justify": "JUSTIFY"}[align]
        curve.align_y = {"top": "TOP", "center": "CENTER", "centre": "CENTER", "bottom": "BOTTOM", "baseline": "BOTTOM_BASELINE"}[valign]
        if width is not None:
            box = curve.text_boxes[0]
            box.width = width * self.frame_w
            box.x = {"LEFT": 0, "CENTER": -box.width / 2, "RIGHT": -box.width, "JUSTIFY": 0}[curve.align_x]
        curve.extrude = depth * (self.frame_h if location is None else 1)
        obj = bpy.data.objects.new(name, curve)
        obj.location = self.place(*at) if location is None else location
        obj.rotation_euler = (math.radians(90), 0, 0)
        self._give(obj, self._surface(colour))
        return self._link(obj)

    def count(self, obj, start, end, to: float, frm: float = 0.0, fmt: str = "{:,.0f}", ease: str = "smooth"):
        """
        Make a text object count from `frm` to `to` between two moments. `fmt` writes the
        number: "{:,.0f}" gives 12,000; "{:.1f}%" gives 37.5%; "${:,.0f}" gives $1,200.
        """
        first, last = self.frame(start), self.frame(end)
        if last <= first:
            last = min(self.last, first + 1)
        smooth = ease == "smooth"

        def show(frame: int):
            t = min(1.0, max(0.0, (frame - first) / max(1, last - first)))
            if smooth:
                t = t * t * (3 - 2 * t)
            obj.data.body = fmt.format(frm + (to - frm) * t)

        self._on_frame(show)
        return obj

    def _on_frame(self, fn):
        if not self._per_frame:
            calls = self._per_frame

            def handler(scene, *_):
                for call in calls:
                    call(scene.frame_current)

            bpy.app.handlers.frame_change_pre.append(handler)
        self._per_frame.append(fn)
        fn(self.scene.frame_current)

    # ---------- Equations ----------

    def equation(self, tex: str, at=(0.5, 0.5), size: float = 0.08, colour="text", align: str = "center", location=None, name: str = "equation"):
        """
        A LaTeX expression such as r"E = mc^2" or r"\\frac{a}{b}", typeset by LaTeX and drawn
        as curves. `size` is the height of a line of it, as for s.text(). Where LaTeX is not
        installed it is shown as plain text in the video's font, and scene_check says so.
        """
        file, why = typeset(tex) if latex_available() else (None, "")
        if file is None:
            if why:
                raise ValueError(f"LaTeX could not typeset {tex!r}: {why}")
            if tex not in self._plain_equations:
                self._plain_equations.append(tex)
                self.warnings.append(f'LaTeX is not installed on this computer, so the equation "{tex}" is shown as plain text: "{to_plain(tex)}". Install LaTeX (MiKTeX on Windows) to have it typeset.')
            return self.text(to_plain(tex), at=at, size=size, colour=colour, align=align, location=location, name=name)
        before = set(bpy.data.objects)
        bpy.ops.import_curve.svg(filepath=str(file))
        made = [o for o in bpy.data.objects if o not in before]
        # The importer puts what it reads in a collection of its own; the scene keeps one tree.
        for obj in made:
            for col in list(obj.users_collection):
                col.objects.unlink(obj)
        for col in [c for c in bpy.data.collections if c.name.startswith(file.name)]:
            bpy.data.collections.remove(col)
        root = bpy.data.objects.new(name, None)
        self._link(root)
        mat = self._surface(colour)
        for obj in made:
            self._link(obj, root)
            if obj.type == "CURVE":
                self._give(obj, mat)
        # Scale it so that one line of the formula (10pt, LaTeX's own size) is `size` high, and put it in place.
        low, high = self._bounds(root)
        drawn = max(high.y - low.y, 1e-6)
        height_pt = _svg_height_pt(file) or 10.0
        unit = (size * self.frame_h if location is None else size) / 10.0
        scale = unit * height_pt / drawn
        root.scale = (scale, scale, scale)
        root.rotation_euler = (math.radians(90), 0, 0)
        bpy.context.view_layer.update()
        low, high = self._bounds(root)
        target = self.place(*at) if location is None else Vector(location)
        dx = {"left": target.x - low.x, "right": target.x - high.x}.get(align, target.x - (low.x + high.x) / 2)
        root.location = (dx, target.y, target.z - (low.z + high.z) / 2)
        return root

    # ---------- Shapes ----------

    def _mesh(self, name: str, points, location, colour, alpha: float = 1.0, parent=None):
        """A flat shape from a ring of points (x, z) around its own centre."""
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(x, 0, z) for x, z in points], [], [list(range(len(points)))])
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        obj.location = location
        self._give(obj, self._surface(colour, alpha))
        return self._link(obj, parent)

    def _size(self, w: float | None = None, h: float | None = None):
        return (w or 0) * self.frame_w, (h or 0) * self.frame_h

    def box(self, at=(0.5, 0.5), w: float = 0.3, h: float = 0.2, colour="surface", radius: float = 0.02, outline=None, stroke: float = 0.006, alpha: float = 1.0, name: str = "box"):
        """
        A rectangle centred on `at`, `w` of the frame's width and `h` of its height, with
        corners rounded by `radius` (a share of the frame's height). `outline` draws its
        edge in a second colour.
        """
        W, H = self._size(w, h)
        r = min(radius * self.frame_h, W / 2, H / 2)
        pts = _rounded_rect(W, H, r)
        obj = self._mesh(name, pts, self.place(*at), colour, alpha)
        if outline:
            edge = self._stroke(f"{name}-edge", [(x, z) for x, z in pts], obj.location + Vector((0, -0.001, 0)), outline, stroke, cyclic=True)
            edge.parent = obj
            edge.location = (0, -0.001, 0)
        return obj

    def circle(self, at=(0.5, 0.5), r: float = 0.08, colour="primary", outline=None, stroke: float = 0.006, alpha: float = 1.0, name: str = "circle"):
        """A disc centred on `at`, of radius `r` (a share of the frame's height)."""
        R = r * self.frame_h
        pts = [(R * math.cos(t), R * math.sin(t)) for t in (math.tau * i / 72 for i in range(72))]
        obj = self._mesh(name, pts, self.place(*at), colour, alpha)
        if outline:
            edge = self._stroke(f"{name}-edge", pts, obj.location, outline, stroke, cyclic=True)
            edge.parent = obj
            edge.location = (0, -0.001, 0)
        return obj

    def ring(self, at=(0.5, 0.5), r: float = 0.08, colour="primary", stroke: float = 0.008, name: str = "ring"):
        """A circle's outline only. Show it with how="draw" to have it drawn round."""
        R = r * self.frame_h
        pts = [(R * math.cos(t), R * math.sin(t)) for t in (math.pi / 2 - math.tau * i / 96 for i in range(97))]
        return self._stroke(name, pts, self.place(*at), colour, stroke)

    def polygon(self, points, colour="primary", alpha: float = 1.0, name: str = "polygon"):
        """A filled shape through places on screen, in order."""
        world = [self.place(*p, depth=0) for p in points]
        centre = sum(world, Vector()) / len(world)
        obj = self._mesh(name, [(p.x - centre.x, p.z - centre.z) for p in world], Vector((centre.x, self._next_layer(), centre.z)), colour, alpha)
        return obj

    def _stroke(self, name, points, location, colour, width: float, cyclic: bool = False, smooth: bool = False):
        """A line of `width` (a share of the frame's height) through points (x, z) around `location`."""
        curve = bpy.data.curves.new(name, "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = width * self.frame_h / 2
        curve.bevel_resolution = 2
        curve.use_fill_caps = True
        spline = curve.splines.new("POLY")
        spline.points.add(len(points) - 1)
        for p, (x, z) in zip(spline.points, points):
            p.co = (x, 0, z, 1)
        spline.use_cyclic_u = cyclic
        obj = bpy.data.objects.new(name, curve)
        obj.location = location
        self._give(obj, self._surface(colour))
        return self._link(obj)

    def line(self, a, b, colour="text", width: float = 0.006, name: str = "line"):
        """A straight line between two places on screen."""
        return self.path([a, b], colour=colour, width=width, name=name)

    def path(self, points, colour="text", width: float = 0.006, cyclic: bool = False, name: str = "path"):
        """A line through several places on screen, in order. Show it with how="draw" to have it drawn along its length."""
        world = [self.place(*p, depth=0) for p in points]
        origin = world[0]
        return self._stroke(name, [(p.x - origin.x, p.z - origin.z) for p in world], Vector((origin.x, self._next_layer(), origin.z)), colour, width, cyclic)

    def arrow(self, a, b, colour="accent", width: float = 0.008, head: float = 0.03, bend: float = 0.0, name: str = "arrow"):
        """
        An arrow from `a` to `b`, places on screen. `bend` curves it: a share of its length,
        to the left of the way it points when positive. Show it with how="draw".
        """
        pa, pb = self.place(*a, depth=0), self.place(*b, depth=0)
        length = (pb - pa).length
        if length < 1e-6:
            raise ValueError("An arrow needs two different places.")
        direction = (pb - pa) / length
        normal = Vector((-direction.z, 0, direction.x))
        H = head * self.frame_h
        tip_base = pb - direction * H * 0.9
        if bend:
            mid = (pa + tip_base) / 2 + normal * bend * length
            pts = [(1 - t) ** 2 * pa + 2 * (1 - t) * t * mid + t * t * tip_base for t in (i / 24 for i in range(25))]
            direction = (pb - pts[-2]).normalized()
            normal = Vector((-direction.z, 0, direction.x))
        else:
            pts = [pa, tip_base]
        root = self.group(name)
        root.location = (pa.x, self._next_layer(), pa.z)
        shaft = self._stroke(f"{name}-shaft", [(p.x - pa.x, p.z - pa.z) for p in pts], root.location.copy(), colour, width)
        shaft.parent = root
        shaft.location = (0, 0, 0)
        tri = [pb, pb - direction * H + normal * H * 0.55, pb - direction * H - normal * H * 0.55]
        tip = self._mesh(f"{name}-head", [(p.x - pb.x, p.z - pb.z) for p in tri], Vector((pb.x - pa.x, -0.001, pb.z - pa.z)), colour, parent=root)
        root["studio_arrow"] = True
        return root

    def image(self, asset_id: str, at=(0.5, 0.5), height: float = 0.6, location=None, name: str | None = None):
        """
        One of the video's pictures (or the first frame onward of one of its video clips),
        listed under "assets" in the spec, on a flat card `height` of the frame's height tall.
        """
        asset = self._assets.get(asset_id)
        if not asset:
            known = ", ".join(sorted(self._assets)) or "none"
            raise KeyError(f'The spec does not list an asset with the id "{asset_id}". Listed: {known}. Add its id to "assets" in the spec.')
        file = Path(asset["file"])
        movie = file.suffix.lower() in (".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v")
        img = bpy.data.images.load(str(file), check_existing=True)
        if movie:
            img.source = "MOVIE"
        w, h = img.size[:2] if img.size[0] else (16, 9)
        H = height * self.frame_h if location is None else height
        W = H * w / max(h, 1)
        mesh = bpy.data.meshes.new(name or asset_id)
        mesh.from_pydata([(-W / 2, 0, -H / 2), (W / 2, 0, -H / 2), (W / 2, 0, H / 2), (-W / 2, 0, H / 2)], [], [[0, 1, 2, 3]])
        uv = mesh.uv_layers.new()
        for loop, co in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
            loop.uv = co
        obj = bpy.data.objects.new(name or asset_id, mesh)
        obj.location = self.place(*at) if location is None else location
        mat = self.flat_material("text", name=f"picture-{asset_id}")
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = img
        if movie:
            tex.image_user.frame_duration = max(1, img.frame_duration)
            tex.image_user.frame_start = 0
            tex.image_user.use_auto_refresh = True
        links.new(tex.outputs["Color"], next(n for n in nodes if n.type == "EMISSION").inputs["Color"])
        self._give(obj, mat)
        return self._link(obj)

    # ---------- Charts and graphs ----------

    def bar_chart(
        self,
        values,
        labels=None,
        at=(0.5, 0.55),
        w: float = 0.6,
        h: float = 0.5,
        colour="primary",
        highlight: int | None = None,
        show_values: bool = True,
        fmt: str = "{:,.0f}",
        label_size: float = 0.045,
        gap: float = 0.35,
        max_value: float | None = None,
        name: str = "bars",
    ):
        """
        A bar chart centred on `at`, `w` of the frame's width and `h` of its height,
        labels under the bars and values above. `highlight` is the index of the one bar
        drawn in the accent colour. Returns a Chart: grow the bars with s.grow(chart, "<cue>").
        """
        values = [float(v) for v in values]
        top = max_value or max(max(values), 1e-9)
        W, H = self._size(w, h)
        root = self.group(name, at=at)
        root.location.y = self._next_layer()
        n = len(values)
        slot = W / n
        bar_w = slot * (1 - gap)
        base_z = -H / 2
        pieces, texts = [], []
        for i, v in enumerate(values):
            x = -W / 2 + slot * (i + 0.5)
            bh = max(H * 0.82 * v / top, 1e-4)
            mesh = bpy.data.meshes.new(f"{name}-{i}")
            mesh.from_pydata([(-bar_w / 2, 0, 0), (bar_w / 2, 0, 0), (bar_w / 2, 0, bh), (-bar_w / 2, 0, bh)], [], [[0, 1, 2, 3]])
            bar = bpy.data.objects.new(f"{name}-{i}", mesh)
            bar.location = (x, 0, base_z)
            self._give(bar, self._surface("accent" if i == highlight else colour))
            self._link(bar, root)
            pieces.append(bar)
            group = []
            if show_values:
                t = self.text(fmt.format(v), size=label_size, colour="text", bold=True, valign="bottom", name=f"{name}-value-{i}")
                t.parent, t.location = root, (x, -0.001, base_z + bh + 0.03 * self.frame_h)
                group.append(t)
            if labels:
                t = self.text(str(labels[i]), size=label_size, colour="text", valign="top", name=f"{name}-label-{i}")
                t.parent, t.location = root, (x, -0.001, base_z - 0.025 * self.frame_h)
                group.append(t)
            texts.append(group)
        axis = self._stroke(f"{name}-axis", [(-W / 2, 0), (W / 2, 0)], Vector(), "text", 0.004)
        axis.parent, axis.location = root, (0, -0.0005, base_z)
        return Chart(root, pieces, texts, values, "bars")

    def pie_chart(self, values, labels=None, at=(0.5, 0.5), r: float = 0.3, colours=None, fmt: str = "{:.0f}%", label_size: float = 0.045, name: str = "pie"):
        """
        A pie chart of the values, centred on `at` with radius `r` (a share of the frame's
        height), starting at the top and going clockwise. Each slice is labelled with its
        share, and its label when given. Returns a Chart: grow the slices with s.grow().
        """
        values = [float(v) for v in values]
        total = sum(values) or 1.0
        R = r * self.frame_h
        colours = colours or ["primary", "accent", "secondary", "surface", "text"]
        root = self.group(name, at=at)
        root.location.y = self._next_layer()
        pieces, texts = [], []
        start = math.pi / 2
        for i, v in enumerate(values):
            sweep = math.tau * v / total
            steps = max(2, int(48 * v / total) + 2)
            pts = [(0.0, 0.0)] + [(R * math.cos(start - sweep * k / steps), R * math.sin(start - sweep * k / steps)) for k in range(steps + 1)]
            wedge = self._mesh(f"{name}-{i}", pts, Vector((0, 0, 0)), colours[i % len(colours)], parent=root)
            pieces.append(wedge)
            mid = start - sweep / 2
            words = fmt.format(100 * v / total) + (f"\n{labels[i]}" if labels else "")
            t = self.text(words, size=label_size, colour="text", bold=True, name=f"{name}-label-{i}")
            t.parent, t.location = root, (math.cos(mid) * R * 1.28, -0.002, math.sin(mid) * R * 1.28)
            texts.append([t])
            start -= sweep
        return Chart(root, pieces, texts, values, "pie")

    def line_chart(self, values, labels=None, at=(0.5, 0.55), w: float = 0.6, h: float = 0.45, colour="accent", width: float = 0.008, dots: bool = True, label_size: float = 0.04, min_value: float | None = None, max_value: float | None = None, name: str = "line-chart"):
        """
        A line through the values from left to right, on a base line, with the labels
        under their points. Returns (axes, line): show the line with how="draw".
        """
        values = [float(v) for v in values]
        low = min(values) if min_value is None else min_value
        high = max(values) if max_value is None else max_value
        pad = (high - low) * 0.1 or 1.0
        axes = self.axes(at=at, w=w, h=h, x_range=(0, max(1, len(values) - 1)), y_range=(low - pad if min_value is None else low, high + pad if max_value is None else high), ticks=False, name=name)
        line = self.path([axes.point(i, v) for i, v in enumerate(values)], colour=colour, width=width, name=f"{name}-line")
        line.parent = axes.root
        line.matrix_parent_inverse = axes.root.matrix_world.inverted()
        if dots:
            for i, v in enumerate(values):
                axes.dot(i, v, colour=colour, r=width * 1.6)
        if labels:
            for i, label in enumerate(labels):
                x, y = axes.point(i, axes.y_range[0])
                self.text(str(label), at=(x, y + 0.03), size=label_size, valign="top", name=f"{name}-label-{i}")
        return axes, line

    def axes(self, at=(0.5, 0.55), w: float = 0.6, h: float = 0.5, x_range=(0, 10), y_range=(0, 10), colour="text", ticks: bool = True, x_label: str | None = None, y_label: str | None = None, label_size: float = 0.04, name: str = "axes"):
        """
        Two axes, `w` of the frame's width and `h` of its height, centred on `at`, for
        values from x_range and y_range. Returns Axes: axes.point(x, y) is where a value is
        on screen, axes.plot(fn) draws a function, axes.dot(x, y) marks a point.
        """
        root = self.group(name, at=(0.5, 0.5))
        root.location = (0, self._next_layer(), 0)
        ax = Axes(self, root, at, w, h, x_range, y_range)
        (x0, x1), (y0, y1) = x_range[:2], y_range[:2]
        origin_x = min(max(0, x0), x1)
        origin_y = min(max(0, y0), y1)
        for a, b in ((ax.point(x0, origin_y), ax.point(x1, origin_y)), (ax.point(origin_x, y0), ax.point(origin_x, y1))):
            self.path([a, b], colour=colour, width=0.004, name=f"{name}-axis").parent = root
        if ticks:
            for value in _ticks(x0, x1):
                px, py = ax.point(value, origin_y)
                self.text(_num(value), at=(px, py + 0.02), size=label_size * 0.8, colour=colour, valign="top", name=f"{name}-x-{value}").parent = root
            for value in _ticks(y0, y1):
                if value == origin_y and origin_x == x0:
                    continue
                px, py = ax.point(origin_x, value)
                self.text(_num(value), at=(px - 0.012, py), size=label_size * 0.8, colour=colour, align="right", name=f"{name}-y-{value}").parent = root
        if x_label:
            px, py = ax.point(x1, origin_y)
            self.text(x_label, at=(px, py + (0.06 if ticks else 0.025)), size=label_size, colour=colour, align="right", valign="top", name=f"{name}-x-label").parent = root
        if y_label:
            px, py = ax.point(origin_x, y1)
            self.text(y_label, at=(px, py - 0.025), size=label_size, colour=colour, align="left", valign="bottom", name=f"{name}-y-label").parent = root
        return ax

    # ---------- Showing and hiding ----------

    def _flat_nodes(self, obj, label: str):
        found = []
        for o in [obj, *obj.children_recursive]:
            for slot in getattr(getattr(o, "data", None), "materials", None) or []:
                if slot and slot.use_nodes and slot.node_tree.nodes.get(label):
                    node = slot.node_tree.nodes[label]
                    if node not in found:
                        found.append(node)
        return found

    def _own_materials(self, obj):
        """Give each thing under obj a material of its own, so fading one does not fade another drawn in the same colour."""
        for o in [obj, *obj.children_recursive]:
            mats = getattr(getattr(o, "data", None), "materials", None)
            if not mats:
                continue
            for i, mat in enumerate(mats):
                if mat and mat.users > 1:
                    mats[i] = mat.copy()

    def fade(self, obj, at, to: float, over: float = 0.4, frm: float | None = None):
        """Fade a flat thing (and everything under it) to an opacity from 0 to 1, over `over` seconds from a moment."""
        self._own_materials(obj)
        nodes = self._flat_nodes(obj, "studio-alpha")
        if not nodes:
            raise ValueError("Only flat things fade: things made with s.text(), s.box(), s.equation() and the other flat calls, or a material from s.flat_material().")
        first = self.frame(at)
        last = min(self.last, first + max(1, round(over * self.fps)))
        for node in nodes:
            socket = node.outputs[0]
            if frm is not None:
                socket.default_value = frm
            if first > 0 and frm is not None:
                socket.keyframe_insert("default_value", frame=0)
            socket.keyframe_insert("default_value", frame=first)
            socket.default_value = to
            socket.keyframe_insert("default_value", frame=last)
        return last

    def show(self, obj, at, how: str = "fade", over: float = 0.5):
        """
        Hidden until a moment, then shown over `over` seconds. `how`:
        "fade" fades in; "grow" grows from nothing; "rise" fades in moving up;
        "write" wipes it on from left to right (words and equations);
        "draw" draws a line, a path, a ring or an arrow along its length.
        Works on a group too, which shows everything under it at once.
        """
        first = self.frame(at)
        if how == "grow":
            return self.appear(obj, first, over=over, scale=obj.scale[0])
        if how == "rise":
            z = obj.location.z
            self.key(obj, "location", first, (obj.location.x, obj.location.y, z - 0.04 * self.frame_h))
            self.key(obj, "location", min(self.last, first + round(over * self.fps)), (obj.location.x, obj.location.y, z))
            return self.fade(obj, first, 1.0, over, frm=0.0)
        if how == "fade":
            return self.fade(obj, first, 1.0, over, frm=0.0)
        if how == "write":
            self._own_materials(obj)
            nodes = self._flat_nodes(obj, "studio-reveal")
            if not nodes:
                raise ValueError('how="write" works on flat things: s.text(), s.equation() and the flat shapes.')
            last = min(self.last, first + max(1, round(over * self.fps)))
            for node in nodes:
                socket = node.outputs[0]
                socket.default_value = 0.0
                if first > 0:
                    socket.keyframe_insert("default_value", frame=0)
                socket.keyframe_insert("default_value", frame=first)
                socket.default_value = 1.0
                socket.keyframe_insert("default_value", frame=last)
            return last
        if how == "draw":
            curves = [o for o in [obj, *obj.children_recursive] if o.type == "CURVE" and o.data.bevel_depth > 0]
            if not curves:
                raise ValueError('how="draw" draws lines: s.line(), s.path(), s.ring(), s.arrow() and axes.plot().')
            last = min(self.last, first + max(1, round(over * self.fps)))
            for curve in curves:
                data = curve.data
                data.bevel_factor_end = 0.0
                if first > 0:
                    data.keyframe_insert("bevel_factor_end", frame=0)
                data.keyframe_insert("bevel_factor_end", frame=first)
                data.bevel_factor_end = 1.0
                data.keyframe_insert("bevel_factor_end", frame=last)
            # An arrow's head lands as its shaft arrives.
            for part in [o for o in obj.children_recursive if o.type == "MESH"]:
                self.appear(part, max(first, last - round(0.15 * self.fps)), over=0.15)
            return last
        raise ValueError('how is "fade", "grow", "rise", "write" or "draw".')

    def hide(self, obj, at, how: str = "fade", over: float = 0.4):
        """Take a thing away at a moment: "fade" fades it out, "shrink" shrinks it to nothing."""
        first = self.frame(at)
        last = min(self.last, first + max(1, round(over * self.fps)))
        if how == "shrink":
            self.key(obj, "scale", first, tuple(obj.scale))
            self.key(obj, "scale", last, (0.0001, 0.0001, 0.0001))
            return last
        return self.fade(obj, first, 0.0, over)

    def grow(self, chart: Chart, at, over: float = 0.6, stagger: float = 0.12):
        """
        Grow a chart's pieces in, one after another: bars rise from the base line, slices
        open from the centre. Their labels fade in as each one lands. `at` is one moment, or
        a list with a moment for each piece.
        """
        moments = at if isinstance(at, (list, tuple)) else [self.frame(at) + round(i * stagger * self.fps) for i in range(len(chart.pieces))]
        for piece, labels, moment in zip(chart.pieces, chart.labels, moments):
            first = self.frame(moment)
            last = min(self.last, first + max(1, round(over * self.fps)))
            start = (1, 1, 0.0001) if chart.kind == "bars" else (0.0001,) * 3
            if first > 0:
                self.key(piece, "scale", 0, start, "hold")
            self.key(piece, "scale", first, start)
            self.key(piece, "scale", last, (1, 1, 1))
            for label in labels:
                self.fade(label, last - round(0.1 * self.fps), 1.0, 0.3, frm=0.0)
        return chart


def _rounded_rect(W: float, H: float, r: float, steps: int = 8):
    if r <= 1e-6:
        return [(-W / 2, -H / 2), (W / 2, -H / 2), (W / 2, H / 2), (-W / 2, H / 2)]
    pts = []
    for cx, cz, start in ((W / 2 - r, -H / 2 + r, -90), (W / 2 - r, H / 2 - r, 0), (-W / 2 + r, H / 2 - r, 90), (-W / 2 + r, -H / 2 + r, 180)):
        for k in range(steps + 1):
            t = math.radians(start + 90 * k / steps)
            pts.append((cx + r * math.cos(t), cz + r * math.sin(t)))
    return pts


def _ticks(a: float, b: float, most: int = 6):
    span = abs(b - a) or 1.0
    raw = span / most
    step = 10 ** math.floor(math.log10(raw))
    for m in (1, 2, 2.5, 5, 10):
        if raw <= m * step:
            step *= m
            break
    lo, hi = min(a, b), max(a, b)
    v = math.ceil(lo / step) * step
    out = []
    while v <= hi + 1e-9:
        out.append(round(v, 10))
        v += step
    return out


def _num(v: float) -> str:
    return f"{v:g}"


def _svg_height_pt(file: Path) -> float | None:
    head = file.read_text(encoding="utf8", errors="ignore")[:2000]
    match = re.search(r'height=["\']([\d.]+)pt["\']', head)
    return float(match.group(1)) if match else None
