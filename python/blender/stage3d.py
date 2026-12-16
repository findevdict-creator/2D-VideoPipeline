"""The 3D stage: cartoon shots acted by 3D cast members.

A cartoon shot whose cast was built with pipeline_puppet is staged here instead of on the
flat stage of cartoon.py. The scene's code is the same kind of thing:

    def build(s):
        s.set("Diner")
        barry = s.actor("Barry", at="booth-left", facing="Penny")
        penny = s.actor("Penny", at="booth-right", facing="Barry")
        barry.look("hand-up", at=s.line(0))
        barry.play("talk", at=s.line(0), until=s.line_end(0), repeat=True)
        s.view(0, on=[barry, penny], size="medium", angle=-20)
        s.cut(s.line(1), on=penny, size="close", angle=25)

Characters are placed and directed, never rebuilt. Their mouths follow the recorded lines
and they blink without being asked. Everything is drawn in the cartoon look.

The stage is 3D: x runs left to right as the camera first sees it, y runs away from the
camera (positive is further back), z is up, and the ground is z = 0. One unit is a metre.
"""

from __future__ import annotations

import math
import random
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

from cartoon import _action_curves
from pipeline_blender import Studio
from pipeline_puppet import MOUTH_OPEN, turn_to_local
from toon import flat_material

SIZES = ("wide", "full", "medium", "close")
TILT = {"wide": 12.0, "full": 8.0, "medium": 4.0, "close": 2.0}
FACINGS = {"front": 0.0, "right": 90.0, "left": -90.0, "back": 180.0}
SEATED_BONES = ("Root", "Hips", "Thigh", "Shin", "Foot")
BLEND = 5  # frames a look takes to settle in


def append_file(file: str):
    """Bring a cast member's file into the scene: its objects (no cameras or lights) and its moves, by their names in the file."""
    with bpy.data.libraries.load(str(file), link=False) as (source, into):
        names = list(source.actions)
        into.objects = list(source.objects)
        into.actions = list(names)
    scene = bpy.context.scene
    added = []
    for obj in into.objects:
        if obj is None or obj.type in ("CAMERA", "LIGHT"):
            continue
        scene.collection.objects.link(obj)
        added.append(obj)
    actions = {name: action for name, action in zip(names, into.actions) if action is not None}
    root = next((o for o in added if o.get("studio_puppet")), None)
    if root is None:
        raise ValueError(f"{Path(file).name} is not a 3D cast member: it has no figure built by the studio's kit.")
    for obj in added:
        if obj.animation_data:
            obj.animation_data.action = None
    return root, added, actions


def bounds(objects):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objects:
        if o.type not in ("MESH", "FONT") or o.hide_render:
            continue
        ev = o.evaluated_get(depsgraph)
        try:
            mesh = ev.to_mesh()
        except RuntimeError:
            continue
        mw = ev.matrix_world
        pts += [mw @ v.co for v in mesh.vertices]
        ev.to_mesh_clear()
    if not pts:
        return Vector((0, 0, 0)), Vector((0, 0, 1))
    return Vector((min(p[i] for p in pts) for i in range(3))), Vector((max(p[i] for p in pts) for i in range(3)))


def _yaw_to(src: Vector, dst: Vector) -> float:
    """The turn, in degrees, that makes something at src face dst. 0 faces -y (the camera at the start)."""
    d = dst - src
    if d.length < 1e-6:
        return 0.0
    return math.degrees(math.atan2(d.x, -d.y))


def _up_axis(rig, bone: str) -> int:
    """Which of a bone's own axes (0 x, 2 z) points most nearly up: the one a blink or an opening mouth squashes."""
    m = rig.data.bones[bone].matrix_local.to_3x3()
    return 0 if abs(m.col[0].z) > abs(m.col[2].z) else 2


# ---------- A figure on the stage ----------


