# 3D cartoon shots

A scene of type `cartoon` whose cast was built in 3D (see [PUPPETS.md](PUPPETS.md)) is
staged in 3D. It is a Python file, `scene.py`, with one function, `build(s)`, like a flat
cartoon shot. The studio runs Blender without a window, draws every frame in the cartoon
look (flat bands of colour, ink outlines, no lamps to set) and puts the same captions,
labels and entrance on the result as on every other scene.

The shot does not build anything. It says who stands or sits where, what they do and
when, and what the camera shows. The cast stays exactly as it was approved, which is why
a character looks the same in every shot.

```python
def build(s):
    s.set("Diner")
    barry = s.actor("Barry", at="booth-left", facing="Penny", sitting=True)
    penny = s.actor("Penny", at="booth-right", facing="Barry", sitting=True)
    barry.look("hand-up", at=s.line(0))
    barry.play("talk", at=s.line(0), until=s.line_end(0), repeat=True)
    s.view(0, on=[barry, penny], size="full")
    s.cut(s.line(1), on=penny, size="close")
```

A full example is in [example_cartoon3d.py](example_cartoon3d.py).

## The stage

`x` runs left to right as the camera first sees it, `y` runs away from the camera
(positive is further back), `z` is up and the floor is `z = 0`. One unit is a metre.

A place is given in one of four ways, wherever a call takes `at`:

- a spot's name, such as `"left"`. A stage always has `"left"`, `"centre"` and `"right"`;
  a set adds its own (a booth, a door, a stage), which `scene_get` lists with the set;
- an `x` on the floor, such as `-1.5`;
- `(x, y)` on the floor;
- `(x, y, z)`, for something off the floor: a cup on a table.

`s.spot("door", 3.6, 0.5)` names a place of your own.

## Time

The same as a flat cartoon shot: `"found"` (a cue id), `s.line(1)`, `s.line_end(1)`,
`s.sec(2.5)` or a frame number. Frame `0` is the start and `s.last` the end.

## The set

`s.set("Diner")` puts up a set. Call it first. Its spots become places to stand; a spot
with a `z` above the floor is a seat.

## Characters

`s.actor(name, at=, height=, facing=, sitting=)` brings a character on. `scene_get` lists
under `cast` who there is and, for each, its poses and moves. A character can do only what
is listed there.

| Call | What it does |
| --- | --- |
| `barry = s.actor("Barry", at="left", facing="Penny")` | On the stage from the start. `facing` is `"front"`, `"left"`, `"right"`, `"back"`, degrees, or someone to face. |
| `s.actor("Barry", at="booth-left", sitting=True)` | Sitting on the seat at that spot from the start. |
| `barry.look("shrug", at="found")` | Take a pose from that moment on. A new look replaces the last; `"rest"` stands easy again. |
| `barry.play("nod", at=s.line(0))` | Play a move once. `barry.play("talk", at=a, until=b, repeat=True)` loops it. The look it held comes back after. |
| `barry.face("Penny", at=s.line(1))` | Turn at a moment, to a direction or toward someone. |
| `barry.turn_head("Penny", at=...)` | Turn only the head. |
| `barry.move_to("door", start, end)` | Travel there between two moments, turning to face the way it goes. |
| `barry.enter("left", 0, s.sec(1.5))`, `barry.leave(start, end, side="right")` | Come in from outside the picture, or go out of it. |
| `barry.sit(at=...)`, `barry.stand(at=...)` | Sit down on the seat it is at, or get up. |
| `barry.hold(toast, at=..., until=..., hand="R")` | Hold a prop in a hand: it follows the hand. |
| `barry.hide(at=...)`, `barry.show(at=...)` | Not in the picture, and in it again. |

Facing someone, a character turns only part of the way, so its face stays toward the
camera (a stage "cheat").

Two things happen without being asked, so do not do them yourself:

- **Mouths.** Each character's mouth or jaw follows the words of its own lines, from the
  recording. A character who does not speak keeps its mouth shut.
- **Blinks.** Every character with eyes blinks now and then.

A walk needs its move: play `"walk"` with `repeat=True` over the same stretch as
`move_to`. Loop `"talk"` over a long line so the speaker gestures as they speak.

## Props

`s.prop("Toast", at=(0.35, 1.0, 0.79))` places a prop. It takes `move_to`, `face`, `hide`
and `show`, and a character can `hold` it.

## The camera

A view says what the camera shows at one moment.

| Call | What it does |
| --- | --- |
| `s.view(0, size="wide")` | Everyone, with the set around them. |
| `s.view(0, on=barry, size="full")` | One figure, head to foot. `on=[barry, penny]` frames several. |
| `s.view(0, on=penny, size="medium")` | From the waist up. |
| `s.view(0, on=penny, size="close")` | The face. |
| `s.view(0, on=barry, size="medium", angle=-30)` | From 30 degrees to the camera's left. Left out, a single figure in a medium or close view is seen from the side it faces. |
| `s.view(0, centre=(0, 1, 1), width=4)` | Any frame: its centre, and its width in metres. |
| `s.cut(s.line(1), on=penny, size="close")` | Cut to a new view at that moment. |

`height=` raises or lowers the camera in metres; `lens=` changes the lens (35 is normal).
Two `s.view()` calls at different moments make the camera travel between them. When a
wall or a bench is between the camera and the figure, the studio moves the camera round
and says so in the check.

Framing follows the design guide: faces clear of the caption strip at the bottom
(`s.caption_strip` is its share of the frame's height), nobody cut off at an edge, nobody
in front of someone else's face. Check the stills.

## Flashbacks and other times

`s.grade("sepia")` changes the colours of the whole shot after it is drawn: `"sepia"`,
`"mono"` (black and white), `"faded"`, `"warm"`, `"cool"` or `"night"`. `strength` from 0
to 1; `vignette=0.3` darkens the corners. Use it for a memory, a flashback or a dream, and
keep the same grade for every shot of that time.

## Words on screen

The stage draws no words. Put a sign or a label in the spec's `overlays`, and place it on
a character with `s.anchor("barry", barry.point("head"))`.

## Rules

- The file defines `build(s)` and imports only `bpy`, `mathutils`, `math` and `random`.
  It may not read or write files or render.
- A character is placed and directed, never rebuilt, recoloured or stretched. Ask only
  for poses and moves its card lists; the check refuses any other.
- Do not set the frame range, the frame size, the render engine, the samples or the
  lights. They are the studio's.
- Nothing is random unless seeded with `random.seed(<number>)`.
