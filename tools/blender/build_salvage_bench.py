"""Build Asset: Salvage Bench - salvage-bench (crafting level 1, 3x3 tiles).

Upgrade line: Salvage Bench -> Workshop -> Factory. The 3x3 plot is reserved for
the final upgrade, so the level 1 art dresses the whole plot.
Preview / bake only. Not wired into the game.
"""
import os, sys, math, random, bpy, bmesh
from mathutils import Vector, Matrix, Euler
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'salvage-bench'
BLEND_DIR = '/workspace/fc-blend/' + NAME
BAKE_DIR = os.path.join(BLEND_DIR, 'bake')
PLOT = 1.5  # half of 3 tiles (1 tile = 1.0)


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


def place(objs, loc, rot=(0, 0, 0)):
    bpy.context.view_layer.update()
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0)):
    return kc.make_box(name, size, loc=loc, rot=rot, bevel=bevel, bevel_segs=1, mat=mat)


def cyl(name, r, depth, loc, mat, rot=(0, 0, 0), segs=10, r2=None):
    return kc.make_cyl(name, r, r if r2 is None else r2, depth, segs=segs, loc=loc, rot=rot, mat=mat)


def tube(name, a, b, r, mat, segs=6):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = kc.make_cyl(name, r, r, d.length, segs=segs, mat=mat)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.location = (a + b) * 0.5
    return o


def xform(objs, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    bpy.context.view_layer.update()
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1.0))
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def crate(name, size, loc, rot_z, wood, iron):
    """Framed cargo crate, same construction as the supply stack crates."""
    wx, wy, wz = size
    o = []
    b = 0.06
    o.append(box(name + '_body', (wx - 0.06, wy - 0.06, wz - 0.03), (0, 0, (wz - 0.03) * 0.5), wood))
    lid_n = 3
    gap = 0.012
    lw = (wy - 0.02 - gap * (lid_n - 1)) / lid_n
    for i in range(lid_n):
        y = -(wy - 0.02) * 0.5 + lw * 0.5 + i * (lw + gap)
        o.append(box(name + '_lid', (wx - 0.02, lw, 0.024), (0, y, wz - 0.03 + 0.012), wood))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(box(name + '_post', (b, b, wz - 0.01),
                         (sx * (wx * 0.5 - b * 0.5), sy * (wy * 0.5 - b * 0.5), (wz - 0.01) * 0.5), wood))
    for sy in (-1, 1):
        fy = sy * (wy * 0.5 - 0.015)
        for z in (0.038, wz - 0.05):
            o.append(box(name + '_rail', (wx - 2 * b, 0.036, 0.052), (0, fy, z), wood))
        dx = wx - 2 * b - 0.02
        dz = wz - 0.15
        ang = math.atan2(dz, dx)
        o.append(box(name + '_brace', (math.hypot(dx, dz) - 0.03, 0.036, 0.06),
                     (0, fy, (wz - 0.015) * 0.5), wood, rot=(0, -ang if sy < 0 else ang, 0)))
    for sx in (-1, 1):
        fx = sx * (wx * 0.5 - 0.015)
        for z in (0.038, wz - 0.05):
            o.append(box(name + '_railx', (0.036, wy - 2 * b, 0.052), (fx, 0, z), wood))
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        o.append(box(name + '_iron', (0.07, 0.07, 0.04),
                     (sx * (wx * 0.5 - 0.033), sy * (wy * 0.5 - 0.033), wz - 0.025), iron))
    return place(o, loc, (0, 0, rot_z))