class Actor3D:
    """A 3D cast member on the stage. Made by `s.actor()` or `s.prop()`; a shot only places and directs it."""

    def __init__(self, stage: "Stage3D", name: str, entry: dict):
        self.stage = stage
        self.name = name
        self.card = entry["card"]
        self.rig_card = self.card.get("rig") or {}
        root, added, actions = append_file(entry["file"])
        self.root = root
        self.objects = added
        self.armature = next((o for o in added if o.type == "ARMATURE"), None)
        self._actions = actions
        low, high = bounds(added)
        self._built_height = max(high.z - low.z, 1e-3)
        self._built_width = max(high.x - low.x, high.y - low.y, 1e-3)
        self._scale = 1.0
        self.height = self._built_height
        self._at = Vector((0, 0, 0))
        self._yaw = 0.0
        self._looks: list[tuple[int, str]] = []
        self._seats: list[tuple[int, bool]] = []
        self._plays: list[dict] = []
        self._holds: list[dict] = []
        self._gaze: list[tuple[int, float]] = []
        self.sitting = False
        hips = self.armature.data.bones.get("Hips") if self.armature is not None else None
        self._hip = (hips.head_local.z - low.z) if hips else None
        if self.armature is not None:
            for pb in self.armature.pose.bones:
                pb.rotation_mode = "QUATERNION"

    # --- where it stands ---

    def _apply(self):
        self.root.location = self._at - Vector((0, 0, self._sink() if self.sitting else 0.0))
        self.root.rotation_euler = (0, 0, math.radians(self._yaw))
        self.root.scale = (self._scale,) * 3

    def _key(self, frame: int, ease: str = "smooth"):
        for prop in ("location", "rotation_euler", "scale"):
            self.stage.key(self.root, prop, frame, None, ease)

    def place(self, at, height: float | None = None, facing=None):
        """Stand it somewhere before the shot starts: a spot's name, an x, (x, y) or (x, y, z). `height` in metres."""
        self._at = Vector(self.stage.where(at))
        if height:
            self._scale = height / self._built_height
            self.height = height
        if facing is not None:
            self._yaw = self._facing(facing)
        self._apply()
        return self

    @property
    def x(self) -> float:
        return self._at.x

    @property
    def tall(self) -> float:
        """How much of it there is from top to bottom now: less when sitting."""
        return self.height * (0.72 if self.sitting else 1.0)

    @property
    def top(self) -> float:
        """How high the top of its head is now."""
        return self._at.z - (self._sink() if self.sitting else 0.0) + self.height

    @property
    def feet(self) -> float:
        """How high its lowest part is now."""
        return self.top - self.tall

    def _sink(self) -> float:
        # Sitting, the hips come down onto the seat: the figure drops by its hip height, less a little for the cushion.
        return (self._hip or self.height * 0.5) * self._scale - 0.06 * self.height

    def sit(self, at=0, over: float = 0.4):
        """Sit down on the seat it is at (a spot with a z above the floor) from a moment on. Takes the look "sit"."""
        if "sit" not in (self.rig_card.get("poses") or {}):
            raise KeyError(f'{self.name} has no look called "sit", so it cannot sit.')
        frame = self.stage.frame(at)
        if frame > 0:
            self._key(max(0, frame - max(1, round(over * self.stage.fps))))
        self.sitting = True
        self._apply()
        self._key(frame)
        start = max(0, frame - max(1, round(over * self.stage.fps))) if frame > 0 else 0
        self._looks.append((start, "sit"))
        self._seats.append((start, True))
        return self

    def stand(self, at=0, over: float = 0.4):
        """Stand up again from a moment on, on the floor in front of the seat."""
        frame = self.stage.frame(at)
        self._key(max(0, frame - max(1, round(over * self.stage.fps))))
        self.sitting = False
        self._apply()
        self._key(frame)
        start = max(0, frame - max(1, round(over * self.stage.fps)))
        self._looks.append((start, "rest"))
        self._seats.append((start, False))
        return self

    def _facing(self, facing, cheat: float | None = None) -> float:
        """A facing as a turn in degrees: "front", "left", "right", "back", a number of degrees, another figure or a spot."""
        if isinstance(facing, (int, float)):
            return float(facing)
        if isinstance(facing, str) and facing in FACINGS:
            return FACINGS[facing]
        if isinstance(facing, Actor3D):
            target = facing._at
        elif isinstance(facing, str) and facing in self.stage._actors:
            target = self.stage._actors[facing]._at
        elif isinstance(facing, str) and facing in self.stage._cast and facing not in self.stage._spots:
            # Someone not on the stage yet: faced as soon as they come on.
            self.stage._waiting.append((self, facing, cheat))
            return self._yaw
        else:
            target = Vector(self.stage.where(facing))
        yaw = _yaw_to(self._at, target)
        # Turned a little toward the camera, as actors cheat, so faces read and nobody is in flat profile.
        share = self.stage.cheat if cheat is None else cheat
        return yaw * (1 - share)

    def face(self, facing, at=0, over: float = 0.3, cheat: float | None = None):
        """
        Turn at a moment, over `over` seconds: "front" (toward the camera's first place),
        "left", "right", "back", a number of degrees, or another figure or a spot to face.
        Facing someone, it turns only part of the way (`cheat`, 0.3 by default) so its face
        stays toward the camera.
        """
        frame = self.stage.frame(at)
        start = max(0, frame - max(1, round(over * self.stage.fps))) if frame > 0 else 0
        if frame > 0:
            self._key(start)
        new = self._facing(facing, cheat)
        # Turn the short way round.
        while new - self._yaw > 180:
            new -= 360
        while new - self._yaw < -180:
            new += 360
        self._yaw = new
        self._apply()
        self._key(frame)
        return self

    def turn_head(self, toward, at=0, over: float = 0.3):
        """Turn only the head toward another figure, a spot, or a number of degrees (positive: its left), and keep it there."""
        if isinstance(toward, (int, float)):
            yaw = float(toward)
        else:
            target = toward._at if isinstance(toward, Actor3D) else Vector(self.stage.where(toward))
            yaw = _yaw_to(self._at, target) - self._yaw
            while yaw > 180:
                yaw -= 360
            while yaw < -180:
                yaw += 360
            yaw = max(-70.0, min(70.0, yaw))
        frame = self.stage.frame(at)
        before = self._gaze[-1][1] if self._gaze else 0.0
        self._gaze.append((max(0, frame - round(over * self.stage.fps)), before))
        self._gaze.append((frame, yaw))
        return self

    def move_to(self, at, start, end, ease: str = "smooth", turn: bool = True):
        """Travel to a spot, an x, (x, y) or (x, y, z) between two moments. With `turn`, it turns to face the way it goes first."""
        first, last = self.stage.frame(start), self.stage.frame(end)
        if last <= first:
            last = min(self.stage.last, first + 1)
        goal = Vector(self.stage.where(at))
        if turn and (goal - self._at).length > 0.05:
            self.face(_yaw_to(self._at, goal), first, over=0.2, cheat=0.0)
        self._key(first, ease)
        self._at = goal
        self._apply()
        self._key(last, ease)
        return self

    def enter(self, at, start, end, side: str | None = None):
        """Walk in from outside the picture to a place. `side` is "left" or "right"; by default the nearer one."""
        goal = Vector(self.stage.where(at))
        side = side or ("left" if goal.x < 0 else "right")
        off = self.stage.edge + 2.5
        self.place((-off if side == "left" else off, goal.y, goal.z), facing="right" if side == "left" else "left")
        return self.move_to(goal, start, end)

    def leave(self, start, end, side: str = "right"):
        """Walk out of the picture to the left or the right."""
        off = self.stage.edge + 2.5
        return self.move_to((off if side == "right" else -off, self._at.y, self._at.z), start, end)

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

    # --- what it does ---

    def look(self, name: str, at=0):
        """Take one of its poses from a moment on ("rest" to stand easy again). Each new look replaces the last."""
        poses = self.rig_card.get("poses") or {}
        if name not in poses:
            raise KeyError(f'{self.name} has no look called "{name}". Its looks: {", ".join(sorted(poses)) or "none"}.')
        self._looks.append((self.stage.frame(at), name))
        return self

    def play(self, name: str, at=0, until=None, repeat: bool = False, speed: float = 1.0):
        """Play one of its moves from a moment. With `repeat`, it loops until `until`. The look it held comes back after."""
        moves = self.card.get("moves") or {}
        if name not in moves:
            raise KeyError(f'{self.name} has no move called "{name}". Its moves: {", ".join(sorted(moves)) or "none"}.')
        action = self._actions.get(moves[name]["action"])
        if action is None:
            raise KeyError(f'The move "{name}" names the action "{moves[name]["action"]}", which is not in the file.')
        first = self.stage.frame(at)
        start, end = action.frame_range
        rate = 24 / self.stage.fps * speed
        length = max(1, round((end - start) / rate))
        loop = repeat or (bool(moves[name].get("loop")) and until is not None)
        last = self.stage.frame(until) if until is not None else min(self.stage.last, first + length)
        if not loop:
            last = min(last, first + length)
        self._plays.append({"first": first, "last": last, "action": action, "start": start, "rate": rate, "length": length, "loop": loop})
        return self

    def hold(self, prop: "Actor3D", at=0, until=None, hand: str = "R"):
        """Hold a prop in a hand ("R" or "L") from a moment until another (or the end): it follows the hand."""
        bone = f"Hand.{hand}"
        if self.armature is None or bone not in self.armature.data.bones:
            raise KeyError(f"{self.name} has no hand called {bone}.")
        self._holds.append({"prop": prop, "bone": bone, "first": self.stage.frame(at), "last": self.stage.last if until is None else self.stage.frame(until)})
        return self

    # --- where it is on screen ---

    def point(self, part: str = "head") -> Vector:
        """A point on it now: "head", "middle" or "feet"."""
        z = {"head": self.top - self.height * 0.14, "middle": (self.top + self.feet) / 2, "feet": self.feet}[part]
        return Vector((self._at.x, self._at.y, z))

    # --- written at the end ---

    def _seated(self, frame: int) -> bool:
        state = False
        for f, seated in sorted(self._seats, key=lambda x: x[0]):
            if f <= frame:
                state = seated
        return state

    def _pose_of(self, name: str) -> dict[str, tuple[Quaternion, Vector]]:
        if name.startswith("sit+"):
            # A look taken while sitting keeps the legs and hips on the seat.
            out = self._pose_of("sit")
            out.update({b: v for b, v in self._pose_of(name[4:]).items() if not b.startswith(SEATED_BONES)})
            return out
        out = {}
        for bone, values in (self.rig_card.get("poses") or {}).get(name, {}).items():
            if self.armature is not None and bone in self.armature.pose.bones:
                out[bone] = (Quaternion(values[:4]), Vector(values[4:7]) if len(values) >= 7 else Vector())
        return out

    def _sample_play(self, play: dict, frame: int) -> dict[str, list]:
        local = frame - play["first"]
        if play["loop"]:
            local = local % (play["length"] + 1)
        t = play["start"] + min(local, play["length"]) * play["rate"]
        values: dict[str, list] = {}
        for curve in _action_curves(play["action"]):
            path = curve.data_path
            if not path.startswith('pose.bones["'):
                continue
            bone = path[len('pose.bones["') : path.index('"]')]
            prop = path.rsplit(".", 1)[-1]
            entry = values.setdefault(bone, [Quaternion(), Vector()])
            v = curve.evaluate(t)
            if prop == "rotation_quaternion":
                entry[0][curve.array_index] = v
            elif prop == "location":
                entry[1][curve.array_index] = v
        for entry in values.values():
            entry[0].normalize()
        return values

    def _write_bones(self, mouths: list[dict]):
        if self.armature is None:
            return
        rig = self.armature
        fps = self.stage.fps
        last = self.stage.last
        frames = range(last + 1)
        bones = [b.name for b in rig.data.bones]
        looks = sorted(self._looks, key=lambda x: x[0])
        looks = [(f, name if name == "sit" or not self._seated(f) else "sit" if name == "rest" else f"sit+{name}") for f, name in looks]
        poses = {name: self._pose_of(name) for _, name in looks}
        identity = (Quaternion(), Vector())

        def look_at(frame: int, bone: str):
            current, previous, since = None, None, 0
            for f, name in looks:
                if f <= frame:
                    previous, current, since = current, name, f
            now = poses.get(current, {}).get(bone, identity) if current else identity
            if current is None or frame - since >= BLEND:
                return now
            was = poses.get(previous, {}).get(bone, identity) if previous else identity
            k = (frame - since) / BLEND
            k = k * k * (3 - 2 * k)
            return (was[0].slerp(now[0], k), was[1].lerp(now[1], k))

        plays = sorted(self._plays, key=lambda p: p["first"])
        mouth = self.rig_card.get("mouth")
        blink = self.rig_card.get("blink")
        opening = self._mouth_track(mouths) if mouth and mouth.get("bone") in rig.pose.bones else None
        shut = self._blink_track() if blink else None
        gaze = self._gaze_track()

        touched = set()
        for _, name in looks:
            touched |= set(poses[name])
        sampled_plays = []
        for play in plays:
            samples = {f: self._sample_play(play, f) for f in range(play["first"], play["last"] + 1)}
            sampled_plays.append((play, samples))
            for s in samples.values():
                touched |= set(s)
        if opening is not None:
            touched.add(mouth["bone"])
        if gaze is not None and "Head" in rig.pose.bones:
            touched.add("Head")
        blink_bones = [b for b in (blink or {}).get("bones", []) if b in rig.pose.bones] if shut is not None else []

        rig.animation_data_create()
        action = bpy.data.actions.new(f"{self.name}-shot")
        rig.animation_data.action = action

        for bone in bones:
            if bone not in touched and bone not in blink_bones:
                continue
            rots, locs, scales = [], [], []
            for f in frames:
                q, loc = look_at(f, bone)
                for play, samples in sampled_plays:
                    if play["first"] <= f <= play["last"] and bone in samples.get(f, {}):
                        pq, pl = samples[f][bone]
                        # A move eases in and out of the look over a few frames.
                        edge = min(f - play["first"], play["last"] - f)
                        k = 1.0 if edge >= 4 else (edge + 1) / 5
                        q, loc = q.slerp(pq, k), loc.lerp(pl, k)
                if gaze is not None and bone == "Head" and gaze[f]:
                    turn, _ = turn_to_local(rig, "Head", {"turn": gaze[f]})
                    q = turn @ q
                scale = [1.0, 1.0, 1.0]
                if opening is not None and bone == mouth["bone"]:
                    amount = float(mouth.get("amount", 22))
                    if mouth.get("kind") == "scale":
                        scale[_up_axis(rig, bone)] = 1.0 + (amount - 1.0) * opening[f]
                    else:
                        down, _ = turn_to_local(rig, bone, {"forward": amount * opening[f]})
                        q = q @ down
                if bone in blink_bones and shut[f]:
                    scale[_up_axis(rig, bone)] = 1.0 - 0.9 * shut[f]
                rots.append(q)
                locs.append(loc)
                scales.append(scale)
            base = f'pose.bones["{bone}"]'
            _write_curves(action, rig, f"{base}.rotation_quaternion", [[q[i] for q in rots] for i in range(4)], bone)
            if any(l.length > 1e-6 for l in locs):
                _write_curves(action, rig, f"{base}.location", [[l[i] for l in locs] for i in range(3)], bone)
            if any(s != [1.0, 1.0, 1.0] for s in scales):
                _write_curves(action, rig, f"{base}.scale", [[s[i] for s in scales] for i in range(3)], bone)

    def _mouth_track(self, cues: list[dict]) -> list[float] | None:
        if not cues:
            return None
        last = self.stage.last
        raw = [0.0] * (last + 1)
        ordered = sorted(cues, key=lambda c: c["frame"])
        for i, cue in enumerate(ordered):
            end = ordered[i + 1]["frame"] if i + 1 < len(ordered) else last + 1
            for f in range(max(0, cue["frame"]), min(last + 1, end)):
                raw[f] = MOUTH_OPEN.get(cue["shape"], 0.4)
        # A little smoothing, so a jaw swings rather than snaps.
        return [(raw[max(0, f - 1)] * 0.25 + raw[f] * 0.5 + raw[min(last, f + 1)] * 0.25) for f in range(last + 1)]

    def _blink_track(self) -> list[float]:
        last = self.stage.last
        shut = [0.0] * (last + 1)
        rng = random.Random(self.name)
        fps = self.stage.fps
        frame = round(rng.uniform(1.0, 3.0) * fps)
        while frame + 3 < last:
            for i, v in enumerate((0.6, 1.0, 1.0, 0.5)):
                shut[frame + i] = v
            frame += round(rng.uniform(2.4, 5.0) * fps)
        return shut

    def _gaze_track(self) -> list[float] | None:
        if not self._gaze:
            return None
        keys = sorted(self._gaze)
        out = []
        for f in range(self.stage.last + 1):
            before = [k for k in keys if k[0] <= f]
            after = [k for k in keys if k[0] > f]
            if not before:
                out.append(0.0)
            elif not after:
                out.append(before[-1][1])
            else:
                (f0, v0), (f1, v1) = before[-1], after[0]
                k = (f - f0) / max(1, f1 - f0)
                out.append(v0 + (v1 - v0) * k * k * (3 - 2 * k))
        return out

    def _bake_holds(self):
        for hold in self._holds:
            prop, bone = hold["prop"], hold["bone"]
            pb = self.armature.pose.bones[bone]
            for f in range(hold["first"], hold["last"] + 1):
                self.stage.scene.frame_set(f)
                hand = self.armature.matrix_world @ pb.tail
                prop.root.location = hand - Vector((0, 0, prop.height * 0.35))
                prop.root.keyframe_insert("location", frame=f)
            prop._at = Vector(prop.root.location)

    def _shadow(self):
        """A soft dark patch on the ground under it, so it stands on the floor rather than floating."""
        bpy.ops.mesh.primitive_circle_add(vertices=32, radius=1.0, fill_type="TRIFAN", location=(0, 0, 0.004))
        disc = bpy.context.object
        disc.name = f"{self.name}-shadow"
        r = max(0.12, self._built_width * 0.42)
        disc.scale = (r, r * 0.8, 1)
        mat = bpy.data.materials.new(f"{self.name}-shadow")
        mat.use_nodes = True
        tree = mat.node_tree
        tree.nodes.clear()
        coords = tree.nodes.new("ShaderNodeTexCoord")
        grad = tree.nodes.new("ShaderNodeTexGradient")
        grad.gradient_type = "SPHERICAL"
        ramp = tree.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
        ramp.color_ramp.elements[1].position = 0.6
        ramp.color_ramp.elements[1].color = (0.42, 0.42, 0.42, 1)
        emit = tree.nodes.new("ShaderNodeEmission")
        emit.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1)
        clear = tree.nodes.new("ShaderNodeBsdfTransparent")
        mix = tree.nodes.new("ShaderNodeMixShader")
        out = tree.nodes.new("ShaderNodeOutputMaterial")
        tree.links.new(coords.outputs["Object"], grad.inputs["Vector"])
        tree.links.new(grad.outputs["Fac"], ramp.inputs["Fac"])
        tree.links.new(ramp.outputs["Color"], mix.inputs["Fac"])
        tree.links.new(clear.outputs[0], mix.inputs[1])
        tree.links.new(emit.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], out.inputs["Surface"])
        try:
            mat.surface_render_method = "BLENDED"
        except (AttributeError, TypeError):
            pass
        disc.data.materials.append(mat)
        # It hangs under the figure, so it travels with it; the figure's own scale is undone for its size.
        disc.parent = self.root
        disc.location = (0, 0, 0.004 / max(self._scale, 1e-3))


