# Renders the "panic" loop of the cat for docs/gatito.html (12 frames, transparent PNG).
# /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P docs/gatito/panico.py -- <output folder> [frames]
import math
import sys
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
OUT, FRAMES = args[0], int(args[1]) if len(args) > 1 else 12

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, hex_color, rough=0.6, emit=0.0):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    rgb = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Emission Color'].default_value = (*rgb, 1)
    b.inputs['Emission Strength'].default_value = emit
    return m


FUR, CREAM, STRIPE = mat('fur', 'E8925A'), mat('cream', 'FBE9D6'), mat('stripe', 'B85F30')
WHITE, BLACK, PINK = mat('white', 'FFFFFF', 0.2), mat('black', '1D1A1C', 0.25), mat('pink', 'E77F86')
BOMB, STEEL = mat('bomb', '3A3F52', 0.3), mat('steel', 'B9C0CC', 0.3)
RED, BLUE, YELLOW = mat('red', 'E0453A', 0.4), mat('blue', '3F86E0', 0.4), mat('yellow', 'F0BE3C', 0.4)
LED, SWEAT = mat('led', 'FF4B3A', 0.4, 4), mat('sweat', '8FD0F5', 0.1, 0.3)

head = bpy.data.objects.new('head', None)
scene.collection.objects.link(head)
head.location = (0, 0, 1.55)


def put(obj, m, parent):
    obj.data.materials.append(m)
    if parent:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_basis.inverted()
    return obj


def ball(m, at, size, rot=(0, 0, 0), parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=at, rotation=rot)
    o = bpy.context.object
    o.scale = size if isinstance(size, tuple) else (size,) * 3
    bpy.ops.object.shade_smooth()
    return put(o, m, parent)


def cone(m, at, r, depth, rot=(0, 0, 0), parent=None, flat=1.0):
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=r, radius2=r * 0.08, depth=depth, location=at, rotation=rot)
    o = bpy.context.object
    o.scale.y = flat
    bev = o.modifiers.new('b', 'BEVEL')
    bev.width, bev.segments = 0.05, 4
    bpy.ops.object.shade_smooth()
    return put(o, m, parent)


