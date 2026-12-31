"""Finish a render: halation around the highlights, a little grain, then save as WebP.
usage: python3 post.py <in.png> <out.webp> [width] [quality]"""
import sys
import numpy as np
from PIL import Image, ImageFilter


def finish(src, out, width=0, q=84):
    im = Image.open(src).convert("RGB")
    a = np.asarray(im).astype(np.float32) / 255.0
    lum = a.max(axis=2, keepdims=True)
    bright = a * np.clip((lum - 0.72) / 0.28, 0, 1) ** 1.5
    b = Image.fromarray((bright * 255).astype(np.uint8))
    r = max(im.size) / 1800
    glow = (np.asarray(b.filter(ImageFilter.GaussianBlur(9 * r))).astype(np.float32) * 0.55 + np.asarray(b.filter(ImageFilter.GaussianBlur(34 * r))).astype(np.float32) * 0.6) / 255.0
    a = 1 - (1 - a) * (1 - np.clip(glow, 0, 1) * 0.6)
    rng = np.random.default_rng(7)
    a += (rng.standard_normal(a.shape[:2])[..., None] * 0.012) * (0.4 + 0.6 * (1 - a.mean(axis=2, keepdims=True)))
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    for w, path, quality in ([(width, out, q)] if not isinstance(out, list) else out):
        o = im if not w or w >= im.size[0] else im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS)
        o.save(path, "WEBP", quality=quality, method=6)


if __name__ == "__main__":
    finish(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 0, int(sys.argv[4]) if len(sys.argv) > 4 else 84)
