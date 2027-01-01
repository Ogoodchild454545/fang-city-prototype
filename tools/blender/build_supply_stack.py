"""Build Asset: Supply Stack — supply-stack (stash / storage level 1, 5x2 tiles)."""
import os, sys, math, bpy, bmesh
from mathutils import Vector, Matrix, Euler
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'supply-stack'
BLEND_DIR = '/workspace/fc-blend/' + NAME
BAKE_DIR = os.path.join(BLEND_DIR, 'bake')


def _smooth(u):
    t = max(0.0, min(1.0, (u - 0.35) / 0.65))
    return t * t * (3.0 - 2.0 * t)


def mesh_obj(name, bm, mat=None, smooth=False):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if mat:
        kc.assign_mat(obj, mat)
    return obj


def cloth_grid(name, nu, nv, point_fn, mat, thickness=0.018):
    bm = bmesh.new()
    verts = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            row.append(bm.verts.new(point_fn(i / nu, j / nv)))
        verts.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    obj = mesh_obj(name, bm, mat, smooth=True)
    solid = obj.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness = thickness
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='solid')
    obj.select_set(False)
    return obj


def place(objs, loc, rot_z=0.0):
    bpy.context.view_layer.update()
    xf = Matrix.Translation(loc) @ Euler((0, 0, rot_z), 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0)):
    return kc.make_box(name, size, loc=loc, rot=rot, bevel=bevel, bevel_segs=1, mat=mat)


def crate(name, size, loc, rot_z, wood, iron):
    """Framed cargo crate. size is the full outer size, including the lid."""
    wx, wy, wz = size
    o = []
    b = 0.065
    # Body set slightly inside the frame, so the frame and lid stand proud.
    o.append(box(name + '_body', (wx - 0.065, wy - 0.065, wz - 0.035), (0, 0, (wz - 0.035) * 0.5), wood))
    lid_n = 3
    gap = 0.012
    lw = (wy - 0.02 - gap * (lid_n - 1)) / lid_n
    for i in range(lid_n):
        y = -(wy - 0.02) * 0.5 + lw * 0.5 + i * (lw + gap)
        o.append(box(name + '_lid', (wx - 0.02, lw, 0.026), (0, y, wz - 0.035 + 0.013), wood))
    for sx in (-1, 1):
        # Top battens across the lid.
        o.append(box(name + '_topbatt', (0.075, wy - 0.01, 0.012), (sx * (wx * 0.5 - 0.12), 0, wz - 0.008), wood))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(box(name + '_post', (b, b, wz - 0.01),
                         (sx * (wx * 0.5 - b * 0.5), sy * (wy * 0.5 - b * 0.5), (wz - 0.01) * 0.5), wood))
    for sy in (-1, 1):
        fy = sy * (wy * 0.5 - 0.016)
        for z in (0.04, wz - 0.055):
            o.append(box(name + '_rail', (wx - 2 * b, 0.040, 0.058), (0, fy, z), wood))
        dx = wx - 2 * b - 0.02
        dz = wz - 0.17
        ang = math.atan2(dz, dx)
        o.append(box(name + '_brace', (math.hypot(dx, dz) - 0.03, 0.040, 0.068),
                     (0, fy, (wz - 0.015) * 0.5), wood,
                     rot=(0, -ang if sy < 0 else ang, 0)))
    for sx in (-1, 1):
        fx = sx * (wx * 0.5 - 0.016)
        for z in (0.04, wz - 0.055):
            o.append(box(name + '_railx', (0.040, wy - 2 * b, 0.058), (fx, 0, z), wood))
        dy = wy - 2 * b - 0.02
        dz = wz - 0.17
        ang = math.atan2(dz, dy)
        o.append(box(name + '_bracex', (0.040, math.hypot(dy, dz) - 0.03, 0.068),
                     (fx, 0, (wz - 0.015) * 0.5), wood, rot=(ang * sx, 0, 0)))
    # Iron corner brackets on the two camera-facing sides and top corners.
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        o.append(box(name + '_iron', (0.078, 0.078, 0.045),
                     (sx * (wx * 0.5 - 0.037), sy * (wy * 0.5 - 0.037), wz - 0.028), iron))
    return place(o, loc, rot_z)


