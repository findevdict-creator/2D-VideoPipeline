"""An example flat Blender scene: a title, a bar chart, a law of physics and a graph, all
drawn in Blender, as every scene of a video made only in Blender is.

The spec this was written for has three cues: "scatter", "rayleigh" and "curve".
"""


def build(s):
    s.flat()

    # The question, written on from the first frame.
    title = s.text("Why is the sky blue?", at=(0.5, 0.13), size=0.09, bold=True)
    s.show(title, 0, how="write", over=0.8)

    # How much of each colour the air scatters: the bars grow in as the narrator says "scatter".
    chart = s.bar_chart([1.0, 2.3, 5.5], labels=["red", "green", "blue"], at=(0.27, 0.58), w=0.36, h=0.5, highlight=2, fmt="{:.1f}x")
    s.grow(chart, "scatter")

    # The law behind it, written on when it is named, with an arrow from the tallest bar.
    law = s.equation(r"I \propto \frac{1}{\lambda^4}", at=(0.73, 0.32), size=0.09, colour="accent")
    s.show(law, "rayleigh", how="write", over=0.8)
    s.show(s.arrow((0.45, 0.4), (0.58, 0.34), bend=0.25), "rayleigh", how="draw")

    # The same law as a curve: short wavelengths scatter far more.
    axes = s.axes(at=(0.73, 0.66), w=0.32, h=0.26, x_range=(1, 4), y_range=(0, 1), ticks=False, x_label="wavelength", y_label="scattering")
    s.show(axes.root, "curve", how="fade")
    s.show(axes.plot(lambda x: 1 / x**4, colour="primary"), "curve", how="draw", over=1.2)
