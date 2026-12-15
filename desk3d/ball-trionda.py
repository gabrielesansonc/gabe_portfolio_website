# Procedural equirect texture in the style of the 2026 World Cup ball (Trionda):
# white 4-panel ball, a red, green and blue lobe with fine line patterns and gold
# edges, striped swooshes, the TRIONDA name and the three bars.
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
W, H = int(sys.argv[2]), int(sys.argv[2]) // 2
out = sys.argv[1]
j = (np.arange(W) + 0.5) / W * 2 * np.pi
i = (np.arange(H) + 0.5) / H * np.pi
phi, th = np.meshgrid(j, i)
P = np.stack([-np.cos(phi) * np.sin(th), np.cos(th), np.sin(phi) * np.sin(th)], -1)

def norm(v): v = np.asarray(v, float); return v / np.linalg.norm(v)
def rot(axis, a):
    axis = norm(axis); x, y, z = axis; c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c+x*x*C, x*y*C-z*s, x*z*C+y*s],[y*x*C+z*s, c+y*y*C, y*z*C-x*s],[z*x*C-y*s, z*y*C+x*s, c+z*z*C]])
# Tetrahedron, turned so the red lobe faces the camera and green sits on top.
T = np.array([norm(v) for v in [(1,1,1),(1,-1,-1),(-1,1,-1),(-1,-1,1)]])
R = rot((0,1,0), 0.5) @ rot((1,0,0), -0.35)
T = T @ R.T
order = np.argsort(-T[:, 2]); T = T[order]  # T[0] faces +z (camera)
COL = {"red": (226, 44, 40), "green": (24, 170, 92), "blue": (38, 104, 214), "red2": (214, 38, 46)}
names = ["red", "green", "blue", "red2"]
ups = T[:, 1].argsort()[::-1]
# put green on the highest of the other three
if ups[0] != 0: names[ups[0]], names[1] = names[1], names[ups[0]]
GOLD = np.array([196, 160, 74], float)
img = np.full((H, W, 3), 246.0)
height = np.zeros((H, W))

dots = P @ T.T                          # (H,W,4)
k = np.argmax(dots, -1)
srt = np.sort(dots, -1)
seam = srt[..., -1] - srt[..., -2]      # 0 on the seams
for n in range(4):
    v = T[n]
    a = np.cross(v, (0, 1, 0)); a = a / (np.linalg.norm(a) + 1e-9) if np.linalg.norm(a) > 1e-3 else norm(np.cross(v, (1, 0, 0)))
    b = np.cross(v, a)
    x, y = P @ a, P @ b
    d = np.arccos(np.clip(P @ v, -1, 1))
    ang = np.arctan2(y, x) + 2.2 * d    # swirl
    r = 0.60 + 0.20 * np.cos(ang) + 0.06 * np.cos(2 * ang + 1)
    lobe = (d < r) & (k == n)
    c = np.array(COL[names[n]], float)
    dark = c * 0.55
    # fine chevron lines inside the lobe
    u = (x * 0.8 + y * 0.6) * 95; w = (x * -0.6 + y * 0.8) * 95
    lines = (np.abs(np.sin(np.minimum(np.abs(u), np.abs(w)) * 1.0 + 0.6 * np.abs(u - w))) > 0.93)
    speck = np.random.default_rng(n).random((H, W)) > 0.93
    col = np.where(lines[..., None], dark, c)
    col = np.where(speck[..., None], c * 1.15, col)
    img = np.where(lobe[..., None], col, img)
    edge = (np.abs(d - r) < 0.018) & (k == n)
    img = np.where(edge[..., None], GOLD, img)
    # striped swoosh along the lobe's outside
    band = (d > r + 0.05) & (d < r + 0.30) & (np.cos(ang - 2.6) > 0.05) & (k == n)
    stripes = np.sin((d - r) * 420) > 0.45
    img = np.where((band & stripes)[..., None], c * 0.8, img)
    gband = (np.abs(d - (r + 0.05)) < 0.007) & (np.cos(ang - 2.6) > 0.05) & (k == n)
    img = np.where(gband[..., None], GOLD, img)
    # tangent-plane coordinates for print
    if names[n] in ("green", "red"):
        txt = Image.new("L", (600, 600), 0); dr = ImageDraw.Draw(txt)
        if names[n] == "green":
            try: f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 96)
            except Exception: f = ImageFont.load_default()
            dr.text((300, 300), "TRIONDA", font=f, fill=255, anchor="mm")
            scale, rotd = 0.42, 0.9 + np.pi
            # the sphere mapping mirrors the print, so mirror the word first
            txt = txt.transpose(Image.FLIP_LEFT_RIGHT); dr = ImageDraw.Draw(txt)
        else:
            for q in range(3):
                x0 = 180 + q * 95; h = 110 + q * 70
                dr.polygon([(x0, 420), (x0 + 70, 420), (x0 + 70 - 0.55 * h, 420 - h), (x0 - 0.55 * h, 420 - h)], fill=255)
            scale, rotd = 0.5, float(__import__("os").environ.get("RB", "-0.8"))
        ca, sa = np.cos(rotd), np.sin(rotd)
        tx = -(x * ca - y * sa) / scale * 300 + 300
        ty = -(x * sa + y * ca) / scale * 300 + 300
        ok = (P @ v > 0.5) & (tx >= 0) & (tx < 600) & (ty >= 0) & (ty < 600)
        T_ = np.asarray(txt)
        m = np.zeros((H, W), bool)
        m[ok] = T_[ty[ok].astype(int), tx[ok].astype(int)] > 128
        img = np.where(m[..., None], 250.0, img)
# seams: soft grey groove, also the height map
sm = np.clip(seam / 0.02, 0, 1)
img = img * (0.86 + 0.14 * sm[..., None])
Image.fromarray(img.clip(0, 255).astype(np.uint8)).save(out, quality=88, method=6)
Image.fromarray((sm * 255).astype(np.uint8)).resize((W // 2, H // 2)).save(out.replace(".webp", "-bump.webp"), quality=85)
# preview: front view
n = 600; yy, xx = np.mgrid[1:-1:n*1j, -1:1:n*1j]; zz = np.sqrt(np.clip(1 - xx**2 - yy**2, 0, 1))
ph_ = np.arctan2(zz, -xx) % (2*np.pi); th_ = np.arccos(np.clip(yy, -1, 1))
ci = (ph_ / (2*np.pi) * W).astype(int) % W; ri = np.clip((th_ / np.pi * H).astype(int), 0, H-1)
pv = img.clip(0,255).astype(np.uint8)[ri, ci]; pv[xx**2 + yy**2 > 1] = 40
Image.fromarray(pv).save("/tmp/ballgen/preview.png")