def _write_curves(action, owner, path: str, channels: list[list[float]], group: str) -> None:
    """Write one value per frame into an action, keeping only the frames where something changes."""
    for index, values in enumerate(channels):
        curve = action.fcurve_ensure_for_datablock(owner, path, index=index, group_name=group)
        keep = [f for f in range(len(values)) if f == 0 or f == len(values) - 1 or abs(values[f] - values[f - 1]) > 1e-6 or abs(values[f] - values[f + 1]) > 1e-6]
        curve.keyframe_points.add(len(keep))
        flat = []
        for f in keep:
            flat += [float(f), float(values[f])]
        curve.keyframe_points.foreach_set("co", flat)
        for point in curve.keyframe_points:
            point.interpolation = "LINEAR"
        curve.update()


# ---------- The stage ----------


class Stage3D(Studio):
    """What a 3D cartoon shot builds on: a set, the 3D cast and a camera that frames them."""

    def __init__(self, data: dict, assets: dict[str, dict]):
        self._cast = data.get("cast") or {}
        self._mouths = data.get("mouths") or {}
        self._actors: dict[str, Actor3D] = {}
        self._spots: dict[str, tuple[float, float, float]] = {"left": (-0.9, 0.0, 0.0), "centre": (0.0, 0.0, 0.0), "center": (0.0, 0.0, 0.0), "right": (0.9, 0.0, 0.0)}
        self._views = 0
        self._set = None
        self._waiting: list[tuple["Actor3D", str, float | None]] = []
        self.notes_camera: list[str] = []
        self.edge = 4.0
        # How far a figure facing someone turns back toward the camera.
        self.cheat = 0.3
        super().__init__(data, assets)
        self.lines = data.get("lines") or []
        cam = self.camera.data
        cam.sensor_fit = "VERTICAL"
        cam.sensor_height = 24.0
        cam.lens = 35.0
        cam.clip_start = 0.05
        cam.clip_end = 400.0

    @property
    def aspect(self) -> float:
        return self.width / self.height

    # ---------- Time ----------

    def line(self, index: int) -> int:
        """The frame at which line `index` of the shot starts being spoken (0 is the first)."""
        if not 0 <= index < len(self.lines):
            raise KeyError(f"The shot has {len(self.lines)} line(s), so there is no line {index}.")
        return int(self.lines[index]["startFrame"])

    def line_end(self, index: int) -> int:
        self.line(index)
        return int(self.lines[index]["endFrame"])

    # ---------- Places ----------

    def where(self, at) -> tuple[float, float, float]:
        """A place as (x, y, z): a spot's name, an x on the ground, (x, y) on the ground, or (x, y, z)."""
        if isinstance(at, Actor3D):
            return tuple(at._at)
        if isinstance(at, str):
            if at not in self._spots:
                raise KeyError(f'There is no spot called "{at}". The spots: {", ".join(sorted(self._spots))}.')
            return self._spots[at]
        if isinstance(at, (int, float)):
            return (float(at), 0.0, 0.0)
        values = [float(v) for v in at]
        return (values[0], values[1] if len(values) > 1 else 0.0, values[2] if len(values) > 2 else 0.0)

    def spot(self, name: str, x: float, y: float = 0.0, z: float = 0.0):
        """Name a place of your own: x across, y deep (positive is further back), z up."""
        self._spots[name] = (float(x), float(y), float(z))

    # ---------- The set and the cast ----------

    def _entry(self, name: str, role: str | None = None) -> dict:
        entry = self._cast.get(name)
        if entry is None:
            known = ", ".join(sorted(n for n, e in self._cast.items() if role is None or e["card"].get("role") == role)) or "none"
            raise KeyError(f'The shot\'s cast has no {role or "member"} called "{name}". Listed: {known}. Add it to "cast" in the spec.')
        return entry

    def set(self, name: str):
        """Put up a set. Its spots become places to stand."""
        entry = self._entry(name)
        root, added, _ = append_file(entry["file"])
        for spot in entry["card"].get("spots") or []:
            self._spots[spot["name"]] = (float(spot["x"]), float(spot.get("y", 0.0)), float(spot["z"]))
        low, high = bounds(added)
        self.edge = max(2.0, abs(low.x), abs(high.x))
        self._set = root
        return root

    def actor(self, name: str, at="centre", height: float | None = None, facing="front", sitting: bool = False) -> Actor3D:
        """Bring a character on: `at` a spot's name, an x, (x, y) or (x, y, z); `height` in metres; `facing` "front", "left", "right", "back", degrees, or someone to face."""
        if name in self._actors:
            return self._actors[name]
        actor = Actor3D(self, name, self._entry(name))
        self._actors[name] = actor
        actor.place(at, height or actor.card.get("height") or None, None)
        actor._yaw = actor._facing(facing)
        if sitting:
            actor.sit(0)
        actor._apply()
        for other, wanted, cheat in [w for w in self._waiting if w[1] == name]:
            other._yaw = other._facing(actor, cheat)
            other._apply()
        self._waiting = [w for w in self._waiting if w[1] != name]
        return actor

    def prop(self, name: str, at, height: float | None = None, facing="front") -> Actor3D:
        """Place a prop. It can .move_to(), .face(), .hide() and .show(), and a character can .hold() it."""
        return self.actor(name, at=at, height=height, facing=facing)

    # ---------- The camera ----------

    def view(self, at=0, on=None, size: str = "wide", angle: float | None = None, height: float | None = None, lens: float | None = None, centre=None, width: float | None = None, ease: str = "smooth"):
        """
        What the camera shows at one moment. Two views at different moments make it travel;
        ease="hold" makes a cut.

        `on` is a figure or a list of them; `size` is "wide" (everyone, with room), "full"
        (head to foot), "medium" (waist up) or "close" (the face). `angle` is where the camera
        stands around them in degrees: 0 straight in front, 30 to their right (the camera's
        right as it first looks), -30 to the left. `height` raises or lowers the camera in
        metres from where it would be. Or give `centre` as (x, y, z) and `width` in metres.
        """
        frame = self.frame(at)
        actors = [] if on is None else list(on) if isinstance(on, (list, tuple)) else [on]
        everyone = actors or list(self._actors.values())
        lens = lens or self.camera.data.lens
        vfov = 2 * math.atan(12.0 / lens)
        if angle is None:
            # One figure, close: the camera comes round toward the way it faces, so its face is seen.
            angle = max(-50.0, min(50.0, actors[0]._yaw * 0.6)) if len(actors) == 1 and size in ("medium", "close") else 0.0
        a = math.radians(angle)
        right = Vector((math.cos(a), math.sin(a), 0))
        if width is not None and centre is not None:
            target = Vector(centre)
            h = width / self.aspect
            tilt = TILT["medium"]
        else:
            if size not in SIZES:
                raise ValueError(f'size is one of: {", ".join(SIZES)}')
            if not everyone:
                everyone_points = [Vector((0, 0, 0))]
                tall, whole, base, top = 1.8, 1.8, 0.0, 1.8
            else:
                everyone_points = [p._at for p in everyone]
                tall = max(p.tall for p in everyone)
                whole = max(p.height for p in everyone)
                base = min(p.feet for p in everyone)
                top = max(p.top for p in everyone)
            across = [p.dot(right) for p in everyone_points]
            span = (max(across) - min(across)) if across else 0.0
            mid = sum(everyone_points, Vector()) / len(everyone_points)
            tilt = TILT[size]
            # How tall the frame is, in metres where they stand: enough for the size asked, and for everyone side by side.
            h = {"wide": max(tall * 2.4, (span + tall * 1.4) / self.aspect), "full": max(tall * 1.3, (span + tall * 0.7) / self.aspect), "medium": max(whole * 0.62, (span + whole * 0.5) / self.aspect), "close": max(whole * 0.34, (span + whole * 0.4) / self.aspect)}[size if actors else "wide"]
            if size in ("wide", "full") or not actors:
                # The ground sits on the lower third line, clear of the captions.
                cz = base + h * (0.5 - max(0.2, self.caption_strip + 0.08)) if size == "wide" or not actors else max(base + h * 0.5 - h * max(0.12, self.caption_strip + 0.04), (base + top) / 2)
            else:
                # The eyes sit on the upper third line.
                cz = top - whole * 0.1 - h * (0.5 - 1 / 3)
            target = Vector((mid.x, mid.y, cz))
        distance = (h / 2) / math.tan(vfov / 2)
        t = math.radians(tilt)

        def place(turn: float) -> Vector:
            r = math.radians(turn)
            back = Vector((math.sin(r), -math.cos(r), 0))
            return target + back * distance * math.cos(t) + Vector((0, 0, distance * math.sin(t) + (height or 0.0)))

        # A wall or a seat between the camera and who it films: look for the nearest angle with a clear view,
        # and if there is none, step in front of what is in the way and widen the lens to keep the framing.
        # What must be seen is each figure's face; with nobody on, the middle of the frame.
        subjects = [p.point("head") for p in everyone] if everyone and not (width is not None and centre is not None) else [target]

        def seen(pos: Vector) -> bool:
            return all(self._clearance(point, pos) >= (pos - point).length * 0.97 for point in subjects)

        position = place(angle)
        full = (position - target).length
        if not seen(position):
            for step in (10, -10, 20, -20, 30, -30, 45, -45, 60, -60, 75, -75):
                trial = place(angle + step)
                if seen(trial):
                    self.notes_camera.append(f"The view at frame {frame} was blocked by the set from {angle:g} degrees, so the camera stands at {angle + step:g}.")
                    position = trial
                    break
            else:
                clear = min(self._clearance(point, position) + (point - target).length for point in subjects)
                clear = min(clear, full)
                lens = max(12.0, lens * clear / full)
                position = target + (position - target).normalized() * clear
                self.notes_camera.append(f"The view at frame {frame} is blocked by the set from every side, so the camera stands close with a wide lens. Try another angle, or a spot with room around it.")
        self.camera.data.lens = lens
        self.camera.data.keyframe_insert("lens", frame=frame)
        self.key(self.camera, "location", frame, tuple(position), ease)
        self.key(self.target, "location", frame, tuple(target), ease)
        self._views += 1

    def _clearance(self, target: Vector, position: Vector) -> float:
        """How far the camera can be from the target before the set is in the way."""
        if self._set is None:
            return (position - target).length
        bpy.context.view_layer.update()
        depsgraph = bpy.context.evaluated_depsgraph_get()
        direction = (position - target).normalized()
        distance = (position - target).length
        nearest = distance
        for obj in [self._set, *self._set.children_recursive]:
            if obj.type != "MESH" or obj.hide_render:
                continue
            inverse = obj.matrix_world.inverted()
            origin = inverse @ target
            towards = (inverse.to_3x3() @ direction).normalized()
            hit, location, _normal, _index = obj.evaluated_get(depsgraph).ray_cast(origin, towards, distance=distance, depsgraph=depsgraph)
            if hit:
                nearest = min(nearest, (obj.matrix_world @ location - target).length)
        return nearest if nearest >= distance else max(0.4, nearest - 0.12)

    def cut(self, at, on=None, size: str = "medium", **kwargs):
        """Cut to a new view at a moment: the view before it is held until then."""
        frame = self.frame(at)
        if frame > 0 and self._views:
            self.scene.frame_set(frame - 1)
            for obj in (self.camera, self.target):
                self.key(obj, "location", frame - 1, None, "hold")
            self.camera.data.keyframe_insert("lens", frame=frame - 1)
        self.view(frame, on=on, size=size, ease="hold", **kwargs)

    def screen_point(self, at, frame=None):
        if isinstance(at, Actor3D):
            at = at.point("head")
        return super().screen_point(at, frame)

    # ---------- Finishing ----------

    def finish(self) -> list[str]:
        """Called by the studio after build(): poses, moves, mouths and blinks written, props held, shadows laid."""
        notes: list[str] = []
        if not self._views:
            self.view(0, size="wide")
        for name, actor in self._actors.items():
            actor._write_bones(self._mouths.get(name) or [])
            if actor.card.get("role") != "set":
                actor._shadow()
        for actor in self._actors.values():
            if actor._holds:
                actor._bake_holds()
        self.scene.frame_set(0)
        notes += self.notes_camera
        spoken = {l["speaker"] for l in self.lines}
        for name in sorted(spoken):
            if name in self._cast and name not in self._actors and self._cast[name]["card"].get("role") == "character":
                notes.append(f"{name} speaks in this shot and is not on the stage. Bring them on with s.actor(\"{name}\"), unless they are meant to be heard and not seen.")
        return notes


