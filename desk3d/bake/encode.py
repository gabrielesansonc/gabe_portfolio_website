"""Turns the raw light maps from bake.py into the site's files.
    python3 encode.py <bake out dir> <repo>/public/desk3d/bake
Needs numpy, opencv-python and Pillow. Each map is smoothed lightly (keeping
shadow edges), scaled to fit 8 bits, stored in sRGB and saved as WebP."""
import hashlib
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
rects = json.load(open(os.path.join(src, "rects.json")))["maps"]
man = {"version": "", "maps": {}}
h = hashlib.sha1()
for name, info in rects.items():
    a = np.load(os.path.join(src, f"{name}.npy")).astype(np.float32)
    a = cv2.bilateralFilter(a, 7, 0.06, 3)
    scale = float(np.percentile(a, 99.99)) * 1.02
    v = np.clip(a / scale, 0, 1)
    s = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    path = os.path.join(dst, f"{name}.webp")
    Image.fromarray((s * 255 + 0.5).astype(np.uint8)).save(path, quality=90, method=6)
    data = open(path, "rb").read()
    h.update(data)
    man["maps"][name] = {"rect": [round(x, 6) for x in info["rect"]], "scale": round(scale, 5)}
    print(name, a.shape, f"scale {scale:.3f}", f"{len(data) / 1024:.0f} KB")
man["version"] = h.hexdigest()[:10]
with open(os.path.join(dst, "manifest.json"), "w") as f:
    json.dump(man, f, indent=1)
