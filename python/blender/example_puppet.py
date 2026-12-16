"""An example 3D cast member: Barry, a grey wolf in a dark suit and a red tie.

Built on the standard biped skeleton, so he has its poses (point, hand-up, shrug, think...)
and moves (wave, nod, talk, walk...) already, and one pose and one move of his own.
"""


def build(c):
    c.rig("biped", height=1.8)

    suit, shirt, fur, light_fur = "#1F2433", "#F2F2EE", "#6B7078", "#A9AEB6"

    # Body: a jacket with a white shirt front and a red tie, all bound to the Body bone.
    c.ball("Jacket", at=(0, 0, 1.08), size=(0.3, 0.22, 0.4), colour=suit, bone="Body")
    c.ball("Shirt", at=(0, -0.17, 1.2), size=(0.1, 0.06, 0.18), colour=shirt, bone="Body", outline=0.006)
    c.box("Tie", at=(0, -0.225, 1.17), size=(0.06, 0.02, 0.22), colour="#C81E1E", bone="Body", bevel=0.008, outline=0.005)
    c.ball("Hips", at=(0, 0, 0.84), size=(0.26, 0.2, 0.16), colour=suit, bone="Hips")

    # Head: a fur ball with a long snout, ears, eyes and a jaw that drops when he talks.
    c.ball("Head", at=(0, 0, 1.6), size=(0.2, 0.19, 0.21), colour=fur, bone="Head")
    c.ball("Snout", at=(0, -0.2, 1.55), size=(0.1, 0.15, 0.075), colour=light_fur, bone="Head")
    c.ball("Nose", at=(0, -0.34, 1.58), size=0.035, colour="#141414", bone="Head", outline=0.004)
    for s in (1, -1):
        c.cylinder(f"Ear.{'L' if s > 0 else 'R'}", at=(0.12 * s, 0.02, 1.8), radius=0.06, depth=0.14, top=0.0, colour=fur, bone="Head", rotation=(0, 18 * s, 0), segments=4)
    c.eyes(at=(0.075, -0.15, 1.66), size=0.04)
    c.ball("Brows", at=(0, -0.17, 1.71), size=(0.12, 0.03, 0.02), colour="#3A3D42", bone="Head", outline=0)
    c.mouth(at=(0, -0.26, 1.49), width=0.12, kind="jaw", lower=light_fur)

    # Arms and legs along the skeleton: suit sleeves, fur hands, dark trousers and shoes.
    c.limbs(suit, hands=light_fur, legs="#191C27", feet="#0E0E10")

    # His own look and move, on top of the standard ones.
    c.pose("fingers-steepled", {"UpperArm.*": {"forward": 35, "side": 10}, "Forearm.*": {"forward": 95, "side": -35}, "Head": {"forward": 5}})
    smug = c.move("smug-nod", 1.2, about="a slow, knowing nod")
    smug.key(0.4, {"Head": {"forward": 14, "tilt": 6}})
    smug.key(0.9, {"Head": {"forward": -4, "tilt": 3}})