def sack(name, loc, size, rot_z, mat, rope_mat):
    sx, sy, sz = size
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=7, radius=1.0)
    def sp(a, e):
        return math.copysign(abs(a) ** e, a)
    for v in bm.verts:
        x, y, z = v.co
        # Full, flat-bottomed burlap sack with pinched ends.
        xx = sp(x, 0.62) * sx * 0.5
        yy = sp(y, 0.62) * sy * 0.5
        zz = sp(z, 0.70)
        pinch = 1.0 - 0.30 * max(0.0, (abs(x) - 0.72) / 0.28)
        yy *= pinch
        fold = 0.012 * math.sin(x * 9.0 + y * 4.0) * (1.0 - abs(z) * 0.5)
        v.co = Vector((xx, yy, (zz * 0.5 + 0.5) * sz + (fold if z > 0 else 0.0)))
    obj = mesh_obj(name, bm, mat, smooth=True)
    o = [obj]
    # Tied neck at one end.
    o.append(kc.make_cyl(name + '_tie', sz * 0.20, sz * 0.16, 0.045, segs=6,
                         loc=(sx * 0.43, 0, sz * 0.52), rot=(0, math.pi * 0.5, 0), mat=rope_mat))
    return place(o, loc, rot_z)


def cardboard(name, size, loc, rot_z, mat, tape):
    wx, wy, wz = size
    o = []
    core = box(name, (wx, wy, wz), (0, 0, wz * 0.5), mat, bevel=0.025)
    # Slightly collapsed, rain-soaked top.
    for v in core.data.vertices:
        if v.co.z > 0 and v.co.x > 0:
            v.co.z -= 0.035
    o.append(core)
    o.append(box(name + '_tape', (0.075, wy + 0.006, 0.012), (0, 0, wz + 0.002), tape))
    o.append(box(name + '_tape_f', (0.075, 0.012, wz * 0.38), (0, -wy * 0.5 - 0.002, wz * 0.81), tape))
    return place(o, loc, rot_z)


