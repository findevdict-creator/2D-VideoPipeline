# 3D cast members

When a video's setting **Cartoon characters** is `3d`, its cast is not drawn with Grease
Pencil: each character, prop and set is built in 3D from simple shapes, in a cartoon look
(flat bands of colour and an ink outline), on a skeleton a shot can pose and animate.

A 3D cast member is a Python file with one function, `build(c)`:

```python
def build(c):
    c.rig("biped", height=1.7)
    c.ball("Body", at=(0, 0, 0.95), size=(0.3, 0.24, 0.38), colour="#6B7280", bone="Body")
    c.ball("Head", at=(0, 0, 1.45), size=0.22, colour="#9CA3AF", bone="Head")
    c.eyes(at=(0.08, -0.19, 1.5), size=0.045)
    c.mouth(at=(0, -0.2, 1.36), width=0.11, kind="jaw")
    c.limbs("#6B7280", hands="#9CA3AF")
```

A full example is in [example_puppet.py](example_puppet.py): Barry, a wolf in a suit.

The studio runs the file, checks the result, saves it as a `.blend` and draws its sheet:
a turnaround (front, three-quarter, side, back), every pose, every move half-way through,
and the face with the mouth open and the eyes shut. The person approves the member from
that sheet, like a drawn one.

## Space

The figure stands on `z = 0`, faces `-y` (toward a camera in front of it) and is built at
its real size in metres: a grown person is about 1.7 tall. Its left is `+x`. Every `at` is
a point `(x, y, z)` in that space.

## The skeleton

`c.rig(kind, height, arms=1.0, legs=1.0, outline=None)` comes first.

- `"biped"`: the standard skeleton, for anything with a head, arms and legs. Its bones are
  `Root`, `Hips`, `Body`, `Head`, `Jaw`, `Eye.L`/`Eye.R`, and on each side
  `UpperArm`, `Forearm`, `Hand`, `Thigh`, `Shin` and `Foot` (`.L` and `.R`).
  `arms` and `legs` stretch them (a short-legged pig: `legs=0.6`).
- `"none"`: no skeleton, for a prop or a set. It is placed and moved whole.

`outline` is the ink line's thickness in metres (by default about 1% of the height).

`c.bone(name, head, tail, parent)` adds a bone of your own, such as a `Tail` on `Hips`.

## Shapes

Every shape takes a `colour` (a `#hex` or a palette key: `primary`, `accent`, `text`...),
a `bone` it moves with, and `outline` (`0` for none). `flat=True` paints it one colour
with no shading, for markings and decals.

| Call | Makes |
| --- | --- |
| `c.ball(name, at, size, ...)` | A sphere; `size` a radius or `(x, y, z)` radii for an egg or a bean. |
| `c.box(name, at, size, bevel=0, ...)` | A box; `size` is `(width, depth, height)`. |
| `c.cylinder(name, at, radius, depth, top=None, ...)` | An upright cylinder; `top` narrows it to a cone; `segments=4` for a pyramid. |
| `c.capsule(name, start, end, radius, end_radius=None, ...)` | A rounded tube between two points: a limb, a tail, a horn. |
| `c.torus(name, at, radius, thickness, ...)` | A ring. |
| `c.text(body, at, size, ...)` | Lettering, standing up and facing the front. |

`rotation=(x, y, z)` in degrees turns a shape about its own centre.

## The face

- `c.eyes(at, size, pupil_size=0.5, apart=None)`: two eyes with pupils, on the `Eye.L` and
  `Eye.R` bones. `at` is the left eye; the right one is its mirror. They blink by themselves
  in every shot.
- `c.mouth(at, width, kind="open")`: what the lip-sync moves.
  - `kind="open"` is a dark mouth shape that opens and shuts.
  - `kind="jaw"` is a lower jaw that drops: best for snouts and beaks. `lower` is the
    jaw's colour.

A character without a mouth does not talk on screen; its lines are still heard.

## Arms and legs

`c.limbs(colour, hands=None, legs=None, feet=None, thickness=1.0)` puts rounded limbs
along the skeleton's arm and leg bones, with hands and feet. Call it after `c.rig`.

## Poses and moves

Every biped has these already:

- **Poses**: `rest`, `point`, `point-left`, `hand-up`, `hands-open`, `shrug`, `think`,
  `hips`, `arms-crossed`, `happy`, `sad`, `surprised`, `angry`, `lean-in`, `lean-back`, `sit`.
- **Moves**: `wave`, `nod`, `shake-head`, `shrug`, `laugh`, `talk` (loops), `walk` (loops),
  `jump`, `bow`.

Add your own:

```python
c.pose("fingers-steepled", {"UpperArm.*": {"forward": 35, "side": 10}, "Forearm.*": {"forward": 95, "side": -35}})
nod = c.move("smug-nod", 1.2, about="a slow, knowing nod")
nod.key(0.4, {"Head": {"forward": 14, "tilt": 6}})
nod.key(0.9, {"Head": {"forward": -4}})
```

Each bone is turned from where it rests, in degrees:

| Turn | What it does |
| --- | --- |
| `forward` | Swings the bone's far end toward the figure's front (negative: back). |
| `side` | Swings it away from the body's middle line. |
| `turn` | Turns it about the vertical, toward the figure's left. |
| `tilt` | Leans it sideways. |
| `lift` | Moves it up, in metres (for `Hips` or `Root`: a crouch or a hop). |

`"UpperArm.*"` sets both sides the same, mirrored. A move's keys are in seconds from its
start; it starts and ends at rest unless you key it otherwise.

## Sets and props

A set is built with `c.rig("none", ...)`, at the size of the real place, with its floor at
`z = 0` and its back wall at positive `y`. Name the places a shot can put people:

```python
c.spot("booth-left", -0.9, 1.1, 0.5)   # x across, y deep, z: the seat height for sitting
```

A prop is small, built around `(0, 0)` and standing on `z = 0`, so a hand can hold it.
