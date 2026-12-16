"""The studio's way into Blender, used as the Python module `bpy`. Reads one job as JSON
on stdin and answers with one line:

    STUDIO_RESULT {"ok": true, ...}

Jobs:
  {"mode": "probe"}                    what is installed: Blender's version and the graphics cards Cycles can use
  {"mode": "probe-eevee"}              whether Eevee can draw here (it needs a graphics card; run on its own, it may crash)
  {"mode": "check", "source", "data"}  read the code, then build the scene without rendering it
  {"mode": "render", "source", "data", "outDir", "width", "height", "frames"?, "settings"}
                                       render frames as PNG files named f00000.png; all frames unless "frames" lists some
  {"mode": "export-glb", "file", "output"}
                                       save a .blend file's objects as .glb, for three.js scenes and previews
  {"mode": "build-asset", "source", "name", "palette", "look"?, "blend", "glb"}
                                       run an asset's build(a) (see pipeline_asset), then save it as a .blend file and a .glb copy
  {"mode": "gp-inspect", "file"}       what a .blend file holds for story mode: Grease Pencil objects, layers, drawings, animations
  {"mode": "gp-sheet", "file", "object", "outDir", "size"?}
                                       draw the pictures a character is approved from (needs a graphics card, as Eevee does)
  {"mode": "gp-draw", "source", "name", "role", "palette"?, "look"?, "blend"}
                                       run a drawing's build(d) (see gp_draw), save it as a .blend file, and read it back as gp-inspect does
  {"mode": "puppet-build", "source", "name", "role", "palette"?, "look"?, "blend"}
                                       run a 3D cast member's build(c) (see pipeline_puppet), save it as a .blend file, and read it back
  {"mode": "puppet-inspect", "file"}   what a 3D cast member's file holds: its skeleton, size and moves
  {"mode": "puppet-sheet", "file", "card", "outDir", "size"?, "engine"?}
                                       draw the pictures a 3D cast member is approved from: four sides, each pose, the mouth open
A "check" or "render" job with "kind": "cartoon" builds the scene on the flat stage of cartoon.py, or, when its
cast is made of 3D cast members, on the 3D stage of stage3d.py.
"data" is the path of the scene's data file (see pipeline_blender). While rendering, a line
"STUDIO_PROGRESS <done> <total>" is written after each frame.
"""

from __future__ import annotations

import importlib.util
import json
import sys
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from scene_check import check_source  # noqa: E402

GPU_ORDER = ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI")


def answer(result: dict) -> None:
    sys.stdout.write("\nSTUDIO_RESULT " + json.dumps(result) + "\n")
    sys.stdout.flush()


def scene_error(err: BaseException, source: Path) -> str:
    """The error as one line an agent can act on: where in the scene file it happened, and what it was."""
    frames = [f for f in traceback.extract_tb(err.__traceback__) if Path(f.filename).resolve() == source.resolve()]
    where = f"line {frames[-1].lineno}: " if frames else ""
    if isinstance(err, SyntaxError) and err.filename and Path(err.filename).resolve() == source.resolve():
        where = f"line {err.lineno}: "
    text = str(err).strip().strip("'\"") or type(err).__name__
    return f"{where}{type(err).__name__}: {text.splitlines()[0]}"


def graphics_cards() -> list[dict]:
    """The graphics cards Cycles can render on, best kind first."""
    import bpy

    found: list[dict] = []
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
    except KeyError:
        return found
    for kind in GPU_ORDER:
        try:
            devices = prefs.get_devices_for_type(kind)
        except Exception:  # noqa: BLE001 - a backend this build does not have
            continue
        for device in devices or []:
            if device.type != "CPU":
                found.append({"kind": kind, "name": device.name})
    return found


def use_device(scene, wanted: str) -> str:
    """Point Cycles at the graphics card or the processor. Returns what is used, in words."""
    import bpy

    prefs = bpy.context.preferences.addons["cycles"].preferences
    if wanted != "cpu":
        for kind in GPU_ORDER:
            try:
                devices = [d for d in (prefs.get_devices_for_type(kind) or []) if d.type != "CPU"]
            except Exception:  # noqa: BLE001
                continue
            if not devices:
                continue
            prefs.compute_device_type = kind
            for device in prefs.devices:
                device.use = device.type != "CPU"
            scene.cycles.device = "GPU"
            return f"{devices[0].name} ({kind})"
        if wanted == "gpu":
            raise RuntimeError("Cycles is set to render on the graphics card, but Blender found none it can use. Set the device to Auto or Processor in the Blender settings.")
    scene.cycles.device = "CPU"
    return "the processor"


