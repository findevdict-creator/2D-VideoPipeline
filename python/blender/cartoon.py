"""Grease Pencil for the studio's story mode: reading a person's drawings, and staging them.

Three things live here:

- `inspect_file` reads a .blend file and says what it holds: Grease Pencil objects, their
  layers and the drawings on each, bones, saved animations, places to stand. Nothing is
  rendered and the file is not changed.
- `render_sheet` draws the pictures a person approves a character from: the whole figure,
  and one picture per drawing on every layer that swaps (mouths, eyes, hands).
- `Stage` is what a scene of type "cartoon" builds on. Its scene.py has one function:

      def build(s):
          s.set("Meadow")
          pip = s.actor("Pip", at="left")
          pip.look("happy", at=0)
          pip.play("wave", at="hello")
          s.view(0, size="wide")
          s.view("hello", on=pip, size="medium")

  Characters are placed and directed, never redrawn. Their mouths follow the recorded
  lines without the scene asking, and they blink by themselves.

The picture is flat: x runs left to right, z is up, the ground is z = 0, and the camera
looks along y. One unit is a metre.
"""

from __future__ import annotations

import math
import random
import re
from pathlib import Path

import bpy
from mathutils import Vector

from pipeline_blender import Studio

MOUTH_SHAPES = "XABCDEFGH"
# What to show when a character has no drawing for a mouth shape, nearest first.
MOUTH_FALLBACK = {
    "X": "A",
    "A": "X",
    "B": "CAX",
    "C": "DBE",
    "D": "CEB",
    "E": "CFD",
    "F": "ECB",
    "G": "BAX",
    "H": "CDB",
}
STASH = -1_000_000


# ---------- Reading a file ----------


def _gp_objects():
    return [o for o in bpy.data.objects if o.type == "GREASEPENCIL"]


def _layer_frames(layer) -> list[int]:
    return sorted(int(f.frame_number) for f in layer.frames)


def _drawing_points(drawing):
    if drawing is None:
        return []
    attr = drawing.attributes.get("position")
    if attr is None or not len(attr.data):
        return []
    flat = [0.0] * (len(attr.data) * 3)
    attr.data.foreach_get("vector", flat)
    return [Vector(flat[i : i + 3]) for i in range(0, len(flat), 3)]


def _bounds(points):
    if not points:
        return None
    return (Vector((min(p[i] for p in points) for i in range(3))), Vector((max(p[i] for p in points) for i in range(3))))


def layer_bounds(obj, layer, only: int | None = None):
    """The box a layer's drawings fit in, in the world. `only` is one drawing by its frame number."""
    points = []
    for frame in layer.frames:
        if only is not None and int(frame.frame_number) != only:
            continue
        points += _drawing_points(frame.drawing)
    if not points:
        return None
    matrix = obj.matrix_world @ layer.matrix_local
    return _bounds([matrix @ p for p in points])


def object_bounds(obj, first_only: bool = True):
    """The box a Grease Pencil object's drawings fit in. With `first_only`, each layer counts with its first drawing."""
    boxes = []
    for layer in obj.data.layers:
        if layer.hide or not len(layer.frames):
            continue
        box = layer_bounds(obj, layer, _layer_frames(layer)[0] if first_only else None)
        if box:
            boxes.append(box)
    if not boxes:
        return None
    return _bounds([b[0] for b in boxes] + [b[1] for b in boxes])


def _action_curves(action):
    curves = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in getattr(strip, "channelbags", []):
                curves += list(bag.fcurves)
    if not curves and hasattr(action, "fcurves"):
        curves = list(action.fcurves)
    return curves


def _guess_mouth(layers: list[dict]) -> dict | None:
    for layer in layers:
        if re.search(r"mouth|lips|mund|bouche|boca", layer["name"], re.I) and len(layer["frames"]) >= 2:
            frames = layer["frames"]
            if len(frames) >= 9:
                shapes = dict(zip(MOUTH_SHAPES, frames))
            elif len(frames) == 2:
                shapes = {"X": frames[0], "A": frames[0], "C": frames[1], "D": frames[1]}
            else:
                # Fewer than nine: the first is taken as shut, the rest as more and more open.
                order = "ABCDEFGH"
                shapes = {"X": frames[0], **dict(zip(order, frames))}
            return {"layer": layer["name"], "shapes": shapes}
    return None