def box(m, at, size, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev = o.modifiers.new('b', 'BEVEL')
    bev.width, bev.segments = 0.05, 4
    return put(o, m, None)


def tube(m, points, r, parent=None, taper=None):
    c = bpy.data.curves.new('tube', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', r, 6, True
    s = c.splines.new('BEZIER')
    s.bezier_points.add(len(points) - 1)
    for i, (p, at) in enumerate(zip(s.bezier_points, points)):
        p.co = at
        p.radius = taper[i] if taper else 1
        p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('tube', c)
    scene.collection.objects.link(o)
    return put(o, m, parent)


# Body and tail, behind the bomb
ball(FUR, (0, 0.1, 0.8), (0.85, 0.62, 0.95))
tube(FUR, [(-0.6, 0.35, 0.5), (-1.6, 0.4, 0.75), (-1.75, 0.4, 1.5), (-1.5, 0.4, 2.0)], 0.17)

ball(FUR, (-1.5, 0.4, 2.0), 0.17)
# Head: wide and round, ears pulled back, eyes wide open with pin pupils
hx, hz = 0, 2.3
ball(FUR, (hx, 0, hz), (1.12, 0.88, 0.9), parent=head)
for s in (-1, 1):
    tilt = s * 0.75
    cone(FUR, (hx + s * 0.88, 0.1, hz + 0.72), 0.38, 0.75, (0.25, tilt, 0), head, 0.55)
    cone(PINK, (hx + s * 0.9, -0.06, hz + 0.7), 0.22, 0.5, (0.25, tilt, 0), head, 0.4)
    ball(WHITE, (hx + s * 0.42, -0.68, hz + 0.12), (0.34, 0.22, 0.38), parent=head)
    ball(BLACK, (hx + s * 0.42 + 0.09, -0.895, hz + 0.04), (0.085, 0.04, 0.1), parent=head)
    tube(STRIPE, [(hx + s * 0.16, -0.72, hz + 0.68), (hx + s * 0.45, -0.66, hz + 0.6), (hx + s * 0.72, -0.52, hz + 0.42)], 0.045, head)
    ball(CREAM, (hx + s * 0.17, -0.8, hz - 0.3), (0.25, 0.16, 0.18), parent=head)
    for dz in (0.06, -0.1):
        tube(CREAM, [(hx + s * 0.5, -0.74, hz - 0.28 + dz * 0.4), (hx + s * 1.3, -0.72, hz - 0.28 + dz * 2.4)], 0.016, head)
ball(PINK, (hx, -0.97, hz - 0.18), (0.1, 0.06, 0.07), parent=head)
ball(BLACK, (hx, -0.78, hz - 0.55), (0.24, 0.12, 0.17), parent=head)
for i, x in enumerate((-0.3, 0, 0.3)):  # hair on end
    cone(FUR, (hx + x, -0.05, hz + 0.98), 0.13, 0.5, (0, x * 1.2, 0), head)
drops = [ball(SWEAT, (hx - 1.28, -0.4, hz + 0.45), (0.1, 0.1, 0.16)), ball(SWEAT, (hx + 1.25, -0.4, hz + 0.6), (0.09, 0.09, 0.14))]

# The bomb: a square case in front, with a timer, a hazard strip and three wires across an open panel
FACE = -1.7
box(BOMB, (0, FACE + 0.4, 0.72), (2.75, 0.8, 1.4))
box(STEEL, (-0.68, FACE, 0.95), (1.08, 0.1, 0.56))
box(BLACK, (-0.68, FACE - 0.04, 0.95), (0.94, 0.08, 0.42))
digits = bpy.data.curves.new('digits', 'FONT')
digits.body, digits.size, digits.align_x, digits.align_y, digits.extrude, digits.offset = '00:09', 0.36, 'CENTER', 'CENTER', 0.01, 0.008
o = bpy.data.objects.new('digits', digits)
scene.collection.objects.link(o)
o.location, o.rotation_euler = (-0.68, FACE - 0.1, 0.95), (math.pi / 2, 0, 0)
put(o, LED, None)
box(YELLOW, (-0.68, FACE, 0.36), (1.08, 0.08, 0.26))
for i in range(5):
    box(BLACK, (-1.06 + i * 0.19, FACE - 0.03, 0.36), (0.075, 0.05, 0.27), (0, 0.5, 0))
box(STEEL, (0.64, FACE, 0.72), (1.22, 0.1, 1.06))
box(BLACK, (0.64, FACE - 0.03, 0.72), (1.06, 0.08, 0.9))
for m, z in ((RED, 0.95), (YELLOW, 0.68), (BLUE, 0.41)):
    tube(m, [(0.16, FACE - 0.1, z), (0.45, FACE - 0.17, z - 0.05), (0.85, FACE - 0.17, z + 0.04), (1.12, FACE - 0.1, z)], 0.05)
    for x in (0.16, 1.12):
        box(STEEL, (x, FACE - 0.1, z), (0.13, 0.1, 0.16))

# One paw holds on to the edge; the other one brings the cutters down on the red wire
tube(FUR, [(-0.7, -0.3, 1.1), (-0.95, -0.9, 1.5), (-0.98, -1.3, 1.5)], 0.17)
ball(CREAM, (-0.98, -1.55, 1.48), (0.27, 0.27, 0.2))
tube(FUR, [(0.7, -0.3, 1.1), (0.95, -1.0, 1.7), (0.8, -1.6, 1.75)], 0.17)
hand = bpy.data.objects.new('hand', None)
scene.collection.objects.link(hand)
px, py, pz = 0.64, FACE - 0.32, 1.2
hand.location = (px, py, pz)
for s in (-1, 1):
    d = -0.03 * s  # the two halves cross at the pivot
    tube(STEEL, [(px + s * 0.02, py + d, pz + 0.04), (px + s * 0.15, py + d, pz - 0.1), (px + s * 0.12, py + d, pz - 0.24), (px + s * 0.035, py + d, pz - 0.34)], 0.085, hand, (1.1, 1.1, 0.8, 0.35))
    tube(STEEL, [(px + s * 0.01, py + d, pz), (px - s * 0.09, py + d, pz + 0.16)], 0.06, hand)
    tube(RED, [(px - s * 0.09, py + d, pz + 0.14), (px - s * 0.2, py + d, pz + 0.36), (px - s * 0.21, py + d, pz + 0.62), (px - s * 0.17, py + d, pz + 0.86)], 0.075, hand, (0.8, 1, 1, 0.9))
ball(STEEL, (px, py - 0.06, pz), (0.11, 0.06, 0.11), parent=hand)
ball(BLACK, (px, py - 0.12, pz), (0.045, 0.02, 0.045), parent=hand)
ball(CREAM, (px + 0.06, py + 0.12, pz + 0.5), (0.3, 0.2, 0.24), parent=hand)
for i in range(3):  # fingers around the handles
    ball(CREAM, (px + 0.02, py - 0.08, pz + 0.36 + i * 0.13), (0.27, 0.09, 0.075), parent=hand)

# Light: soft key, fill, and a rim so the shape separates from the dark theme
scene.world = bpy.data.worlds.new('w')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.82, 1, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0.45
look = Vector((0, 0, 1.75))
for at, power, size in (((-3.5, -5, 6), 520, 3), ((4, -4, 2.5), 160, 4), ((1.5, 4, 5), 700, 2)):
    d = bpy.data.lights.new('l', 'AREA')
    d.energy, d.size = power, size
    o = bpy.data.objects.new('l', d)
    scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (look - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
cam.data.type, cam.data.ortho_scale = 'ORTHO', 4.5
cam.location = (look.x, -10, 3.0)
cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
scene.camera = cam

r = scene.render
r.engine = 'BLENDER_EEVEE'
r.resolution_x, r.resolution_y, r.film_transparent = 480, 416, True
r.image_settings.file_format, r.image_settings.color_mode = 'PNG', 'RGBA'
scene.view_settings.view_transform = 'Standard'

base_hand, base_drops = hand.location.copy(), [d.location.copy() for d in drops]
for f in range(FRAMES):
    a = f / FRAMES * math.tau
    head.rotation_euler = (0, 0.035 * math.sin(a * 3), 0)
    head.location.x = 0.03 * math.sin(a * 4)
    hand.location = base_hand + Vector((0.05 * math.sin(a * 3), 0, 0.05 * math.cos(a * 4)))
    for i, d in enumerate(drops):
        p = (f / FRAMES + i * 0.5) % 1
        d.location = base_drops[i] + Vector((0, 0, -0.75 * p))
        d.scale = (0.1 * math.sin(p * math.pi), 0.1 * math.sin(p * math.pi), 0.16 * math.sin(p * math.pi) + 0.001)
    r.filepath = f'{OUT}/{f:02d}.png'
    bpy.ops.render.render(write_still=True)