def new_scene(data: dict):
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start = 0
    scene.frame_end = data["durationInFrames"] - 1
    scene.frame_set(0)
    scene.render.fps = int(data["fps"])
    scene.render.fps_base = 1.0
    return scene


def apply_settings(scene, job: dict, data: dict) -> str:
    """Everything the studio decides about a render. Returns what it renders with, in words."""
    s = job.get("settings") or {}
    render = scene.render
    render.resolution_x = int(job.get("width") or data["width"])
    render.resolution_y = int(job.get("height") or data["height"])
    render.resolution_percentage = 100
    render.film_transparent = False
    render.image_settings.file_format = "PNG"
    render.image_settings.color_mode = "RGB"
    render.image_settings.compression = 15
    render.use_motion_blur = bool(s.get("motionBlur"))
    # "Standard" shows the video's colours as they are; AgX is Blender's filmic look.
    try:
        scene.view_settings.view_transform = "AgX" if s.get("colour") == "agx" else "Standard"
    except TypeError:
        pass
    samples = max(1, int(s.get("samples") or 64))
    limit = str(s.get("textureLimit") or "off").upper()
    render.use_simplify = limit != "OFF"

    if s.get("engine") == "cycles":
        render.engine = "CYCLES"
        cycles = scene.cycles
        used = use_device(scene, s.get("device") or "auto")
        cycles.samples = samples
        cycles.seed = 0
        cycles.use_adaptive_sampling = True
        cycles.max_bounces = int(s.get("maxBounces") or 6)
        cycles.use_denoising = bool(s.get("denoise", True))
        if cycles.use_denoising:
            try:
                cycles.denoiser = "OPENIMAGEDENOISE"
                cycles.denoising_use_gpu = cycles.device == "GPU"
            except (TypeError, AttributeError):
                pass
        # Rendering in tiles keeps a large frame inside the graphics card's memory.
        cycles.use_auto_tile = True
        cycles.tile_size = int(s.get("tileSize") or 1024)
        if limit != "OFF":
            cycles.texture_limit_render = limit
        # Keeps the scene loaded between frames instead of sending it to the card again for each.
        render.use_persistent_data = True
        return f"Cycles on {used}, {samples} samples"

    render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = samples
    if job.get("kind") == "cartoon":
        # Drawings are shown in the colours they were drawn in.
        scene.view_settings.view_transform = "Standard"
        return f"Eevee (Grease Pencil), {samples} samples"
    return f"Eevee, {samples} samples"


def load_build(source: Path):
    spec = importlib.util.spec_from_file_location("studio_scene", source)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.build


def is_3d(data: dict) -> bool:
    """Whether a cartoon shot's cast is made of 3D cast members, so it is staged in 3D."""
    return any((entry.get("card") or {}).get("form") == "3d" for entry in (data.get("cast") or {}).values())


