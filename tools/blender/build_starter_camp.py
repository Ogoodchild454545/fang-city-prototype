"""Build Asset: Starter Camp — starter-camp (home-base level 1, about 3x3 tiles)."""
import os, sys, math, bpy, bmesh
from mathutils import Vector, Matrix, Euler
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'starter-camp'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR = os.path.join(BLEND_DIR, 'bake')
TEX_DIR = os.path.join(BLEND_DIR, 'tex')
GLB_PATH = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/fc-camp/starter-camp-beauty.png'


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


def tube(name, p0, p1, radius, mat, segs=6):
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    length = d.length
    if length < 1e-4:
        return None
    obj = kc.make_cyl(name, radius, radius * 0.92, length, segs=segs, loc=(0, 0, 0), mat=mat, cap_ends=True)
    obj.location = (p0 + p1) * 0.5
    obj.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return obj


def sag_curve(a, b, sag, n=8):
    pts = []
    a = Vector(a)
    b = Vector(b)
    for i in range(n + 1):
        t = i / n
        p = a.lerp(b, t)
        p.z -= sag * 4.0 * t * (1.0 - t)
        pts.append(p)
    return pts


def rope_along(name, pts, radius, mat):
    objs = []
    for i in range(len(pts) - 1):
        o = tube(f"{name}_{i}", pts[i], pts[i + 1], radius, mat, segs=5)
        if o:
            objs.append(o)
    return objs


# Lean-to tarp. Back ridge is high, front lip is low, cloth sags and holds rain.
# Front faces -Y, the side the beauty camera and the game camera see.
RIDGE_L = Vector((-1.22, 1.05, 1.98))
RIDGE_R = Vector((1.16, 1.12, 1.84))
FRONT_L = Vector((-1.30, -0.28, 1.22))
FRONT_R = Vector((1.24, -0.40, 1.08))


def tarp_point(u, v):
    back = RIDGE_L.lerp(RIDGE_R, u)
    front = FRONT_L.lerp(FRONT_R, u)
    p = back.lerp(front, v)
    # Broad sag toward the middle, deeper toward the front half so water pools.
    sag = math.sin(u * math.pi) * math.sin(v * math.pi)
    p.z -= 0.36 * sag
    p.z -= 0.20 * math.sin(u * math.pi) * math.sin(v * math.pi) * (0.4 + v)
    p.z += 0.028 * math.sin(u * math.pi * 5.0 + v * 2.2) * sag
    p.z += 0.018 * math.sin(v * math.pi * 4.0 - u * 3.1) * sag
    corners = ((0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0), (0.0, 0.55), (1.0, 0.48))
    crease = 0.0
    for cu, cv in corners:
        du, dv = u - cu, v - cv
        dist = math.hypot(du, dv)
        ang = math.atan2(dv, du)
        spoke = math.cos(ang * 3.0 + dist * 9.0)
        crease += math.exp(-dist * 1.6) * spoke
    p.z += 0.034 * crease * math.sin(u * math.pi) * math.sin(v * math.pi + 0.2)
    edge = min(u, 1.0 - u, v, 1.0 - v)
    if edge < 0.045:
        p.z += 0.012 * math.sin(u * 47.0 + v * 31.0)
        p.x += 0.010 * math.sin(v * 39.0)
    return p


