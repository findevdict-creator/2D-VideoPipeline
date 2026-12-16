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

## Flat scenes: words, diagrams, charts and equations

A Blender scene does not have to be a 3D set. A video can be made entirely in Blender (the
setting **Make every scene in Blender**), and then its titles, diagrams, charts, graphs and
equations are Blender scenes too. Such a scene starts with `s.flat()`: the camera looks
straight at the frame without perspective, and every call below places things the way the
spec's overlays do, as fractions of the frame from the top left: `(0, 0)` is the top left
corner, `(1, 1)` the bottom right, `(0.5, 0.5)` the centre. A size of words or of round things
is a share of the frame's height; a width of a box or a chart is a share of the frame's
width, a height a share of its height. Things made later are drawn on top.

Flat things glow with their own colour, so they show the video's colours exactly, whatever
the light; the scene needs no lights. The same calls work in a 3D scene, lit like
everything else, with `location=(x, y, z)` in metres in place of `at`.

```python
def build(s):
    s.flat()
    title = s.text("Why is the sky blue?", at=(0.5, 0.14), size=0.09, bold=True)
    s.show(title, 0, how="write")

    chart = s.bar_chart([12, 45, 98], labels=["red", "green", "blue"], at=(0.3, 0.58), w=0.4, h=0.5, highlight=2)
    s.grow(chart, "scatter")

    law = s.equation(r"I \propto \frac{1}{\lambda^4}", at=(0.74, 0.45), size=0.09, colour="accent")
    s.show(law, "rayleigh", how="write")
    s.show(s.arrow((0.52, 0.5), (0.62, 0.46), bend=0.25), "rayleigh", how="draw")
```

| Call | What it draws |
| --- | --- |
| `s.flat()` | Makes the scene flat. Call it first. |
| `s.text("…", at=, size=0.07, colour="text", align="center", bold=False, width=None)` | Words in the video's font. `size` is a line's height: 0.05 a label, 0.07 a sentence, 0.11 a title. `width` wraps long lines. |
| `s.equation(r"…", at=, size=0.08, colour="text")` | A LaTeX formula, typeset by LaTeX and drawn as curves. Where LaTeX is not installed it is plain text in the video's font, and `scene_check` says so. |
| `s.box(at=, w=, h=, colour="surface", radius=0.02, outline=None)` | A rectangle with rounded corners, with an edge in another colour if you like. |
| `s.circle(at=, r=, colour=)`, `s.ring(at=, r=, colour=)` | A disc, or only its outline. |
| `s.polygon([(x, y), …], colour=)` | A filled shape through places on screen. |
| `s.line(a, b)`, `s.path([a, b, c…])` | A line between places on screen. |
| `s.arrow(a, b, colour="accent", bend=0)` | An arrow from `a` to `b`, curved when `bend` is not 0. |
| `s.image("<asset id>", at=, height=0.6)` | One of the video's pictures, or a video clip, on a flat card. List its id under `assets`. |
| `s.bar_chart(values, labels=, at=, w=, h=, highlight=None, fmt="{:,.0f}")` | A bar chart with labels and values. `highlight` is the index of the bar in the accent colour. |
| `s.pie_chart(values, labels=, at=, r=0.3)` | A pie chart, each slice labelled with its share. |
| `s.line_chart(values, labels=, at=, w=, h=)` | A line through values, left to right. Returns `(axes, line)`. |
| `s.axes(at=, w=, h=, x_range=, y_range=, x_label=, y_label=)` | Two axes with numbers. `axes.plot(lambda x: x * x)` draws a function, `axes.dot(x, y)` marks a point, `axes.point(x, y)` is where a value is on screen. |
| `s.group("name", at=)` | An empty to hang several things under (`thing.parent = group`), so they move, show and hide as one. |

To bring things on and take them off, on a cue or at a frame:

| Call | What it does |
| --- | --- |
| `s.show(obj, "cue", how="fade", over=0.5)` | Hidden until the moment, then: `"fade"` fades in, `"grow"` grows from nothing, `"rise"` fades in moving up, `"write"` wipes words or an equation on from left to right, `"draw"` draws a line, a path, a ring, a graph or an arrow along its length. |
| `s.hide(obj, "cue", how="fade")` | Fades it out, or `"shrink"`s it to nothing. |
| `s.fade(obj, "cue", to=0.3)` | Fades it to an opacity, to push it back while something else is explained. |
| `s.grow(chart, "cue", stagger=0.12)` | Grows a chart's bars or slices in one after another, each with its labels. |
| `s.count(text, "cue", "cue2", to=240, fmt="{:,.0f}")` | Makes a text count up between two moments. |
| `s.pan("cue", centre=(0.7, 0.4), zoom=1.6)` | Moves the flat camera. Two pans make it travel; `zoom` 1 shows the whole frame. |

`s.move()`, `s.key()` and `s.spin()` work on flat things as on any other.

In a video made only in Blender, every word on screen is drawn this way and the spec has no
overlays: the studio adds only the captions. Keep words large and few, as the design guide
says, and above the caption strip, `s.caption_strip` of the frame's height at the bottom.
A full example is in [example_flat.py](example_flat.py).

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

### 3D cartoons

A video whose setting **Cartoon characters** is `3d` has a 3D cast instead: characters, props and sets built from
simple shapes on a skeleton, in a cartoon look of flat colour bands and ink outlines that needs no lamps and draws the
same in Eevee and Cycles ([toon.py](toon.py)). How a cast member is built is in [PUPPETS.md](PUPPETS.md), with an example
in [example_puppet.py](example_puppet.py); its kit is [pipeline_puppet.py](pipeline_puppet.py). Its shots are staged in
3D by [stage3d.py](stage3d.py): seats, props held in a hand, a camera that frames the speaker and steps round walls,
jaws that follow the lines and eyes that blink. The guide is [CARTOON3D.md](CARTOON3D.md), with an example in
[example_cartoon3d.py](example_cartoon3d.py). They draw with Cycles where Eevee cannot run.

Every Blender scene, flat, 3D or cartoon, can also change its colours after drawing with `s.grade("sepia")` (or
`"mono"`, `"faded"`, `"warm"`, `"cool"`, `"night"`), for a flashback or a memory, and `s.toon_paint(obj)` gives any
object the cartoon look.
