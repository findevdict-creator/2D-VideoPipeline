# Building 3D assets in Blender

A 3D asset is an object the video's 3D scenes show more than once: a machine, a device, a
vehicle, a building, a planet. It is built once, before any scene, from a Python file, and
saved as one of the video's assets: a `.blend` file with a `.glb` copy. Blender scenes load it
with `s.model("<asset id>")` and three.js scenes with `<Model asset="<asset id>">`, exactly as
they load a model the person made.

The script names the assets the video needs, under the paragraphs that show them:
`[3D: HardDisk | what it is | parts: Case, Platter | animations: Spin]`. The brief you build
from is written from that line: build every part and animation it names, with exactly those
names, because the scenes of those paragraphs move and play them by name.

The asset is built in an empty Blender file, without a window, by the same Blender that
renders Blender scenes. The person looks at it from four sides and approves it before any
scene may use it.

## The shape of an asset

```python
import bpy


def build(a):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    box = a.part(bpy.context.object, "Box")          # name every part a scene may move
    a.paint(box, "primary")                           # colours come from the video's palette

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.05))
    lid = a.part(bpy.context.object, "Lid")
    lid.scale = (1.1, 1.1, 0.1)
    a.paint(lid, "accent")

    a.animation("Open", 1.2).move(lid, 0, 1.2, rotation=(-100, 0, 0))
```

- The file defines `build(a)`. `a` is the kit described below.
- Everything Blender offers is available through `bpy`, `bmesh` and `mathutils`: shapes,
  curves, modifiers (bevel, array, mirror, solidify, subdivision), and materials.
- Import only `bpy`, `bmesh`, `mathutils`, `bpy_extras`, `numpy`, `math`, `random`,
  `pipeline_blender` and `pipeline_asset`. An asset may not read or write files, use the
  network, start other programs, call `bpy.ops.wm`, or render: the studio saves it.
- Do not add cameras or lights: they are removed. Scenes light and film the asset themselves.
- Use `random.seed(<number>)` before anything random, so the asset is the same every time.
- A full example is in [example_asset.py](example_asset.py).

## The kit

| Call | What it does |
| --- | --- |
| `a.part(obj, "Name", parent=None)` | Names a piece and hangs it under the asset, or under `parent`. Returns it. Scenes move, hide and recolour pieces by these names, so name every piece the brief lists. |
| `a.paint(obj, colour, roughness=, metallic=, emission=)` | Gives a piece, and everything under it, one material. `colour` is a palette key (`"primary"`, `"accent"`, `"surface"`...), a hex colour or an RGBA tuple. |
| `a.material(colour, ...)` | The same material without assigning it, for a piece with several materials. |
| `a.colour(colour)` | A palette key or hex colour as the linear RGBA Blender's materials take. |
| `a.theme` | The video's six colours: `a.theme.primary`, `a.theme.hex["accent"]` and so on. |
| `a.look` | The video's visual style in a sentence. Build in its spirit. |
| `a.root` | The empty everything hangs under, named after the asset. |
| `a.size_of(obj=None)` | Width, depth and height in metres, of the asset or of one piece with what is under it. |
| `a.animation("Name", seconds)` | A named animation, such as `"Open"` or `"Spin"`. Returns it; set its keys as below. |

An animation's keys are set in **seconds from its start**:

| Call | What it does |
| --- | --- |
| `anim.key(obj, "location", 0.5, (0, 0, 1), ease="smooth")` | Fixes a property's value at a moment. Rotation is in radians here, as Blender stores it. `ease` is `"smooth"`, `"linear"` or `"hold"`. |
| `anim.move(obj, start, end, location=, rotation=, scale=)` | Takes a piece from how it stands at `start` to new values at `end`. Rotation is in degrees here. The piece stands as it was until the animation is played. |
| `anim.spin(obj, turns=1, axis="z")` | Turns a piece at an even speed over the whole animation. |

Each animation becomes one glTF animation with that name, and every piece it keys moves in it.

## How to build well

- **Size.** Build at the real size in metres, as the brief says: a phone is about 0.15 tall,
  a car about 1.5. The studio stands the finished asset on the ground at the centre.
- **Pivots.** A piece turns about its own origin. A lid turns about its hinge, a head about its
  neck: put the origin there, or hang the piece under an empty placed at the pivot (the
  example's `Head`), and animate the empty.
- **Names.** Every piece the brief lists gets exactly that name, once. Blender's own names
  (Cube.001) cannot be found by a scene, and the studio warns about them.
- **Shapes.** Make the object from simple shapes with modifiers: a bevel on hard edges reads
  far better on camera than a sharp box. Keep the triangle count modest: tens of thousands at
  most. The studio refuses a model over its budget.
- **Look.** Follow the video's look. For a drawn, flat look: flat colours, low roughness
  contrast, bold simple shapes, no fine detail. For a realistic look: smoother shapes
  (subdivision), and materials with roughness and metallic set as the real thing is.
- **What not to build.** Realistic people, faces and animals do not come out well from code.
  Keep characters stylised and simple, or leave them to the person's own models.

## Checking the result

`model_save` runs the code and answers with the problems to fix, or with what it built: its
parts, its animations, its size in metres and its triangle count, and pictures of it from four
sides and at the end of each animation. Look at every picture and check it against the brief:
the shape reads as the thing it is, the colours are the video's, each named part is where it
should be, and each animation ends where it should. Fix the code and save again until it is
right. Each save is a new version; the person approves the last one.

## How scenes use it

- A Blender scene: list the asset id under `"assets"` in the spec, then

  ```python
  root = s.model("<asset id>")
  s.fit(root, height=2)
  lid = s.part(root, "Lid")                 # a named part, to move with s.key / s.move
  s.play(root, "Open", "reveal")            # play an animation from a cue
  ```

  A loaded model's animations do not play by themselves: `s.play()` plays one, once, from a
  moment, and the model then stays as the animation ends.
- A three.js scene: `<Model asset="<asset id>" fit={4} parts={...} animations={...} />`, as the
  3D guide describes.
