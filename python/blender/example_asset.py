"""An example 3D asset: a desk lamp with a head that tilts and a light that switches on.

Its parts are named so scenes can move them (Base, Arm, Head, Bulb), and it has two saved
animations: "Nod" tilts the head down and back up, "Pop" makes the glowing bulb swell.
"""

import math

import bpy


def build(a):
    # The base: a low, wide cylinder in the video's surface colour.
    bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.03, location=(0, 0, 0.015))
    base = a.part(bpy.context.object, "Base")
    a.paint(base, "surface", roughness=0.6)

    # The arm: a thin upright rod.
    bpy.ops.mesh.primitive_cylinder_add(radius=0.012, depth=0.32, location=(0, 0, 0.19))
    arm = a.part(bpy.context.object, "Arm")
    a.paint(arm, "text", metallic=0.6, roughness=0.3)

    # The head turns about its own origin at the top of the arm, so it is an empty with the shade and bulb under it.
    head = bpy.data.objects.new("Head", None)
    a.scene.collection.objects.link(head)
    head.location = (0, 0, 0.35)
    a.part(head, "Head")

    bpy.ops.mesh.primitive_cone_add(radius1=0.09, radius2=0.03, depth=0.1, location=(0.06, 0, 0.35), rotation=(0, math.radians(-110), 0))
    shade = a.part(bpy.context.object, "Shade", parent=head)
    a.paint(shade, "primary", roughness=0.4)
    bevel = shade.modifiers.new("Soft edges", "BEVEL")
    bevel.width = 0.004

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03, location=(0.09, 0, 0.335))
    bulb = a.part(bpy.context.object, "Bulb", parent=head)
    a.paint(bulb, "accent", emission=2.0)

    # "Nod": the head tilts down and comes back, over 1.5 seconds.
    nod = a.animation("Nod", 1.5)
    nod.key(head, "rotation_euler", 0, (0, 0, 0))
    nod.key(head, "rotation_euler", 0.6, (0, math.radians(25), 0))
    nod.key(head, "rotation_euler", 1.5, (0, 0, 0))

    # "Pop": the bulb swells and settles, over half a second.
    pop = a.animation("Pop", 0.5)
    pop.key(bulb, "scale", 0, (1, 1, 1))
    pop.key(bulb, "scale", 0.2, (1.4, 1.4, 1.4))
    pop.key(bulb, "scale", 0.5, (1, 1, 1))
