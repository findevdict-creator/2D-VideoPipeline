# Cartoon shots

A scene of type `cartoon` is a shot of a story: the person's own Grease Pencil drawings,
put on a flat stage and directed. It is a Python file, `scene.py`, with one function,
`build(s)`. The studio runs Blender without a window, draws the frames with Eevee, and
puts the same captions, labels and entrance on the result as on every other scene.

The shot does not draw. It says who stands where, what they do and when, and what the
camera shows. The drawings stay exactly as the person made them, which is why a
character looks the same in every shot.

```python
def build(s):
    s.set("Meadow")
    pip = s.actor("Pip", at="left", height=2.0, facing="right")
    bo = s.actor("Bo", at="right", height=2.5, facing="left")
    pip.play("wave", at=s.line(0))
    bo.look("surprised", at="found")
    s.view(0, on=[pip, bo], size="full")
    s.cut(s.line(1), on=bo, size="medium")
```

A full example is in [example_cartoon.py](example_cartoon.py).

## The stage

The picture is flat. `x` runs left to right, `z` is up, and the ground is `z = 0`. One
unit is a metre: a grown character is about 2 tall. The centre of the stage is `x = 0`.

A place is given in one of three ways, wherever a call takes `at`:

- a spot's name, such as `"left"`. A stage always has `"left"`, `"centre"` and `"right"`;
  a set adds its own, which `scene_get` lists with the set;
- an `x` on the ground, such as `-1.5`;
- `(x, z)`, for something off the ground.

`s.spot("door", 4.2)` names a place of your own.

## Time

The shot is exactly as long as its sound. Frame `0` is its start and `s.last` its end.
Wherever a call takes a moment (`at`, `start`, `end`, `until`), give one of:

| A moment | What it is |
| --- | --- |
| `"found"` | A cue id from the spec: the frame its phrase is spoken at. |
| `s.line(1)` | The frame at which line 1 starts being spoken. Lines count from 0. |
| `s.line_end(1)` | The frame at which line 1 has been said. |
| `s.sec(2.5)` | A time in seconds from the start. |
| `48` | A frame number. |

`s.lines` is the shot's lines, each with `speaker`, `text`, `startFrame` and `endFrame`.

## The set

`s.set("Meadow")` puts up a set behind everyone. Call it first. Its spots become places
to stand. A shot without a set plays on the video's background colour.

## Characters

`s.actor(name, at=, height=, facing=)` brings a character on. `scene_get` lists under
`cast` who there is and, for each, its looks and its animations. A character can do only
what is listed there.

| Call | What it does |
| --- | --- |
| `pip = s.actor("Pip", at="left", height=2.0, facing="right")` | On the stage from the start. `facing` is `"left"` or `"right"`. Without `height`, the height on its card. |
| `pip.look("happy", at="found")` | Take a look from that moment on: a pose or an expression from its card. Looks that change different parts add up: `"happy"` and `"arm-up"` can hold together. |
| `pip.play("wave", at=s.line(0))` | Play a saved animation once. `pip.play("walk", at=0, until=s.sec(2), repeat=True)` loops it. |
| `pip.move_to("centre", start, end)` | Travel there between two moments. It turns to face the way it goes; `turn=False` keeps it facing as it was. |
| `pip.face("left", at=s.line(1))` | Turn around at a moment. |
| `pip.enter("left", 0, s.sec(1.2))` | Come in from outside the picture to a place. `side="right"` to come from the right. |
| `pip.leave(s.line_end(0), s.last, side="right")` | Go out of the picture. |
| `pip.hide(at=...)`, `pip.show(at=...)` | Not in the picture, and in it again. |
| `pip.pick("Hand", 3, at=...)` | Show one drawing of a layer, by its frame number in the person's file. For what has no look. |

Two things happen without being asked, so do not do them yourself:

- **Mouths.** Each character's mouth follows the words of its own lines, from the
  recording. A character who does not speak keeps its mouth at rest.
- **Blinks.** A character whose card names its open and shut eyes blinks now and then.
  A look that changes the eyes is left alone.

Whoever arrives later stands a little in front. To put someone behind a prop or in front
of another character on purpose, give `depth`: `s.actor("Bo", at="right", depth=0.5)`
is nearer the camera than `depth=0`.

A walk needs an animation. `move_to` slides the figure; when its card has a walk, play
it over the same stretch: `pip.play("walk", at=start, until=end, repeat=True)`. Without
one, keep moves short, or cut away and find the character already there.

## Props

`s.prop("Kite", at=(1.0, 3.2))` places a prop. It takes the same calls as a character:
`move_to`, `hide`, `show`, `look`, `pick`.

## The camera

The camera looks straight at the stage. A view says what it shows at one moment.

| Call | What it does |
| --- | --- |
| `s.view(0, size="wide")` | Everyone on the stage, with room around them. |
| `s.view(0, on=pip, size="full")` | One figure, head to foot. `on=[pip, bo]` frames several. |
| `s.view(0, on=bo, size="medium")` | From the waist up. |
| `s.view(0, on=bo, size="close")` | The face. |
| `s.view(0, centre=(1.0, 1.5), width=6)` | Any frame you like: its centre, and its width in metres. |
| `s.cut(s.line(1), on=bo, size="medium")` | Cut to a new view at that moment. The view before is held until then. |

Two `s.view()` calls at different moments make the camera travel between them: a slow
push from `"full"` to `"medium"` over a line, or a pan that follows a walk. Use `s.cut()`
for a change of subject. A shot is one camera set-up, so most shots have one view, or
one slow move; a cut inside a shot is for a quick look at a reaction.

Framing follows the design guide: eyes on the upper third line, the ground on the lower
one, faces clear of the caption strip at the bottom (`s.caption_strip` is its share of
the frame's height). In a wide or full view with two characters, each faces the other
with open space between them. Check the stills: nobody is cut off at an edge, and nobody
stands in front of someone else's face.

## Words on screen

The stage draws no words. Put a sign, a title or a label in the spec's `overlays`, each
timed to a cue. To place one on a character or a point, name it:

```python
s.anchor("pip", pip)               # the character's head
s.anchor("nest", (2.0, 0, 3.1))    # a point in the picture, as (x, 0, z)
```

`scene_check` reports where each anchor is on screen just after every cue, as `x` and `y`
from 0 to 1, for the overlay.

## Rules

- The file defines `build(s)` and imports only `bpy`, `mathutils`, `math` and `random`.
  It may not read or write files or render.
- A character is placed and directed, never redrawn, recoloured or stretched. Ask only
  for looks and animations its card lists; the check refuses any other.
- Do not set the frame range, the frame size, the render engine or the samples. They are
  the studio's.
- Everything is decided by the frame number. Nothing is random unless seeded with
  `random.seed(<number>)`.
- Keys set after `s.last` never play.
