"""An example Blender scene: a satellite circling a planet, with the camera pulling back.

The spec this was written for has three cues: "planet", "satellite" and "orbit".
"""

import math

import bpy


def build(s):
    s.lights("studio")
    s.ground("surface")

    # The planet: there from the first frame, turning slowly for the whole scene.
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1.4, location=(0, 0, 1.8), segments=64, ring_count=32)
    planet = bpy.context.object
    bpy.ops.object.shade_smooth()
    s.paint(planet, "primary", roughness=0.7)
    s.spin(planet, 0, s.last, turns=0.25)

    # The satellite grows in as the narrator names it.
    bpy.ops.mesh.primitive_cube_add(size=0.35)
    satellite = bpy.context.object
    s.paint(satellite, "accent", roughness=0.3, metallic=0.6)
    s.appear(satellite, "satellite")

    # It hangs from an empty at the planet's centre, so turning the empty carries it round.
    arm = bpy.data.objects.new("arm", None)
    arm.location = (0, 0, 1.8)
    s.scene.collection.objects.link(arm)
    satellite.parent = arm
    satellite.location = (2.6, 0, 0)
    s.spin(arm, "orbit", s.last, turns=1.0)

    # The camera starts close on the planet and pulls back once the satellite is there.
    s.shot(0, s.orbit(20, distance=6, height=1.5), look_at=(0, 0, 1.8), lens=50)
    s.shot("satellite", s.orbit(20, distance=6, height=1.5), look_at=(0, 0, 1.8))
    s.shot("orbit", s.orbit(35, distance=10, height=3.0), look_at=(0, 0, 1.8))

    # Named points: scene_check reports where they are on screen at each cue, for the spec's labels.
    s.anchor("planet", planet)
    s.anchor("satellite", satellite)
