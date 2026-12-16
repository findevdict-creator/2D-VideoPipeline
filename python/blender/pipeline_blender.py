"""What a Blender scene builds on.

A scene of type "blender" is a Python file, scene.py, with one function:

    def build(s):
        ...

`s` is the Studio object below. It knows the scene's length, the moment each cue is
spoken, the video's colours and the person's 3D models, and it has short ways to do the
things nearly every scene does: place a camera, light the set, move something between two
moments. Everything else is plain Blender (`bpy`).

Blender's frame number is the studio's frame number: the scene runs from frame 0 to
`s.last`, at the video's frame rate.
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

from pipeline_flat import FlatKit
from toon import GRADES, add_outline, make_toon, toon_material, toon_paint

PALETTE_KEYS = ("background", "surface", "primary", "secondary", "accent", "text")


def _linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_colour(value: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    """A hex colour such as "#38BDF8" as the linear RGBA Blender's materials take."""
    text = value.strip().lstrip("#")
    if len(text) == 3:
        text = "".join(ch * 2 for ch in text)
    if len(text) != 6:
        raise ValueError(f'"{value}" is not a hex colour such as #38BDF8')
    r, g, b = (int(text[i : i + 2], 16) / 255 for i in (0, 2, 4))
    return (_linear(r), _linear(g), _linear(b), alpha)


class Theme:
    """The video's six colours, as linear RGBA: theme.primary, theme.accent and so on."""

    def __init__(self, palette: dict[str, str]):
        self.hex = dict(palette)
        for key in PALETTE_KEYS:
            setattr(self, key, hex_colour(palette[key]))


