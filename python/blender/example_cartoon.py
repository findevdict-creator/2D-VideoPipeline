"""An example cartoon shot: two characters on a set, a greeting and an answer.

The spec of this shot would name "Meadow", "Pip" and "Bo" under "cast", give two lines
(Pip: "Hello Bo! I found my kite.", Bo: "So you did."), and have one cue, "found", on
the phrase "found my kite".
"""


def build(s):
    # The set first: it stands behind everyone, and its spots become places to stand.
    s.set("Meadow")

    # Who is in the shot, where, and which way they face. Height is in metres.
    pip = s.actor("Pip", at="left", height=2.0, facing="right")
    bo = s.actor("Bo", at="right", height=2.5, facing="left")

    # Looks and animations, at the moments the lines call for them.
    pip.look("happy", at=0)
    pip.play("wave", at=s.line(0))            # as Pip starts speaking
    pip.look("arm-up", at="found")            # on the cue's phrase
    bo.look("surprised", at="found")

    # The camera: both of them while Pip speaks, then a cut to Bo for the answer.
    s.view(0, on=[pip, bo], size="full")
    s.cut(s.line(1), on=bo, size="medium")

    # A point for a label in the spec's overlays, if the shot needs one.
    s.anchor("pip", pip)