def build_scene(job: dict):
    """Read the code and build the scene. Returns (problems, scene, studio, data)."""
    import bpy
    from pipeline_blender import Studio

    source = Path(job["source"])
    with open(job["data"], encoding="utf8") as handle:
        data = json.load(handle)
    code = source.read_text(encoding="utf8")
    problems = check_source(code, sorted({c["id"] for c in data["cues"]}))
    if problems:
        return problems, None, None, data
    scene = new_scene(data)
    cartoon = job.get("kind") == "cartoon"
    in3d = cartoon and is_3d(data)
    if in3d:
        from stage3d import Stage3D

        studio = Stage3D(data, data.get("assets") or {})
    elif cartoon:
        from cartoon import Stage

        studio = Stage(data, data.get("assets") or {})
    else:
        studio = Studio(data, data.get("assets") or {})
    studio.background()
    notes: list[str] = []
    try:
        load_build(source)(studio)
        if cartoon:
            notes += studio.finish()
    except Exception as err:  # noqa: BLE001 - every error in the scene's own code is reported the same way
        return [scene_error(err, source)], None, None, data
    if in3d:
        if not any(o.type == "MESH" and not o.name.endswith("-shadow") for o in scene.objects):
            return ["The shot has nothing to show: build() put no set and no character on the stage. Use s.set() and s.actor()."], None, None, data
        studio.notes = notes
        return [], scene, studio, data
    if cartoon:
        if not any(o.type == "GREASEPENCIL" for o in scene.objects):
            return ["The scene has nothing to show: build() put no set and no character on the stage. Use s.set() and s.actor()."], None, None, data
        studio.notes = notes
        return [], scene, studio, data
    if scene.camera is None:
        return ["The scene has no camera. Keep s.camera, or set bpy.context.scene.camera to your own."], None, None, data
    if not any(o.type == "LIGHT" for o in scene.objects) and not any(m.node_tree and any(n.type == "EMISSION" for n in m.node_tree.nodes) for m in bpy.data.materials if m.use_nodes):
        studio.lights("studio")
        notes.append('The scene set up no lights, so the "studio" light preset was added. Call s.lights() to choose one.')
    if not any(o.type in ("MESH", "CURVE", "FONT") for o in scene.objects):
        return ["The scene has nothing to show: build() added no objects, words or shapes."], None, None, data
    studio.notes = notes + [w for w in studio.warnings if w not in notes]
    return [], scene, studio, data


def check(job: dict) -> dict:
    import bpy

    problems, scene, studio, data = build_scene(job)
    if problems:
        return {"ok": False, "problems": problems}
    notes = list(studio.notes)
    last = data["durationInFrames"] - 1

    # Keys set past the scene's end never play.
    late = 0
    used = None
    if job.get("kind") == "cartoon":
        # A character's saved animations come along with its file; only what the scene keyed counts.
        blocks = [b for o in scene.objects for b in (o, getattr(o, "data", None)) if b is not None]
        used = {b.animation_data.action for b in blocks if getattr(b, "animation_data", None) and b.animation_data.action}
    for action in bpy.data.actions:
        if used is not None and action not in used:
            continue
        end = action.frame_range[1]
        late = max(late, int(end))
    if late > last:
        problems.append(f"A keyframe is set at frame {late}, but the scene ends at frame {last}. Nothing after the narration is shown: use s.last, a cue, or s.sec().")

    triangles = 0
    for obj in scene.objects:
        if obj.type == "MESH":
            triangles += sum(max(1, len(p.vertices) - 2) for p in obj.data.polygons)

    if job.get("kind") == "cartoon" and not is_3d(data):
        triangles = sum(len(f.drawing.strokes) for o in scene.objects if o.type == "GREASEPENCIL" for l in o.data.layers for f in l.frames if f.drawing)
    anchors = {}
    cue_frames = [(c["id"], int(c["startFrame"])) for c in data["cues"]] or [("start", 0)]
    for name, at in studio._anchors.items():
        points = []
        for cue_id, frame in cue_frames:
            x, y = studio.screen_point(at, min(last, frame + round(data["fps"] * 0.7)))
            points.append({"cue": cue_id, "x": x, "y": y, "inFrame": 0 <= x <= 1 and 0 <= y <= 1})
        anchors[name] = points
        if not any(p["inFrame"] for p in points):
            notes.append(f'The anchor "{name}" is outside the frame at every cue, so a label placed on it would not be seen.')
    return {"ok": not problems, "problems": problems, "warnings": notes, "anchors": anchors, "triangles": triangles, "objects": len(scene.objects)}