def _guess_blink(layers: list[dict]) -> dict | None:
    for layer in layers:
        if re.search(r"eye", layer["name"], re.I) and len(layer["frames"]) >= 2:
            frames = layer["frames"]
            # Open first is the usual order; the shut drawing is a guess the person can correct.
            return {"layer": layer["name"], "open": frames[0], "shut": frames[min(2, len(frames) - 1)]}
    return None


def inspect_file(file: str) -> dict:
    bpy.ops.wm.open_mainfile(filepath=file, load_ui=False)
    saved = tuple(bpy.data.version)
    scene = bpy.context.scene
    warnings: list[str] = []
    if saved < (4, 3, 0):
        warnings.append(
            f"The file was saved with Blender {saved[0]}.{saved[1]}, before Grease Pencil was rewritten. Blender converted the drawings as it opened the file; check the pictures below, mostly line thickness."
        )
    for lib in bpy.data.libraries:
        path = Path(bpy.path.abspath(lib.filepath))
        if not path.exists():
            warnings.append(f"The file links to another file that is not here: {lib.filepath}. Open it in Blender and use File > External Data > Pack Linked Libraries, then add it again.")
    for image in bpy.data.images:
        if image.source == "FILE" and not image.packed_file and image.filepath and not Path(bpy.path.abspath(image.filepath)).exists():
            warnings.append(f'The picture "{image.name}" is not inside the file. Use File > External Data > Pack Resources in Blender, then add the file again.')

    objects = []
    for obj in _gp_objects():
        layers = []
        for layer in obj.data.layers:
            group = layer.parent_group.name if layer.parent_group else None
            layers.append(
                {
                    "name": layer.name,
                    "group": group,
                    "hidden": bool(layer.hide),
                    "frames": _layer_frames(layer),
                    "bone": layer.parent_bone or None,
                    "masked": bool(layer.use_masks and len(layer.mask_layers)),
                }
            )
        box = object_bounds(obj)
        size = [round(box[1].x - box[0].x, 3), round(box[1].z - box[0].z, 3)] if box else [0, 0]
        depth = round(box[1].y - box[0].y, 3) if box else 0
        if box and depth > max(size) * 0.5 and depth > 0.05:
            warnings.append(f'"{obj.name}" is not drawn flat in the front view (it is {depth} m deep). The studio looks at drawings from the front, along the Y axis.')
        swaps = [l for l in layers if len(l["frames"]) > 1]
        armature = None
        for mod in obj.modifiers:
            if mod.type == "GREASE_PENCIL_ARMATURE" and mod.object:
                armature = mod.object.name
        if obj.parent and obj.parent.type == "ARMATURE":
            armature = armature or obj.parent.name
        objects.append(
            {
                "name": obj.name,
                "parent": obj.parent.name if obj.parent else None,
                "layers": layers,
                "materials": [m.name for m in obj.data.materials if m],
                "modifiers": sorted({m.type for m in obj.modifiers}),
                "armature": armature,
                "size": size,
                "min": [round(box[0].x, 3), round(box[0].z, 3)] if box else [0, 0],
                "max": [round(box[1].x, 3), round(box[1].z, 3)] if box else [0, 0],
                "strokes": sum(len(f.drawing.strokes) for l in obj.data.layers for f in l.frames if f.drawing),
                "mouth": _guess_mouth(layers),
                "blink": _guess_blink(layers),
                "swaps": [{"layer": l["name"], "frames": l["frames"]} for l in swaps],
            }
        )

    armatures = [{"name": o.name, "bones": [b.name for b in o.data.bones]} for o in bpy.data.objects if o.type == "ARMATURE"]
    actions = []
    for action in bpy.data.actions:
        curves = _action_curves(action)
        paths = sorted({c.data_path for c in curves})
        if not paths:
            continue
        start, end = action.frame_range
        kinds = {"layers" if p.startswith("layers[") else "bones" if p.startswith("pose.bones[") else "object" for p in paths}
        actions.append({"name": action.name, "start": int(start), "end": int(end), "frames": int(end - start) + 1, "moves": sorted(kinds), "paths": paths[:12]})
    spots = []
    for obj in bpy.data.objects:
        if obj.type == "EMPTY" and re.match(r"spot[._ -]", obj.name, re.I):
            at = obj.matrix_world.translation
            spots.append({"name": re.sub(r"^spot[._ -]", "", obj.name, flags=re.I), "x": round(at.x, 3), "z": round(at.z, 3)})

    meshes = sum(1 for o in bpy.data.objects if o.type == "MESH")
    if not objects:
        warnings.append("The file has no Grease Pencil objects." + (f" It has {meshes} mesh object(s), which 3D scenes can use." if meshes else ""))
    return {
        "ok": True,
        "blender": bpy.app.version_string,
        "savedWith": ".".join(str(n) for n in saved[:2]),
        "converted": saved < (4, 3, 0),
        "fps": round(scene.render.fps / scene.render.fps_base, 3),
        "objects": objects,
        "armatures": armatures,
        "actions": actions,
        "spots": spots,
        "cameras": [o.name for o in bpy.data.objects if o.type == "CAMERA"],
        "meshes": meshes,
        "warnings": warnings,
    }


