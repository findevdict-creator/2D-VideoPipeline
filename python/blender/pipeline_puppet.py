"""What a 3D cast member is built on: a character, a prop or a set for 3D cartoon shots.

A 3D cast member is a Python file, character.py, with one function:

    def build(c):
        c.rig("biped", height=1.7)                      # the standard skeleton, with its poses and moves
        c.ball("Body", at=(0, 0, 0.95), size=(0.3, 0.24, 0.38), colour="#6B7280", bone="Body")
        c.ball("Head", at=(0, 0, 1.45), size=0.22, colour="#9CA3AF", bone="Head")
        c.eyes(at=(0.08, -0.19, 1.5), size=0.045)
        c.mouth(at=(0, -0.2, 1.36), width=0.11)
        c.limbs("#6B7280", hands="#9CA3AF")

`c` is the Kit below. It builds the figure from simple shapes, each painted in the cartoon
look (flat bands of colour and an ink outline) and bound to a bone of a skeleton, so a shot
can pose it, play its moves, open its mouth in time with its lines and make it blink.

The figure faces -y (towards a camera in front of it), stands on z = 0 and is built at its
real size in metres. Its left is +x.
"""

from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from pipeline_blender import PALETTE_KEYS, Theme, hex_colour
from toon import add_outline, flat_material, toon_material

FPS = 24
NAME_OK = "abcdefghijklmnopqrstuvwxyz0123456789-"

# How far each mouth shape opens the mouth, from 0 (shut) to 1 (wide). Shapes as Rhubarb Lip Sync names them.
MOUTH_OPEN = {"X": 0.0, "A": 0.0, "B": 0.22, "C": 0.6, "D": 1.0, "E": 0.55, "F": 0.3, "G": 0.16, "H": 0.45}

# ---------- The standard skeleton ----------


def biped_bones(h: float, arms: float = 1.0, legs: float = 1.0) -> list[tuple[str, tuple, tuple, str | None]]:
    """(name, head, tail, parent) for a figure `h` metres tall. `arms` and `legs` scale their length."""
    hip = 0.5 * h * legs / (0.5 * legs + 0.5)
    neck = 0.8 * h
    sh = neck - 0.04 * h
    a = arms
    bones = [
        ("Root", (0, 0, 0), (0, 0, 0.1 * h), None),
        ("Hips", (0, 0, hip), (0, 0, hip + 0.08 * h), "Root"),
        ("Body", (0, 0, hip + 0.02 * h), (0, 0, neck), "Hips"),
        ("Head", (0, 0, neck), (0, 0, h), "Body"),
        ("Jaw", (0, -0.02 * h, neck + 0.06 * h), (0, -0.11 * h, neck + 0.045 * h), "Head"),
        ("Eye.L", (0.05 * h, -0.08 * h, neck + 0.11 * h), (0.05 * h, -0.12 * h, neck + 0.11 * h), "Head"),
        ("Eye.R", (-0.05 * h, -0.08 * h, neck + 0.11 * h), (-0.05 * h, -0.12 * h, neck + 0.11 * h), "Head"),
    ]
    for side, s in (("L", 1), ("R", -1)):
        shoulder = (s * 0.16 * h, 0, sh)
        elbow = (s * 0.2 * h, 0.01 * h, sh - 0.17 * h * a)
        wrist = (s * 0.22 * h, -0.01 * h, sh - 0.33 * h * a)
        hand = (s * 0.225 * h, -0.015 * h, sh - 0.39 * h * a)
        knee = (s * 0.075 * h, -0.005 * h, hip * 0.52)
        ankle = (s * 0.08 * h, 0, 0.05 * h)
        bones += [
            (f"UpperArm.{side}", shoulder, elbow, "Body"),
            (f"Forearm.{side}", elbow, wrist, f"UpperArm.{side}"),
            (f"Hand.{side}", wrist, hand, f"Forearm.{side}"),
            (f"Thigh.{side}", (s * 0.07 * h, 0, hip), knee, "Hips"),
            (f"Shin.{side}", knee, ankle, f"Thigh.{side}"),
            (f"Foot.{side}", ankle, (s * 0.08 * h, -0.09 * h, 0.02 * h), f"Shin.{side}"),
        ]
    return bones


def _both(name: str) -> list[str]:
    return [name.replace("*", "L"), name.replace("*", "R")]