def open_bin(name, size, loc, rot_z, steel, dark, fill=None, fill_n=0, rng=None):
    """Open-topped steel parts bin with a rim, side ribs and scrap inside."""
    wx, wy, wz = size
    o = []
    t = 0.022
    o.append(box(name + '_bot', (wx, wy, t), (0, 0, t * 0.5), steel))
    for sy in (-1, 1):
        o.append(box(name + '_side', (wx, t, wz), (0, sy * (wy * 0.5 - t * 0.5), wz * 0.5), steel))
    for sx in (-1, 1):
        o.append(box(name + '_end', (t, wy - 2 * t, wz), (sx * (wx * 0.5 - t * 0.5), 0, wz * 0.5), steel))
    # Rim lip
    for sy in (-1, 1):
        o.append(box(name + '_rim', (wx + 0.02, 0.04, 0.025), (0, sy * (wy * 0.5 + 0.004), wz - 0.012), steel))
    for sx in (-1, 1):
        o.append(box(name + '_rimx', (0.04, wy + 0.02, 0.025), (sx * (wx * 0.5 + 0.004), 0, wz - 0.012), steel))
    # Pressed ribs on the front
    for k in range(3):
        x = -wx * 0.3 + k * wx * 0.3
        o.append(box(name + '_rib', (0.03, 0.012, wz * 0.62), (x, -wy * 0.5 - 0.005, wz * 0.46), steel))
    # Dark inside floor so the bin reads as open
    o.append(box(name + '_in', (wx - 2 * t - 0.004, wy - 2 * t - 0.004, 0.006), (0, 0, t + 0.003), dark))
    if fill is not None and rng is not None:
        for k in range(fill_n):
            px = rng.uniform(-wx * 0.36, wx * 0.36)
            py = rng.uniform(-wy * 0.34, wy * 0.34)
            kind = k % 3
            if kind == 0:
                o.append(cyl(name + '_part', 0.035, rng.uniform(0.12, 0.22), (px, py, wz - 0.03),
                             fill, rot=(math.pi / 2, 0, rng.uniform(0, 3.14)), segs=6))
            elif kind == 1:
                o.append(box(name + '_part', (0.09, 0.06, 0.05), (px, py, wz - 0.02), fill,
                             rot=(0, 0, rng.uniform(0, 3.14))))
            else:
                o.append(kc.make_torus(name + '_part', 0.04, 0.012, 8, 5, loc=(px, py, wz - 0.035), mat=fill))
    return place(o, loc, (0, 0, rot_z))


def ground_pad(mats, rng):
    """Worn concrete slab filling the 3x3 plot, chipped corners, muddy later in texture."""
    h = PLOT - 0.03
    chip = 0.16
    outline = [(-h + chip, -h), (h - chip * 0.6, -h), (h, -h + chip * 0.6), (h, h - chip),
               (h - chip, h), (-h + chip * 0.5, h), (-h, h - chip * 0.5), (-h, -h + chip)]
    bm = bmesh.new()
    top = [bm.verts.new((x, y, 0.03)) for x, y in outline]
    bot = [bm.verts.new((x, y, 0.0)) for x, y in outline]
    bm.faces.new(top)
    bm.faces.new(list(reversed(bot)))
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj('ground', bm, mats['CONCRETE'])
    objs = [o]
    # Broken slab pieces and cracks lying on top.
    objs.append(box('slab_chip', (0.34, 0.26, 0.022), (-1.22, 1.18, 0.036), mats['CONCRETE'], rot=(0, 0, 0.5)))
    objs.append(box('slab_crack', (0.9, 0.018, 0.004), (-0.55, -0.25, 0.0315), mats['DARK_INT'], rot=(0, 0, 0.35)))
    objs.append(box('slab_crack2', (0.6, 0.016, 0.004), (0.75, 0.05, 0.0315), mats['DARK_INT'], rot=(0, 0, -0.9)))
    return objs


def stain(name, loc, rx, ry, mat, rot_z=0.0, segs=14, z=0.031):
    bm = bmesh.new()
    c = bm.verts.new((0, 0, z))
    ring = []
    for s in range(segs):
        a = 2 * math.pi * s / segs
        k = 1.0 + 0.16 * math.sin(a * 3.0 + rx * 7.0) + 0.08 * math.sin(a * 5.0)
        ring.append(bm.verts.new((rx * k * math.cos(a), ry * k * math.sin(a), z)))
    for s in range(segs):
        bm.faces.new((c, ring[s], ring[(s + 1) % segs]))
    o = mesh_obj(name, bm, mat)
    return place([o], loc, (0, 0, rot_z))