# ---------- A character on the timeline ----------


class Puppet:
    """
    One Grease Pencil object and the drawings its layers swap between. The drawings a
    person made are put aside, far before frame 0, and shown again at the moments a scene
    asks for: `pick("Mouth", 4, frame)` shows drawing 4 of the layer Mouth from that frame on.
    """

    def __init__(self, obj):
        self.obj = obj
        self.data = obj.data
        self._stash: dict[str, dict[int, int]] = {}
        self._picks: dict[str, dict[int, int]] = {}
        for layer in self.data.layers:
            numbers = _layer_frames(layer)
            if not numbers:
                continue
            # Scenes do not light drawings: they are shown in the colours they were drawn in.
            layer.use_lights = False
            if len(numbers) == 1:
                if numbers[0] != 0:
                    layer.frames.move(numbers[0], 0)
                continue
            stash = {}
            for index, number in enumerate(numbers):
                stash[number] = STASH + index
                layer.frames.move(number, STASH + index)
            self._stash[layer.name] = stash
            self._picks[layer.name] = {0: numbers[0]}

    def layer(self, name: str):
        layer = self.data.layers.get(name)
        if layer is None:
            raise KeyError(f'"{self.obj.name}" has no layer called "{name}". Its layers: {", ".join(l.name for l in self.data.layers)}.')
        return layer

    def drawings(self, layer: str) -> list[int]:
        return sorted(self._stash.get(layer, {}))

    def pick(self, layer: str, number: int, frame: int = 0) -> None:
        self.layer(layer)
        if layer not in self._stash:
            raise KeyError(f'The layer "{layer}" of "{self.obj.name}" has one drawing, so there is nothing to switch.')
        if number not in self._stash[layer]:
            raise KeyError(f'The layer "{layer}" of "{self.obj.name}" has no drawing on frame {number}. Its drawings are on frames {", ".join(str(n) for n in self.drawings(layer))}.')
        self._picks[layer][max(0, int(frame))] = number

    def picked(self, layer: str, frame: int) -> int:
        picks = self._picks[layer]
        return picks[max(f for f in picks if f <= frame)]

    def finish(self) -> None:
        """Write the picks into the layers. Call once, after everything is decided."""
        for name, picks in self._picks.items():
            layer = self.layer(name)
            stash = self._stash[name]
            for frame in list(_layer_frames(layer)):
                if frame >= 0:
                    layer.frames.remove(frame)
            last = None
            for frame in sorted(picks):
                if picks[frame] == last:
                    continue
                layer.frames.copy(stash[picks[frame]], frame, instance_drawing=True)
                last = picks[frame]


def append_objects(file: str, names: list[str] | None = None):
    """Bring a file's objects into the scene. Cameras and lights stay behind."""
    with bpy.data.libraries.load(str(file), link=False) as (source, into):
        into.objects = [n for n in source.objects if names is None or n in names]
        into.actions = list(source.actions)
    scene = bpy.context.scene
    added = []
    for obj in into.objects:
        if obj is None or obj.type in ("CAMERA", "LIGHT"):
            continue
        scene.collection.objects.link(obj)
        added.append(obj)
    return added, [a for a in into.actions if a is not None]


def _family(file: str, root_name: str | None):
    """A file's objects under one new empty, with the Grease Pencil object that is the figure itself."""
    added, actions = append_objects(file)
    drawings = [o for o in added if o.type == "GREASEPENCIL"]
    if not drawings:
        raise ValueError(f"{Path(file).name} has no Grease Pencil object.")
    main = next((o for o in drawings if o.name.split(".")[0] == root_name or o.name == root_name), None) if root_name else None
    main = main or max(drawings, key=lambda o: len(o.data.layers))
    root = bpy.data.objects.new(f"cast-{main.name}", None)
    bpy.context.scene.collection.objects.link(root)
    for obj in added:
        if obj.parent is None:
            obj.parent = root
    return root, main, added, actions


