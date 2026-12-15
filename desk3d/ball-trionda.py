"""Generate the desk ball's seamless color and relief maps.
Run with numpy and Pillow: python3 desk3d/ball-trionda.py public/desk/ball-trionda.webp 2048
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

output, width = Path(sys.argv[1]), int(sys.argv[2])
height = width // 2
tau = 2 * np.pi
# Four triple junctions, one facing the camera. Each junction carries three
# sweeping colored lobes. Work in geodesic coordinates so they pass over the
# UV poles without distorting the printed motifs.
vertices = [[0, 0, 1]]
for a in np.arange(3) * tau / 3 + np.pi / 2:
    vertices.append([np.cos(a) * np.sqrt(8) / 3, np.sin(a) * np.sqrt(8) / 3, -1 / 3])
vertices = np.array(vertices)
dark = np.array([[149, 6, 27], [0, 80, 51], [8, 37, 126]])
bright = np.array([[255, 60, 52], [4, 193, 117], [0, 139, 244]])
gold = [216, 176, 102]
rng = np.random.default_rng(26)


def badge(index):
    im = Image.new('L', (640, 360))
    pen = ImageDraw.Draw(im)
    if index == 0:
        for i in range(3):
            x = 126 + 131 * i
            h = 94 + i * 80
            pen.polygon([(x, 312), (x+97, 312), (x+97-h*.55, 312-h), (x-h*.55, 312-h)], 255)
    else:
        for name in ('Arial Black.ttf', '/System/Library/Fonts/Supplemental/Arial Black.ttf',
                     'DejaVuSans-Bold.ttf'):
            try:
                face = ImageFont.truetype(name, 96 if index == 1 else 212)
                break
            except OSError:
                continue
        else:
            raise RuntimeError("Install Arial Black or DejaVu Sans Bold to draw the print.")
        pen.text((320, 154), 'TRIONDA' if index == 1 else '26', 255, font=face, anchor='mm')
        pen.text((320, 284), 'OFFICIAL MATCH BALL' if index == 1 else 'FIFA', 255,
                 font=ImageFont.truetype(name, 30 if index == 1 else 52), anchor='mm')
    return np.asarray(im)


marks = [badge(k) for k in range(3)]


def paint(points):
    color = np.full(points.shape, [247., 246., 242.])
    relief = np.full(points.shape[:-1], 180.)
    # The closest junction defines the three seam directions. The Y arms
    # meet the adjoining patch with the same tangent at the edge midpoint.
    closest = (points @ vertices.T).argmax(-1)
    for j, pole in enumerate(vertices):
        mask = closest == j
        p = points[mask]
        if not len(p):
            continue
        xaxis = vertices[(j+1) % 4] + pole/3
        xaxis /= np.linalg.norm(xaxis)
        yaxis = np.cross(pole, xaxis)
        r = np.arccos(np.clip(p @ pole, -1, 1))
        theta = np.arctan2(p @ yaxis, p @ xaxis) % tau
        sector = np.minimum(2, (theta * 3 / tau).astype(int))
        a = theta - (sector + .5) * tau/3
        x, y = r*np.cos(a), r*np.sin(a)
        seam = np.sin(np.pi/3 - np.abs(a))*r
        groove = np.exp(-(seam/.009)**2)
        col = color[mask]
        # Rounded triangular head tapering to a curled pinstripe tail.
        u = np.clip((x-.145)/.94, 0, 1)
        center = .075*np.sin(u*np.pi) - .62*u**5
        rad = (.055+.43*np.sqrt(np.sin(np.pi*u**.87))) * (1-.70*u**3)
        dist = np.maximum(.14-x, np.abs(y-center)-rad)
        dist = np.logaddexp(dist*23, (.095-seam)*23)/23
        dist = np.maximum(dist, x-1.064)

        # Fine contour lines surrounding each national symbol.
        dx, dy = x-.565, y+.06
        angle = np.arctan2(dy,dx)
        lobes = np.where(sector==0, 11, np.where(sector==1, 6, 5))
        radius = np.hypot(dx,dy)
        emblem = radius*(1+.29*np.abs(np.sin(angle*lobes/2))) - .29
        emblem = np.where(sector==1, np.minimum(np.abs(dy+.065*np.sin(17*dx))-.055,
                    np.abs(dx+.06*np.sin(16*dy))-.055), emblem)
        ink = np.minimum(-dist, np.abs(emblem))
        lines = (.5+.5*np.cos(ink*335))**5
        pigment = .22 + .56*(np.sin(x*8+y*6)*.5+.5)
        tint = dark[sector] + (bright[sector]-dark[sector])*pigment[:,None]
        tint += lines[:,None]*[55,55,50]
        tint[emblem<0] += [32,48,37]
        tint[np.abs(emblem)<.007] = gold
        tint[np.abs(emblem+.018)<.005] = [255,224,165]
        col[dist<0] = tint[dist<0]
        col[np.abs(dist)<.006] = gold
        # Diverging speed lines follow the outside of each curved lobe.
        band = (y>center) & (seam>.041) & (dist>.014) & (dist<.023+.106*u) & (x>.42)
        col[band] = dark[sector[band]] + (np.sin(dist[band]*490)[:,None]+1)*38
        for k, mark in enumerate(marks):
            # Read the marks horizontally from the front of the ball.
            angle = [2.41, -1.04, .58][k]
            scale = [1140, 990, 970][k]
            mx = (320 + (dx*np.cos(angle)-dy*np.sin(angle))*scale).astype(int)
            my = (180 - (dx*np.sin(angle)+dy*np.cos(angle))*scale).astype(int)
            inside = (sector==k) & (mx>=0) & (mx<640) & (my>=0) & (my<360) & (dist<-.02)
            white = mark[my[inside],mx[inside]]/255
            col[inside] += (255-col[inside])*white[:,None]
        color[mask] = col*(1-.34*groove[:,None]) + rng.normal(0,2,(len(p),1))
        relief[mask] -= 152*groove + 50*np.exp(-((dist-.039)/.014)**2)
    # Raised micro-grip, continuous even at the UV seam.
    relief += 14*np.sin(points*330).sum(-1)
    return color, relief


rgb = np.empty((height,width,3), np.uint8)
bump = np.empty((height,width), np.uint8)
phi = (np.arange(width)+.5)*tau/width
for i in range(0, height, 64):
    th = (np.arange(i,min(height,i+64))[:,None]+.5)*np.pi/height
    p = np.stack([-np.cos(phi)*np.sin(th), np.broadcast_to(np.cos(th),(len(th),width)),
                  np.sin(phi)*np.sin(th)], -1)
    c, b = paint(p)
    rgb[i:i+64] = c.clip(0,255)
    bump[i:i+64] = b.clip(0,255)
Image.fromarray(rgb).save(output, quality=88)
Image.fromarray(bump).save(output.with_name(output.stem+'-bump.webp'), quality=75)