# Poses every biped has, as turns of its bones. See Kit.pose for what forward, side and turn mean.
BIPED_POSES: dict[str, dict[str, dict[str, float]]] = {
    "rest": {},
    "point": {"UpperArm.R": {"forward": 80, "side": 8}, "Forearm.R": {"forward": 8}, "Head": {"turn": -6}},
    "point-left": {"UpperArm.L": {"forward": 80, "side": 8}, "Forearm.L": {"forward": 8}, "Head": {"turn": 6}},
    "hand-up": {"UpperArm.R": {"forward": 30, "side": 22}, "Forearm.R": {"forward": 105}, "Hand.R": {"forward": -15}},
    "hands-open": {"UpperArm.*": {"forward": 30, "side": 28}, "Forearm.*": {"forward": 45, "side": 10}},
    "shrug": {"UpperArm.*": {"forward": 18, "side": 30}, "Forearm.*": {"forward": 80, "side": 20}, "Head": {"tilt": 10}, "Body": {"forward": -3}},
    "think": {"UpperArm.R": {"forward": 25, "side": 8}, "Forearm.R": {"forward": 135, "side": -10}, "Head": {"tilt": -8, "forward": 6}},
    "hips": {"UpperArm.*": {"side": 38, "forward": -8}, "Forearm.*": {"forward": 70, "side": -40}},
    "arms-crossed": {"UpperArm.*": {"forward": 22, "side": 12}, "Forearm.*": {"forward": 100, "side": -60}},
    "happy": {"Head": {"forward": -8}, "Body": {"forward": -4}, "UpperArm.*": {"side": 14}},
    "sad": {"Head": {"forward": 22}, "Body": {"forward": 10}, "UpperArm.*": {"side": -3}},
    "surprised": {"Head": {"forward": -12}, "Body": {"forward": -6}, "UpperArm.*": {"forward": 28, "side": 30}, "Forearm.*": {"forward": 60}},
    "angry": {"Head": {"forward": 10}, "Body": {"forward": 8}, "UpperArm.*": {"side": 20, "forward": 10}, "Forearm.*": {"forward": 50}},
    "lean-in": {"Body": {"forward": 14}, "Head": {"forward": -6}},
    "lean-back": {"Body": {"forward": -10}, "Head": {"forward": 4}},
    "sit": {"Thigh.*": {"forward": 88}, "Shin.*": {"forward": -88}, "Hips": {"lift": -0.0}},
}

# Moves every biped has: (seconds, loop, about, [(time, {bone: turn}), ...]).
BIPED_MOVES: dict[str, tuple[float, bool, str, list[tuple[float, dict[str, dict[str, float]]]]]] = {
    "wave": (1.6, False, "raises the right hand and waves", [
        (0.0, {}),
        (0.3, {"UpperArm.R": {"forward": 20, "side": 70}, "Forearm.R": {"forward": 20, "side": 70}}),
        (0.55, {"UpperArm.R": {"forward": 20, "side": 70}, "Forearm.R": {"forward": 20, "side": 40}}),
        (0.8, {"UpperArm.R": {"forward": 20, "side": 70}, "Forearm.R": {"forward": 20, "side": 85}}),
        (1.05, {"UpperArm.R": {"forward": 20, "side": 70}, "Forearm.R": {"forward": 20, "side": 40}}),
        (1.3, {"UpperArm.R": {"forward": 20, "side": 70}, "Forearm.R": {"forward": 20, "side": 70}}),
        (1.6, {}),
    ]),
    "nod": (0.8, False, "nods yes twice", [(0.0, {}), (0.2, {"Head": {"forward": 16}}), (0.4, {"Head": {"forward": -2}}), (0.6, {"Head": {"forward": 12}}), (0.8, {})]),
    "shake-head": (1.0, False, "shakes the head no", [(0.0, {}), (0.2, {"Head": {"turn": 22}}), (0.45, {"Head": {"turn": -22}}), (0.7, {"Head": {"turn": 16}}), (1.0, {})]),
    "shrug": (1.1, False, "shrugs, hands open", [(0.0, {}), (0.35, BIPED_POSES["shrug"]), (0.8, BIPED_POSES["shrug"]), (1.1, {})]),
    "laugh": (1.2, False, "laughs, head back, shoulders shaking", [
        (0.0, {}), (0.2, {"Head": {"forward": -16}, "Body": {"forward": -6}}), (0.35, {"Head": {"forward": -10}, "Body": {"forward": -3}}),
        (0.5, {"Head": {"forward": -16}, "Body": {"forward": -6}}), (0.65, {"Head": {"forward": -10}, "Body": {"forward": -3}}),
        (0.8, {"Head": {"forward": -14}, "Body": {"forward": -5}}), (1.2, {}),
    ]),
    "talk": (2.4, True, "small hand gestures while talking; loop it over a line", [
        (0.0, {}),
        (0.4, {"UpperArm.R": {"forward": 24, "side": 12}, "Forearm.R": {"forward": 60}, "Head": {"forward": 3, "turn": -3}}),
        (0.9, {"UpperArm.R": {"forward": 30, "side": 18}, "Forearm.R": {"forward": 75, "side": 15}, "Head": {"forward": -2}}),
        (1.4, {"UpperArm.L": {"forward": 22, "side": 14}, "Forearm.L": {"forward": 65}, "Head": {"turn": 4, "forward": 2}}),
        (1.9, {"UpperArm.*": {"forward": 22, "side": 16}, "Forearm.*": {"forward": 55, "side": 10}, "Head": {"forward": 4}}),
        (2.4, {}),
    ]),
    "walk": (1.0, True, "walks; loop it while moving with move_to", [
        (0.0, {"Thigh.L": {"forward": 24}, "Thigh.R": {"forward": -20}, "Shin.R": {"forward": -18}, "UpperArm.L": {"forward": -16}, "UpperArm.R": {"forward": 16}, "Hips": {"lift": 0.0}}),
        (0.25, {"Thigh.L": {"forward": 2}, "Thigh.R": {"forward": 2}, "Shin.L": {"forward": -30}, "UpperArm.*": {"forward": 0}, "Hips": {"lift": 0.025}}),
        (0.5, {"Thigh.R": {"forward": 24}, "Thigh.L": {"forward": -20}, "Shin.L": {"forward": -18}, "UpperArm.R": {"forward": -16}, "UpperArm.L": {"forward": 16}, "Hips": {"lift": 0.0}}),
        (0.75, {"Thigh.L": {"forward": 2}, "Thigh.R": {"forward": 2}, "Shin.R": {"forward": -30}, "UpperArm.*": {"forward": 0}, "Hips": {"lift": 0.025}}),
        (1.0, {"Thigh.L": {"forward": 24}, "Thigh.R": {"forward": -20}, "Shin.R": {"forward": -18}, "UpperArm.L": {"forward": -16}, "UpperArm.R": {"forward": 16}, "Hips": {"lift": 0.0}}),
    ]),
    "jump": (0.9, False, "a small jump for joy", [
        (0.0, {}), (0.2, {"Thigh.*": {"forward": 30}, "Shin.*": {"forward": -50}, "Hips": {"lift": -0.08}, "UpperArm.*": {"forward": -20}}),
        (0.45, {"Hips": {"lift": 0.22}, "UpperArm.*": {"forward": 40, "side": 50}, "Head": {"forward": -10}}),
        (0.7, {"Thigh.*": {"forward": 20}, "Shin.*": {"forward": -30}, "Hips": {"lift": -0.04}}), (0.9, {}),
    ]),
    "bow": (1.4, False, "bows", [(0.0, {}), (0.45, {"Body": {"forward": 38}, "Head": {"forward": 10}}), (0.95, {"Body": {"forward": 38}, "Head": {"forward": 10}}), (1.4, {})]),
}


