"""What a 3D asset that Claude builds stands on.

An asset is a Python file, asset.py, with one function:

    def build(a):
        ...

`a` is the Kit object below. It knows the asset's name and the video's colours, and it has
short ways to do what nearly every asset needs: name a part so scenes can move it, give it
one of the video's colours, and save a named animation such as "Open" or "Spin". Everything
else is plain Blender (`bpy`, `bmesh`, `mathutils`).

The studio runs build(a) in an empty Blender file, then saves the result as a .blend file
and a .glb copy. Scenes load it like a model the person made: s.model("<asset id>") in a
Blender scene, <Model asset="<asset id>"> in a three.js scene.
"""

from __future__ import annotations

import math

import bpy

from pipeline_blender import Studio, Theme

# Names Blender gives new objects. A part that keeps one cannot be found by name in a scene.
DEFAULT_NAMES = ("Cube", "Sphere", "Cylinder", "Cone", "Torus", "Plane", "Circle", "Icosphere", "Mesh", "Suzanne", "BezierCurve", "NurbsPath", "Text", "Empty", "Grid")

# The frame rate saved animations are keyed at. glTF stores seconds, so scenes play them at any frame rate.
ANIMATION_FPS = 30


class Animation:
    """One named animation of the asset, such as "Open". Keys are set in seconds from its start."""

    def __init__(self, kit: "Kit", name: str, length: float):
        self.kit = kit
        self.name = name
        self.length = float(length)
        self.fps = ANIMATION_FPS
        self._actions: dict[str, object] = {}

    def frame(self, seconds: float) -> int:
        return max(0, round(float(seconds) * self.fps))

    def key(self, obj, prop: str, at: float, value=None, ease: str = "smooth"):
        """
        Fix a property's value at a moment of this animation, in seconds:
        anim.key(lid, "rotation_euler", 0.8, (math.radians(-100), 0, 0)).
        Rotation values are in radians, as Blender stores them.
        """
        if at < 0 or at > self.length + 1e-6:
            raise ValueError(f'The animation "{self.name}" is {self.length} seconds long, so a key at {at} seconds is outside it.')
        action = self._action_for(obj)
        obj.animation_data.action = action
        if value is not None:
            setattr(obj, prop, value)
        frame = self.frame(at)
        obj.keyframe_insert(prop, frame=frame)
        mode = {"smooth": "BEZIER", "linear": "LINEAR", "hold": "CONSTANT"}.get(ease)
        if mode is None:
            raise ValueError('ease is "smooth", "linear" or "hold"')
        for curve in Studio._curves(self.kit, obj, prop):
            for point in curve.keyframe_points:
                if int(round(point.co[0])) == frame:
                    point.interpolation = mode
        return frame

    def move(self, obj, start: float, end: float, location=None, rotation=None, scale=None, ease: str = "smooth"):
        """Take a part from how it is at `start` to new values at `end`, both in seconds. Rotation here is in degrees."""
        changes = {
            "location": location,
            "rotation_euler": None if rotation is None else tuple(math.radians(d) for d in rotation),
            "scale": (scale,) * 3 if isinstance(scale, (int, float)) else scale,
        }
        for prop, value in changes.items():
            if value is None:
                continue
            before = tuple(getattr(obj, prop))
            self.key(obj, prop, start, before, ease)
            self.key(obj, prop, end, tuple(value), ease)
            # The part stands as it was until the animation is played.
            setattr(obj, prop, before)

    def spin(self, obj, turns: float = 1.0, axis: str = "z"):
        """Turn a part at an even speed over the whole animation, ending where it began after whole turns."""
        index = "xyz".index(axis)
        rotation = list(obj.rotation_euler)
        start = tuple(rotation)
        self.key(obj, "rotation_euler", 0, start, "linear")
        rotation[index] += math.tau * turns
        self.key(obj, "rotation_euler", self.length, tuple(rotation), "linear")
        obj.rotation_euler = start

    def _action_for(self, obj):
        found = self._actions.get(obj.name)
        if found is None:
            if obj.animation_data is None:
                obj.animation_data_create()
            found = bpy.data.actions.new(f"{self.name}|{obj.name}")
            self._actions[obj.name] = found
        return found