def tyre(name, loc, rot, mat):
    objs = []
    objs.append(kc.make_torus(name, 0.23, 0.075, 14, 7, loc=(0, 0, 0.075), mat=mat))
    objs.append(kc.make_torus(name + '_in', 0.145, 0.028, 14, 6, loc=(0, 0, 0.075), mat=mat))
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    wood = mats['WOOD_PLANK']
    wood2 = mats['BOAT_BOTTOM']   # greyer weathered wood, supply stack only
    iron = mats['RUST_STEEL']
    rope = mats['ROPE_HEMP']
    burlap = mats['SLEEP_BAG']
    objs = []

    # Pallet base covering the whole 5x2 plot.
    pw = 4.98 / 4
    for i in range(4):
        for j in range(2):
            x = -2.49 + pw * (i + 0.5)
            y = -0.4975 + j * 0.995
            p = []
            for sy in (-0.42, 0.0, 0.42):
                p.append(box('pal_str', (pw - 0.012, 0.10, 0.085), (x, y + sy, 0.0425), wood2))
            for k in range(5):
                p.append(box('pal_sl', (pw - 0.006, 0.183, 0.035),
                             (x, y - 0.396 + k * 0.198, 0.1025), wood2))
            objs.extend(p)
    deck = 0.12

    def add(parts):
        objs.extend(parts)

    tops = {}
    def stack(name, x, y, z, top, w, d, kind, rot=0.0):
        h = top - z
        if kind == 'c':
            add(crate(name, (w, d, h), (x, y, z), rot, wood, iron))
        elif kind == 'g':
            add(crate(name, (w, d, h), (x, y, z), rot, wood2, iron))
        elif kind == 'b':
            add(cardboard(name, (w, d, h), (x, y, z), rot, mats['POSTER'], mats['CONCRETE']))
        tops[name] = top
        return top

    # Four adjoining bays, front and back rows. Uneven tier divisions keep the
    # separate supplies readable while the overall mass stays close to a container.
    bays = [(-2.47, -1.25), (-1.23, -0.02), (0.00, 1.18), (1.20, 2.47)]

    def bay(i):
        a, b = bays[i]
        return (a + b) * 0.5, b - a

    F, B = -0.487, 0.487
    D = 0.955

    # Back row: tall crates from one end to the other.
    back = [
        [(0.78, 'g'), (1.40, 'c'), (1.98, 'g')],
        [(0.86, 'c'), (1.47, 'g'), (2.10, 'c')],
        [(0.74, 'c'), (1.36, 'c'), (2.02, 'g')],
        [(0.82, 'g'), (1.43, 'c'), (1.96, 'c')],
    ]
    for i, tiers in enumerate(back):
        x, w = bay(i)
        z = deck
        for k, (top, kind) in enumerate(tiers):
            z = stack(f'back_{i}_{k}', x, B, z, top, w - (0.015 if k == 2 else 0), D - (0.01 if k == 2 else 0),
                      kind, rot=(0.006 if (i + k) % 2 else -0.006))

    # Front bay 0: stacked burlap sacks on a low crate, up to near the top.
    x, w = bay(0)
    z = stack('front_0_0', x, F, deck, 0.70, w, D, 'c')
    sack_levels = [(0.70, 0.40), (1.09, 0.39), (1.47, 0.36)]
    for k, (sz0, sh) in enumerate(sack_levels):
        for s in (-1, 1):
            mat = burlap if (k + (s > 0)) % 2 == 0 else mats['ENAMEL']
            add(sack(f'sack_{k}_{s}', (x + s * w * 0.25, F - 0.005, sz0),
                     (w * 0.51, D - 0.015, sh + 0.015), 0.0 if s > 0 else math.pi, mat, rope))
    # One wide sack across the top.
    add(sack('sack_top', (x, F, 1.83), (w * 0.83, D * 0.65, 0.12), 0.04, burlap, rope))

    # Front bay 1: three crates, covered partly by rope netting.
    x, w = bay(1)
    z = stack('front_1_0', x, F, deck, 0.76, w, D, 'g')
    z = stack('front_1_1', x, F, z, 1.39, w, D, 'c')
    stack('front_1_2', x, F, z, 2.04, w - 0.01, D - 0.01, 'g', rot=-0.008)

    # Front bay 2: crate, soggy cardboard, and an upper crate under the tarp.
    x, w = bay(2)
    z = stack('front_2_0', x, F, deck, 0.65, w, D, 'c')
    # two cardboard boxes side by side
    stack('card_a', x - w * 0.25, F, z, 1.20, w * 0.5 - 0.012, D - 0.01, 'b')
    stack('card_b', x + w * 0.25, F, z, 1.20, w * 0.5 - 0.012, D - 0.01, 'b')
    stack('front_2_2', x, F, 1.20, 2.02, w, D - 0.01, 'c')

    # Front bay 3: two rusty drums below, with crates stacked above them.
    x, w = bay(3)
    drum_scale_xy = 1.10
    drum_h = 0.98
    for n, sx in enumerate((-1, 1)):
        body_mat = mats['DRUM_OCHRE'] if n == 0 else mats['DRUM_TEAL']
        dx = x + sx * 0.315
        parts = kc.make_oil_drum(f'drum_{n}', loc=(0, 0, 0), rot=(0, 0, 0.4 + n * 1.3),
                                 mat_body=body_mat, mat_rim=iron, dent=True)
        bpy.context.view_layer.update()
        xf = Matrix.Translation((dx, -0.655, deck)) @ Matrix.Diagonal(
            (drum_scale_xy, drum_scale_xy, drum_h / 0.857, 1.0))
        for o in parts:
            o.matrix_world = xf @ o.matrix_world
        add(parts)
    # Packed crates behind the drums close the gaps at the sides.
    add(crate('behind_drums', (w, 0.36, drum_h), (x, -0.19, deck), 0.0, wood2, iron))

    # Supporting boards laid over the drums.
    for k in range(3):
        add([box("drum_board", (w, 0.30, 0.045), (x, F - 0.32 + k * 0.32, deck + drum_h + 0.0225), wood2)])
    z = deck + drum_h + 0.045
    # The area behind/around drums is hidden by the back row; fill the outer edge.
    z = stack('front_3_1', x, F, z, 1.60, w, D, 'c')
    # Upper tier on the right: cardboard and a smaller crate, reaching nearly the same height.
    stack('card_c', x - w * 0.24, F, z, 1.94, w * 0.51, D - 0.02, 'b')
    add(sack('sack_right', (x + w * 0.26, F, z), (w * 0.48, D - 0.03, 0.36), 0.03, burlap, rope))

    def tube(name, a, b, r=0.018, mat=None, segs=5):
        a, b = Vector(a), Vector(b)
        d = b - a
        o = kc.make_cyl(name, r, r, d.length, segs=segs, mat=mat or rope)
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
        o.location = (a + b) * 0.5
        add([o])

    def polyline(name, pts, r=0.018, mat=None):
        for a, b in zip(pts, pts[1:]):
            tube(name, a, b, r, mat)

    # Rope netting over the front and top of bay 1.
    a, b = bays[1]
    ny = -0.975
    nz_top = 2.035
    for i in range(5):
        xx = a + 0.12 + i * (b - a - 0.24) / 4
        polyline('net_v', [(xx, ny, 0.72 + 0.04 * (i % 2)), (xx, ny, nz_top),
                           (xx, -0.10, nz_top + 0.012), (xx, 0.03, 2.11)], 0.016)
    for j, zz in enumerate((0.88, 1.16, 1.44, 1.72, 1.98)):
        tube('net_h', (a + 0.05, ny - 0.006, zz), (b - 0.05, ny - 0.006, zz), 0.016)
    for yy in (-0.76, -0.48, -0.20):
        tube('net_top', (a + 0.05, yy, nz_top + 0.018), (b - 0.05, yy, nz_top + 0.018), 0.016)

    # Dark tarp draped over half of bay 2's upper part and down the front right edge.
    a, b = bays[2]
    def tarp_pt(u, v):
        # Across x: starts midway and reaches just into the right-hand bay.
        xx = a + 0.30 + u * (1.62 - (a + 0.30))
        # v from 0 (front hanging) to 1 (back).
        top = 2.035
        front = -0.985
        # path length parameter
        if v < 0.34:
            t = v / 0.34
            yy = front - 0.005 + 0.025 * t * t
            hang = 0.70 + 0.07 * math.sin(u * 7.0) + 0.08 * u
            zz = top - hang * (1.0 - t)
            yy += 0.012 * math.sin(u * 22.0) * (1.0 - t)
        else:
            t = (v - 0.34) / 0.66
            yy = front + 0.025 + t * (0.80 - front - 0.025)
            zz = top + 0.008 * math.sin(t * 13.0 + u * 5.0)
            # The right strip ends above a lower neighbouring crate; keep it over the crate edge.
        if u > 0.78:
            t = (u - 0.78) / 0.22
            xx = 1.20 + t * 0.30
            zz -= 0.12 * t
        else:
            xx = a + 0.30 + (u / 0.78) * (1.20 - (a + 0.30))
        return (xx, max(yy, -0.982), zz)
    add([cloth_grid('tarp', 14, 12, tarp_pt, mats['CAMP_TARP'], thickness=0.018)])

    add(tyre('tyre', (0.66, 0.18, 2.035), (0, 0, 0.25), mats['RUBBER']))

    # Cargo straps wrapped front-to-back across the stack.
    def strap(xx, front_top, back_top, bottom=deck):
        mat = mats['CONT_NAVY']  # dark olive cargo webbing
        sw = 0.075
        add([box('strap_front', (sw, 0.018, front_top - bottom), (xx, -0.978, (front_top + bottom) * 0.5), mat)])
        hi = max(front_top, back_top)
        add([box('strap_top_front', (sw, 0.975, 0.018), (xx, -0.487, front_top + 0.009), mat)])
        add([box('strap_top_back', (sw, 0.975, 0.018), (xx, 0.487, back_top + 0.009), mat)])
        if abs(front_top - back_top) > 0.005:
            add([box('strap_step', (sw, 0.018, abs(front_top - back_top)), (xx, 0, hi - abs(front_top - back_top) * 0.5), mat)])
        add([box('strap_back', (sw, 0.018, back_top - deck), (xx, 0.978, (back_top + deck) * 0.5), mat)])
        add([box('strap_buckle', (0.105, 0.022, 0.11), (xx, -0.985, bottom + 0.25), iron)])

    # Webbing over the left sacks follows their curved fronts.
    def strap_path(xx, pts):
        for (y0, z0), (y1, z1) in zip(pts, pts[1:]):
            dy, dz = y1 - y0, z1 - z0
            length = math.hypot(dy, dz)
            add([box('strap_seg', (0.08, length + 0.025, 0.018),
                     (xx, (y0 + y1) * 0.5, (z0 + z1) * 0.5), mats['CONT_NAVY'],
                     rot=(math.atan2(dz, dy), 0, 0))])

    strap(1.835, 1.94, 1.96, bottom=1.17)

    sx0 = -1.55
    add([box('strap_left_front', (0.08, 0.018, 0.58), (sx0, -0.974, deck + 0.29), mats['CONT_NAVY'])])
    sack_edge = [(-0.974, 0.70)]
    for k, (sz0, sh) in enumerate(sack_levels):
        sack_edge += [(-0.955, sz0 + 0.04), (-0.978, sz0 + sh * 0.5), (-0.945, sz0 + sh - 0.03)]
    strap_path(sx0, sack_edge + [(-0.80, 1.90), (-0.65, 1.96), (-0.17, 1.96), (-0.02, 1.995), (0.972, 1.995)])
    add([box('strap_left_back', (0.08, 0.018, 1.98 - deck), (sx0, 0.980, (1.98 + deck) * 0.5), mats['CONT_NAVY'])])

    # Rope lashing around the left end sacks is unnecessary; a coil sits on the back-left top.
    add(kc.make_coiled_rope('coil', loc=(-1.86, 0.49, 1.98), mat_rope=rope))
    add([box('brick', (0.24, 0.12, 0.075), (-0.55, 0.52, 2.10 + 0.037), mats['BRICK'], bevel=0.008,
             rot=(0, 0, 0.25))])

    bpy.context.view_layer.update()
    obj = kc.join_and_unwrap(objs, 'supply_stack', island_margin=0.003, angle_deg=62.0)
    # Keep every vertex inside the reserved 5x2 plot.
    for v in obj.data.vertices:
        v.co.x = max(-2.495, min(2.495, v.co.x))
        v.co.y = max(-0.995, min(0.995, v.co.y))
    return obj


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['preview']
    stage = argv[0]
    kc.reset_scene()
    obj = build_geometry()
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    print('BOUNDS', [round(min(p[i] for p in pts), 3) for i in range(3)],
          [round(max(p[i] for p in pts), 3) for i in range(3)])
    print('TRIS', len(obj.data.polygons))
    if stage == 'bake':
        os.makedirs(BAKE_DIR, exist_ok=True)
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=48)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        print('BAKE DONE', len(obj.data.polygons))


if __name__ == '__main__':
    main()