def make_tarp(mat):
    nu, nv = 36, 26
    bm = bmesh.new()
    grid = []
    for j in range(nv + 1):
        row = []
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            row.append(bm.verts.new(tarp_point(u, v)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    for j in range(nv + 1):
        for i in range(nu + 1):
            if i not in (0, nu) and j not in (0, nv):
                continue
            vrt = grid[j][i]
            wobble = math.sin(i * 2.7 + j * 1.9) * 0.018 + math.sin(i * 5.1 - j * 3.3) * 0.010
            if i == 0:
                vrt.co.x -= 0.012 + abs(wobble)
            elif i == nu:
                vrt.co.x += 0.012 + abs(wobble)
            if j == 0:
                vrt.co.y += 0.010 + abs(wobble) * 0.6
            elif j == nv:
                vrt.co.y -= 0.014 + abs(wobble)
            vrt.co.z += wobble * 0.7
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = mesh_obj('camp_tarp', bm, mat, smooth=True)
    solid = obj.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness = 0.016
    solid.offset = 0.0
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='solid')
    obj.select_set(False)
    return obj


def make_pool(mat):
    # Shallow puddle sitting in the deepest part of the sag.
    cx, cy = 0.50, 0.55
    # Find approximate surface height
    c = tarp_point(cx, cy)
    bm = bmesh.new()
    segs = 18
    rings = [0.0, 0.45, 0.78, 1.0]
    rx, ry = 0.38, 0.28
    rows = []
    for rr in rings:
        row = []
        count = 1 if rr == 0 else segs
        for s in range(count):
            a = 2 * math.pi * s / segs
            x = c.x + math.cos(a) * rx * rr
            y = c.y + math.sin(a) * ry * rr
            # Slightly above the cloth
            z = c.z + 0.028 + 0.004 * (1.0 - rr)
            row.append(bm.verts.new((x, y, z)))
        rows.append(row)
    for s in range(segs):
        ns = (s + 1) % segs
        bm.faces.new((rows[0][0], rows[1][s], rows[1][ns]))
    for ri in range(1, len(rows) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rows[ri][s], rows[ri + 1][s], rows[ri + 1][ns], rows[ri][ns]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj('tarp_pool', bm, mat, smooth=True)


def make_post(name, loc, height, radius, mat, broken=False, lean=(0, 0)):
    objs = []
    x, y, z = loc
    bm = bmesh.new()
    segs = 8
    rings = 5
    grid = []
    for j in range(rings):
        t = j / (rings - 1)
        row = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            r = radius * (1.0 - 0.08 * t) * (0.92 + 0.08 * math.sin(s * 2.3 + j))
            zz = height * t
            if broken and j == rings - 1:
                zz -= 0.05 + 0.07 * (0.5 + 0.5 * math.sin(s * 1.7))
            row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), zz)))
        grid.append(row)
    for j in range(rings - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((grid[j][s], grid[j][ns], grid[j + 1][ns], grid[j + 1][s]))
    bm.faces.new(list(reversed(grid[0])))
    bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = mesh_obj(name, bm, mat, smooth=False)
    obj.location = (x, y, z)
    obj.rotation_euler = (lean[0], lean[1], 0.3)
    objs.append(obj)
    return objs


def make_fire_barrel(name, loc, mat_body, mat_rim):
    """Open-top oil drum used as a fire barrel. Top is open so the fire can sit inside."""
    objs = []
    segs = 18
    z_rings = [0.0, 0.03, 0.25, 0.29, 0.33, 0.54, 0.58, 0.62, 0.80, 0.84]
    r_rings = [0.268, 0.260, 0.260, 0.278, 0.260, 0.260, 0.278, 0.260, 0.255, 0.270]
    bm = bmesh.new()
    grid = []
    for zi, (z, r) in enumerate(zip(z_rings, r_rings)):
        row = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            rr = r
            da = abs(((a - 0.6 + math.pi) % (2 * math.pi)) - math.pi)
            if 2 <= zi <= 7 and da < 0.8:
                rr -= 0.016 * math.cos(da / 0.8 * math.pi * 0.5)
            row.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        grid.append(row)
    for zi in range(len(z_rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((grid[zi][s], grid[zi][ns], grid[zi + 1][ns], grid[zi + 1][s]))
    # Inner wall so the open top reads as a cavity
    inner = []
    for z, r in ((0.84, 0.248), (0.42, 0.246)):
        row = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        inner.append(row)
    for s in range(segs):
        ns = (s + 1) % segs
        bm.faces.new((grid[-1][s], grid[-1][ns], inner[0][ns], inner[0][s]))
        bm.faces.new((inner[0][ns], inner[0][s], inner[1][s], inner[1][ns]))
    bm.faces.new(list(reversed(inner[1])))
    bm.faces.new(list(reversed(grid[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = mesh_obj(name, bm, mat_body, smooth=True)
    body.location = loc
    objs.append(body)

    for i, a in enumerate((0.4, 1.3, 2.2, 3.2, 4.3, 5.3)):
        hx = loc[0] + math.cos(a) * 0.262
        hy = loc[1] + math.sin(a) * 0.262
        hole = kc.make_cyl(name + f'_hole{i}', 0.028, 0.028, 0.018, segs=8,
                           loc=(hx, hy, loc[2] + 0.16),
                           rot=(math.pi * 0.5, 0, a + math.pi * 0.5), mat=mat_rim)
        objs.append(hole)

    # Two iron straps / rim already in profile. Add a grate bar across the mouth for the kettle.
    bar = kc.make_cyl(name + '_grate', 0.012, 0.012, 0.50, segs=6,
                      loc=(loc[0], loc[1], loc[2] + 0.855), rot=(0, math.pi * 0.5, 0.15), mat=mat_rim)
    objs.append(bar)
    bar2 = kc.make_cyl(name + '_grate2', 0.010, 0.010, 0.48, segs=6,
                       loc=(loc[0], loc[1], loc[2] + 0.848), rot=(math.pi * 0.5, 0, 0.2), mat=mat_rim)
    objs.append(bar2)
    return objs


def make_kettle(name, loc, mat_body, mat_metal):
    objs = []
    body = kc.make_cyl(name + '_body', 0.105, 0.092, 0.13, segs=14, loc=(loc[0], loc[1], loc[2] + 0.065), mat=mat_body)
    objs.append(body)
    lid = kc.make_cyl(name + '_lid', 0.078, 0.070, 0.018, segs=12, loc=(loc[0], loc[1], loc[2] + 0.138), mat=mat_metal)
    objs.append(lid)
    knob = kc.make_cyl(name + '_knob', 0.016, 0.014, 0.022, segs=8, loc=(loc[0], loc[1], loc[2] + 0.156), mat=mat_metal)
    objs.append(knob)
    spout = kc.make_cyl(name + '_spout', 0.022, 0.014, 0.11, segs=8,
                        loc=(loc[0] + 0.11, loc[1] - 0.01, loc[2] + 0.09),
                        rot=(0.0, 1.15, 0.1), mat=mat_body)
    objs.append(spout)
    # Handle arc
    handle = kc.make_torus(name + '_handle', 0.075, 0.008, 12, 6,
                           loc=(loc[0], loc[1], loc[2] + 0.15), rot=(math.pi * 0.5, 0, 0), mat=mat_metal)
    objs.append(handle)
    return objs


def make_bedroll(name, loc, rot_z, mat):
    objs = []
    bm = bmesh.new()
    # Rolled sleeping bag: capsule along X, slightly flattened.
    segs = 14
    length = 1.15
    radius = 0.16
    rings = 8
    grid = []
    for i in range(rings + 1):
        t = i / rings
        x = -length * 0.5 + length * t
        row = []
        pinch = 1.0
        if t < 0.08:
            pinch = 0.55 + 0.45 * (t / 0.08)
        if t > 0.92:
            pinch = 0.55 + 0.45 * ((1 - t) / 0.08)
        for s in range(segs):
            a = 2 * math.pi * s / segs
            y = math.cos(a) * radius * pinch
            z = math.sin(a) * radius * 0.72 * pinch + radius * 0.72
            # Quilted ridges
            z += 0.008 * math.sin(t * 28.0) * max(0.0, math.sin(a))
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for i in range(rings):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((grid[i][s], grid[i][ns], grid[i + 1][ns], grid[i + 1][s]))
    bm.faces.new(list(reversed(grid[0])))
    bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = mesh_obj(name, bm, mat, smooth=True)
    obj.location = loc
    obj.rotation_euler = (0, 0, rot_z)
    objs.append(obj)
    for sx in (-0.22, 0.24):
        strap = kc.make_torus(name + '_strap', 0.155, 0.012, 12, 6,
                              loc=(loc[0] + sx, loc[1], loc[2] + 0.12),
                              rot=(0, math.pi * 0.5, rot_z), mat=mat)
        objs.append(strap)
    blanket = kc.make_box(name + '_blanket', (0.42, 0.30, 0.045), loc=(loc[0] - 0.05, loc[1] + 0.02, loc[2] + 0.24),
                          rot=(0.05, 0.02, rot_z + 0.15), bevel=0.012, mat=mat)
    objs.append(blanket)
    return objs


def make_pallet_anchor(name, loc, rot, mat):
    return kc.make_pallet(name, loc=loc, rot=rot, mat_wood=mat)



def make_plank_crate(name, size, loc, rot, mat_wood, mat_metal, mat_stencil):
    """Weathered crate built from separate planks, with nail heads and a stencil."""
    wx, wy, wz = size
    objs = []
    gap = 0.012
    thick = 0.022
    objs.append(kc.make_box(name + '_floor', (wx - 0.02, wy - 0.02, 0.02), loc=(0, 0, 0.012), bevel=0.003, mat=mat_wood))
    courses = 3
    plank_h = (wz - 0.04 - gap * (courses - 1)) / courses
    for side, axis in (('front', 'y'), ('back', 'y'), ('left', 'x'), ('right', 'x')):
        for c in range(courses):
            z = 0.03 + plank_h * 0.5 + c * (plank_h + gap)
            if axis == 'y':
                sy = (-wy * 0.5 + thick * 0.5) if side == 'front' else (wy * 0.5 - thick * 0.5)
                objs.append(kc.make_box(name + f'_{side}{c}', (wx - 0.05, thick, plank_h), loc=(0, sy, z), bevel=0.003, mat=mat_wood))
            else:
                sx = (-wx * 0.5 + thick * 0.5) if side == 'left' else (wx * 0.5 - thick * 0.5)
                objs.append(kc.make_box(name + f'_{side}{c}', (thick, wy - 0.05, plank_h), loc=(sx, 0, z), bevel=0.003, mat=mat_wood))
    lid_n = 4
    lid_w = (wy - 0.04 - gap * (lid_n - 1)) / lid_n
    for i in range(lid_n):
        y = -wy * 0.5 + 0.02 + lid_w * 0.5 + i * (lid_w + gap)
        objs.append(kc.make_box(name + f'_lid{i}', (wx - 0.03, lid_w, 0.024), loc=(0, y, wz - 0.012), bevel=0.003, mat=mat_wood))
    post = 0.046
    for sx in (-1, 1):
        for sy in (-1, 1):
            objs.append(kc.make_box(name + '_post', (post, post, wz + 0.01),
                                    loc=(sx * (wx * 0.5 - post * 0.42), sy * (wy * 0.5 - post * 0.42), wz * 0.5),
                                    bevel=0.003, mat=mat_wood))
            if mat_metal:
                for sz in (0.03, wz - 0.03):
                    objs.append(kc.make_box(name + '_strap', (0.07, 0.07, 0.028),
                                            loc=(sx * (wx * 0.5 - 0.028), sy * (wy * 0.5 - 0.028), sz),
                                            bevel=0.002, mat=mat_metal))
    nail_r = 0.007
    for i in range(lid_n):
        y = -wy * 0.5 + 0.02 + lid_w * 0.5 + i * (lid_w + gap)
        for sx in (-wx * 0.38, wx * 0.38):
            objs.append(kc.make_cyl(name + '_nail', nail_r, nail_r * 0.7, 0.008, segs=6,
                                    loc=(sx, y, wz + 0.004), mat=mat_metal or mat_wood))
    for c in range(courses):
        z = 0.03 + plank_h * 0.5 + c * (plank_h + gap)
        for sx in (-wx * 0.40, wx * 0.40):
            objs.append(kc.make_cyl(name + '_nailf', nail_r, nail_r * 0.6, 0.007, segs=6,
                                    loc=(sx, -wy * 0.5 - 0.002, z), rot=(math.pi * 0.5, 0, 0), mat=mat_metal or mat_wood))
    fy = -wy * 0.5 - 0.004
    objs.append(kc.make_box(name + '_st0', (wx * 0.34, 0.006, 0.028), loc=(-wx * 0.02, fy, wz * 0.55), bevel=0.001, mat=mat_stencil))
    objs.append(kc.make_box(name + '_st1', (0.026, 0.006, wz * 0.22), loc=(-wx * 0.16, fy, wz * 0.50), bevel=0.001, mat=mat_stencil))
    objs.append(kc.make_box(name + '_st2', (0.026, 0.006, wz * 0.22), loc=(wx * 0.12, fy, wz * 0.50), bevel=0.001, mat=mat_stencil))
    objs.append(kc.make_box(name + '_st3', (wx * 0.22, 0.006, 0.018), loc=(wx * 0.0, fy, wz * 0.40), bevel=0.001, mat=mat_stencil))
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_split_log(name, loc, rot_z, length, radius, mat_bark, mat_end):
    """Half log for seating: bark ridges on the round side, growth rings on the cut ends."""
    objs = []
    segs = 12
    rings_x = 7
    bm = bmesh.new()
    grid = []
    for i in range(rings_x):
        t = i / (rings_x - 1)
        x = -length * 0.5 + length * t
        row = []
        for sidx in range(segs + 1):
            a = math.pi * sidx / segs
            bark = 1.0 + 0.045 * math.sin(sidx * 2.4 + i * 1.3) + 0.025 * math.sin(sidx * 5.1 - i)
            y = math.cos(a) * radius * bark
            z = -math.sin(a) * radius * 0.92 * bark + radius * 0.92
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for i in range(rings_x - 1):
        for sidx in range(segs):
            bm.faces.new((grid[i][sidx], grid[i][sidx + 1], grid[i + 1][sidx + 1], grid[i + 1][sidx]))
    for i in range(rings_x - 1):
        bm.faces.new((grid[i][0], grid[i + 1][0], grid[i + 1][-1], grid[i][-1]))
    # end caps
    bm.faces.new(list(reversed(grid[0])))
    bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = mesh_obj(name, bm, mat_bark, smooth=False)
    objs.append(body)
    for end, sx in (('a', -length * 0.5 - 0.004), ('b', length * 0.5 + 0.004)):
        for k, rr in enumerate((0.72, 0.46, 0.22)):
            disc = kc.make_cyl(name + f'_ring{end}{k}', radius * rr, radius * rr, 0.01, segs=12,
                               loc=(sx, 0, radius * 0.42),
                               rot=(0, math.pi * 0.5, 0), mat=mat_end)
            disc.scale = (1.0, 1.0, 0.62)
            objs.append(disc)
    xf = Matrix.Translation(loc) @ Euler((0, 0, rot_z), 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_stone_ring(name, loc, mat_stone, mat_brick):
    objs = []
    n = 11
    for i in range(n):
        a = 2 * math.pi * i / n + 0.15
        rad = 0.48 + 0.02 * math.sin(i * 1.7)
        sx = 0.14 + 0.025 * math.sin(i * 2.2)
        sy = 0.11 + 0.02 * math.cos(i * 1.4)
        sz = 0.10 + 0.025 * math.sin(i)
        mat = mat_brick if i % 3 == 0 else mat_stone
        objs.append(kc.make_box(name + f'_{i}', (sx, sy, sz),
                                loc=(loc[0] + math.cos(a) * rad, loc[1] + math.sin(a) * rad, sz * 0.42),
                                rot=(0.05 * math.sin(i), 0.04 * math.cos(i), a), bevel=0.012, mat=mat))
    return objs


def make_charred_logs(name, loc, mat_char):
    objs = []
    specs = [(-0.08, 0.02, 0.4, 0.34), (0.07, -0.03, 1.3, 0.30), (0.0, 0.06, 2.2, 0.28), (-0.02, -0.07, 0.2, 0.26)]
    for i, (ox, oy, ang, length) in enumerate(specs):
        objs.append(kc.make_cyl(name + f'_{i}', 0.032, 0.024, length, segs=7,
                          loc=(loc[0] + ox, loc[1] + oy, loc[2] + 0.08 + 0.025 * (i % 2)),
                          rot=(1.05, 0.15 * (i - 1), ang), mat=mat_char))
    return objs



def make_open_bed(loc, rot_z, mat_bag, mat_blanket, mat_pillow, mat_strap):
    """Unrolled sleeping bag, rumpled check blanket, pillow and strap, readable from above."""
    objs = []

    def sheet(name, nu, nv, length, width, zbase, thick, mat, fold, quilt):
        bm = bmesh.new()
        top, bot = [], []
        for j in range(nv + 1):
            rt, rb = [], []
            v = j / nv
            for i in range(nu + 1):
                u = i / nu
                x = (u - 0.5) * length
                y = (v - 0.5) * width
                taper = 0.90 + 0.10 * math.sin(max(0.0, min(1.0, u)) * math.pi)
                y *= taper
                puff = max(0.0, math.sin(u * math.pi)) * max(0.0, math.sin(v * math.pi))
                z = zbase + thick * (0.35 + 0.65 * puff)
                if quilt:
                    z += 0.014 * math.sin(u * math.pi * 9.0) * puff
                    z += 0.010 * math.sin(v * math.pi * 5.0) * puff
                if fold:
                    z += 0.022 * math.sin(u * math.pi * 3.4 + v * 2.4) * puff
                    z += 0.014 * math.sin(v * math.pi * 2.6 - u * 3.0) * puff
                    # rumpled lifted corner
                    z += 0.035 * math.exp(-((u - 0.18) ** 2 + (v - 0.82) ** 2) * 18.0)
                rt.append(bm.verts.new((x, y, z)))
                rb.append(bm.verts.new((x, y * 0.98, max(0.004, z - thick))))
            top.append(rt)
            bot.append(rb)
        for j in range(nv):
            for i in range(nu):
                bm.faces.new((top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]))
                bm.faces.new((bot[j][i], bot[j + 1][i], bot[j + 1][i + 1], bot[j][i + 1]))
        for i in range(nu):
            bm.faces.new((top[0][i], bot[0][i], bot[0][i + 1], top[0][i + 1]))
            bm.faces.new((top[nv][i], top[nv][i + 1], bot[nv][i + 1], bot[nv][i]))
        for j in range(nv):
            bm.faces.new((top[j][0], top[j + 1][0], bot[j + 1][0], bot[j][0]))
            bm.faces.new((top[j][nu], bot[j][nu], bot[j + 1][nu], top[j + 1][nu]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return mesh_obj(name, bm, mat, smooth=True)

    bag = sheet('sleep_bag', 18, 8, 1.48, 0.64, 0.02, 0.07, mat_bag, False, True)
    objs.append(bag)
    # Blanket covers the foot half and hangs over one side.
    blanket = sheet('bed_blanket', 12, 8, 0.78, 0.78, 0.085, 0.028, mat_blanket, True, False)
    blanket.location = (-0.36, 0.02, 0.0)
    blanket.rotation_euler = (0.0, 0.0, 0.12)
    objs.append(blanket)
    pillow = kc.make_box('bed_pillow', (0.28, 0.40, 0.11), loc=(0.58, 0.0, 0.10),
                         rot=(0.08, -0.04, 0.18), bevel=0.035, mat=mat_pillow)
    objs.append(pillow)
    jacket = kc.make_cyl('bed_jacket', 0.07, 0.065, 0.34, segs=10,
                         loc=(0.46, 0.28, 0.09), rot=(math.pi * 0.5, 0.1, 0.4), mat=mat_pillow)
    objs.append(jacket)
    strap = kc.make_box('bed_strap', (0.045, 0.70, 0.018), loc=(0.18, 0.0, 0.125),
                        rot=(0.0, 0.0, 0.05), bevel=0.004, mat=mat_strap)
    objs.append(strap)
    xf = Matrix.Translation(loc) @ Euler((0, 0, rot_z), 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_folded_blanket(name, loc, rot_z, mat):
    objs = []
    nu, nv = 14, 8
    length, width = 0.95, 0.52
    bm = bmesh.new()
    grid = []
    for j in range(nv + 1):
        row = []
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            x = (u - 0.5) * length
            y = (v - 0.5) * width
            z = 0.02
            z += 0.030 * math.sin(v * math.pi * 4.0 + u * 1.5) * math.sin(u * math.pi)
            z += 0.012 * math.sin(u * math.pi * 3.0 + v * 2.0)
            if v < 0.08 or v > 0.92:
                z += 0.018
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    blanket = mesh_obj(name, bm, mat, smooth=True)
    solid = blanket.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness = 0.016
    bpy.context.view_layer.objects.active = blanket
    blanket.select_set(True)
    bpy.ops.object.modifier_apply(modifier='solid')
    blanket.select_set(False)
    objs.append(blanket)
    roll = kc.make_cyl(name + '_roll', 0.07, 0.065, width * 0.92, segs=12,
                       loc=(-length * 0.48, 0, 0.07), rot=(math.pi * 0.5, 0, 0), mat=mat)
    objs.append(roll)
    xf = Matrix.Translation(loc) @ Euler((0, 0, rot_z), 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs



def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    objs.append(make_tarp(mats['CAMP_TARP']))
    # Rain puddle omitted: from above it read as a hole in the tarp.
    for gi, (gu, gv) in enumerate(((0.02, 0.02), (0.98, 0.02), (0.02, 0.98), (0.98, 0.98), (0.02, 0.55), (0.98, 0.48), (0.5, 0.02))):
        gp = tarp_point(gu, gv)
        objs.append(kc.make_torus(f'grommet_{gi}', 0.028, 0.008, 10, 6, loc=(gp.x, gp.y, gp.z + 0.012), mat=mats['GALV_STEEL']))
    patch_c = tarp_point(0.28, 0.38)
    objs.append(kc.make_box('tarp_patch', (0.28, 0.22, 0.012), loc=(patch_c.x, patch_c.y, patch_c.z + 0.014), rot=(0.35, -0.18, 0.4), bevel=0.004, mat=mats['CAMP_TARP']))
    tear_c = tarp_point(0.72, 0.78)
    objs.append(kc.make_box('tarp_tear', (0.16, 0.07, 0.008), loc=(tear_c.x, tear_c.y - 0.02, tear_c.z - 0.01), rot=(0.9, 0.2, -0.3), bevel=0.002, mat=mats['CAMP_TARP']))
    drip_c = tarp_point(0.52, 0.96)
    objs.append(kc.make_cyl('drip', 0.012, 0.004, 0.07, segs=6, loc=(drip_c.x, drip_c.y, drip_c.z - 0.05), mat=mats['POOL_WATER']))
    objs.append(kc.make_cyl('drip2', 0.010, 0.006, 0.035, segs=6, loc=(drip_c.x + 0.04, drip_c.y + 0.02, drip_c.z - 0.09), mat=mats['POOL_WATER']))

    # Supports: tall pole at back-left, broken fence post at back-right
    objs.extend(make_post('pole', (-1.18, 1.02, 0.0), 1.92, 0.045, mats['WOOD_PLANK'], broken=False, lean=(0.03, -0.02)))
    objs.extend(make_post('fence', (1.12, 1.08, 0.0), 1.68, 0.055, mats['WOOD_PLANK'], broken=True, lean=(-0.05, 0.04)))
    # Short front stake holding the low corner
    objs.extend(make_post('stake', (1.20, -0.52, 0.0), 0.82, 0.032, mats['WOOD_PLANK'], broken=True, lean=(0.06, 0.02)))

    # Split logs used as seating, with bark and end grain
    objs.extend(make_split_log('log_l', (-0.95, -0.82, 0.0), 0.18, 1.15, 0.16, mats['WOOD_PLANK'], mats['WOOD_PLANK']))
    objs.extend(make_split_log('log_l2', (-0.78, -0.48, 0.0), 0.05, 1.05, 0.14, mats['WOOD_PLANK'], mats['WOOD_PLANK']))
    objs.extend(make_split_log('log_r', (0.55, 0.62, 0.0), -0.35, 1.10, 0.15, mats['WOOD_PLANK'], mats['WOOD_PLANK']))

    # Fire barrel, slightly toward the open front
    barrel_loc = (0.22, -0.62, 0.0)
    objs.extend(make_fire_barrel('fire_barrel', barrel_loc, mats['RUST_STEEL'], mats['GALV_STEEL']))
    objs.extend(make_stone_ring('stones', barrel_loc, mats['CONCRETE'], mats['BRICK']))
    objs.extend(make_charred_logs('char', (barrel_loc[0], barrel_loc[1], 0.55), mats['RUBBER']))
    objs.extend(make_kettle('kettle', (barrel_loc[0] + 0.16, barrel_loc[1] + 0.08, 0.86), mats['ENAMEL'], mats['GALV_STEEL']))

    # Unrolled bed in the open front-left, clear of the dark tarp.
    objs.extend(make_open_bed(
        (-0.78, -1.28, 0.0), -0.08,
        mats['SLEEP_BAG'], mats['TARP_BLUE'], mats['POSTER'], mats['ROPE_HEMP']))

    # Crates and jerry can on the right / front
    objs.extend(make_plank_crate('crate_a', size=(0.54, 0.48, 0.44), loc=(1.02, -0.95, 0.0), rot=(0, 0, -0.22),
                                 mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL'], mat_stencil=mats['DARK_INT']))
    objs.extend(make_plank_crate('crate_b', size=(0.42, 0.38, 0.34), loc=(1.22, -0.40, 0.0), rot=(0, 0, 0.38),
                                 mat_wood=mats['WOOD_PLANK'], mat_metal=mats['GALV_STEEL'], mat_stencil=mats['SIGN_CREAM']))
    objs.extend(kc.make_jerrycan('jcan', loc=(-1.22, -0.18, 0.0), rot=(0, 0, 0.5), mat_body=mats['DRUM_OCHRE'], mat_cap=mats['GALV_STEEL']))
    objs.extend(kc.make_coiled_rope('rope_coil', loc=(1.02, -0.95, 0.42), mat_rope=mats['ROPE_HEMP']))

    # Guy ropes from tarp corners to anchors
    corners = {
        'ridge_l': tarp_point(0.0, 0.0),
        'ridge_r': tarp_point(1.0, 0.0),
        'front_l': tarp_point(0.0, 1.0),
        'front_r': tarp_point(1.0, 1.0),
        'mid_l': tarp_point(0.0, 0.55),
        'mid_r': tarp_point(1.0, 0.48),
    }
    anchors = {
        'ridge_l': Vector((-1.18, 1.02, 1.86)),
        'ridge_r': Vector((1.12, 1.08, 1.55)),
        'front_l': Vector((-1.38, -1.22, 0.12)),
        'front_r': Vector((1.20, -0.52, 0.76)),
        'mid_l': Vector((-1.46, -0.35, 0.10)),
        'mid_r': Vector((1.42, 0.35, 0.10)),
    }
    for key, start in corners.items():
        end = anchors[key]
        sag = 0.03 if key.startswith('ridge') else 0.07
        objs.extend(rope_along('guy_' + key, sag_curve(start, end, sag, n=6), 0.011, mats['ROPE_HEMP']))

    # Ground pegs
    for i, p in enumerate([(-1.40, -1.24), (-1.48, -0.32), (1.44, 0.38)]):
        objs.append(kc.make_cyl(f'peg{i}', 0.018, 0.012, 0.16, segs=6, loc=(p[0], p[1], 0.05),
                                rot=(0.25, 0.1 * i, 0), mat=mats['WOOD_PLANK']))

    objs.append(kc.make_weed_clump('w1', loc=(-1.28, 1.22, 0.0), scale=0.7, blades=6, seed=81, mat=mats['MOSS_WEED']))
    objs.append(kc.make_weed_clump('w2', loc=(1.32, -1.15, 0.0), scale=0.65, blades=6, seed=82, mat=mats['MOSS_WEED']))

    objs.append(kc.make_cyl('tin_cup', 0.038, 0.034, 0.07, segs=10, loc=(-0.18, -1.38, 0.035), mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl('tin_food', 0.042, 0.042, 0.09, segs=10, loc=(0.72, -1.12, 0.045), mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl('tin_food2', 0.038, 0.038, 0.08, segs=10, loc=(0.82, -1.05, 0.04), rot=(0, 0, 0.4), mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl('lantern_base', 0.055, 0.06, 0.03, segs=8, loc=(-1.42, -0.62, 0.015), mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl('lantern_glass', 0.042, 0.038, 0.12, segs=8, loc=(-1.42, -0.62, 0.09), mat=mats['ENAMEL']))
    objs.append(kc.make_cyl('lantern_top', 0.05, 0.03, 0.035, segs=8, loc=(-1.42, -0.62, 0.165), mat=mats['RUST_STEEL']))
    objs.append(kc.make_torus('lantern_handle', 0.035, 0.006, 8, 5, loc=(-1.42, -0.62, 0.20), rot=(math.pi * 0.5, 0, 0), mat=mats['GALV_STEEL']))
    objs.append(kc.make_box('map', (0.28, 0.20, 0.006), loc=(0.55, -1.18, 0.004), rot=(0, 0, -0.25), mat=mats['SIGN_CREAM']))
    objs.append(kc.make_cyl('map_stone', 0.045, 0.038, 0.035, segs=7, loc=(0.58, -1.16, 0.02), mat=mats['CONCRETE']))

    bpy.context.view_layer.update()
    for o in objs:
        if o is None:
            continue
        o.location *= 1.25
        o.scale *= 1.25
    return kc.join_and_unwrap(objs, 'starter_camp', island_margin=0.0035, angle_deg=62.0)


def make_smoke_image():
    import numpy as np
    size = 128
    img = bpy.data.images.new('fx_smoke_soft', size, size, alpha=True)
    yy, xx = np.mgrid[0:size, 0:size]
    dx = (xx - 63.5) / 63.5
    dy = (yy - 63.5) / 63.5
    r = np.sqrt(dx * dx + dy * dy)
    alpha = np.clip(1.0 - r, 0.0, 1.0) ** 1.7
    noise = 0.82 + 0.18 * np.sin(dx * 9.0 + dy * 4.0) * np.cos(dy * 7.0 - dx * 3.0)
    alpha *= noise
    px = np.zeros((size, size, 4), dtype=np.float32)
    px[:, :, 0] = 0.72
    px[:, :, 1] = 0.73
    px[:, :, 2] = 0.74
    px[:, :, 3] = alpha
    img.pixels = px.reshape(-1)
    img.pack()
    return img


def build_fx():
    """Fire, embers and smoke are separate so they can glow without baking."""
    for o in list(bpy.data.objects):
        if o.name.startswith('fx_'):
            bpy.data.objects.remove(o, do_unlink=True)

    def emissive(name, color, strength):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        em = nt.nodes.new('ShaderNodeEmission')
        em.inputs['Color'].default_value = (*color, 1)
        em.inputs['Strength'].default_value = strength
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        return mat

    flame_mat = emissive('FX_Flame', (1.0, 0.42, 0.08), 6.0)
    ember_mat = emissive('FX_Ember', (1.0, 0.22, 0.04), 3.5)
    core_mat = emissive('FX_Core', (1.0, 0.78, 0.32), 9.0)
    hole_mat = emissive('FX_Hole', (1.0, 0.32, 0.05), 4.0)

    S = 1.25
    bx, by = 0.22 * S, -0.62 * S
    flames = []
    specs = [
        (0.00, 0.00, 0.06, 0.34, core_mat),
        (0.06, -0.02, 0.045, 0.28, flame_mat),
        (-0.05, 0.03, 0.042, 0.26, flame_mat),
        (0.02, 0.05, 0.036, 0.22, flame_mat),
        (-0.03, -0.05, 0.032, 0.18, flame_mat),
    ]
    rim = 0.84 * S
    for i, (ox, oy, r, h, mat) in enumerate(specs):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r * S, radius2=0.004, depth=h * S)
        obj = mesh_obj(f'fx_flame_{i}', bm, mat, smooth=True)
        obj.location = (bx + ox * S, by + oy * S, rim - 0.04 * S + h * S * 0.42)
        obj.rotation_euler = (0.12 * (i - 2), 0.08 * (i % 3 - 1), i)
        flames.append(obj)

    for i in range(8):
        a = i * 0.8
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=(0.018 + 0.006 * (i % 3)) * S)
        obj = mesh_obj(f'fx_ember_{i}', bm, ember_mat, smooth=True)
        obj.location = (bx + math.cos(a) * 0.12 * S, by + math.sin(a) * 0.11 * S, rim - 0.02 * S)
        flames.append(obj)

    for i, a in enumerate((0.4, 1.3, 2.2, 3.2, 4.3, 5.3)):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.022 * S, radius2=0.022 * S, depth=0.012 * S)
        obj = mesh_obj(f'fx_hole_{i}', bm, hole_mat, smooth=True)
        obj.location = (bx + math.cos(a) * 0.275 * S, by + math.sin(a) * 0.275 * S, 0.16 * S)
        obj.rotation_euler = (math.pi * 0.5, 0, a + math.pi * 0.5)
        flames.append(obj)

    smoke_img = make_smoke_image()
    smoke_mat = bpy.data.materials.new('FX_Smoke')
    smoke_mat.use_nodes = True
    smoke_mat.blend_method = 'BLEND'
    nt = smoke_mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = smoke_img
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    bsdf.inputs['Roughness'].default_value = 1.0

    for i, (ox, oy, z, size) in enumerate([
        (0.00, -0.02, 1.18, 0.28),
        (0.05, -0.10, 1.42, 0.40),
        (-0.02, -0.20, 1.68, 0.52),
        (0.06, -0.32, 1.96, 0.64),
    ]):
        bm = bmesh.new()
        h = size * 0.5 * S
        verts = [
            bm.verts.new((-h, 0, -h)),
            bm.verts.new((h, 0, -h)),
            bm.verts.new((h, 0, h)),
            bm.verts.new((-h, 0, h)),
        ]
        bm.faces.new(verts)
        bm.faces.ensure_lookup_table()
        uv = bm.loops.layers.uv.new()
        uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
        for loop, co in zip(bm.faces[0].loops, uvs):
            loop[uv].uv = co
        obj = mesh_obj(f'fx_smoke_{i}', bm, smoke_mat, smooth=False)
        obj.location = (bx + ox * S, by + oy * S, z * S)
        flames.append(obj)

    # faint steam above the kettle
    bm = bmesh.new()
    h = 0.10 * S
    verts = [
        bm.verts.new((-h, 0, -h)),
        bm.verts.new((h, 0, -h)),
        bm.verts.new((h, 0, h)),
        bm.verts.new((-h, 0, h)),
    ]
    bm.faces.new(verts)
    bm.faces.ensure_lookup_table()
    uv = bm.loops.layers.uv.new()
    for loop, co in zip(bm.faces[0].loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv].uv = co
    steam = mesh_obj('fx_smoke_steam', bm, smoke_mat, smooth=False)
    steam.location = (bx, by, 1.12 * S)
    flames.append(steam)
    return flames


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0]
    if stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=48)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        print('BAKE DONE', len(obj.data.polygons))
    elif stage == 'preview':
        kc.reset_scene()
        obj = build_geometry()
        build_fx()
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'preview.blend'))
        print('PREVIEW', len(obj.data.polygons))


if __name__ == '__main__':
    main()