# ---------- The pictures a character is approved from ----------


def _flat_camera(scene, centre, width: float, height: float):
    cam = bpy.data.cameras.new("sheet-camera")
    cam.type = "ORTHO"
    obj = bpy.data.objects.new("sheet-camera", cam)
    obj.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(obj)
    scene.camera = obj
    aspect = scene.render.resolution_x / scene.render.resolution_y
    cam.ortho_scale = max(width, height * aspect) if aspect >= 1 else max(width / aspect, height)
    obj.location = (centre[0], -50, centre[1])
    return obj


def flat_render_settings(scene, width: int, height: int, samples: int = 8, transparent: bool = False):
    render = scene.render
    render.engine = "BLENDER_EEVEE"
    render.resolution_x, render.resolution_y, render.resolution_percentage = width, height, 100
    render.film_transparent = transparent
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.eevee.taa_render_samples = samples
    try:
        scene.view_settings.view_transform = "Standard"
    except TypeError:
        pass


def _paper(scene, colour=(1.0, 1.0, 1.0, 1.0)):
    world = scene.world or bpy.data.worlds.new("paper")
    scene.world = world
    world.use_nodes = True
    node = world.node_tree.nodes.get("Background")
    if node:
        node.inputs["Color"].default_value = colour
        node.inputs["Strength"].default_value = 1.0


def render_sheet(job: dict) -> dict:
    """
    Draw the pictures of one Grease Pencil object: "whole.png", and "<layer>-<frame>.png"
    for every drawing of every layer that swaps, each framed on that layer.
    """
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    size = int(job.get("size") or 360)
    bpy.ops.wm.open_mainfile(filepath=job["file"], load_ui=False)
    scene = bpy.context.scene
    obj = bpy.data.objects.get(job["object"])
    if obj is None or obj.type != "GREASEPENCIL":
        return {"ok": False, "problems": [f'The file has no Grease Pencil object called "{job["object"]}".']}
    for other in bpy.data.objects:
        if other.type == "GREASEPENCIL" and other is not obj and not job.get("together"):
            other.hide_render = True
        if other.type == "LIGHT":
            other.hide_render = True
    if obj.data.animation_data:
        obj.data.animation_data.action = None
    box = object_bounds(obj)
    if box is None:
        return {"ok": False, "problems": [f'"{obj.name}" has no drawings.']}
    puppet = Puppet(obj)
    puppet.finish()
    scene.frame_set(0)
    _paper(scene)
    pictures = []

    def shoot(name: str, low, high, pad: float, square: bool):
        w, h = max(high.x - low.x, 0.05), max(high.z - low.z, 0.05)
        if square:
            flat_render_settings(scene, size, size)
        else:
            flat_render_settings(scene, max(64, round(size * 2 * min(2.0, max(0.5, w / h)) / 2) * 2), size * 2)
        for cam in [o for o in scene.objects if o.name.startswith("sheet-camera")]:
            bpy.data.objects.remove(cam)
        _flat_camera(scene, ((low.x + high.x) / 2, (low.z + high.z) / 2), w * (1 + pad), h * (1 + pad))
        scene.render.filepath = str(out / name)
        bpy.ops.render.render(write_still=True)
        pictures.append(name)

    shoot("whole.png", box[0], box[1], 0.12, False)
    for layer_name in puppet._stash:
        layer = puppet.layer(layer_name)
        whole = layer_bounds(obj, layer)
        if whole is None:
            continue
        for number in puppet.drawings(layer_name):
            # Only this layer changes from picture to picture, so the drawings can be told apart.
            for frame in list(_layer_frames(layer)):
                if frame >= 0:
                    layer.frames.remove(frame)
            layer.frames.copy(puppet._stash[layer_name][number], 0, instance_drawing=True)
            scene.frame_set(1)
            scene.frame_set(0)
            safe = re.sub(r"[^A-Za-z0-9_-]+", "_", layer_name)
            shoot(f"{safe}-{number}.png", whole[0], whole[1], 0.9, True)
        for frame in list(_layer_frames(layer)):
            if frame >= 0:
                layer.frames.remove(frame)
        layer.frames.copy(puppet._stash[layer_name][puppet.drawings(layer_name)[0]], 0, instance_drawing=True)
    return {"ok": True, "pictures": pictures}


