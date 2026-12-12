# Drawing a cast member with Grease Pencil

A cartoon shot can only place and direct its cast: the Grease Pencil drawings of its
characters, sets and props. When the person has not drawn one, Claude can. The drawing is
a Python file with one function, `build(d)`, that draws flat shapes on named layers. The
studio runs it in Blender without a window, saves the result as a `.blend` file and adds it
to the video's cast. From then on it is used exactly like a drawing the person made, and no
shot can use it until the person has approved its card.

```python
def build(d):
    skin = d.paint("skin", fill="#FDBA74")
    coat = d.paint("coat", fill=d.colours.get("primary", "#2563EB"))
    legs = d.layer("Legs")
    legs.box(-0.15, 0.22, 0.13, 0.4, skin, round=0.05, mirror=True)
    body = d.layer("Body")
    body.shape([(-0.4, 0.4), (0.4, 0.4), (0.3, 1.2), (-0.3, 1.2)], coat, smooth=True)
    arm = d.layer("ArmR")
    arm.box(0.45, 0.8, 0.12, 0.45, skin, round=0.06)
    with arm.look("wave"):
        arm.shape([(0.36, 1.0), (0.48, 0.94), (0.78, 1.45), (0.66, 1.52)], skin, smooth=True)
    head = d.layer("Head")
    head.ellipse(0, 1.55, 0.4, 0.38, skin)
    d.face(eyes=[(-0.14, 1.62), (0.16, 1.62)], eye=0.075, mouth=(0.03, 1.42), mouth_width=0.18)
```

A whole example is in [example_drawing.py](example_drawing.py).

## The page

The drawing is flat, in the plane the cartoon camera looks at. `x` runs left to right and
`z` is up. One unit is a metre.

- A **character** or a **prop** stands with its lowest point on `z = 0`, centred on
  `x = 0`, as tall as it is meant to be on the stage: a grown person about 1.8, a child
  about 1.2, a small animal 0.4 to 0.8, a cup 0.12. A character faces **right**: its nose,
  its eyes' pupils and its pointing hand go to the right. A shot turns it to face left.
- A **set** is a backdrop, 12 to 24 wide and 7 to 10 tall, with its ground at `z = 0` so
  characters stand on it. Name the places to stand with `d.spot("door", 4.2)`; every set
  also has left, centre and right.

## Paints

`d.paint(name, fill="#RRGGBB", line="ink")` is a colour to draw with: a fill for closed
shapes, and an outline in the ink colour. `line=None` leaves the outline off, which suits
cheeks, shadows, stripes and highlights. `line="#RRGGBB"` gives a coloured outline.

`d.colours` is the video's palette by name (`background`, `surface`, `primary`,
`secondary`, `accent` and `text`): use it where a character wears the
video's colours, so the cartoon sits with the rest of the video. `d.ink` is the outline
colour, and `d.line_width` its thickness in metres (0.012); set either at the top of
`build` to change every shape after it.

## Layers

`d.layer("Name")` makes a layer in front of every layer before it, so draw from the back
to the front: far arm, legs, body, near arm, head, hair, then the face. Give each part
that might move or change its own layer, named for what it is: `Body`, `Head`, `ArmL`,
`ArmR`, `Tail`, `Hat`. The layers `Eyes` and `Mouth` are made by `d.face()`.

A layer draws with:

| Call | What it draws |
| --- | --- |
| `layer.shape(points, paint, smooth=False)` | A closed shape through `[(x, z), ...]`. `smooth=True` turns the corners into a curve through the points, which is how a body, a hand or a leaf is drawn from a few points. |
| `layer.ellipse(cx, cz, rx, rz, paint)` | An ellipse centred on `(cx, cz)`. |
| `layer.circle(cx, cz, r, paint)` | A circle. |
| `layer.box(cx, cz, w, h, paint, round=0)` | A rectangle centred on `(cx, cz)`, with rounded corners of radius `round`. |
| `layer.arc(cx, cz, rx, rz, start, end, paint)` | An open curve along an ellipse, from `start` to `end` degrees (0 right, 90 up): an eyebrow, a smile, a fold. |
| `layer.line(points, paint, width=None, smooth=False)` | An open line: a whisker, a crease, a strap. Without a paint, in ink. |

Every call takes `mirror=True` to also draw the same shape mirrored across `x = 0`, for
the pair of legs or cheeks of a figure seen from the front. Every call takes `width` for
its outline's thickness.

Within a layer, later shapes are drawn over earlier ones.

## Looks

A look is another drawing of a layer that a shot can switch to by name: an arm that waves,
brows that frown, a tail that is up. Draw it inside `with layer.look("name"):`

```python
arm = d.layer("ArmR")
arm.box(0.45, 0.8, 0.12, 0.45, skin)          # how it is normally
with arm.look("point"):
    arm.box(0.7, 1.0, 0.5, 0.12, skin)        # pointing ahead
```

The same look name on two layers is one look that changes both. Name looks for what the
viewer sees, in lower case: `wave`, `point`, `arms-up`, `frown`. Draw the looks the script
and the brief call for, and a pose that points or gestures for a character who explains.

## The face

`d.face(eyes=[(x, z), (x, z)], eye=0.07, mouth=(x, z), mouth_width=0.2)` draws a
character's eyes and mouth on two layers of their own, in front of everything drawn before
it, so call it after the head. It draws:

- the eyes open, half shut and shut, so the character blinks by itself;
- the eyes for the looks `happy`, `surprised`, `angry` and `sad`
  (`expressions=["happy", "surprised"]` to draw fewer);
- the nine mouth shapes lip-sync uses, so the mouth follows the character's lines.

`eye_white`, `pupil`, `mouth_inside` and `tongue` change their colours. The pupils look
the way the figure faces. Put the eyes and the mouth where they belong on the face you
drew: a round face has them in its upper half, a long snout has the mouth near its tip.
A character without `d.face()` cannot speak with its mouth and does not blink.

## Drawing after a shared 2D part

When the drawing is made after one of the video's shared parts, such as a character or a
mascot the 2D scenes already show, draw the same thing: its shape, its proportions, its
colours (from its code, by their hex values) and its details, so the viewer sees one
character in both kinds of scene. Keep it as simple as the 2D part is. Its poses and
expressions become looks of the same names.

## Style

Draw in the video's look. `d.style` is the sentence that says how its scenes are drawn,
and the task names the film style when the video has one. A flat, clean look wants few, bold shapes,
flat fills and an even outline; a hand-drawn look a slightly thicker line and looser
shapes; a look without outlines `line=None` on every paint. Keep the silhouette readable
at a glance, which matters more than detail: a character is often small in a wide shot.

## Rules

- The file defines `build(d)` and imports only `math` and `random`. It does not use
  `bpy`, read or write files, or render.
- Nothing is random unless seeded with `random.seed(<number>)`.
- `cast_draw` runs it and answers with problems to fix, or with pictures of what was
  drawn: the whole figure, and every drawing of every layer that swaps. Look at all of
  them, and draw again until they are right.
