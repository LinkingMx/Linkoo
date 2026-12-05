# Make the baked-in lilac background of Linkoo mascot WebPs transparent (CSS paints the frame per theme).
# Removes only background pixels connected to the image border (bg = per-frame median of the border,
# tol 32), so eyes/highlights/sparkles inside the robot stay. Rewrites each file in place as lossy
# WebP with alpha, keeping frame durations and the infinite loop.
# Usage: uv run -q --with pillow --with numpy --with scipy python scripts/linkoo-mascot-key.py \
#          public/mascot/*.webp public/mascot/anim/*.webp
# Env: KEY_TOL (default 32), KEY_FEATHER (default 1.0). Quality (and alpha quality) steps down from 80/90 until animated files fit
#      the budgets (<=150 KB @2x, <=60 KB @1x). Run after linkoo-mascot.sh / linkoo-mascot-anim.sh.
import io
import os
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageSequence
from scipy import ndimage

TOL = float(os.environ.get("KEY_TOL", 32))
FEATHER = float(os.environ.get("KEY_FEATHER", 1.0))


def key_frame(im):
    rgb = im.convert("RGB")
    a = np.asarray(rgb).astype(np.int16)
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(border, axis=0)
    near = np.abs(a - bg).max(axis=2) <= TOL
    lab, _ = ndimage.label(near)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    edge = edge[edge != 0]
    alpha = Image.fromarray(np.where(np.isin(lab, edge), 0, 255).astype(np.uint8))
    if FEATHER:
        alpha = alpha.filter(ImageFilter.GaussianBlur(FEATHER))
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    px = np.array(out)
    px[px[..., 3] == 0, :3] = bg.astype(np.uint8)  # flat colour under transparency compresses better
    return Image.fromarray(px)


def encode(frames, durations, q, aq, animated):
    buf = io.BytesIO()
    kw = dict(format="WEBP", lossless=False, quality=q, method=6, alpha_quality=aq)
    if animated:
        frames[0].save(buf, save_all=True, append_images=frames[1:], duration=durations, loop=0, **kw)
    else:
        frames[0].save(buf, **kw)
    return buf.getvalue()


def process(path):
    src = Image.open(path)
    animated = getattr(src, "n_frames", 1) > 1
    frames, durations = [], []
    for fr in ImageSequence.Iterator(src):
        durations.append(fr.info.get("duration", 83))
        frames.append(key_frame(fr.copy()))
    budget = (150 if "@2x" in path else 60) * 1024 if animated else None
    before = os.path.getsize(path)
    for q, aq in ((80, 90), (70, 30), (62, 20), (55, 15), (50, 10), (45, 5), (40, 0)):
        data = encode(frames, durations, q, aq, animated)
        if budget is None or len(data) <= budget:
            break
    with open(path, "wb") as f:
        f.write(data)
    print(f"{path}: {before} -> {len(data)} bytes (q={q}, aq={aq}, {len(frames)} frames)")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        process(p)