# ---------- Staging ----------

SIZES = {"wide": None, "full": 1.5, "medium": 0.75, "close": 0.42}


class Actor:
    """A character on the stage. Made by `s.actor()`; a scene only places and directs it."""

    def __init__(self, stage: "Stage", name: str, entry: dict):
        self.stage = stage
        self.name = name
        self.card = entry["card"]
        root, main, added, actions = _family(entry["file"], self.card.get("object"))
        self.root = root
        self.object = main
        self.puppet = Puppet(main)
        self.puppets = {main.name: self.puppet}
        self._actions = {a.name.split(".")[0]: a for a in actions}
        for a in actions:
            self._actions.setdefault(a.name, a)
        for obj in added:
            data = getattr(obj, "data", None)
            for block in (obj, data):
                if block is not None and getattr(block, "animation_data", None):
                    block.animation_data.action = None
        box = object_bounds(main) or (Vector((0, 0, 0)), Vector((0, 0, 1)))
        self._drawn_height = max(box[1].z - box[0].z, 1e-4)
        self._feet = Vector(((box[0].x + box[1].x) / 2, 0, box[0].z))
        self._scale = 1.0
        self._facing = self.card.get("facing") or "right"
        self._drawn_facing = self.card.get("facing") or "right"
        self.height = self._drawn_height

    # --- where it stands ---

    def _apply(self, x: float, z: float, facing: str | None = None):
        flip = -1.0 if (facing or self._facing) in ("left", "right") and (facing or self._facing) != self._drawn_facing and self._drawn_facing in ("left", "right") else 1.0
        self.root.scale = (self._scale * flip, self._scale, self._scale)
        self.root.location = (x - self._feet.x * self._scale * flip, self.root.location.y, z - self._feet.z * self._scale)

    def place(self, at, height: float | None = None, facing: str | None = None, depth: float = 0.0):
        """Stand the character somewhere before the scene starts: a spot's name, an x, or (x, z). `height` in metres."""
        x, z = self.stage.where(at)
        if height:
            self._scale = height / self._drawn_height
            self.height = height
        if facing:
            self._facing = facing
        self.root.location.y = -depth
        self._apply(x, z)
        self._at = (x, z)
        return self

    @property
    def x(self) -> float:
        return self._at[0]

    def _key_root(self, frame: int, ease: str = "smooth"):
        self.stage.key(self.root, "location", frame, None, ease)
        self.stage.key(self.root, "scale", frame, None, "hold")

    def move_to(self, at, start, end, ease: str = "smooth", turn: bool = True):
        """Travel to a spot, an x or (x, z) between two moments. With `turn`, it faces the way it goes."""
        first, last = self.stage.frame(start), self.stage.frame(end)
        if last <= first:
            last = min(self.stage.last, first + 1)
        x, z = self.stage.where(at)
        if turn and abs(x - self._at[0]) > 1e-3:
            self.face("right" if x > self._at[0] else "left", first)
        self._key_root(first, ease)
        self._apply(x, z)
        self._key_root(last, ease)
        self._at = (x, z)
        return self

    def face(self, facing: str, at=0):
        """Turn to face "left" or "right" at a moment."""
        if facing not in ("left", "right"):
            raise ValueError('facing is "left" or "right"')
        frame = self.stage.frame(at)
        if frame > 0:
            self._key_root(max(0, frame - 1), "hold")
        self._facing = facing
        self._apply(*self._at)
        self._key_root(frame, "hold")
        return self

    def enter(self, at, start, end, side: str | None = None):
        """Walk in from outside the picture to a spot, an x or (x, z)."""
        x, z = self.stage.where(at)
        side = side or ("left" if x < 0 else "right")
        self.place((-self.stage.edge - 2 if side == "left" else self.stage.edge + 2, z), facing="right" if side == "left" else "left")
        return self.move_to((x, z), start, end)

    def leave(self, start, end, side: str = "right"):
        """Walk out of the picture."""
        return self.move_to((self.stage.edge + 2 if side == "right" else -self.stage.edge - 2, self._at[1]), start, end)

    # --- what it does ---

    def look(self, name: str, at=0):
        """Take one of the character's looks (a pose or an expression) from a moment on."""
        looks = self.card.get("looks") or {}
        if name not in looks:
            raise KeyError(f'{self.name} has no look called "{name}". Its looks: {", ".join(sorted(looks)) or "none"}.')
        frame = self.stage.frame(at)
        for layer, number in looks[name].items():
            self.puppet.pick(layer, int(number), frame)
        return self

    def pick(self, layer: str, number: int, at=0):
        """Show one drawing of a layer from a moment on, by its frame number in the person's file."""
        self.puppet.pick(layer, int(number), self.stage.frame(at))
        return self

    def play(self, name: str, at=0, until=None, repeat: bool = False, speed: float = 1.0):
        """Play one of the character's saved animations from a moment. With `repeat`, it loops until `until`."""
        moves = self.card.get("moves") or {}
        if name not in moves:
            raise KeyError(f'{self.name} has no animation called "{name}". Its animations: {", ".join(sorted(moves)) or "none"}.')
        action = self._actions.get(moves[name]["action"])
        if action is None:
            raise KeyError(f'The animation "{name}" names the action "{moves[name]["action"]}", which is not in the file.')
        first = self.stage.frame(at)
        start, end = action.frame_range
        # Animations are made at the file's frame rate and played at the video's.
        rate = (self.card.get("fps") or self.stage.fps) / self.stage.fps * speed
        length = max(1, round((end - start) / rate))
        loop = repeat or bool(moves[name].get("loop")) and until is not None
        last = self.stage.frame(until) if until is not None else min(self.stage.last, first + length)
        if not loop:
            last = min(last, first + length)
        curves = _action_curves(action)
        for curve in curves:
            block = self.object.data if curve.data_path.startswith("layers[") else self._armature() if curve.data_path.startswith("pose.bones[") else self.object
            if block is None:
                continue
            try:
                owner = block.path_resolve(curve.data_path.rsplit(".", 1)[0]) if "." in curve.data_path else block
                prop = curve.data_path.rsplit(".", 1)[-1]
                value = getattr(owner, prop)
            except (ValueError, AttributeError):
                continue
            for frame in range(first, last + 1):
                local = ((frame - first) % (length + 1)) * rate if loop else (frame - first) * rate
                sample = curve.evaluate(start + local)
                if hasattr(value, "__len__"):
                    value[curve.array_index] = sample
                    setattr(owner, prop, value)
                else:
                    setattr(owner, prop, sample)
                owner.keyframe_insert(prop, index=curve.array_index if hasattr(value, "__len__") else -1, frame=frame)
        return self

    def _armature(self):
        for obj in self.root.children_recursive:
            if obj.type == "ARMATURE":
                return obj
        return None

    def hide(self, at=0):
        """Not in the picture from a moment on."""
        return self._show(False, at)

    def show(self, at=0):
        return self._show(True, at)

    def _show(self, shown: bool, at):
        frame = self.stage.frame(at)
        for obj in [self.root, *self.root.children_recursive]:
            if frame > 0 and not (obj.animation_data and obj.animation_data.action):
                obj.keyframe_insert("hide_render", frame=0)
            obj.hide_render = not shown
            obj.keyframe_insert("hide_render", frame=frame)
        return self

    # --- where it is on screen ---

    def point(self, part: str = "head") -> Vector:
        """A point on the character now: "head", "middle" or "feet"."""
        share = {"head": 0.85, "middle": 0.5, "feet": 0.0}[part]
        return Vector((self._at[0], self.root.location.y, self._at[1] + self.height * share))

    # --- by itself ---

    def _lipsync(self, mouths: list[dict]):
        mouth = self.card.get("mouth")
        if not mouth or mouth["layer"] not in self.puppet._stash:
            return
        shapes = {k: int(v) for k, v in (mouth.get("shapes") or {}).items()}
        if not shapes:
            return

        def drawing(shape: str) -> int:
            for candidate in shape + MOUTH_FALLBACK.get(shape, ""):
                if candidate in shapes:
                    return shapes[candidate]
            return next(iter(shapes.values()))

        self.puppet.pick(mouth["layer"], drawing("X"), 0)
        for cue in mouths:
            self.puppet.pick(mouth["layer"], drawing(cue["shape"]), int(cue["frame"]))

    def _blink(self):
        blink = self.card.get("blink")
        if not blink or blink["layer"] not in self.puppet._stash:
            return
        layer = blink["layer"]
        rng = random.Random(self.name)
        frame = round(rng.uniform(1.0, 3.0) * self.stage.fps)
        hold = max(2, round(0.1 * self.stage.fps))
        while frame + hold < self.stage.last:
            # A blink shuts whatever the eyes show at that moment and gives it back.
            before = self.puppet.picked(layer, frame)
            if before == int(blink["open"]) and not any(frame <= f <= frame + hold for f in self.puppet._picks[layer]):
                self.puppet.pick(layer, int(blink["shut"]), frame)
                self.puppet.pick(layer, before, frame + hold)
            frame += round(rng.uniform(2.2, 5.0) * self.stage.fps)