def build_geometry():
    rng = random.Random(7)
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    wood = mats['WOOD_PLANK']        # dark wet timber
    gwood = mats['BOAT_BOTTOM']      # greyer weathered wood
    rust = mats['RUST_STEEL']        # dark corroded steel / iron
    galv = mats['GALV_STEEL']        # grey steel (scaffold, vice)
    roof = mats['ROOF_METAL']        # rusted corrugated sheet
    dark = mats['DARK_INT']
    objs = []

    def add(parts):
        objs.extend(parts if isinstance(parts, list) else [parts])

    # ---------------------------------------------------------------- ground
    add(ground_pad(mats, rng))
    # Oil stains and scorch marks.
    add(stain('oil_a', (0.55, -0.35, 0), 0.42, 0.30, dark, 0.4))
    add(stain('oil_b', (-0.95, 0.55, 0), 0.30, 0.22, dark, -0.3))
    add(stain('oil_c', (1.05, 0.95, 0), 0.26, 0.20, mats['POOL_WATER'], 0.8))
    add(stain('scorch', (0.78, -0.62, 0), 0.34, 0.26, mats['RUBBER'], 0.2, z=0.0315))
    # Mud tracked in from the front edge.
    add(stain('mud_a', (-0.2, -1.2, 0), 0.55, 0.22, mats['BRICK'], 0.1, z=0.0312))
    add(stain('mud_b', (0.9, -1.25, 0), 0.34, 0.16, mats['BRICK'], -0.2, z=0.0312))

    # ---------------------------------------------------------------- lean-to
    # Front poles tall, back poles shorter: roof falls toward the back so the
    # top-down camera looks onto the corrugated sheets, not under them.
    px = 1.36
    fy, by = -0.02, 1.38
    zf, zb = 2.42, 2.02
    pole_r = 0.034
    for x in (-px, px):
        add(cyl('pole_f', pole_r, zf + 0.05, (x, fy, (zf + 0.05) * 0.5), galv, segs=8))
        add(cyl('pole_b', pole_r, zb + 0.05, (x, by, (zb + 0.05) * 0.5), galv, segs=8))
        # Base plates
        add(box('pole_base', (0.14, 0.14, 0.02), (x, fy, 0.04), rust))
        add(box('pole_base', (0.14, 0.14, 0.02), (x, by, 0.04), rust))
        # Side rails joining front and back poles, following the slope.
        slope = math.atan2(zf - zb, by - fy)
        L = math.hypot(by - fy, zf - zb)
        for zz in (0.0, -0.55):
            add(tube('side_rail', (x, fy, zf - 0.08 + zz), (x, by, zb - 0.08 + zz), 0.026, galv, segs=6))
        # Diagonal brace
        add(tube('brace', (x, fy, zf - 0.62), (x, by, zb - 0.10), 0.02, galv, segs=6))
        # Couplers
        for (yy, zz) in ((fy, zf - 0.08), (by, zb - 0.08), (fy, zf - 0.63), (by, zb - 0.63)):
            add(box('coupler', (0.085, 0.085, 0.07), (x, yy, zz), rust))
    # Front and back header beams.
    add(tube('beam_f', (-px - 0.08, fy, zf - 0.02), (px + 0.08, fy, zf - 0.02), 0.03, galv, segs=6))
    add(tube('beam_b', (-px - 0.08, by, zb - 0.02), (px + 0.08, by, zb - 0.02), 0.03, galv, segs=6))
    # Purlins running down the slope.
    slope = math.atan2(zf - zb, by - fy)
    L = math.hypot(by - fy, zf - zb)
    for x in (-0.7, 0.0, 0.7):
        add(box('purlin', (0.06, L, 0.05), (x, (fy + by) * 0.5, (zf + zb) * 0.5 + 0.02), gwood,
                rot=(-slope, 0, 0)))

    # Corrugated roof: three overlapping rusted sheets lying on the slope.
    def roof_sheet(name, x0, x1, y_front, y_back, lift, mat, dent=0.0):
        length = x1 - x0
        depth = math.hypot(y_back - y_front, 0) / math.cos(slope)
        waves = max(4, int(round(length / 0.11)))
        p = kc.make_corrugated_panel(name, length, depth, depth=0.05, waves=waves, thickness=0.012, mat=mat)
        # Panel lies in XZ with corrugation along +Y. Rotate so local Z runs down the slope (+Y)
        # and corrugation points up.
        bpy.context.view_layer.update()
        zc = zf - (zf - zb) * (((y_front + y_back) * 0.5 - fy) / (by - fy))
        xf = (Matrix.Translation(((x0 + x1) * 0.5, (y_front + y_back) * 0.5, zc + 0.06 + lift))
              @ Matrix.Rotation(-slope, 4, 'X')
              @ Matrix.Rotation(math.pi / 2, 4, 'X'))
        p.matrix_world = xf @ p.matrix_world
        return p

    add(roof_sheet('roof_a', -1.47, -0.50, fy - 0.16, by + 0.10, 0.0, roof))
    add(roof_sheet('roof_b', -0.56, 0.44, fy - 0.16, by + 0.10, 0.012, roof))
    add(roof_sheet('roof_c', 0.38, 1.47, fy - 0.16, by + 0.10, 0.0, mats['DRUM_TEAL']))
    # Roof fixings: bolts along the purlins near the front and back edges.
    for x in (-1.2, -0.7, -0.2, 0.3, 0.8, 1.25):
        for yy in (fy + 0.05, by - 0.08):
            zc = zf - (zf - zb) * ((yy - fy) / (by - fy))
            add(cyl('roof_bolt', 0.018, 0.02, (x, yy, zc + 0.10), rust, segs=6))
    # Gutter along the low back edge, with a downpipe.
    add(tube('gutter', (-1.47, by + 0.12, zb + 0.03), (1.47, by + 0.12, zb + 0.03), 0.045, rust, segs=8))
    add(cyl('downpipe', 0.035, zb - 0.05, (1.40, by + 0.12, (zb - 0.05) * 0.5 + 0.03), rust, segs=8))

    # Back wall of patched corrugated sheets, behind the pegboard.
    for k, (x0, x1, mat) in enumerate(((-1.36, -0.46, roof), (-0.46, 0.42, mats['DRUM_OCHRE']), (0.42, 1.36, roof))):
        w = x1 - x0
        p = kc.make_corrugated_panel(f'backwall_{k}', w, 1.55, depth=0.026, waves=max(4, int(w / 0.11)),
                                     thickness=0.012, mat=mat)
        xf = Matrix.Translation(((x0 + x1) * 0.5, by - 0.06, 0.80 + 0.03)) @ Matrix.Rotation(math.pi, 4, 'Z')
        p.matrix_world = xf @ p.matrix_world
        add(p)
    # Left side windbreak, lower half only, patched sheet.
    p = kc.make_corrugated_panel('sidewall', 1.30, 1.25, depth=0.026, waves=11, thickness=0.012, mat=mats['DRUM_TEAL'])
    xf = Matrix.Translation((-px - 0.05, (fy + by) * 0.5 + 0.05, 0.66)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    p.matrix_world = xf @ p.matrix_world
    add(p)

    # ---------------------------------------------------------------- pegboard
    pb_y = by - 0.12
    pb_z0, pb_z1 = 1.02, 1.92
    add(box('pegboard', (2.05, 0.03, pb_z1 - pb_z0), (-0.05, pb_y, (pb_z0 + pb_z1) * 0.5), gwood))
    # Frame
    for zz in (pb_z0, pb_z1):
        add(box('pb_frame', (2.09, 0.04, 0.04), (-0.05, pb_y - 0.005, zz), wood))
    for xx in (-1.07, 0.97):
        add(box('pb_frame', (0.04, 0.04, pb_z1 - pb_z0), (xx, pb_y - 0.005, (pb_z0 + pb_z1) * 0.5), wood))
    # Peg holes
    for r in range(5):
        for c in range(13):
            hx = -0.95 + c * 0.15 + (0.075 if r % 2 else 0.0)
            hz = pb_z0 + 0.10 + r * 0.17
            if hx > 0.9:
                continue
            add(cyl('peg_hole', 0.011, 0.012, (hx, pb_y - 0.018, hz), dark, rot=(math.pi / 2, 0, 0), segs=6))

    # Hanging tools on the pegboard (front face toward -Y).
    ty = pb_y - 0.05
    # Hand saw
    sx = -0.78
    add(box('saw_blade', (0.07, 0.012, 0.62), (sx, ty, 1.50), galv, rot=(0, 0.08, 0)))
    add(box('saw_handle', (0.13, 0.03, 0.15), (sx - 0.03, ty, 1.84), wood, rot=(0, 0.08, 0)))
    for k in range(9):
        add(box('saw_tooth', (0.012, 0.012, 0.014), (sx + 0.04, ty, 1.24 + k * 0.06), galv))
    # Hammer
    hx = -0.40
    add(box('hammer_handle', (0.035, 0.028, 0.40), (hx, ty, 1.45), wood))
    add(box('hammer_head', (0.17, 0.05, 0.055), (hx, ty, 1.67), rust))
    # Spanners
    for k, xx in enumerate((-0.12, 0.02, 0.16)):
        ln = 0.30 + 0.05 * k
        add(box('spanner', (0.035, 0.014, ln), (xx, ty, 1.62 - ln * 0.5 + 0.12), galv, rot=(0, 0.0, 0)))
        add(kc.make_torus('spanner_ring', 0.032, 0.011, 8, 4, loc=(xx, ty, 1.74), rot=(math.pi / 2, 0, 0), mat=galv))
    # Clamp
    cx = 0.42
    add(box('clamp_bar', (0.025, 0.02, 0.42), (cx, ty, 1.48), rust))
    add(box('clamp_jaw', (0.14, 0.03, 0.035), (cx + 0.05, ty, 1.67), rust))
    add(box('clamp_jaw', (0.14, 0.03, 0.035), (cx + 0.05, ty, 1.36), rust))
    add(cyl('clamp_screw', 0.012, 0.12, (cx + 0.10, ty, 1.30), galv, segs=6))
    # Coil of wire hanging
    add(kc.make_torus('wire_hang', 0.11, 0.028, 12, 5, loc=(0.74, ty - 0.01, 1.52), rot=(math.pi / 2, 0, 0), mat=rust))
    add(kc.make_torus('wire_hang2', 0.10, 0.02, 12, 5, loc=(0.74, ty - 0.035, 1.52), rot=(math.pi / 2, 0, 0), mat=mats['RUBBER']))

    # ---------------------------------------------------------------- workbench
    bx0, bx1 = -1.05, 0.95
    bfy, bby = 0.18, 0.98
    top_z = 0.90
    bcx, bcy = (bx0 + bx1) * 0.5, (bfy + bby) * 0.5
    bw, bd = bx1 - bx0, bby - bfy
    # Thick plank top: 4 boards.
    nb = 4
    pw = bd / nb
    for k in range(nb):
        y = bfy + pw * (k + 0.5)
        add(box('bench_top', (bw, pw - 0.008, 0.085), (bcx, y, top_z - 0.0425), wood, bevel=0.006))
    # Steel angle frame under the top and legs.
    for x in (bx0 + 0.08, bx1 - 0.08):
        for y in (bfy + 0.07, bby - 0.07):
            add(box('bench_leg', (0.07, 0.07, top_z - 0.085), (x, y, (top_z - 0.085) * 0.5), rust))
            add(box('bench_foot', (0.12, 0.12, 0.018), (x, y, 0.04), rust))
    for y in (bfy + 0.07, bby - 0.07):
        add(box('bench_rail', (bw - 0.1, 0.04, 0.07), (bcx, y, top_z - 0.13), rust))
    for x in (bx0 + 0.08, bx1 - 0.08):
        add(box('bench_railx', (0.04, bd - 0.1, 0.07), (x, bcy, top_z - 0.13), rust))
    # Lower shelf of grey boards, with junk on it.
    shelf_z = 0.30
    for k in range(3):
        y = bfy + 0.08 + k * (bd - 0.16) / 2
        add(box('bench_shelf', (bw - 0.14, (bd - 0.16) / 3 - 0.01, 0.035), (bcx, y, shelf_z), gwood))
    add(box('shelf_rail', (bw - 0.1, 0.035, 0.05), (bcx, bfy + 0.07, shelf_z - 0.04), rust))
    # Steel plate patch bolted on the front edge of the top.
    add(box('bench_plate', (0.42, 0.02, 0.07), (-0.2, bfy - 0.012, top_z - 0.04), galv))
    # Cross brace on the back.
    add(box('bench_xbrace', (bw - 0.2, 0.03, 0.05), (bcx, bby - 0.07, 0.58), rust, rot=(0, 0.32, 0)))

    # Bench vice on the front-left corner, turned so the jaws and T-handle face
    # the camera (-Y). Chunky jaws with a dark gap and a rusty screw read as a vice.
    vx, vy = bx0 + 0.36, bfy - 0.02
    add(box('vice_base', (0.30, 0.28, 0.06), (vx, vy + 0.10, top_z + 0.03), galv, bevel=0.006))
    add(box('vice_body', (0.22, 0.20, 0.15), (vx, vy + 0.12, top_z + 0.13), galv, bevel=0.008))
    # Fixed rear jaw, taller, with a dark hardened face toward the gap.
    add(box('vice_jaw_fix', (0.34, 0.07, 0.17), (vx, vy + 0.15, top_z + 0.285), galv, bevel=0.006))
    add(box('vice_face', (0.31, 0.012, 0.11), (vx, vy + 0.11, top_z + 0.30), dark))
    # Moving front jaw, pulled open so the gap shows from above.
    add(box('vice_jaw_mov', (0.34, 0.075, 0.17), (vx, vy - 0.07, top_z + 0.285), galv, bevel=0.006))
    add(box('vice_face', (0.31, 0.012, 0.11), (vx, vy - 0.028, top_z + 0.30), dark))
    # Dark gap floor between the jaws.
    add(box('vice_gap', (0.30, 0.13, 0.012), (vx, vy + 0.04, top_z + 0.212), dark))
    # Slide bar running forward under the moving jaw.
    add(box('vice_slide', (0.11, 0.34, 0.07), (vx, vy - 0.08, top_z + 0.13), galv))
    # Screw and T-handle sticking out toward the camera.
    add(cyl('vice_screw', 0.028, 0.22, (vx, vy - 0.30, top_z + 0.15), rust, rot=(math.pi / 2, 0, 0), segs=8))
    add(cyl('vice_handle', 0.018, 0.44, (vx, vy - 0.41, top_z + 0.15), galv, rot=(0, math.pi / 2, 0), segs=6))
    for sx in (-1, 1):
        add(kc.make_cyl('vice_knob', 0.03, 0.03, 0.05, segs=8, loc=(vx + sx * 0.22, vy - 0.41, top_z + 0.15),
                        rot=(0, math.pi / 2, 0), mat=rust))

    # Hand-crank grinder clamped to the right end.
    gx, gy = bx1 - 0.30, bfy - 0.02
    add(box('grind_clamp', (0.10, 0.16, 0.10), (gx, gy, top_z - 0.05), rust))
    add(cyl('grind_clamp_screw', 0.012, 0.10, (gx, gy - 0.02, top_z - 0.13), galv, segs=6))
    add(box('grind_post', (0.06, 0.06, 0.16), (gx, gy + 0.04, top_z + 0.08), rust))
    add(box('grind_body', (0.20, 0.17, 0.19), (gx, gy + 0.04, top_z + 0.21), mats['DRUM_TEAL'], bevel=0.01))
    # Grinding wheel, axis along X, facing the front-right.
    add(cyl('grind_wheel', 0.19, 0.055, (gx - 0.12, gy + 0.04, top_z + 0.24), mats['STONE_TRIM'],
            rot=(0, math.pi / 2, 0), segs=18))
    add(cyl('grind_hub', 0.04, 0.06, (gx - 0.12, gy + 0.04, top_z + 0.24), galv, rot=(0, math.pi / 2, 0), segs=8))
    # Guard over the top of the wheel.
    add(box('grind_guard', (0.075, 0.28, 0.035), (gx - 0.12, gy + 0.06, top_z + 0.46), rust))
    # Crank on the right side.
    add(cyl('grind_shaft', 0.014, 0.08, (gx + 0.11, gy + 0.04, top_z + 0.21), galv, rot=(0, math.pi / 2, 0), segs=6))
    add(box('grind_crank', (0.024, 0.03, 0.22), (gx + 0.16, gy + 0.04, top_z + 0.13), galv))
    add(cyl('grind_knob', 0.02, 0.07, (gx + 0.19, gy + 0.04, top_z + 0.08), wood, rot=(0, math.pi / 2, 0), segs=6))

    # Things on the bench top.
    add(box('bench_part', (0.22, 0.14, 0.10), (-0.25, bcy + 0.05, top_z + 0.05), rust, rot=(0, 0, 0.3), bevel=0.01))
    add(cyl('bench_pipe', 0.045, 0.36, (0.15, bcy + 0.12, top_z + 0.045), rust, rot=(0, math.pi / 2, 0.4), segs=8))
    add(box('bench_rag', (0.20, 0.16, 0.025), (0.30, bfy + 0.18, top_z + 0.012), mats['SLEEP_BAG'], rot=(0, 0, -0.4)))
    add(cyl('oil_can', 0.05, 0.13, (0.48, bby - 0.16, top_z + 0.065), galv, segs=8))
    add(cyl('oil_can_spout', 0.012, 0.12, (0.50, bby - 0.20, top_z + 0.17), galv, rot=(0.6, 0, 0), segs=5, r2=0.005))
    # Blueprint / paper pinned on the bench, muted.
    add(box('paper', (0.26, 0.20, 0.006), (-0.55, bfy + 0.22, top_z + 0.004), mats['SIGN_CREAM'], rot=(0, 0, 0.2)))
    # Shelf junk
    add(box('shelf_box', (0.34, 0.26, 0.18), (-0.55, bcy, shelf_z + 0.107), gwood, bevel=0.006))
    add(cyl('shelf_tin', 0.07, 0.12, (0.05, bcy, shelf_z + 0.078), rust, segs=8))
    add(cyl('shelf_tin2', 0.06, 0.10, (0.22, bcy + 0.05, shelf_z + 0.068), mats['DRUM_TEAL'], segs=8))
    add(kc.make_torus('shelf_wire', 0.10, 0.025, 10, 5, loc=(0.55, bcy, shelf_z + 0.045), mat=rust))

    # ---------------------------------------------------------------- salvage pile (front-left)
    # Car door leaning against the left side of the bench / a crate.
    door = []
    dw, dh, dt = 0.95, 0.78, 0.06
    door.append(box('door_skin', (dw, dt, dh), (0, 0, dh * 0.5), mats['CONT_TEAL'], bevel=0.012))
    # Window frame opening: dark recess in the upper part.
    door.append(box('door_window', (dw * 0.70, dt + 0.006, dh * 0.36), (-0.02, 0, dh * 0.74), dark))
    door.append(box('door_pillar', (0.05, dt + 0.012, dh * 0.40), (dw * 0.36, 0, dh * 0.74), mats['CONT_TEAL']))
    # Swage line, handle, mirror stub.
    door.append(box('door_swage', (dw * 0.92, 0.012, 0.025), (0, -dt * 0.5 - 0.004, dh * 0.46), mats['CONT_TEAL']))
    door.append(box('door_handle', (0.14, 0.03, 0.035), (dw * 0.30, -dt * 0.5 - 0.015, dh * 0.50), galv))
    door.append(box('door_trim', (dw, 0.02, 0.05), (0, -dt * 0.5, 0.04), rust))
    lean = math.radians(18)
    xform(door, (-1.02, -0.62, 0.03), (lean, 0, 0.25))
    add(door)
    # Crate the door leans on.
    add(crate('pile_crate', (0.62, 0.56, 0.50), (-1.05, -0.05, 0.03), 0.1, wood, rust))
    # Pipes
    add(cyl('pipe_a', 0.055, 1.05, (-0.55, -1.12, 0.085), rust, rot=(0, math.pi / 2, 0.25), segs=8))
    add(cyl('pipe_b', 0.04, 0.90, (-0.45, -1.24, 0.07), galv, rot=(0, math.pi / 2, -0.12), segs=8))
    add(cyl('pipe_c', 0.05, 0.70, (-0.62, -1.05, 0.18), rust, rot=(0, math.pi / 2, 0.55), segs=8))
    add(kc.make_torus('pipe_elbow', 0.07, 0.05, 8, 5, loc=(-1.12, -1.18, 0.08), rot=(math.pi / 2, 0, 0.3), mat=rust))
    # Wire coils
    add(kc.make_torus('wire_coil', 0.17, 0.045, 14, 6, loc=(0.02, -1.05, 0.075), mat=rust))
    add(kc.make_torus('wire_coil2', 0.15, 0.035, 14, 6, loc=(0.05, -1.03, 0.15), rot=(0.1, 0.05, 0), mat=mats['RUBBER']))
    # Broken radio
    radio = []
    radio.append(box('radio_body', (0.42, 0.20, 0.28), (0, 0, 0.14), mats['WOOD_PLANK'], bevel=0.012))
    radio.append(box('radio_grille', (0.20, 0.012, 0.18), (-0.08, -0.102, 0.14), gwood))
    for k in range(4):
        radio.append(box('radio_slat', (0.19, 0.008, 0.012), (-0.08, -0.11, 0.07 + k * 0.045), dark))
    radio.append(cyl('radio_dial', 0.045, 0.012, (0.12, -0.104, 0.17), mats['SIGN_CREAM'], rot=(math.pi / 2, 0, 0), segs=10))
    radio.append(cyl('radio_knob', 0.018, 0.02, (0.12, -0.11, 0.07), dark, rot=(math.pi / 2, 0, 0), segs=6))
    radio.append(box('radio_broken', (0.10, 0.21, 0.06), (0.17, 0.0, 0.27), dark, rot=(0, 0.3, 0)))
    xform(radio, (-0.25, -0.62, 0.03), (0, 0, -0.35))
    add(radio)
    # Loose sheet metal and a hubcap.
    add(box('sheet_scrap', (0.50, 0.36, 0.015), (-1.15, -1.22, 0.04), roof, rot=(0.02, 0.03, 0.5)))
    add(cyl('hubcap', 0.17, 0.04, (0.42, -0.95, 0.05), galv, segs=14))

    # ---------------------------------------------------------------- right side: bins, crates, drum
    add(open_bin('bin_a', (0.52, 0.40, 0.30), (1.12, -0.55, 0.03), 0.08, galv, dark, fill=rust, fill_n=5, rng=rng))
    add(open_bin('bin_b', (0.46, 0.38, 0.26), (1.14, -1.02, 0.03), -0.12, rust, dark, fill=galv, fill_n=4, rng=rng))
    add(open_bin('bin_c', (0.50, 0.38, 0.28), (1.12, -0.55, 0.33), -0.05, mats['DRUM_TEAL'], dark, fill=rust, fill_n=3, rng=rng))
    # Oil drum, dark and rusty.
    drum = kc.make_oil_drum('drum', loc=(0, 0, 0), rot=(0, 0, 0.6), mat_body=mats['DRUM_OCHRE'], mat_rim=rust, dent=True)
    xform(drum, (1.12, 0.55, 0.03))
    add(drum)
    # Crate stack behind/right of the bench, front-right corner filler: pallet with a crate.
    pal = kc.make_pallet('pallet', loc=(0, 0, 0), mat_wood=gwood)
    xform(pal, (0.55, -1.15, 0.03), (0, 0, 0.05))
    add(pal)
    add(crate('front_crate', (0.70, 0.56, 0.46), (0.55, -1.15, 0.17), 0.05, wood, rust))
    # Tyre leaning on the drum.
    ty_ = kc.make_torus('tyre', 0.25, 0.08, 16, 7, loc=(0, 0, 0), mat=mats['RUBBER'])
    xform([ty_], (0.62, 0.95, 0.30), (math.radians(78), 0, 0.5))
    add(ty_)
    # Bucket
    add(cyl('bucket', 0.14, 0.26, (-1.25, 0.75, 0.16), galv, segs=10, r2=0.16))
    # Angle iron and a bent sheet leaning by the salvage pile.
    add(box('angle_a', (0.9, 0.06, 0.02), (-0.75, -0.95, 0.045), galv, rot=(0, 0, 0.35)))
    add(box('angle_b', (0.9, 0.02, 0.06), (-0.77, -0.92, 0.065), galv, rot=(0, 0, 0.35)))
    sheet = [box('bent_sheet', (0.62, 0.42, 0.014), (0, 0, 0.21), mats['DRUM_OCHRE'])]
    xform(sheet, (0.95, -0.18, 0.03), (math.radians(-62), 0, -0.5))
    add(sheet)
    # Scattered small scrap on the ground.
    for k, (x, y, a) in enumerate(((-0.9, -0.85, 0.4), (0.25, -0.4, 1.1), (1.3, -0.2, 0.2), (-1.3, -0.4, 0.9),
                                   (0.1, -1.35, 0.6), (1.25, 1.2, 0.3))):
        add(box('scrap', (0.12, 0.07, 0.025), (x, y, 0.045), rust if k % 2 else galv, rot=(0, 0, a)))

    bpy.context.view_layer.update()
    obj = kc.join_and_unwrap(objs, 'salvage_bench', island_margin=0.003, angle_deg=62.0)
    for v in obj.data.vertices:
        v.co.z = max(0.0, v.co.z)
        v.co.x = max(-PLOT + 0.005, min(PLOT - 0.005, v.co.x))
        v.co.y = max(-PLOT + 0.005, min(PLOT - 0.005, v.co.y))
    return obj


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['preview']
    stage = argv[0]
    kc.reset_scene()
    obj = build_geometry()
    pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    print('BOUNDS', [round(min(p[i] for p in pts), 3) for i in range(3)],
          [round(max(p[i] for p in pts), 3) for i in range(3)])
    obj.data.calc_loop_triangles()
    print('TRIS', len(obj.data.loop_triangles))
    if stage == 'bake':
        os.makedirs(BAKE_DIR, exist_ok=True)
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=48)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        print('BAKE DONE')
    elif stage == 'preview':
        bpy.ops.wm.save_as_mainfile(filepath='/workspace/fc-salvage/preview.blend')
        kc.render_beauty_shot(obj, '/workspace/fc-salvage/preview-front.png', cam_loc=(4.6, -5.2, 4.2),
                              target=(0, 0, 0.9), lens=45, res=(1100, 820), samples=12)


if __name__ == '__main__':
    main()
