"""Bakes soft shadows and bounced light for the desk scene with Cycles.

Run with Blender's Python module (pip install bpy==5.3.1):
    python bake.py desk.glb <out dir> [samples]
Writes <name>.webp light maps and manifest.json into <out dir>.
Each map stores the light falling on a surface (no surface color), scaled
by manifest "scale"; the site multiplies it by the surface's own color.
Coordinates below are the Three.js ones (y up); b() converts to Blender's.
"""
import json
import math
import sys

import bpy
import numpy as np
from mathutils import Vector

glb, out = sys.argv[1], sys.argv[2]
samples = int(sys.argv[3]) if len(sys.argv) > 3 else 256

# name: (object, bake region in the surface's UVs [u0, v0, u1, v1], width, height)
# The floor and back wall are large, so only the part near the desk is baked.
TARGETS = {
    "desk": ("bake_desk_top", [0, 0, 1, 1], 2048, 1024),
    "wall": ("bake_wall", [(4.5 - 2.4) / 9, 0.0, (4.5 + 2.4) / 9, 3.2 / 4], 2048, 1366),
    "floor": ("bake_floor", [(4.5 - 2.2) / 9, (4.5 - 2.6) / 9, (4.5 + 2.2) / 9, (4.5 + 0.46) / 9], 2048, 1408),
    "side": ("bake_side", [0, 0, 1, 1], 1024, 1024),
}


def b(x, y, z):
    return Vector((x, -z, y))


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(o)

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = samples
scene.cycles.use_adaptive_sampling = False
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 2
scene.cycles.transmission_bounces = 4
scene.cycles.sample_clamp_indirect = 4.0

# Sky above, warm floor bounce below (the site's hemisphere light), plus a
# little of the studio environment it also uses.
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
tc = nt.nodes.new("ShaderNodeTexCoord")
sep = nt.nodes.new("ShaderNodeSeparateXYZ")
mr = nt.nodes.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = -1
mr.inputs["From Max"].default_value = 1
mix = nt.nodes.new("ShaderNodeMix")
mix.data_type = "RGBA"
mix.inputs[6].default_value = (*lin("#3b2a20"), 1)
mix.inputs[7].default_value = (*lin("#cfe0ff"), 1)
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = 0.55 / math.pi + 0.12
wo = nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(tc.outputs["Generated"], sep.inputs[0])
nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
nt.links.new(mr.outputs["Result"], mix.inputs["Factor"])
nt.links.new(mix.outputs[2], bg.inputs["Color"])
nt.links.new(bg.outputs[0], wo.inputs["Surface"])


def sun(name, frm, to, strength, color, angle):
    d = bpy.data.lights.new(name, "SUN")
    d.energy = strength
    d.color = lin(color)
    d.angle = angle
    o = bpy.data.objects.new(name, d)
    scene.collection.objects.link(o)
    o.rotation_euler = (b(*to) - b(*frm)).normalized().to_track_quat("-Z", "Y").to_euler()


def point(name, at, watts, color, radius):
    d = bpy.data.lights.new(name, "POINT")
    d.energy = watts
    d.color = lin(color)
    d.shadow_soft_size = radius
    o = bpy.data.objects.new(name, d)
    o.location = b(*at)
    scene.collection.objects.link(o)


TOP = 0.75
sun("key", (-1.8, 3.2, 2.4), (0, TOP, -0.1), 2.6, "#ffd2a1", math.radians(9))
sun("rim", (1.6, 2.0, -1.2), (0, 0, 0), 0.8, "#6fa0ff", math.radians(14))
point("under", (0.25, 0.35, 0.9), 1.2 * 4 * math.pi, "#ffc89a", 0.25)
point("screenFill", (0.0, 1.05, 0.2), 0.5 * 4 * math.pi, "#4f8dff", 0.2)

# The monitors glow a soft navy blue.
glow = bpy.data.materials.new("screen_glow")
glow.use_nodes = True
gn = glow.node_tree
gn.nodes.clear()
em = gn.nodes.new("ShaderNodeEmission")
em.inputs["Color"].default_value = (*lin("#2a5bd0"), 1)
em.inputs["Strength"].default_value = 1.6
mo = gn.nodes.new("ShaderNodeOutputMaterial")
gn.links.new(em.outputs[0], mo.inputs["Surface"])
for o in bpy.data.objects:
    if o.name.startswith("screen_") and o.type == "MESH":
        o.data.materials.clear()
        o.data.materials.append(glow)

# Room surfaces cast no shadows in the site either (the side wall would
# otherwise block the key light).
for n in ("bake_wall", "bake_side", "bake_floor"):
    bpy.data.objects[n].visible_shadow = False

# The desk top is one face of a box: split it off so its UVs stand alone.
deskbox = bpy.data.objects["bake_desk"]
bpy.ops.object.select_all(action="DESELECT")
deskbox.select_set(True)
bpy.context.view_layer.objects.active = deskbox
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.separate(type="MATERIAL")
bpy.ops.object.mode_set(mode="OBJECT")
for o in bpy.data.objects:
    if o.name.startswith("bake_desk") and o.active_material and o.active_material.name.startswith("bake_desk_top"):
        o.name = "bake_desk_top"
print("objects:", len(bpy.data.objects), "desk top:", "bake_desk_top" in bpy.data.objects, flush=True)

manifest = {"version": "", "maps": {}}
for name, (obj_name, rect, W, H) in TARGETS.items():
    o = bpy.data.objects[obj_name]
    me = o.data
    # A UV layer that maps the bake region to the whole image.
    u0, v0, u1, v1 = rect
    src = me.uv_layers[0]
    lay = me.uv_layers.new(name="bake")
    # Blender's v runs opposite to Three.js's; the rects are in Three.js UVs.
    for i, d in enumerate(src.data):
        u, v = d.uv
        lay.data[i].uv = ((u - u0) / (u1 - u0), 1 - ((1 - v) - v0) / (v1 - v0))
    me.uv_layers.active = lay
    # The bake writes into the material's active image node.
    if o.active_material.users > 1:
        o.active_material = o.active_material.copy()
    mat = o.active_material
    img = bpy.data.images.new(f"lm_{name}", W, H, float_buffer=True)
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = img
    for nd in mat.node_tree.nodes:
        nd.select = False
    node.select = True
    mat.node_tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    print("baking", name, W, H, flush=True)
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=8, use_clear=True)
    px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[:, :, :3]  # row 0 is the image's top in Three.js
    np.save(f"{out}/{name}.npy", px)
    mat.node_tree.nodes.remove(node)
    me.uv_layers.remove(lay)
    manifest["maps"][name] = {"rect": rect}
    print("done", name, float(px.mean()), float(np.percentile(px, 99.9)), flush=True)

with open(f"{out}/rects.json", "w") as f:
    json.dump(manifest, f)