# ---------- The pictures a 3D cast member is approved from ----------


def _sheet_camera(scene, target: Vector, size: float, angle: float, tilt: float = 8.0, lens: float = 50.0):
    for old in [o for o in scene.objects if o.type == "CAMERA"]:
        bpy.data.objects.remove(old)
    cam = bpy.data.cameras.new("sheet")
    cam.lens = lens
    cam.sensor_fit = "VERTICAL"
    cam.sensor_height = 24.0
    obj = bpy.data.objects.new("sheet", cam)
    scene.collection.objects.link(obj)
    scene.camera = obj
    vfov = 2 * math.atan(12.0 / lens)
    distance = (size / 2) / math.tan(vfov / 2)
    a, t = math.radians(angle), math.radians(tilt)
    obj.location = target + Vector((math.sin(a), -math.cos(a), 0)) * distance * math.cos(t) + Vector((0, 0, distance * math.sin(t)))
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.clip_end = distance * 4 + 50
    return obj


def _sheet_settings(scene, size: int, engine: str):
    render = scene.render
    render.resolution_x = render.resolution_y = size
    render.resolution_percentage = 100
    render.film_transparent = False
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    try:
        scene.view_settings.view_transform = "Standard"
    except TypeError:
        pass
    if engine == "cycles":
        render.engine = "CYCLES"
        scene.cycles.samples = 12
        scene.cycles.use_denoising = False
        scene.cycles.max_bounces = 2
        scene.cycles.device = "CPU"
    else:
        render.engine = "BLENDER_EEVEE"
        scene.eevee.taa_render_samples = 8