def _expand(turns: dict[str, dict[str, float]]) -> dict[str, dict[str, float]]:
    out: dict[str, dict[str, float]] = {}
    for bone, turn in turns.items():
        for name in _both(bone) if "*" in bone else [bone]:
            out[name] = dict(turn)
    return out


# ---------- The kit ----------


class Move:
    """A named move of the figure: its keys are set in seconds from its start. Made by c.move()."""

    def __init__(self, kit: "Kit", name: str, seconds: float, loop: bool, about: str):
        self.kit = kit
        self.name = name
        self.seconds = seconds
        self.loop = loop
        self.about = about
        self.keys: list[tuple[float, dict[str, dict[str, float]]]] = []

    def key(self, at: float, turns: dict[str, dict[str, float]] | None = None, **bones):
        """
        The figure's pose at a moment, in seconds from the move's start: the bones that are
        turned, each as {"forward": .., "side": .., "turn": .., "tilt": .., "lift": ..}. A bone
        a key leaves out stands as it was before the move. "UpperArm.*" names both sides.
        """
        merged = dict(turns or {})
        merged.update({k.replace("_", "."): v for k, v in bones.items()})
        self.keys.append((float(at), merged))
        return self


class Kit:
    def __init__(self, name: str, role: str, palette: dict[str, str], look: str = ""):
        self.name = name
        self.role = role
        self.theme = Theme({k: palette.get(k, "#888888") for k in PALETTE_KEYS})
        self.look = look
        self.scene = bpy.context.scene
        self.root = bpy.data.objects.new(name, None)
        self.root.empty_display_size = 0.3
        self.scene.collection.objects.link(self.root)
        self.armature = None
        self.height: float | None = None
        self.kind = "none"
        self.outline_width = 0.012
        self._poses: dict[str, dict[str, dict[str, float]]] = {}
        self._moves: dict[str, Move] = {}
        self._mouth: dict | None = None
        self._eyes: list[str] = []
        self._spots: list[dict] = []
        self._count = 0
        self.warnings: list[str] = []

    # ---------- Colour ----------

    def colour(self, value, alpha: float = 1.0):
        """A palette key ("accent"), a hex colour, or an RGBA tuple, as linear RGBA."""
        if isinstance(value, str):
            return hex_colour(self.theme.hex[value], alpha) if value in self.theme.hex else hex_colour(value, alpha)
        rgba = tuple(value)
        return (rgba[0], rgba[1], rgba[2], rgba[3] if len(rgba) > 3 else alpha)

    # ---------- The skeleton ----------

    def rig(self, kind: str = "biped", height: float = 1.75, arms: float = 1.0, legs: float = 1.0, outline: float | None = None):
        """
        Give the figure a skeleton. "biped" is the standard one (Root, Hips, Body, Head, Jaw,
        Eye.L/R, UpperArm, Forearm, Hand, Thigh, Shin and Foot on each side), with its poses
        and moves ready made. "none" for something with no skeleton: a set, or a prop that
        does not bend. `arms` and `legs` lengthen or shorten them (1 is a person's).
        """
        if self.armature is not None:
            raise RuntimeError("The figure already has a skeleton: call c.rig() once, first.")
        self.height = float(height)
        self.outline_width = outline if outline is not None else round(0.012 * max(0.4, min(2.5, height / 1.75)), 4)
        self.kind = kind
        if kind == "none":
            return None
        if kind != "biped":
            raise ValueError('kind is "biped" or "none". For another skeleton, call c.rig("none") and add bones with c.bone().')
        self._make_armature()
        for name, head, tail, parent in biped_bones(height, arms, legs):
            self.bone(name, head, tail, parent)
        for name, turns in BIPED_POSES.items():
            self._poses[name] = _expand(turns)
        for name, (seconds, loop, about, keys) in BIPED_MOVES.items():
            move = Move(self, name, seconds, loop, about)
            for at, turns in keys:
                move.key(at, _expand(turns))
            self._moves[name] = move
        self._mouth = {"bone": "Jaw", "kind": "rotate", "amount": 20.0}
        self._eyes = ["Eye.L", "Eye.R"]
        return self.armature

    def _make_armature(self):
        data = bpy.data.armatures.new(f"{self.name}-rig")
        self.armature = bpy.data.objects.new(f"{self.name}-rig", data)
        self.scene.collection.objects.link(self.armature)
        self.armature.parent = self.root
        self.armature.hide_render = True
        if self.kind == "none":
            self.kind = "custom"

    def bone(self, name: str, head, tail, parent: str | None = None):
        """Add a bone from `head` (its pivot) to `tail`. A shape bound to it turns about the head."""
        if self.armature is None:
            self._make_armature()
        bpy.context.view_layer.objects.active = self.armature
        bpy.ops.object.mode_set(mode="EDIT")
        try:
            bones = self.armature.data.edit_bones
            b = bones.get(name) or bones.new(name)
            b.head, b.tail = Vector(head), Vector(tail)
            if (b.tail - b.head).length < 1e-4:
                raise ValueError(f'The bone "{name}" has no length: its head and tail are the same point.')
            b.roll = 0.0
            if parent:
                if parent not in bones:
                    raise KeyError(f'The bone "{parent}" does not exist yet. Add a parent before its children.')
                b.parent = bones[parent]
        finally:
            bpy.ops.object.mode_set(mode="OBJECT")
        pb = self.armature.pose.bones[name]
        pb.rotation_mode = "QUATERNION"
        return name

    @property
    def bones(self) -> list[str]:
        return [b.name for b in self.armature.data.bones] if self.armature else []

    # ---------- Shapes ----------

    def _new(self, name: str | None, mesh_bm, at, rotation, colour, bone, outline, flat: bool, smooth: bool, shades: int):
        self._count += 1
        name = name or f"part-{self._count}"
        mesh = bpy.data.meshes.new(name)
        mesh_bm.to_mesh(mesh)
        mesh_bm.free()
        if smooth:
            mesh.shade_smooth()
        obj = bpy.data.objects.new(name, mesh)
        self.scene.collection.objects.link(obj)
        obj.location = Vector(at)
        if rotation:
            obj.rotation_euler = Euler([math.radians(a) for a in rotation])
        rgba = self.colour(colour)
        mesh.materials.append(flat_material(rgba) if flat else toon_material(rgba, shades=shades))
        self.attach(obj, bone=bone, outline=self.outline_width if outline is None else outline, painted=True)
        return obj

    def attach(self, obj, bone: str | None = None, colour=None, outline: float | None = None, painted: bool = False):
        """
        Make an object you built yourself with bpy part of the figure, bound to `bone` (or to
        nothing). With `colour`, it is painted in the cartoon look first.
        """
        if colour is not None and obj.type == "MESH":
            obj.data.materials.clear()
            obj.data.materials.append(toon_material(self.colour(colour)))
        width = self.outline_width if outline is None else outline
        if obj.type == "MESH" and width > 0 and not any(m.name == "toon-outline" for m in obj.modifiers):
            add_outline(obj, width)
        bpy.context.view_layer.update()
        world = obj.matrix_world.copy()
        if bone:
            if self.armature is None or bone not in self.armature.data.bones:
                raise KeyError(f'There is no bone called "{bone}". The bones: {", ".join(self.bones) or "none; call c.rig() first"}.')
            if obj.type != "MESH":
                raise TypeError(f'"{obj.name}" is a {obj.type.lower()}; only meshes can be bound to a bone.')
            obj.parent = self.armature
            obj.matrix_world = world
            group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
            group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
            mod = obj.modifiers.new("rig", "ARMATURE")
            mod.object = self.armature
            # The armature moves the shape first; the outline is grown around where it ends up.
            if obj.modifiers.find("rig") > 0:
                obj.modifiers.move(obj.modifiers.find("rig"), 0)
        else:
            obj.parent = self.root
            obj.matrix_world = world
        return obj

    def ball(self, name: str | None = None, at=(0, 0, 0), size=0.1, colour="primary", bone: str | None = None, rotation=None, outline: float | None = None, flat: bool = False, segments: int = 24, shades: int = 2):
        """A sphere, or an egg shape when `size` is (x, y, z) radii in metres."""
        sx, sy, sz = (size,) * 3 if isinstance(size, (int, float)) else size
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=max(8, segments // 2), radius=1.0)
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        return self._new(name, bm, at, rotation, colour, bone, outline, flat, True, shades)

    def box(self, name: str | None = None, at=(0, 0, 0), size=(0.2, 0.2, 0.2), colour="primary", bone: str | None = None, rotation=None, bevel: float = 0.0, outline: float | None = None, flat: bool = False, shades: int = 2):
        """A box `size` metres wide, deep and tall, centred on `at`. `bevel` rounds its edges (metres)."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=tuple(size), verts=bm.verts)
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=min(bevel, min(size) * 0.49), segments=3, affect="EDGES", profile=0.5)
        return self._new(name, bm, at, rotation, colour, bone, outline, flat, bevel > 0, shades)

    def cylinder(self, name: str | None = None, at=(0, 0, 0), radius: float = 0.1, depth: float = 0.2, colour="primary", bone: str | None = None, rotation=None, top: float | None = None, outline: float | None = None, flat: bool = False, segments: int = 24, shades: int = 2):
        """An upright cylinder centred on `at`. `top` is the radius at its top (0 for a cone)."""
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius if top is None else top, depth=depth)
        return self._new(name, bm, at, rotation, colour, bone, outline, flat, True, shades)

    def capsule(self, name: str | None = None, start=(0, 0, 0), end=(0, 0, 0.3), radius: float = 0.05, colour="primary", bone: str | None = None, outline: float | None = None, flat: bool = False, end_radius: float | None = None, shades: int = 2):
        """A rounded rod from `start` to `end`: an arm, a leg, a finger, a stalk. `end_radius` tapers it."""
        p1, p2 = Vector(start), Vector(end)
        axis = p2 - p1
        length = axis.length
        if length < 1e-5:
            raise ValueError("A capsule needs two different points.")
        r2 = radius if end_radius is None else end_radius
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=False, segments=16, radius1=radius, radius2=r2, depth=length)
        for r, z in ((radius, -length / 2), (r2, length / 2)):
            cap = bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=r)
            bmesh.ops.translate(bm, vec=(0, 0, z), verts=cap["verts"])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        rot = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=rot, verts=bm.verts)
        return self._new(name, bm, (p1 + p2) / 2, None, colour, bone, outline, flat, True, shades)

    def torus(self, name: str | None = None, at=(0, 0, 0), radius: float = 0.1, thickness: float = 0.03, colour="primary", bone: str | None = None, rotation=None, outline: float | None = None, shades: int = 2):
        """A ring: a doughnut, a tyre, a collar."""
        bm = bmesh.new()
        major, minor = 24, 10
        rings = []
        for i in range(major):
            a = math.tau * i / major
            ring = []
            for j in range(minor):
                b = math.tau * j / minor
                d = radius + thickness * math.cos(b)
                ring.append(bm.verts.new((d * math.cos(a), d * math.sin(a), thickness * math.sin(b))))
            rings.append(ring)
        for i in range(major):
            for j in range(minor):
                a, b = rings[i][j], rings[(i + 1) % major][j]
                c, d = rings[(i + 1) % major][(j + 1) % minor], rings[i][(j + 1) % minor]
                bm.faces.new((a, b, c, d))
        return self._new(name, bm, at, rotation, colour, bone, outline, False, True, shades)

    def text(self, body: str, at=(0, 0, 0), size: float = 0.2, colour="text", rotation=(90, 0, 0), extrude: float = 0.0, name: str | None = None):
        """Words: a sign on a wall, a menu board. Flat, in one colour, facing -y unless turned."""
        curve = bpy.data.curves.new(name or "text", "FONT")
        curve.body = body
        curve.size = size
        curve.extrude = extrude
        curve.align_x = "CENTER"
        curve.align_y = "CENTER"
        obj = bpy.data.objects.new(name or "text", curve)
        self.scene.collection.objects.link(obj)
        obj.location = Vector(at)
        obj.rotation_euler = Euler([math.radians(a) for a in rotation])
        curve.materials.append(flat_material(self.colour(colour)))
        obj.parent = self.root
        return obj

    # ---------- Faces and limbs ----------

    def eyes(self, at=(0.06, -0.15, 1.5), size: float = 0.05, colour="#FFFFFF", pupil="#141414", pupil_size: float = 0.5, apart: float | None = None, bones=("Eye.L", "Eye.R"), outline: float | None = None):
        """
        Two eyes, mirrored: `at` is the left eye's centre (x > 0); the right one is at -x. Each
        is a white ball with a pupil, bound to its eye bone so it blinks. `pupil_size` is the
        pupil's share of the eye.
        """
        x, y, z = at
        if apart is not None:
            x = apart / 2
        made = []
        for side, s, bone in (("L", 1, bones[0]), ("R", -1, bones[1])):
            centre = Vector((s * x, y, z))
            if self.armature is not None and bone not in self.armature.data.bones:
                self.bone(bone, centre, centre + Vector((0, -size, 0)), "Head" if "Head" in self.armature.data.bones else None)
            elif self.armature is not None:
                self._move_bone(bone, centre, centre + Vector((0, -size, 0)))
            white = self.ball(f"Eye.{side}", centre, (size, size * 0.6, size * 1.15), colour, bone=bone if self.armature else None, flat=True, outline=self.outline_width * 0.7 if outline is None else outline)
            dot = self.ball(f"Pupil.{side}", centre + Vector((0, -size * 0.48, size * 0.06)), (size * pupil_size, size * 0.25, size * pupil_size * 1.1), pupil, bone=bone if self.armature else None, flat=True, outline=0)
            made += [white, dot]
        if self.armature is not None:
            self._eyes = list(bones)
        return made

    def _move_bone(self, name: str, head, tail):
        bpy.context.view_layer.objects.active = self.armature
        bpy.ops.object.mode_set(mode="EDIT")
        try:
            b = self.armature.data.edit_bones[name]
            b.head, b.tail = Vector(head), Vector(tail)
        finally:
            bpy.ops.object.mode_set(mode="OBJECT")

    def mouth(self, at=(0, -0.16, 1.38), width: float = 0.1, colour="#3B0A0A", kind: str = "open", open: float | None = None, lower=None, height: float | None = None):
        """
        A mouth that opens as the character speaks. Two kinds:

          "open"  a dark mouth that grows taller as it opens: for a face with no snout.
                  `open` is how many times taller it gets at the widest (3 by default).
          "jaw"   a lower jaw that swings down: give `lower`, the colour of the chin or lower
                  snout that drops, for a muzzle or a beak. `open` is in degrees (22 by default).

        `at` is the middle of the mouth on the face's surface; `width` its width in metres.
        """
        if self.armature is None:
            raise RuntimeError("A mouth that speaks needs a skeleton: call c.rig() first.")
        centre = Vector(at)
        tall = height if height is not None else width * 0.32
        head = "Head" if "Head" in self.armature.data.bones else None
        made = []
        if kind == "open":
            bone = "Mouth"
            top = centre + Vector((0, 0, tall * 0.45))
            if bone in self.armature.data.bones:
                self._move_bone(bone, top, top + Vector((0, -width * 0.4, 0)))
            else:
                self.bone(bone, top, top + Vector((0, -width * 0.4, 0)), head)
            made.append(self.ball("Mouth", centre, (width / 2, width * 0.16, tall / 2), colour, bone=bone, flat=True, outline=0))
            self._mouth = {"bone": bone, "kind": "scale", "amount": 3.0 if open is None else max(1.2, float(open))}
        elif kind == "jaw":
            bone = "Jaw"
            pivot = centre + Vector((0, width * 0.7, tall * 0.4))
            if bone in self.armature.data.bones:
                self._move_bone(bone, pivot, centre + Vector((0, -width * 0.4, 0)))
            else:
                self.bone(bone, pivot, centre + Vector((0, -width * 0.4, 0)), head)
            made.append(self.ball("Mouth", centre + Vector((0, width * 0.05, -tall * 0.3)), (width / 2, width * 0.2, tall * 0.9), colour, bone=head, flat=True, outline=0))
            if lower is not None:
                made.append(self.ball("Jaw", centre + Vector((0, 0.0, -tall * 0.55)), (width * 0.56, width * 0.34, tall * 0.55), lower, bone=bone, outline=self.outline_width * 0.6))
            self._mouth = {"bone": bone, "kind": "rotate", "amount": 22.0 if open is None else float(open)}
        else:
            raise ValueError('kind is "open" or "jaw".')
        return made

    def limbs(self, colour="primary", hands=None, legs=None, feet=None, thickness: float = 1.0, outline: float | None = None):
        """
        Arms and legs along the biped skeleton's bones: rounded rods in `colour`, hands as balls
        in `hands`, legs in `legs` and shoes in `feet` (each the same colour unless given).
        `thickness` makes them fatter or thinner.
        """
        if self.kind != "biped":
            raise RuntimeError('c.limbs() follows the biped skeleton: call c.rig("biped") first.')
        h = self.height or 1.75
        r = 0.035 * h * thickness
        bones = self.armature.data.bones
        made = []
        for side in ("L", "R"):
            ua, fa, hd = bones[f"UpperArm.{side}"], bones[f"Forearm.{side}"], bones[f"Hand.{side}"]
            made.append(self.capsule(f"UpperArm.{side}", ua.head_local, ua.tail_local, r, colour, bone=ua.name, outline=outline))
            made.append(self.capsule(f"Forearm.{side}", fa.head_local, fa.tail_local, r * 0.9, colour, bone=fa.name, outline=outline))
            made.append(self.ball(f"Hand.{side}", (hd.head_local + hd.tail_local) / 2, r * 1.35, hands or colour, bone=hd.name, outline=outline))
            th, sh, ft = bones[f"Thigh.{side}"], bones[f"Shin.{side}"], bones[f"Foot.{side}"]
            made.append(self.capsule(f"Thigh.{side}", th.head_local, th.tail_local, r * 1.25, legs or colour, bone=th.name, outline=outline))
            made.append(self.capsule(f"Shin.{side}", sh.head_local, sh.tail_local, r * 1.05, legs or colour, bone=sh.name, outline=outline))
            made.append(self.ball(f"Foot.{side}", (ft.head_local + ft.tail_local) / 2 + Vector((0, 0, -0.01 * h)), (r * 1.4, r * 2.4, r * 1.0), feet or legs or colour, bone=ft.name, outline=outline))
        return made

    # ---------- Poses and moves ----------

    def pose(self, name: str, turns: dict[str, dict[str, float]] | None = None, **bones):
        """
        A look shots can ask for by name: c.pose("point", {"UpperArm.R": {"forward": 80}}).
        Each bone is turned from where it rests:

          forward  its far end swings toward the figure's front (negative: backwards)
          side     its far end swings away from the body's middle line (for .L to +x, .R to -x;
                   for the Head or Body, `tilt` leans it toward the figure's left)
          turn     it turns about the vertical, toward the figure's left (negative: right)
          tilt     it leans sideways
          lift     it moves up by this many metres (for Hips or Root: a crouch or a hop)

        Degrees, except lift. "UpperArm.*" sets both sides the same, mirrored.
        """
        _check_name(name, "pose")
        merged = dict(turns or {})
        merged.update({k.replace("_", "."): v for k, v in bones.items()})
        self._poses[name] = _expand(merged)
        return self

    def move(self, name: str, seconds: float, loop: bool = False, about: str = "") -> Move:
        """A named move, `seconds` long: set its keys with .key(at, {bone: turn}). It starts and ends at rest unless you key it."""
        _check_name(name, "move")
        move = Move(self, name, float(seconds), loop, about)
        self._moves[name] = move
        return move

    def spot(self, name: str, x: float, y: float = 0.0, z: float = 0.0):
        """A place to stand on a set: x across, y deep (positive is further back), z up (a seat, a stage)."""
        self._spots.append({"name": name, "x": float(x), "y": float(y), "z": float(z)})

    def size_of(self, obj=None) -> tuple[float, float, float]:
        low, high = self._bounds(obj)
        return tuple(high - low)

    def _bounds(self, obj=None):
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        objs = [obj] if obj is not None else [o for o in self.scene.objects if o.type in ("MESH", "FONT")]
        points = []
        for o in objs:
            ev = o.evaluated_get(depsgraph)
            try:
                mesh = ev.to_mesh()
            except RuntimeError:
                continue
            points += [ev.matrix_world @ v.co for v in mesh.vertices]
            ev.to_mesh_clear()
        if not points:
            return Vector((0, 0, 0)), Vector((0, 0, 0))
        return Vector((min(p[i] for p in points) for i in range(3))), Vector((max(p[i] for p in points) for i in range(3)))

    # ---------- Finishing ----------

    def _quat(self, bone_name: str, turn: dict[str, float]) -> tuple[Quaternion, Vector]:
        return turn_to_local(self.armature, bone_name, turn)

    def finish(self):
        """Check the figure, store its poses and moves, and say what a card needs. Returns (problems, warnings, hints)."""
        problems: list[str] = []
        warnings = list(self.warnings)
        meshes = [o for o in self.scene.objects if o.type in ("MESH", "FONT")]
        if not meshes:
            problems.append("Nothing was built: add shapes with c.ball(), c.box(), c.cylinder(), c.capsule() or your own meshes with c.attach().")
            return problems, warnings, {}
        for obj in list(self.scene.objects):
            if obj.type in ("CAMERA", "LIGHT"):
                bpy.data.objects.remove(obj)
        for obj in self.scene.objects:
            if obj is not self.root and obj.parent is None:
                world = obj.matrix_world.copy()
                obj.parent = self.root
                obj.matrix_world = world
        poses: dict[str, dict[str, list[float]]] = {}
        for name, turns in self._poses.items():
            if self.armature is None:
                problems.append(f'The pose "{name}" turns bones, and the figure has no skeleton.')
                continue
            stored = {}
            for bone, turn in turns.items():
                if bone not in self.armature.data.bones:
                    problems.append(f'The pose "{name}" turns "{bone}", which is not a bone. The bones: {", ".join(self.bones)}.')
                    continue
                q, loc = self._quat(bone, turn)
                stored[bone] = [round(v, 5) for v in (*q, *loc)]
            poses[name] = stored
        moves = {}
        if self._moves and self.armature is None:
            problems.append("Moves turn bones, and the figure has no skeleton.")
        elif self._moves:
            moves = self._bake_moves(problems)
        low, high = self._bounds()
        if high.z - low.z < 0.02:
            problems.append("The figure is flat: it is less than 2 cm tall.")
        if self.role == "character" and self.armature is None:
            warnings.append("A character without a skeleton cannot pose, talk or blink. Call c.rig(\"biped\") or add bones with c.bone().")
        if self.role == "character" and self._mouth is None:
            warnings.append("The character has no mouth that speaks: add one with c.mouth().")
        if self.role == "character" and abs((low.x + high.x) / 2) > 0.25 * max(0.1, high.x - low.x):
            warnings.append("The figure is not centred on x = 0: it will stand off its spot.")
        if low.z < -0.05 * max(0.1, high.z - low.z):
            warnings.append("Part of the figure is below the ground (z < 0).")
        hints = {
            "object": self.root.name,
            "armature": self.armature.name if self.armature else None,
            "bones": self.bones,
            "rig": self.kind,
            "mouth": self._mouth if self._mouth and self.armature and self._mouth["bone"] in self.armature.data.bones else None,
            "blink": {"bones": [b for b in self._eyes if self.armature and b in self.armature.data.bones]} if self._eyes and self.armature else None,
            "poses": poses,
            "moves": moves,
            "spots": self._spots,
            "size": [round(v, 4) for v in (high - low)],
            "min": [round(v, 4) for v in low],
            "max": [round(v, 4) for v in high],
        }
        if hints["blink"] is not None and not hints["blink"]["bones"]:
            hints["blink"] = None
        self.root["studio_puppet"] = True
        return problems, warnings, hints

    def _bake_moves(self, problems: list[str]) -> dict:
        """Each move becomes an action on the skeleton, named "move:<name>", keyed in quaternions at 24 frames a second."""
        out = {}
        rig = self.armature
        rig.animation_data_create()
        for name, move in self._moves.items():
            if not move.keys:
                problems.append(f'The move "{name}" has no keys: set them with .key(at, {{bone: turn}}).')
                continue
            bones = sorted({b for _, turns in move.keys for b in turns})
            bad = [b for b in bones if b not in rig.data.bones]
            if bad:
                problems.append(f'The move "{name}" turns {", ".join(bad)}, which {"is not a bone" if len(bad) == 1 else "are not bones"}. The bones: {", ".join(self.bones)}.')
                continue
            keys = sorted(move.keys, key=lambda k: k[0])
            if keys[0][0] > 0:
                keys.insert(0, (0.0, {}))
            if keys[-1][0] < move.seconds:
                keys.append((move.seconds, {}))
            action = bpy.data.actions.new(f"move:{name}")
            action.use_fake_user = True
            rig.animation_data.action = action
            for at, turns in keys:
                frame = round(at * FPS)
                for bone in bones:
                    q, loc = self._quat(bone, turns.get(bone, {}))
                    pb = rig.pose.bones[bone]
                    pb.rotation_quaternion = q
                    pb.location = loc
                    pb.keyframe_insert("rotation_quaternion", frame=frame, group=bone)
                    pb.keyframe_insert("location", frame=frame, group=bone)
            for bone in bones:
                pb = rig.pose.bones[bone]
                pb.rotation_quaternion = Quaternion()
                pb.location = Vector()
            rig.animation_data.action = None
            out[name] = {"action": action.name, "loop": bool(move.loop), "about": move.about[:120], "seconds": move.seconds}
        return out


def _check_name(name: str, what: str) -> None:
    if not name or not name[0].isalpha() or any(ch not in NAME_OK for ch in name) or len(name) > 30:
        raise ValueError(f'A {what} is named in lower case with dashes, such as "point" or "hands-open", not "{name}".')


def turn_to_local(rig, bone_name: str, turn: dict[str, float]) -> tuple[Quaternion, Vector]:
    """
    A turn in the figure's own words (forward, side, turn, tilt, lift) as the rotation and
    location a pose bone takes. The figure faces -y, its left is +x and up is +z.
    """
    bone = rig.data.bones[bone_name]
    rest = bone.matrix_local.to_3x3()
    direction = (bone.tail_local - bone.head_local).normalized()
    centre_x = bone.head_local.x
    away = 1.0 if centre_x > 1e-4 else -1.0 if centre_x < -1e-4 else 1.0
    middle = abs(centre_x) <= 1e-4

    def signed(axis: Vector, want: Vector) -> float:
        """+1 if a small turn about `axis` moves the bone's far end along `want`, else -1."""
        moved = Quaternion(axis, 0.01) @ direction
        return 1.0 if (moved - direction).dot(want) >= 0 else -1.0

    rotation = Quaternion()
    forward = float(turn.get("forward", 0.0))
    if forward:
        axis = Vector((1, 0, 0))
        # A bone that points forward or back (a jaw, a foot) swings its end down for "forward".
        want = Vector((0, -1, 0)) if abs(direction.y) < 0.75 else Vector((0, 0, -1))
        rotation = Quaternion(axis, math.radians(forward) * signed(axis, want)) @ rotation
    side = float(turn.get("side", 0.0))
    if side and not middle:
        axis = Vector((0, 1, 0)) if abs(direction.y) < 0.75 else Vector((0, 0, 1))
        rotation = Quaternion(axis, math.radians(side) * signed(axis, Vector((away, 0, 0)))) @ rotation
    tilt = float(turn.get("tilt", 0.0)) + (side if middle else 0.0)
    if tilt:
        axis = Vector((0, 1, 0))
        rotation = Quaternion(axis, math.radians(tilt) * signed(axis, Vector((1, 0, 0)))) @ rotation
    spin = float(turn.get("turn", 0.0))
    if spin:
        rotation = Quaternion(Vector((0, 0, 1)), math.radians(spin)) @ rotation
    # From the figure's axes into the bone's own: R_local = B^-1 R B.
    local = (rest.inverted() @ rotation.to_matrix() @ rest).to_quaternion()
    lift = float(turn.get("lift", 0.0))
    loc = rest.inverted() @ Vector((0, 0, lift)) if lift else Vector((0, 0, 0))
    return local, loc


# ---------- Reading a file back ----------


def inspect_puppet(file: str | None = None) -> dict:
    """What a 3D cast member's file holds: its root, skeleton, size, and the moves saved in it."""
    if file:
        bpy.ops.wm.open_mainfile(filepath=file, load_ui=False)
    roots = [o for o in bpy.data.objects if o.get("studio_puppet")]
    found = []
    for root in roots:
        rig = next((o for o in root.children_recursive if o.type == "ARMATURE"), None)
        meshes = [o for o in root.children_recursive if o.type in ("MESH", "FONT")]
        depsgraph = bpy.context.evaluated_depsgraph_get()
        pts = []
        for o in meshes:
            ev = o.evaluated_get(depsgraph)
            try:
                m = ev.to_mesh()
            except RuntimeError:
                continue
            pts += [ev.matrix_world @ v.co for v in m.vertices]
            ev.to_mesh_clear()
        low = Vector((min(p[i] for p in pts) for i in range(3))) if pts else Vector()
        high = Vector((max(p[i] for p in pts) for i in range(3))) if pts else Vector()
        found.append({
            "name": root.name,
            "armature": rig.name if rig else None,
            "bones": [b.name for b in rig.data.bones] if rig else [],
            "parts": len(meshes),
            "size": [round(v, 4) for v in (high - low)],
            "min": [round(v, 4) for v in low],
            "max": [round(v, 4) for v in high],
        })
    actions = [{"name": a.name, "start": int(a.frame_range[0]), "end": int(a.frame_range[1])} for a in bpy.data.actions if a.name.startswith("move:")]
    return {"ok": True, "blender": bpy.app.version_string, "puppets": found, "actions": actions, "fps": FPS}
