# Blender scenes

A scene of type `blender` is a Python file, `scene.py`, that sets up a 3D scene in
[Blender](https://www.blender.org/). The studio runs Blender without a window, renders
the frames with Eevee or Cycles, and puts the same captions, labels and entrance on the
result as on every other scene, so it sits in the video like the rest.

Use it for what a 3D scene is for: depth, rotation, real objects seen from a moving
camera. Whether a 3D scene is written for Blender or for three.js (`r3f`) is decided by
the **3D engine** setting, which can be set for the studio, a project, a video or one
scene.

Set up once with `npm run setup:blender`. It installs Blender as the Python module
`bpy` into `.venv-blender/`; the Blender application is not needed.

## The shape of a scene

```python
import bpy


def build(s):
    s.lights("studio")
    s.ground("surface")

    bpy.ops.mesh.primitive_uv_sphere_add(radius=1.2, location=(0, 0, 1.2))
    ball = bpy.context.object
    s.paint(ball, "primary")

    s.appear(ball, "ball")                           # grows in as the narrator says the cue's phrase
    s.shot(0, s.orbit(20, distance=7), look_at=ball)
    s.shot(s.last, s.orbit(60, distance=7), look_at=ball)
```

- The file defines `build(s)`. `s` is the studio object described below.
- Everything Blender offers is available through `bpy`. The helpers on `s` are short
  ways to do what nearly every scene does.
- Import only `bpy`, `bmesh`, `mathutils`, `bpy_extras`, `numpy`, `math`, `random` and
  `pipeline_blender`. A scene may not read or write files, use the network, start other
  programs, call `bpy.ops.wm`, or render: `scene_check` refuses these.
- The studio owns the render engine, samples, frame size, frame rate and frame range.
  Do not set them; the person chooses them in the studio's settings.
- Use `random.seed(<number>)` before anything random, so the scene is the same every time.

A full example is in [example_scene.py](example_scene.py).

## Time: frames and cues

Blender's frame number is the studio's frame number. The scene runs from frame `0` to
`s.last` and is exactly as long as its narration. Nothing moves by itself: everything
that moves has keyframes.

| Call | What it gives |
| --- | --- |
| `s.cue("id")` | The frame at which the narrator starts saying the cue's phrase. `s.cue("id", 1)` is the second time it is said. |
| `s.sec(2.5)` | A time in seconds as a frame. |
| `s.frames`, `s.last`, `s.fps`, `s.length` | The scene's length in frames, its last frame, the frame rate, and the length in seconds. |

Wherever a helper takes a moment (`at`, `start`, `end`), give a cue id as text or a
frame number.

## Movement

| Call | What it does |
| --- | --- |
| `s.key(obj, "location", "cue", (x, y, z))` | Fix a property's value at a moment. Two keys make it glide between them. `ease` is `"smooth"`, `"linear"` or `"hold"`. |
| `s.move(obj, start, end, location=, rotation=, scale=)` | Take an object from where it is at `start` to new values at `end`. Rotation is in degrees. |
| `s.appear(obj, "cue", over=0.4)` | Hide it until the cue, then grow it in. |
| `s.spin(obj, start, end, turns=1, axis="z")` | Turn it at an even speed. |

Any Blender property can be keyed the usual way: `obj.keyframe_insert("location", frame=s.cue("pin"))`.

## The camera

`s.camera` always looks at `s.target`, an empty object.

| Call | What it does |
| --- | --- |
| `s.shot(at, position, look_at=, lens=)` | Where the camera is and what it looks at, at one moment. Two shots at different moments make it travel. |
| `s.orbit(angle, distance=9, height=4, around=(0, 0, 1))` | A position on a circle around a point: 0 degrees is straight in front. |

Give at least one shot. Keep what matters well inside the frame and above the caption
strip: `s.caption_strip` is the share of the frame's height, at the bottom, that captions
cover.

Frame on the rule of thirds, as the design guide's "Rule of thirds" says. A camera that
looks straight at the subject puts it in the dead centre. When the scene has a label, an
overlay or a second thing to show, aim `look_at` at a point beside the subject, so that
the subject sits on one vertical third line and the open side is free for the label. A
thing that moves or faces one way gets the open side in front of it. Put the horizon or
the floor's far edge on the lower or the upper third line, not through the middle. One
object shown alone, turning, stays in the centre. Check the stills: the subject is on a
third or in the centre, never a little off it.

## Colour, light and the set

| Call | What it does |
| --- | --- |
| `s.theme.primary` and the other five | The video's colours as Blender takes them. |
| `s.colour("accent")`, `s.colour("#38BDF8")` | A palette key or a hex colour, converted for Blender. Never type a colour as numbers. |
| `s.material("primary", roughness=0.5, metallic=0, emission=0)` | A plain material in one of the video's colours. |
| `s.paint(obj, "accent")` | Give an object and everything under it one material. |
| `s.background("background")` | The colour behind everything. It is the video's background colour unless you change it. |
| `s.lights("studio")` | Light the set: `"studio"`, `"soft"` or `"dramatic"`. A scene without lights gets `"studio"`. |
| `s.ground("surface")` | A floor that catches shadows. |

## The person's 3D models

A model the person added (`.glb`, `.gltf` or `.blend`) is listed by `asset_list`. Put its
id under `assets` in the spec, then:

```python
robot = s.model("as_1a2b3c")        # one empty object the whole model hangs under
s.fit(robot, height=2.0)            # scale it to two metres and stand it on the ground
arm = s.part(robot, "Arm.L")        # a named part, to move by itself
s.move(arm, "wave", s.cue("wave") + 20, rotation=(0, 0, 45))
s.play(robot, "Wave", "wave")       # play one of its saved animations from a cue
```

A loaded model's saved animations (NLA tracks, as the 3D assets Claude builds keep them) do
not play by themselves. `s.play(root, "<name>", <moment>, speed=1.0)` plays one, once, from a
cue or a frame, and the model then stays as it ends; `s.animations_of(root)` lists them.

3D models Claude builds for a video in Blender are listed by `asset_list` too, once the
person has approved them. How they are built is in [ASSETS.md](ASSETS.md).

## Words on screen

Blender draws the picture; the studio draws the words. Put labels, arrows, callouts and
text cards in the spec's `overlays`, each timed to a cue. To place one on a thing in the
3D picture, name the thing:

```python
s.anchor("planet", planet)
```

`scene_check` then reports where each anchor is on screen just after every cue, as `x`
and `y` from 0 to 1. Use those numbers in the overlay. An anchor that moves a lot is
better explained by a text card than chased by a label.

## Checking and looking

`scene_check` builds the scene without rendering it and reports errors with their line.
`scene_stills` renders only the frames it shows, at preview quality, so ask for the
frames you need: just after each cue, and a few spread through the scene since the
camera moves.

Rendering is the slow part, most of all with Cycles. Keep a scene light: a handful of
objects, simple materials, no particle systems or volumes unless the scene is about them.

## Cartoon shots

A story's shots are built on the same helper with a flat stage in place of the 3D one: the person's Grease Pencil
drawings, a set, and a 2D camera. They are scenes of the type `cartoon`, and their guide is [CARTOON.md](CARTOON.md),
with an example in [example_cartoon.py](example_cartoon.py). `make_sample_cast.py <folder>` draws two characters and a
set to try them with.