def render(job: dict) -> dict:
    import bpy

    problems, scene, studio, data = build_scene(job)
    if problems:
        return {"ok": False, "problems": problems}
    used = apply_settings(scene, job, data)
    out = Path(job["outDir"])
    out.mkdir(parents=True, exist_ok=True)
    last = data["durationInFrames"] - 1
    frames = [max(0, min(last, int(f))) for f in job["frames"]] if job.get("frames") else list(range(last + 1))
    started = time.time()
    graded = getattr(studio, "graded", None)
    if graded:
        from toon import apply_grade
    for done, frame in enumerate(frames, start=1):
        scene.frame_set(frame)
        scene.render.filepath = str(out / f"f{frame:05d}.png")
        bpy.ops.render.render(write_still=True)
        if graded and (out / f"f{frame:05d}.png").exists():
            apply_grade(str(out / f"f{frame:05d}.png"), *graded)
        sys.stdout.write(f"\nSTUDIO_PROGRESS {done} {len(frames)}\n")
        sys.stdout.flush()
    missing = [f for f in frames if not (out / f"f{f:05d}.png").exists()]
    if missing:
        return {"ok": False, "problems": [f"Blender wrote no picture for frame {missing[0]}."]}
    return {"ok": True, "frames": len(frames), "with": used, "seconds": round(time.time() - started, 1), "warnings": studio.notes}


def write_glb(output: str) -> None:
    """Save the open file's objects as .glb. A file whose animations are NLA tracks (as the studio's own assets are) keeps one glTF animation per track name."""
    import bpy
    from pipeline_asset import has_tracks, mute_tracks

    options = dict(filepath=output, export_format="GLB", export_apply=True, export_cameras=False, export_lights=False)
    if has_tracks():
        mute_tracks(False)
        options["export_animation_mode"] = "NLA_TRACKS"
    bpy.ops.export_scene.gltf(**options)


def export_glb(job: dict) -> dict:
    import bpy

    bpy.ops.wm.open_mainfile(filepath=job["file"])
    write_glb(job["output"])
    return {"ok": Path(job["output"]).exists(), "output": job["output"]}


def build_asset(job: dict) -> dict:
    """Run an asset's build(a) in an empty file and save what it made. Nothing is written when the code fails."""
    import bpy
    from pipeline_asset import Kit, mute_tracks, triangles

    source = Path(job["source"])
    code = source.read_text(encoding="utf8")
    problems = check_source(code, None, subject="asset")
    if problems:
        return {"ok": False, "problems": problems}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    kit = Kit(job["name"], job["palette"], job.get("look") or "")
    try:
        load_build(source)(kit)
    except Exception as err:  # noqa: BLE001 - every error in the asset's own code is reported the same way
        return {"ok": False, "problems": [scene_error(err, source)]}
    problems, warnings = kit.finish()
    if problems:
        return {"ok": False, "problems": problems, "warnings": warnings}
    parts = sorted(o.name for o in scene.objects if o is not kit.root)
    count = triangles()
    blend, glb = Path(job["blend"]), Path(job["glb"])
    blend.parent.mkdir(parents=True, exist_ok=True)
    glb.parent.mkdir(parents=True, exist_ok=True)
    write_glb(str(glb))
    # Saved muted: a Blender scene that loads the asset plays an animation only when it asks for it with s.play().
    mute_tracks(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True, copy=True)
    if not blend.exists() or not glb.exists():
        return {"ok": False, "problems": ["Blender built the asset but could not save it."]}
    return {"ok": True, "parts": parts, "animations": kit.animations(), "triangles": count, "size": [round(v, 4) for v in kit.size_of()], "warnings": warnings}


def draw_cast(job: dict) -> dict:
    """Run a Grease Pencil drawing's build(d) in an empty file and save it. Nothing is written when the code fails."""
    import bpy
    from cartoon import inspect_file
    from gp_draw import Sketch

    source = Path(job["source"])
    code = source.read_text(encoding="utf8")
    problems = [
        text.replace("build(a)", "build(d)").replace("the kit: def build(a):", "the sketch: def build(d):").replace("to build the asset", "to draw it")
        for text in check_source(code, None, subject="asset")
    ]
    if "bpy" in code:
        problems.append("A drawing does not use bpy: draw only with what d gives you (d.paint, d.layer, the layer's shapes, d.face, d.spot).")
    if problems:
        return {"ok": False, "problems": problems}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    sketch = Sketch(job["name"], job.get("role") or "character", job.get("palette") or {}, job.get("look") or "")
    try:
        load_build(source)(sketch)
    except Exception as err:  # noqa: BLE001 - every error in the drawing's own code is reported the same way
        return {"ok": False, "problems": [scene_error(err, source)]}
    problems, warnings, hints = sketch.finish()
    if problems:
        return {"ok": False, "problems": problems, "warnings": warnings}
    blend = Path(job["blend"])
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True, copy=True)
    if not blend.exists():
        return {"ok": False, "problems": ["Blender drew it but could not save the file."]}
    info = inspect_file(str(blend))
    info.pop("ok", None)
    return {"ok": True, "drawn": hints, "warnings": warnings, "info": info}