class Stage(Studio):
    """What a cartoon scene builds on: a flat stage, a 2D camera, a set, and the cast."""

    def __init__(self, data: dict, assets: dict[str, dict]):
        self._cast = data.get("cast") or {}
        self._mouths = data.get("mouths") or {}
        self._actors: dict[str, Actor] = {}
        self._spots: dict[str, tuple[float, float]] = {"left": (-3.0, 0.0), "centre": (0.0, 0.0), "center": (0.0, 0.0), "right": (3.0, 0.0)}
        self._views = 0
        self._set = None
        self.edge = 8.0
        super().__init__(data, assets)
        self.lines = data.get("lines") or []

    # The camera of a flat stage looks straight along y and never turns.
    def _make_camera(self):
        cam = bpy.data.cameras.new("stage-camera")
        cam.type = "ORTHO"
        cam.ortho_scale = 12.0
        obj = bpy.data.objects.new("stage-camera", cam)
        obj.rotation_euler = (math.pi / 2, 0, 0)
        obj.location = (0, -50, 2.0)
        self.scene.collection.objects.link(obj)
        self.scene.camera = obj
        return obj

    def _make_target(self):
        return None

    @property
    def aspect(self) -> float:
        return self.width / self.height

    # ---------- Time ----------

    def line(self, index: int) -> int:
        """The frame at which line `index` of the scene starts being spoken (0 is the first line)."""
        if not 0 <= index < len(self.lines):
            raise KeyError(f"The scene has {len(self.lines)} line(s), so there is no line {index}.")
        return int(self.lines[index]["startFrame"])

    def line_end(self, index: int) -> int:
        self.line(index)
        return int(self.lines[index]["endFrame"])

    # ---------- Places ----------

    def where(self, at) -> tuple[float, float]:
        """A place as (x, z): a spot's name, an x on the ground, or (x, z)."""
        if isinstance(at, str):
            if at not in self._spots:
                raise KeyError(f'There is no spot called "{at}". The spots: {", ".join(sorted(self._spots))}.')
            return self._spots[at]
        if isinstance(at, (int, float)):
            return (float(at), 0.0)
        return (float(at[0]), float(at[1]))

    def spot(self, name: str, x: float, z: float = 0.0):
        """Name a place of your own, to stand characters on."""
        self._spots[name] = (float(x), float(z))

    # ---------- The set and the cast ----------

    def _entry(self, name: str, role: str | None = None) -> dict:
        entry = self._cast.get(name)
        if entry is None:
            known = ", ".join(sorted(n for n, e in self._cast.items() if role is None or e["card"].get("role") == role)) or "none"
            raise KeyError(f'The scene\'s cast has no {role or "member"} called "{name}". Listed: {known}. Add it to "cast" in the spec.')
        return entry

    def set(self, name: str, depth: float = 5.0):
        """Put up a set, behind everyone. Its named spots become places to stand."""
        entry = self._entry(name)
        root, main, added, _ = _family(entry["file"], entry["card"].get("object"))
        root.location.y = depth
        for obj in added:
            if obj.type == "GREASEPENCIL":
                Puppet(obj).finish()
        for spot in entry["card"].get("spots") or []:
            self._spots[spot["name"]] = (float(spot["x"]), float(spot["z"]))
        box = object_bounds(main)
        if box:
            self.edge = max(abs(box[0].x), abs(box[1].x))
            self._set_box = box
        self._set = root
        return root

    def prop(self, name: str, at, height: float | None = None, depth: float = 0.0):
        """Place a prop. It is directed like a character: move_to, hide, show, pick."""
        return self.actor(name, at=at, height=height, depth=depth)

    def actor(self, name: str, at="centre", height: float | None = None, facing: str | None = None, depth: float | None = None) -> Actor:
        """Bring a character on. `at` is a spot's name, an x, or (x, z); `height` in metres; `facing` "left" or "right"."""
        if name in self._actors:
            return self._actors[name]
        actor = Actor(self, name, self._entry(name))
        # Later arrivals stand a little in front, so two characters never fight over who is on top.
        actor.place(at, height or actor.card.get("height") or None, facing, depth if depth is not None else 0.05 * len(self._actors))
        self._actors[name] = actor
        return actor

    # ---------- The camera ----------

    def view(self, at=0, on=None, size: str = "wide", centre=None, width: float | None = None, ease: str = "smooth"):
        """
        What the camera shows at one moment. Two views at different moments make it travel
        or push in; ease="hold" makes a cut.

        `on` is an actor or a list of them. `size` is "wide" (the whole stage), "full" (the
        figure head to foot), "medium" (waist up) or "close" (the face). Or give `centre`
        as (x, z) and `width` in metres.
        """
        frame = self.frame(at)
        actors = [] if on is None else list(on) if isinstance(on, (list, tuple)) else [on]
        if width is not None and centre is not None:
            cx, cz, w = centre[0], centre[1], width
        elif not actors or size == "wide":
            everyone = actors or list(self._actors.values())
            xs = [a._at[0] for a in everyone] or [0.0]
            tall = max([a.height for a in everyone] or [2.0])
            span = max(xs) - min(xs)
            w = max(span + tall * 2.4, tall * 1.9 * self.aspect)
            cx = (max(xs) + min(xs)) / 2
            ground = min([a._at[1] for a in everyone] or [0.0])
            # The ground sits on the lower third line, clear of the captions.
            cz = ground + (w / self.aspect) * (0.5 - max(0.2, self.caption_strip + 0.08))
        else:
            if size not in SIZES:
                raise ValueError(f'size is one of: {", ".join(SIZES)}')
            tall = max(a.height for a in actors)
            xs = [a._at[0] for a in actors]
            span = max(xs) - min(xs)
            share = SIZES[size]
            h = tall * share / 0.62
            w = max(h * self.aspect, span + tall * share)
            h = w / self.aspect
            cx = (max(xs) + min(xs)) / 2
            base = min(a._at[1] for a in actors)
            top = base + tall
            # The eyes sit on the upper third line.
            cz = (base + tall * 0.5) if size == "full" else top - tall * 0.13 - h * (0.5 - 1 / 3)
        scale = w if self.aspect >= 1 else w / self.aspect
        self.camera.data.ortho_scale = scale
        self.camera.data.keyframe_insert("ortho_scale", frame=frame)
        self.camera.location = (cx, -50, cz)
        self.key(self.camera, "location", frame, None, ease)
        mode = {"smooth": "BEZIER", "linear": "LINEAR", "hold": "CONSTANT"}[ease]
        action = self.camera.data.animation_data.action if self.camera.data.animation_data else None
        if action:
            for curve in _action_curves(action):
                for point in curve.keyframe_points:
                    if int(round(point.co[0])) == frame:
                        point.interpolation = mode
        self._views += 1

    def cut(self, at, on=None, size: str = "medium", **kwargs):
        """Cut to a new view at a moment: the view before it is held until then."""
        frame = self.frame(at)
        if frame > 0 and self._views:
            self.scene.frame_set(frame - 1)
            self.camera.data.keyframe_insert("ortho_scale", frame=frame - 1)
            self.camera.keyframe_insert("location", frame=frame - 1)
        self.view(frame, on=on, size=size, ease="hold", **kwargs)

    def shot(self, *args, **kwargs):  # noqa: D102 - the 3D camera call does not fit a flat stage
        raise TypeError("A cartoon scene's camera is flat: use s.view() and s.cut().")

    def screen_point(self, at, frame=None):
        if isinstance(at, Actor):
            at = at.point("head")
        return super().screen_point(at, frame)

    # ---------- Finishing ----------

    def finish(self) -> list[str]:
        """Called by the studio after build(): lip-sync, blinks, and the picks written into the drawings."""
        notes: list[str] = []
        if not self._views:
            self.view(0, size="wide")
        for name, actor in self._actors.items():
            actor._lipsync(self._mouths.get(name) or [])
            actor._blink()
            actor.puppet.finish()
        spoken = {l["speaker"] for l in self.lines}
        for name in sorted(spoken):
            if name in self._cast and name not in self._actors and self._cast[name]["card"].get("role") == "character":
                notes.append(f"{name} speaks in this scene and is not on the stage. Bring them on with s.actor(\"{name}\"), unless they are meant to be heard and not seen.")
        return notes
