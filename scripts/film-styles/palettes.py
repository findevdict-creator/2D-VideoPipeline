import colorsys, glob, json, os, sys
import numpy as np
from PIL import Image

REPO = sys.argv[1]
OUT = sys.argv[2]

def hex_of(rgb):
    return "#" + "".join(f"{max(0,min(255,int(round(c)))):02X}" for c in rgb)

def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

def lum(rgb):
    r, g, b = (lin(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

def hls(rgb):
    return colorsys.rgb_to_hls(*[c / 255 for c in rgb])

def from_hls(h, l, s):
    return [c * 255 for c in colorsys.hls_to_rgb(h, max(0.0, min(1.0, l)), max(0.0, min(1.0, s)))]

def adjust_contrast(rgb, against, target, prefer=None):
    """Lighten or darken rgb until it has `target` contrast with `against`."""
    h, l, s = hls(rgb)
    up = prefer == "light" or (prefer is None and lum(against) < 0.2)
    for _ in range(60):
        if contrast(rgb, against) >= target:
            return rgb
        l = min(1.0, l + 0.02) if up else max(0.0, l - 0.02)
        rgb = from_hls(h, l, s)
        if (up and l >= 1.0) or (not up and l <= 0.0):
            up = not up
            h, l, s = hls(rgb)
    return rgb

def kmeans(px, k, iters=18, seed=7):
    rng = np.random.default_rng(seed)
    cent = px[rng.choice(len(px), k, replace=False)].astype(np.float64)
    for _ in range(iters):
        d = ((px[:, None, :] - cent[None, :, :]) ** 2).sum(2)
        lab = d.argmin(1)
        for i in range(k):
            m = lab == i
            if m.any():
                cent[i] = px[m].mean(0)
    counts = np.bincount(lab, minlength=k)
    return cent, counts

def palette_for(path):
    im = Image.open(path).convert("RGB")
    im.thumbnail((160, 160))
    px = np.asarray(im).reshape(-1, 3).astype(np.float64)
    cent, counts = kmeans(px, 8)
    clusters = sorted(zip(cent.tolist(), counts.tolist()), key=lambda c: -c[1])
    background = clusters[0][0]
    rest = [c for c, _ in clusters[1:]]
    # text: the most contrasting cluster, pushed to a readable level
    text = max(rest, key=lambda c: contrast(c, background))
    text = adjust_contrast(text, background, 7.0, "light" if lum(background) < 0.35 else "dark")
    if contrast(text, background) < 4.6:
        h, l, s_ = hls(text)
        text = from_hls(h, 0.97 if lum(background) < 0.4 else 0.08, min(s_, 0.15))
    # A mid-lightness ground reads badly whichever way the type goes: deepen the ground itself.
    while contrast(text, background) < 4.6:
        hb, lb, sb = hls(background)
        if lb <= 0.02:
            break
        background = from_hls(hb, lb - 0.03, sb)
    # surface: near the background but a step away in lightness
    h, l, s = hls(background)
    surface = from_hls(h, l + 0.09 if l < 0.5 else l - 0.07, s)
    if contrast(text, surface) < 3.2:
        hs, ls, ss = hls(surface)
        surface = from_hls(hs, max(0.0, ls - 0.12) if lum(text) > 0.4 else min(1.0, ls + 0.12), ss)
    def chroma(c):
        return hls(c)[2] * (1 - abs(hls(c)[1] - 0.5) * 1.1)
    cands = [c for c in rest if contrast(c, background) >= 1.7]
    cands.sort(key=chroma, reverse=True)
    picked = []
    for c in cands:
        if all(abs(hls(c)[0] - hls(p)[0]) > 0.06 or abs(hls(c)[1] - hls(p)[1]) > 0.18 for p in picked):
            picked.append(c)
        if len(picked) == 3:
            break
    while len(picked) < 3:
        h0, l0, s0 = hls(text if not picked else picked[-1])
        picked.append(from_hls((h0 + 0.33) % 1.0, 0.55 if lum(background) < 0.4 else 0.42, max(0.45, s0)))
    primary, secondary, accent = picked[:3]
    primary = adjust_contrast(primary, background, 3.0)
    secondary = adjust_contrast(secondary, background, 2.6)
    accent = adjust_contrast(accent, background, 3.0)
    return {k: hex_of(v) for k, v in dict(background=background, surface=surface, primary=primary, secondary=secondary, accent=accent, text=text).items()}

out = {}
for sj in sorted(glob.glob(os.path.join(REPO, "styles/*/style.json"))):
    d = json.load(open(sj))
    slug = d["slug"]
    poster = os.path.join(os.path.dirname(sj), "poster.jpg")
    if not os.path.exists(poster):
        continue
    p = palette_for(poster)
    warn = []
    hexes = {k: [int(v[i:i+2], 16) for i in (1, 3, 5)] for k, v in p.items()}
    if contrast(hexes["text"], hexes["background"]) < 4.5: warn.append("text/background")
    if contrast(hexes["text"], hexes["surface"]) < 3: warn.append("text/surface")
    for k in ("primary", "secondary", "accent"):
        if contrast(hexes[k], hexes["background"]) < 2: warn.append(k)
    out[slug] = {"palette": p, "warnings": warn,
                 "meta": {k: d.get(k) for k in ("num", "en", "cn", "category_en", "category_cn", "film", "line", "uses")}}
json.dump(out, open(OUT, "w"), indent=1)
print(len(out), "styles;", sum(1 for v in out.values() if v["warnings"]), "with warnings")
for k, v in out.items():
    if v["warnings"]: print(" ", k, v["warnings"])