class Kit:
    def __init__(self, name: str, palette: dict[str, str], look: str = ""):
        self.name = name
        # The video's look in a sentence, from its bible's theme: build in that spirit.
        self.look = look
        self.theme = Theme(palette)
        self.scene = bpy.context.scene
        self._materials = 0
        self._animations: dict[str, Animation] = {}
        self.root = bpy.data.objects.new(name, None)
        self.scene.collection.objects.link(self.root)

    # The same colour and material helpers as a Blender scene's `s`.
    colour = Studio.colour
    material = Studio.material
    paint = Studio.paint
    _bounds = Studio._bounds

    def part(self, obj, name: str, parent=None):
        """
        Name a piece of the asset and hang it under the asset (or under `parent`). Scenes move,
        hide and recolour parts by these names, so name every piece a scene might act on:
        "Lid", "WheelFront", "Screen". The piece keeps where it is in the world.
        """
        obj.name = name
        if getattr(obj, "data", None) is not None and hasattr(obj.data, "name"):
            obj.data.name = name
        holder = parent or self.root
        world = obj.matrix_world.copy()
        obj.parent = holder
        obj.matrix_world = world
        return obj

    def animation(self, name: str, length: float = 1.0) -> Animation:
        """
        A named animation of the asset, `length` seconds long. Set its keys with anim.key(),
        anim.move() or anim.spin(). A scene plays it by its name.
        """
        if not name or not name[0].isalpha():
            raise ValueError("Give the animation a name that starts with a letter, such as Open or Spin.")
        if name in self._animations:
            return self._animations[name]
        if length <= 0:
            raise ValueError("An animation is longer than 0 seconds.")
        anim = Animation(self, name, length)
        self._animations[name] = anim
        return anim

    def size_of(self, obj=None) -> tuple[float, float, float]:
        """How wide, deep and tall the asset (or one part with everything under it) is, in metres."""
        low, high = self._bounds(obj or self.root)
        return tuple(high - low)

    # ---------- What the studio calls after build(a) ----------

    def finish(self) -> tuple[list[str], list[str]]:
        """Hang stray objects under the asset, stand it on the ground, and turn each animation into an NLA track. Returns (problems, warnings)."""
        problems: list[str] = []
        warnings: list[str] = []
        scene = self.scene
        for obj in list(scene.objects):
            if obj.type in ("CAMERA", "LIGHT"):
                bpy.data.objects.remove(obj, do_unlink=True)
                warnings.append("The asset made a camera or a light, which was removed: scenes light and film it themselves.")
        meshes = [o for o in scene.objects if o.type in ("MESH", "CURVE", "SURFACE", "META", "FONT")]
        if not meshes:
            problems.append("build(a) made nothing to see: add at least one mesh, such as bpy.ops.mesh.primitive_cube_add().")
            return problems, warnings
        for obj in list(scene.objects):
            if obj is not self.root and obj.parent is None:
                world = obj.matrix_world.copy()
                obj.parent = self.root
                obj.matrix_world = world

        unnamed = sorted({o.name for o in scene.objects if o is not self.root and o.name.split(".")[0] in DEFAULT_NAMES})
        if unnamed:
            warnings.append(f"Some parts keep Blender's own names ({', '.join(unnamed[:8])}). Name each part a scene may move with a.part(obj, \"Name\").")
        names = [o.name for o in scene.objects]
        doubled = sorted({n.split(".")[0] for n in names if "." in n and n.split(".")[-1].isdigit()})
        if doubled:
            warnings.append(f"Some part names are used more than once ({', '.join(doubled[:8])}), so Blender added .001 to them. Give each part its own name.")

        # The asset stands on the ground at the centre, so scenes place it where they put it.
        low, high = self._bounds(self.root)
        centre = (low + high) / 2
        self.root.location.x -= centre.x
        self.root.location.y -= centre.y
        self.root.location.z -= low.z
        bpy.context.view_layer.update()

        for anim in self._animations.values():
            if not anim._actions:
                warnings.append(f'The animation "{anim.name}" has no keys, so it was left out.')
                continue
            for obj_name, action in anim._actions.items():
                obj = bpy.data.objects[obj_name]
                track = obj.animation_data.nla_tracks.new()
                track.name = anim.name
                strip = track.strips.new(anim.name, 0, action)
                strip.name = anim.name
                _bind_slot(strip)
                obj.animation_data.action = None
        scene.frame_set(0)
        return problems, warnings

    def animations(self) -> list[dict]:
        return [{"name": a.name, "durationSec": a.length} for a in self._animations.values() if a._actions]


def _bind_slot(strip) -> None:
    """Blender 4.4 and later keep an action's curves per slot. A new strip does not always play its slot until it is set again."""
    action = strip.action
    slots = getattr(action, "slots", None)
    if slots and len(slots):
        strip.action_slot = strip.action_slot or slots[0]


def triangles() -> int:
    total = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.evaluated_get(depsgraph).to_mesh()
        total += sum(max(1, len(p.vertices) - 2) for p in mesh.polygons)
        obj.evaluated_get(depsgraph).to_mesh_clear()
    return total


def mute_tracks(mute: bool) -> None:
    """Saved animations are NLA tracks. Muted, they do not play by themselves when a scene loads the asset."""
    for obj in bpy.data.objects:
        if obj.animation_data:
            for track in obj.animation_data.nla_tracks:
                track.mute = mute


def has_tracks() -> bool:
    return any(obj.animation_data and len(obj.animation_data.nla_tracks) for obj in bpy.data.objects)