def build_puppet(job: dict) -> dict:
    """Run a 3D cast member's build(c) in an empty file and save it. Nothing is written when the code fails."""
    import bpy
    from pipeline_puppet import Kit, inspect_puppet

    source = Path(job["source"])
    code = source.read_text(encoding="utf8")
    problems = [
        text.replace("build(a)", "build(c)").replace("the kit: def build(a):", "the kit: def build(c):").replace("to build the asset", "to build it")
        for text in check_source(code, None, subject="asset")
    ]
    if problems:
        return {"ok": False, "problems": problems}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    kit = Kit(job["name"], job.get("role") or "character", job.get("palette") or {}, job.get("look") or "")
    try:
        load_build(source)(kit)
    except Exception as err:  # noqa: BLE001 - every error in the figure's own code is reported the same way
        return {"ok": False, "problems": [scene_error(err, source)]}
    problems, warnings, hints = kit.finish()
    if problems:
        return {"ok": False, "problems": problems, "warnings": warnings}
    blend = Path(job["blend"])
    blend.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(blend), compress=True, copy=True)
    if not blend.exists():
        return {"ok": False, "problems": ["Blender built it but could not save the file."]}
    info = inspect_puppet(str(blend))
    info.pop("ok", None)
    return {"ok": True, "built": hints, "warnings": warnings, "info": info}


def probe() -> dict:
    try:
        import bpy
    except Exception as err:  # noqa: BLE001
        return {"ok": False, "missing": "bpy", "why": str(err).splitlines()[0] if str(err) else type(err).__name__}
    return {"ok": True, "blender": bpy.app.version_string, "python": ".".join(str(n) for n in sys.version_info[:3]), "cards": graphics_cards()}


def probe_eevee() -> dict:
    import bpy
    import tempfile

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.mesh.primitive_cube_add()
    bpy.ops.object.camera_add(location=(0, -6, 0), rotation=(1.5708, 0, 0))
    scene.camera = bpy.context.object
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 64, 36
    scene.eevee.taa_render_samples = 1
    with tempfile.TemporaryDirectory() as folder:
        scene.render.filepath = str(Path(folder) / "probe.png")
        bpy.ops.render.render(write_still=True)
        return {"ok": (Path(folder) / "probe.png").exists()}


def main() -> None:
    try:
        job = json.loads(sys.stdin.read() or "{}")
    except json.JSONDecodeError as err:
        answer({"ok": False, "problems": [f"The job is not valid JSON: {err}"]})
        return
    mode = job.get("mode")
    try:
        if mode == "probe":
            answer(probe())
        elif mode == "probe-eevee":
            answer(probe_eevee())
        elif mode == "check":
            answer(check(job))
        elif mode == "render":
            answer(render(job))
        elif mode == "export-glb":
            answer(export_glb(job))
        elif mode == "build-asset":
            answer(build_asset(job))
        elif mode == "gp-inspect":
            from cartoon import inspect_file

            answer(inspect_file(job["file"]))
        elif mode == "gp-draw":
            answer(draw_cast(job))
        elif mode == "puppet-build":
            answer(build_puppet(job))
        elif mode == "puppet-inspect":
            from pipeline_puppet import inspect_puppet

            answer(inspect_puppet(job["file"]))
        elif mode == "puppet-sheet":
            from stage3d import render_sheet

            answer(render_sheet(job))
        elif mode == "gp-sheet":
            from cartoon import render_sheet

            answer(render_sheet(job))
        else:
            answer({"ok": False, "problems": [f'Unknown mode "{mode}"']})
    except Exception as err:  # noqa: BLE001
        answer({"ok": False, "problems": [f"{type(err).__name__}: {str(err).splitlines()[0] if str(err) else ''}".strip()], "trace": traceback.format_exc()[-3000:]})


if __name__ == "__main__":
    main()