def _grid(files: list[Path], out: Path, columns: int, tile: int) -> None:
    """Lay square pictures on a white grid, left to right and row after row."""
    import numpy as np

    rows = math.ceil(len(files) / columns)
    sheet = np.ones((rows * tile, columns * tile, 4), dtype=np.float32)
    for n, file in enumerate(files):
        image = bpy.data.images.load(str(file), check_existing=False)
        px = np.empty(tile * tile * image.channels, dtype=np.float32)
        image.pixels.foreach_get(px)
        px = px.reshape(tile, tile, image.channels)
        r, c = divmod(n, columns)
        # Blender keeps pictures bottom row first; the sheet's first row is its top.
        y0 = (rows - 1 - r) * tile
        sheet[y0 : y0 + tile, c * tile : (c + 1) * tile, : image.channels] = px
        bpy.data.images.remove(image)
    image = bpy.data.images.new(out.stem, columns * tile, rows * tile)
    image.pixels.foreach_set(sheet.reshape(-1))
    image.filepath_raw = str(out)
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)


def render_sheet(job: dict) -> dict:
    """
    Draw a 3D cast member from four sides, in each of its poses, partway through each of its
    moves, and with its mouth open and its eyes shut; then lay them out as a few sheets.
    """
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    tile = int(job.get("size") or 360)
    card = job.get("card") or {}
    rig_card = card.get("rig") or {}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    world = bpy.data.worlds.new("paper")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.93, 0.93, 0.92, 1)
    _sheet_settings(scene, tile, job.get("engine") or "eevee")
    root, added, actions = append_file(job["file"])
    rig = next((o for o in added if o.type == "ARMATURE"), None)
    if rig:
        for pb in rig.pose.bones:
            pb.rotation_mode = "QUATERNION"
    low, high = bounds(added)
    centre = (low + high) / 2
    tall = max(high.z - low.z, 0.05)
    wide = max(high.x - low.x, high.y - low.y, 0.05)
    frame_size = max(tall, wide) * 1.18
    is_set = card.get("role") == "set"
    pictures: list[dict] = []

    def shoot(name: str, caption: str, group: str, angle: float, target=None, size=None, tilt=8.0):
        _sheet_camera(scene, target or centre, size or frame_size, angle, tilt=tilt if not is_set else 28.0, lens=50 if not is_set else 35)
        scene.render.filepath = str(out / name)
        bpy.ops.render.render(write_still=True)
        pictures.append({"file": name, "caption": caption, "group": group})

    def rest():
        if rig:
            for pb in rig.pose.bones:
                pb.rotation_quaternion = Quaternion()
                pb.location = Vector()
                pb.scale = (1, 1, 1)
        bpy.context.view_layer.update()

    for name, caption, angle in (("front.png", "from the front", 0), ("three-quarter.png", "from three-quarters, its right side", -35), ("side.png", "from its left side", 90), ("back.png", "from behind", 180)):
        shoot(name, caption, "turnaround", angle)
    if is_set:
        for spot in card.get("spots") or []:
            marker = bpy.data.objects.new(f"spot-{spot['name']}", None)
            scene.collection.objects.link(marker)
        _sheet_camera(scene, centre, frame_size, 0)
    if rig:
        for pose, values in (rig_card.get("poses") or {}).items():
            rest()
            for bone, v in values.items():
                if bone in rig.pose.bones:
                    rig.pose.bones[bone].rotation_quaternion = Quaternion(v[:4])
                    if len(v) >= 7:
                        rig.pose.bones[bone].location = Vector(v[4:7])
            bpy.context.view_layer.update()
            shoot(f"pose-{pose}.png", f'the look "{pose}"', "poses", -25)
        for move, spec in (card.get("moves") or {}).items():
            action = actions.get(spec.get("action"))
            if action is None:
                continue
            rest()
            rig.animation_data_create()
            rig.animation_data.action = action
            start, end = action.frame_range
            scene.frame_set(int(start + (end - start) * 0.4))
            shoot(f"move-{move}.png", f'partway through the move "{move}"', "moves", -25)
            rig.animation_data.action = None
            scene.frame_set(0)
        rest()
        mouth = rig_card.get("mouth")
        head = rig.pose.bones.get("Head")
        face = (rig.matrix_world @ head.head + rig.matrix_world @ head.tail) / 2 if head else Vector((centre.x, centre.y, high.z - tall * 0.12))
        if mouth and mouth.get("bone") in rig.pose.bones:
            pb = rig.pose.bones[mouth["bone"]]
            if mouth.get("kind") == "scale":
                s = [1.0, 1.0, 1.0]
                s[_up_axis(rig, mouth["bone"])] = float(mouth.get("amount", 3.0))
                pb.scale = s
            else:
                pb.rotation_quaternion = turn_to_local(rig, mouth["bone"], {"forward": float(mouth.get("amount", 22))})[0]
            bpy.context.view_layer.update()
            shoot("mouth-open.png", "the mouth wide open, as on a loud A", "face", -20, target=face, size=tall * 0.32, tilt=2.0)
            rest()
        blink = rig_card.get("blink")
        if blink:
            for bone in blink.get("bones") or []:
                if bone in rig.pose.bones:
                    s = [1.0, 1.0, 1.0]
                    s[_up_axis(rig, bone)] = 0.1
                    rig.pose.bones[bone].scale = s
            bpy.context.view_layer.update()
            shoot("eyes-shut.png", "the eyes shut, as in a blink", "face", -20, target=face, size=tall * 0.32, tilt=2.0)
            rest()
            shoot("face.png", "the face at rest", "face", -20, target=face, size=tall * 0.32, tilt=2.0)
    sheets = []
    for group, title in (("turnaround", "front, three-quarters, side, back"), ("poses", "its looks"), ("moves", "its moves"), ("face", "its face")):
        tiles = [p for p in pictures if p["group"] == group]
        if not tiles:
            continue
        name = f"sheet-{group}.png"
        _grid([out / t["file"] for t in tiles], out / name, min(4, len(tiles)), tile)
        sheets.append({"file": name, "caption": f"{title}, left to right{', row after row' if len(tiles) > 4 else ''}: " + "; ".join(t["caption"] for t in tiles)})
    return {"ok": True, "pictures": pictures, "sheets": sheets}
