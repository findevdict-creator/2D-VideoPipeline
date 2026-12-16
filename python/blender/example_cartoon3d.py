"""An example 3D cartoon shot: two lines at a diner booth.

Line 0 is Barry's, line 1 is Penny's. The cast is "Diner" (a set with the spots
"booth-left" and "booth-right"), "Barry", "Penny" and a prop "Toast".
"""


def build(s):
    s.set("Diner")
    barry = s.actor("Barry", at="booth-left", facing="Penny", sitting=True)
    penny = s.actor("Penny", at="booth-right", facing="Barry", sitting=True)
    toast = s.prop("Toast", at=(0.35, 1.0, 0.79))

    # Barry leans in and talks with his hands over his whole line.
    barry.look("lean-in", at=s.line(0))
    barry.play("talk", at=s.line(0), until=s.line_end(0), repeat=True)

    # Penny picks up her toast and shrugs at him.
    penny.hold(toast, at=s.line(1), hand="R")
    penny.play("shrug", at=s.line(1))
    barry.look("rest", at=s.line(1))

    # Both of them, then each speaker as they talk.
    s.view(0, on=[barry, penny], size="full")
    s.cut(s.sec(1.0), on=barry, size="medium")
    s.cut(s.line(1), on=penny, size="close")
