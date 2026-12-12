"""An example drawing: Pip, a small round character in a striped scarf, drawn for a cartoon story.

It shows every part of a drawing: paints, layers from back to front, a mirrored pair, a
layer with a look (the right arm waves), a smooth outline, and the face that blinks and
speaks. The studio runs build(d) and keeps the result as a Grease Pencil cast member.
"""


def build(d):
    # Paints: a fill with the ink outline, unless line=None.
    skin = d.paint("skin", fill="#FDBA74")
    scarf = d.paint("scarf", fill=d.colours.get("accent", "#38BDF8"))
    stripe = d.paint("stripe", fill="#FFFFFF", line=None)
    boots = d.paint("boots", fill="#7C2D12")
    cheek = d.paint("cheek", fill="#FB7185", line=None)

    # Back to front. Feet on z = 0, centred on x = 0, facing right.
    legs = d.layer("Legs")
    legs.box(-0.16, 0.22, 0.13, 0.36, skin, round=0.05)
    legs.box(0.16, 0.22, 0.13, 0.36, skin, round=0.05)
    legs.shape([(-0.30, 0.0), (-0.06, 0.0), (-0.06, 0.08), (-0.14, 0.13), (-0.28, 0.1)], boots, smooth=True)
    legs.shape([(0.06, 0.0), (0.32, 0.0), (0.30, 0.1), (0.16, 0.13), (0.06, 0.08)], boots, smooth=True)

    arm_l = d.layer("ArmL")
    arm_l.box(-0.46, 0.78, 0.13, 0.46, skin, round=0.06)

    body = d.layer("Body")
    body.shape([(-0.42, 0.42), (0.42, 0.42), (0.46, 0.9), (0.3, 1.25), (-0.3, 1.25), (-0.46, 0.9)], skin, smooth=True)

    arm_r = d.layer("ArmR")
    arm_r.box(0.46, 0.78, 0.13, 0.46, skin, round=0.06)
    with arm_r.look("wave"):
        arm_r.shape([(0.36, 1.0), (0.48, 0.94), (0.78, 1.45), (0.66, 1.52)], skin, smooth=True)
    with arm_r.look("point"):
        arm_r.box(0.7, 1.0, 0.5, 0.13, skin, round=0.06)

    head = d.layer("Head")
    head.ellipse(0.0, 1.55, 0.42, 0.4, skin)
    head.ellipse(0.24, 1.43, 0.07, 0.045, cheek, mirror=True)

    neck = d.layer("Scarf")
    neck.shape([(-0.36, 1.12), (0.36, 1.12), (0.4, 1.24), (-0.4, 1.24)], scarf, smooth=True)
    neck.shape([(0.12, 1.14), (0.26, 1.14), (0.3, 0.8), (0.18, 0.78)], scarf)
    for z in (0.88, 1.0):
        neck.box(0.24, z, 0.1, 0.035, stripe)

    d.face(eyes=[(-0.14, 1.62), (0.16, 1.62)], eye=0.075, mouth=(0.03, 1.42), mouth_width=0.18)