class Studio(FlatKit):
    def __init__(self, data: dict, assets: dict[str, dict]):
        self.data = data
        self.fps: int = data["fps"]
        self.frames: int = data["durationInFrames"]
        self.last: int = self.frames - 1
        self.length: float = data["durationSec"]
        self.width: int = data["width"]
        self.height: int = data["height"]
        self.title: str = data["title"]
        self.narration: str = data["narration"]
        self.theme = Theme(data["style"]["palette"])
        # The share of the frame's height, at the bottom, that captions cover.
        self.caption_strip: float = data.get("captionSafeArea", 0)
        self._cues = data["cues"]
        self._assets = assets
        self._anchors: dict[str, object] = {}
        self._materials = 0
        # The colour grade every frame is given after it is rendered: (name, strength, vignette), or None.
        self.graded: tuple[str, float, float] | None = None
        self.scene = bpy.context.scene
        self.camera = self._make_camera()
        self.target = self._make_target()
        self._kit_init()

    # ---------- Time ----------

    def cue(self, cue_id: str, occurrence: int = 0) -> int:
        """The frame at which the narrator starts saying a cue's phrase."""
        found = [c for c in self._cues if c["id"] == cue_id]
        if not found:
            known = ", ".join(sorted({c["id"] for c in self._cues})) or "none"
            raise KeyError(f'There is no cue with the id "{cue_id}". The cues are: {known}.')
        if occurrence >= len(found):
            raise KeyError(f'The cue "{cue_id}" is spoken {len(found)} time(s), so there is no occurrence {occurrence}.')
        return int(found[occurrence]["startFrame"])

    def sec(self, seconds: float) -> int:
        """A time in seconds from the scene's start, as a frame."""
        return max(0, min(self.last, round(seconds * self.fps)))

    def frame(self, at: int | float | str) -> int:
        """A moment as a frame: a cue id, or a frame number."""
        return self.cue(at) if isinstance(at, str) else max(0, min(self.last, int(round(at))))

    # ---------- Colour and material ----------

    def colour(self, value: str | tuple, alpha: float = 1.0) -> tuple[float, float, float, float]:
        """A palette key ("accent"), a hex colour, or an RGBA tuple, as linear RGBA."""
        if isinstance(value, str):
            return hex_colour(self.theme.hex[value], alpha) if value in self.theme.hex else hex_colour(value, alpha)
        rgba = tuple(value)
        return (rgba[0], rgba[1], rgba[2], rgba[3] if len(rgba) > 3 else alpha)

    def material(self, colour: str | tuple = "primary", roughness: float = 0.55, metallic: float = 0.0, emission: float = 0.0, name: str | None = None):
        """A plain material in one of the video's colours. `emission` makes it glow."""
        self._materials += 1
        mat = bpy.data.materials.new(name or f"studio-{self._materials}")
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get("Principled BSDF")
        rgba = self.colour(colour)
        mat.diffuse_color = rgba
        if shader:
            shader.inputs["Base Color"].default_value = rgba
            shader.inputs["Roughness"].default_value = roughness
            shader.inputs["Metallic"].default_value = metallic
            if emission > 0:
                shader.inputs["Emission Color"].default_value = rgba
                shader.inputs["Emission Strength"].default_value = emission
        return mat

    def paint(self, obj, colour: str | tuple = "primary", **kwargs):
        """Give an object, and everything under it, one material."""
        mat = self.material(colour, **kwargs)
        for o in [obj, *obj.children_recursive]:
            if getattr(o.data, "materials", None) is not None:
                o.data.materials.clear()
                o.data.materials.append(mat)
        return mat

    # ---------- The cartoon look ----------

    def toon(self, colour: str | tuple = "primary", shades: int = 2, shadow: float | None = None):
        """A flat cartoon material: one colour in two (or three) bands of shade, needing no lights."""
        return toon_material(self.colour(colour), shades=shades, shadow=shadow)

    def toon_paint(self, obj, colour: str | tuple = "primary", outline: float = 0.012, shades: int = 2):
        """Give an object and everything under it a toon material and an ink outline (`outline=0` for none)."""
        return toon_paint(obj, self.colour(colour), outline=outline, shades=shades)

    def outline(self, obj, thickness: float = 0.012, colour: str | tuple | None = None):
        """An ink line around a mesh, `thickness` in metres."""
        return add_outline(obj, thickness, self.colour(colour) if colour is not None else (0.018, 0.014, 0.016, 1.0))

    def cartoon_look(self, outline: float = 0.012):
        """Turn every mesh in the scene so far into the cartoon look: toon shading of its own colour and an ink line."""
        make_toon([o for o in self.scene.objects if o.type == "MESH" and not o.name.startswith("studio-ground")], outline)

    def grade(self, name: str = "sepia", strength: float = 1.0, vignette: float = 0.0):
        """
        Change the colours of the whole scene after it is drawn: "sepia", "mono" (black and
        white), "faded", "warm", "cool" or "night". `strength` from 0 to 1; `vignette` darkens
        the corners (0.3 is gentle). For a flashback, a memory, or another time.
        """
        if name not in GRADES:
            raise ValueError(f'There is no grade "{name}". Use one of: {", ".join(GRADES)}.')
        self.graded = (name, float(strength), float(vignette))

    # ---------- The set ----------

    def background(self, colour: str | tuple = "background", strength: float = 1.0):
        """The colour behind everything. The video's background colour unless you say otherwise."""
        world = self.scene.world or bpy.data.worlds.new("studio-world")
        self.scene.world = world
        world.use_nodes = True
        node = world.node_tree.nodes.get("Background")
        if node:
            node.inputs["Color"].default_value = self.colour(colour)
            node.inputs["Strength"].default_value = strength
        return world

    def lights(self, preset: str = "studio", energy: float = 1.0):
        """Light the set: "studio" (even, soft shadows), "soft" (almost no shadows) or "dramatic" (one hard key light)."""
        presets = {
            "studio": [("key", "AREA", (4, -4, 6), 500, 5), ("fill", "AREA", (-5, -2, 3), 180, 6), ("rim", "AREA", (0, 5, 4), 250, 4)],
            "soft": [("key", "AREA", (3, -4, 7), 380, 9), ("fill", "AREA", (-4, -3, 4), 320, 9)],
            "dramatic": [("key", "SPOT", (5, -3, 6), 1800, 1), ("rim", "AREA", (-3, 4, 3), 160, 3)],
        }
        if preset not in presets:
            raise ValueError(f'There is no light preset "{preset}". Use one of: {", ".join(presets)}.')
        made = []
        for name, kind, location, watts, size in presets[preset]:
            light = bpy.data.lights.new(f"studio-{name}", kind)
            light.energy = watts * energy
            if kind == "AREA":
                light.size = size
            else:
                light.shadow_soft_size = size * 0.2
            obj = bpy.data.objects.new(f"studio-{name}", light)
            obj.location = location
            self.scene.collection.objects.link(obj)
            self._aim(obj, (0, 0, 0.5))
            made.append(obj)
        return made

    def ground(self, colour: str | tuple = "surface", size: float = 60.0, z: float = 0.0):
        """A floor that catches shadows."""
        bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
        plane = bpy.context.object
        plane.name = "studio-ground"
        self.paint(plane, colour, roughness=0.9)
        return plane

    # ---------- Models ----------

    def model(self, asset_id: str, location=(0, 0, 0), scale: float = 1.0):
        """
        Load one of the person's 3D models (a .glb, .gltf or .blend file listed under
        "assets" in the spec). Returns one empty object that everything in the file hangs
        under, so the whole model moves, turns and scales as one.
        """
        asset = self._assets.get(asset_id)
        if not asset:
            known = ", ".join(sorted(self._assets)) or "none"
            raise KeyError(f'The spec does not list an asset with the id "{asset_id}". Listed: {known}. Add its id to "assets" in the spec.')
        file = Path(asset["file"])
        before = set(bpy.data.objects)
        ext = file.suffix.lower()
        if ext in (".glb", ".gltf"):
            bpy.ops.import_scene.gltf(filepath=str(file))
        elif ext == ".blend":
            with bpy.data.libraries.load(str(file), link=False) as (source, into):
                into.objects = list(source.objects)
            for obj in into.objects:
                # A file's own cameras and lights would fight the scene's.
                if obj is not None and obj.type not in ("CAMERA", "LIGHT"):
                    self.scene.collection.objects.link(obj)
        else:
            raise ValueError(f'"{asset.get("label", asset_id)}" is a {ext or "file without an extension"}. Blender scenes load .glb, .gltf and .blend models.')
        added = [o for o in bpy.data.objects if o not in before and o.name in self.scene.collection.all_objects]
        root = bpy.data.objects.new(f"model-{asset_id}", None)
        self.scene.collection.objects.link(root)
        for obj in added:
            if obj.parent is None:
                obj.parent = root
        root.location = location
        root.scale = (scale, scale, scale)
        # A model's saved animations (NLA tracks, as the studio's own 3D assets keep them) play only when s.play() asks.
        for obj in root.children_recursive:
            if obj.animation_data:
                for track in obj.animation_data.nla_tracks:
                    track.mute = True
        return root

    def animations_of(self, root) -> list[str]:
        """The names of a loaded model's saved animations, which s.play() can play."""
        names = set()
        for obj in root.children_recursive:
            if obj.animation_data:
                names.update(track.name for track in obj.animation_data.nla_tracks)
        return sorted(names)

    def play(self, root, animation: str, at: int | float | str = 0, speed: float = 1.0):
        """
        Play one of a loaded model's saved animations, such as "Open", from a moment: a cue
        id or a frame. It plays once, at `speed` times its own pace, and the model then stays
        as the animation ends. Each animation can be played once per scene.
        """
        start = self.frame(at)
        found = False
        for obj in root.children_recursive:
            data = obj.animation_data
            if not data:
                continue
            for track in data.nla_tracks:
                if track.name != animation:
                    continue
                found = True
                track.mute = False
                for strip in track.strips:
                    # Blender 4.4 and later: a strip read from a file plays its slot only once the slot is set again.
                    slots = getattr(strip.action, "slots", None) if strip.action else None
                    if slots and len(slots):
                        strip.action_slot = strip.action_slot or slots[0]
                    length = strip.action_frame_end - strip.action_frame_start
                    # Saved animations are keyed at 30 frames a second; the scene may run at another rate.
                    strip.scale = max(0.01, (self.fps / 30.0) / max(speed, 0.01))
                    strip.frame_start = start
                    strip.frame_end = start + length * strip.scale
                    strip.extrapolation = "HOLD_FORWARD"
        if not found:
            known = ", ".join(self.animations_of(root)) or "none"
            raise KeyError(f'The model has no animation called "{animation}". Its animations: {known}.')

    def part(self, root, name: str):
        """A named part of a loaded model."""
        for obj in root.children_recursive:
            if obj.name == name or obj.name.split(".")[0] == name:
                return obj
        names = ", ".join(sorted(o.name for o in root.children_recursive)[:30])
        raise KeyError(f'The model has no part called "{name}". Its parts: {names}.')

    def size_of(self, obj) -> tuple[float, float, float]:
        """How wide, deep and tall an object is with everything under it, in metres."""
        low, high = self._bounds(obj)
        return tuple(high - low)

    def _bounds(self, obj):
        bpy.context.view_layer.update()
        points = []
        for o in [obj, *obj.children_recursive]:
            if o.type in ("MESH", "CURVE", "FONT"):
                points += [o.matrix_world @ Vector(corner) for corner in o.bound_box]
        if not points:
            return Vector(obj.matrix_world.translation), Vector(obj.matrix_world.translation)
        return (Vector((min(p[i] for p in points) for i in range(3))), Vector((max(p[i] for p in points) for i in range(3))))

    def fit(self, obj, height: float = 2.0, on_ground: bool = True):
        """Scale an object so it is `height` metres tall and, by default, stands on the ground at the centre."""
        low, high = self._bounds(obj)
        tall = max(high.z - low.z, 1e-6)
        factor = height / tall
        obj.scale = tuple(s * factor for s in obj.scale)
        low, high = self._bounds(obj)
        if on_ground:
            centre = (low + high) / 2
            obj.location.x -= centre.x
            obj.location.y -= centre.y
            obj.location.z -= low.z
        return obj

    # ---------- Camera ----------

    def _make_camera(self):
        cam = bpy.data.cameras.new("studio-camera")
        cam.lens = 50
        obj = bpy.data.objects.new("studio-camera", cam)
        obj.location = (7, -7, 4.5)
        self.scene.collection.objects.link(obj)
        self.scene.camera = obj
        return obj

    def _make_target(self):
        target = bpy.data.objects.new("studio-target", None)
        target.location = (0, 0, 1)
        self.scene.collection.objects.link(target)
        self._aim(self.camera, target)
        return target

    def _aim(self, obj, at):
        if not hasattr(at, "matrix_world"):
            empty = bpy.data.objects.new(f"{obj.name}-aim", None)
            empty.location = at
            self.scene.collection.objects.link(empty)
            at = empty
        constraint = obj.constraints.new("TRACK_TO")
        constraint.target = at
        constraint.track_axis = "TRACK_NEGATIVE_Z"
        constraint.up_axis = "UP_Y"
        return constraint

    def orbit(self, angle: float, distance: float = 9.0, height: float = 4.0, around=(0, 0, 1)) -> tuple[float, float, float]:
        """A camera position on a circle around a point: 0 degrees is straight in front, 90 is to the right."""
        a = math.radians(angle)
        return (around[0] + distance * math.sin(a), around[1] - distance * math.cos(a), around[2] + height)

    def shot(self, at: int | float | str, position, look_at=None, lens: float | None = None, ease: str = "smooth"):
        """
        Where the camera is and what it looks at, at one moment. Two shots at different
        moments make the camera travel between them. The camera always looks at `s.target`.
        """
        frame = self.frame(at)
        self.key(self.camera, "location", frame, tuple(position), ease)
        if look_at is not None:
            point = tuple(look_at.matrix_world.translation) if hasattr(look_at, "matrix_world") else tuple(look_at)
            self.key(self.target, "location", frame, point, ease)
        if lens is not None:
            self.camera.data.lens = lens
            self.camera.data.keyframe_insert("lens", frame=frame)

    # ---------- Movement ----------

    def key(self, obj, prop: str, at: int | float | str, value=None, ease: str = "smooth"):
        """
        Fix a property's value at a moment: s.key(cube, "location", "pin", (0, 0, 2)).
        Between two keys the value glides: "smooth" eases in and out, "linear" does not,
        "hold" jumps at the next key.
        """
        frame = self.frame(at)
        if value is not None:
            setattr(obj, prop, value)
        obj.keyframe_insert(prop, frame=frame)
        mode = {"smooth": "BEZIER", "linear": "LINEAR", "hold": "CONSTANT"}.get(ease)
        if mode is None:
            raise ValueError('ease is "smooth", "linear" or "hold"')
        for curve in self._curves(obj, prop):
            for point in curve.keyframe_points:
                if int(round(point.co[0])) == frame:
                    point.interpolation = mode
        return frame

    def _curves(self, obj, prop: str):
        data = getattr(obj, "animation_data", None)
        action = data.action if data else None
        if not action:
            return []
        if hasattr(action, "fcurves") and len(getattr(action, "fcurves", [])):
            return [c for c in action.fcurves if c.data_path == prop]
        found = []
        # Blender 4.4 and later keep curves in layers, strips and channel bags.
        for layer in getattr(action, "layers", []):
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    found += [c for c in bag.fcurves if c.data_path == prop]
        return found

    def move(self, obj, start: int | float | str, end: int | float | str, location=None, rotation=None, scale=None, ease: str = "smooth"):
        """Take an object from where it is at `start` to new values at `end`. Rotation is in degrees."""
        first, last = self.frame(start), self.frame(end)
        if last <= first:
            last = min(self.last, first + 1)
        changes = {"location": location, "rotation_euler": None if rotation is None else tuple(math.radians(d) for d in rotation), "scale": (scale,) * 3 if isinstance(scale, (int, float)) else scale}
        for prop, value in changes.items():
            if value is None:
                continue
            self.key(obj, prop, first, None, ease)
            self.key(obj, prop, last, tuple(value), ease)

    def appear(self, obj, at: int | float | str, over: float = 0.4, scale: float = 1.0):
        """Hide an object until a moment, then grow it in over `over` seconds."""
        frame = self.frame(at)
        end = min(self.last, frame + max(1, round(over * self.fps)))
        tiny = (0.0001, 0.0001, 0.0001)
        if frame > 0:
            self.key(obj, "scale", 0, tiny, "hold")
        self.key(obj, "scale", frame, tiny)
        self.key(obj, "scale", end, (scale, scale, scale))

    def spin(self, obj, start: int | float | str = 0, end: int | float | str | None = None, turns: float = 1.0, axis: str = "z"):
        """Turn an object at an even speed between two moments."""
        first = self.frame(start)
        last = self.last if end is None else self.frame(end)
        index = "xyz".index(axis)
        rotation = list(obj.rotation_euler)
        self.key(obj, "rotation_euler", first, tuple(rotation), "linear")
        rotation[index] += math.tau * turns
        self.key(obj, "rotation_euler", last, tuple(rotation), "linear")

    # ---------- Where things are on screen ----------

    def anchor(self, name: str, at) -> None:
        """
        Name a point or an object. `scene_check` then reports where it is on screen at
        each cue, as fractions of the frame, so a label or arrow in the spec's overlays
        can be placed on it.
        """
        self._anchors[name] = at

    def screen_point(self, at, frame: int | float | str | None = None) -> tuple[float, float]:
        """Where a point or an object is on screen: (0, 0) is top left, (1, 1) bottom right."""
        from bpy_extras.object_utils import world_to_camera_view

        if frame is not None:
            self.scene.frame_set(self.frame(frame))
        bpy.context.view_layer.update()
        point = Vector(at.matrix_world.translation) if hasattr(at, "matrix_world") else Vector(at)
        view = world_to_camera_view(self.scene, self.camera, point)
        return (round(view.x, 4), round(1 - view.y, 4))
