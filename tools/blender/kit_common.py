"""Shared Blender 4.2 + Cycles CPU helpers for Fang City reusable 3D asset kit."""
import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler



MAT_IDS = {
    'CONT_RED':     (220,  40,  30),
    'CONT_TEAL':    ( 35, 145, 155),
    'CONT_MUSTARD': (215, 165,  45),
    'CONT_NAVY':    ( 40,  65, 115),
    'RUST_STEEL':   (140,  70,  20),
    'GALV_STEEL':   (180, 195, 210),
    'BRICK':        (180,  60,  40),
    'RENDER_WALL':  (205, 195, 175),
    'CONCRETE':     (160, 160, 155),
    'STONE_TRIM':   (210, 200, 175),
    'WOOD_PLANK':   (190, 140,  80),
    'TARP_BLUE':    ( 45,  95, 160),
    'RUBBER':       ( 35,  35,  40),
    'DRUM_TEAL':    ( 40, 130, 145),
    'DRUM_OCHRE':   (195, 110,  35),
    'SIGN_CREAM':   (235, 225, 195),
    'ROOF_METAL':   (105, 110, 118),
    'BRASS_GOLD':   (220, 180,  50),
    'ROPE_HEMP':    (195, 170, 120),
    'MOSS_WEED':    ( 55, 125,  45),
    'DARK_INT':     ( 18,  20,  24),
    'POSTER':       (240, 200, 150),
    'BOAT_BOTTOM':  (165,  45,  35),
    'BOAT_UPPER':   (225, 228, 215),
    'TUG_HULL':     ( 55,  62,  72),
    'BUOY_ORANGE':  (235, 105,  30),
    'CAMP_TARP':    ( 22,  92,  58),
    'SLEEP_BAG':    ( 72,  58,  96),
    'POOL_WATER':   ( 16,  42,  78),
    'ENAMEL':       ( 92, 108,  98),
}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    return scene


def get_or_create_mat_id(name, rgb):
    """Create a flat Emission material with an exact RGB ID colour for MatID baking."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    em.inputs['Strength'].default_value = 1.0
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, bevel_segs=1, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=bevel_segs,
            profile=0.5,
            affect='EDGES',
            clamp_overlap=True,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    if mat:
        assign_mat(obj, mat)
    return obj


def make_cyl(name, r1, r2, depth, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, mat=None, cap_ends=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap_ends,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=depth,
    )
    if bevel > 0.0 and cap_ends:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(
            bm, geom=cap_edges, offset=bevel, segments=2, profile=0.5,
            affect='EDGES', clamp_overlap=True
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for p in obj.data.polygons:
        p.use_smooth = True
    if mat:
        assign_mat(obj, mat)
    return obj


def make_torus(name, major_r, minor_r, major_segs=20, minor_segs=10, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bm = bmesh.new()
    verts_grid = []
    for i in range(major_segs):
        theta = 2.0 * math.pi * i / major_segs
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(minor_segs):
            phi = 2.0 * math.pi * j / minor_segs
            cp, sp = math.cos(phi), math.sin(phi)
            r = major_r + minor_r * cp
            v = bm.verts.new((r * ct, r * st, minor_r * sp))
            ring.append(v)
        verts_grid.append(ring)
    for i in range(major_segs):
        ni = (i + 1) % major_segs
        for j in range(minor_segs):
            nj = (j + 1) % minor_segs
            bm.faces.new((
                verts_grid[i][j],
                verts_grid[ni][j],
                verts_grid[ni][nj],
                verts_grid[i][nj],
            ))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for p in obj.data.polygons:
        p.use_smooth = True
    if mat:
        assign_mat(obj, mat)
    return obj


def make_corrugated_panel(
    name, length, height, depth=0.045, waves=14, thickness=0.018,
    loc=(0, 0, 0), rot=(0, 0, 0), mat=None, dent_fn=None
):
    """Build a real 3D trapezoidal-wave corrugated sheet along local X (length) and Z (height),
    with corrugation protruding along +Y (depth) and thickness along -Y."""
    bm = bmesh.new()
    # Profile points along X: 4 points per wave (flat low, slope up, flat high, slope down)
    xs = []
    ys = []
    step = length / waves
    for i in range(waves):
        x0 = -length * 0.5 + i * step
        xs.extend([x0 + 0.00 * step, x0 + 0.22 * step, x0 + 0.34 * step, x0 + 0.66 * step, x0 + 0.78 * step])
        ys.extend([0.0, 0.0, depth, depth, 0.0])
    xs.append(length * 0.5)
    ys.append(0.0)

    z_steps = 3  # allow subtle vertical denting while staying <15k tris
    zs = [-height * 0.5 + height * (k / z_steps) for k in range(z_steps + 1)]

    front_grid = []
    back_grid = []
    for k, z in enumerate(zs):
        frow, brow = [], []
        for x, y in zip(xs, ys):
            dy = dent_fn(x, z) if dent_fn else 0.0
            frow.append(bm.verts.new((x, y + dy, z)))
            brow.append(bm.verts.new((x, y + dy - thickness, z)))
        front_grid.append(frow)
        back_grid.append(brow)

    nx = len(xs)
    for k in range(z_steps):
        for i in range(nx - 1):
            bm.faces.new((front_grid[k][i], front_grid[k][i+1], front_grid[k+1][i+1], front_grid[k+1][i]))
            bm.faces.new((back_grid[k][i], back_grid[k+1][i], back_grid[k+1][i+1], back_grid[k][i+1]))
    # Cap top and bottom edges
    for i in range(nx - 1):
        bm.faces.new((front_grid[0][i], back_grid[0][i], back_grid[0][i+1], front_grid[0][i+1]))
        bm.faces.new((front_grid[-1][i], front_grid[-1][i+1], back_grid[-1][i+1], back_grid[-1][i]))
    # Cap left and right edges
    for k in range(z_steps):
        bm.faces.new((front_grid[k][0], front_grid[k+1][0], back_grid[k+1][0], back_grid[k][0]))
        bm.faces.new((front_grid[k][-1], back_grid[k][-1], back_grid[k+1][-1], front_grid[k+1][-1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    if mat:
        assign_mat(obj, mat)
    return obj


def make_oil_drum(name, loc=(0, 0, 0), rot=(0, 0, 0), mat_body=None, mat_rim=None, dent=True):
    """Detailed 55-gallon steel oil drum with rolling hoops, chime rims, bung plugs, and subtle dent."""
    objs = []
    # Main cylinder with 18 segs and vertical rings so we can dent it
    bm = bmesh.new()
    segs = 18
    z_rings = [0.0, 0.03, 0.25, 0.29, 0.33, 0.54, 0.58, 0.62, 0.83, 0.86]
    r_rings = [0.268, 0.260, 0.260, 0.278, 0.260, 0.260, 0.278, 0.260, 0.260, 0.268]
    grid = []
    for zi, (z, r) in enumerate(zip(z_rings, r_rings)):
        row = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            rr = r
            if dent and 2 <= zi <= 7:
                # Subtle organic dent on one side
                da = abs(((a - 1.1 + math.pi) % (2 * math.pi)) - math.pi)
                if da < 0.7:
                    rr -= 0.018 * math.cos(da / 0.7 * math.pi * 0.5) * math.sin((zi - 1) / 7.0 * math.pi)
            row.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        grid.append(row)
    for zi in range(len(z_rings) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((grid[zi][s], grid[zi][ns], grid[zi+1][ns], grid[zi+1][s]))
    # Recessed top lid + bottom
    top_in = [bm.verts.new((0.246 * math.cos(2*math.pi*s/segs), 0.246 * math.sin(2*math.pi*s/segs), 0.835)) for s in range(segs)]
    for s in range(segs):
        ns = (s + 1) % segs
        bm.faces.new((grid[-1][s], grid[-1][ns], top_in[ns], top_in[s]))
    bm.faces.new(top_in)
    bm.faces.new(list(reversed(grid[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_body")
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new(name + "_body", mesh)
    bpy.context.collection.objects.link(body)
    body.location = loc
    body.rotation_euler = rot
    for p in body.data.polygons:
        p.use_smooth = True
    if mat_body:
        assign_mat(body, mat_body)
    objs.append(body)

    # 2 bung plugs on top lid (transformed with drum rotation so tipped drums keep plugs on lid!)
    xf_d = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for bx, by, br in [(0.11, 0.08, 0.028), (-0.12, -0.06, 0.018)]:
        p = make_cyl(name + "_bung", br, br, 0.022, segs=8, loc=(bx, by, 0.846), mat=mat_rim or mat_body)
        p.matrix_world = xf_d @ p.matrix_world
        objs.append(p)
    return objs


def make_wooden_crate(name, size=(0.64, 0.58, 0.52), loc=(0, 0, 0), rot=(0, 0, 0), mat_wood=None, mat_metal=None):
    """Slatted wooden cargo crate with frame battens, diagonal brace, and steel corner straps."""
    wx, wy, wz = size
    objs = []
    # Core inner box slightly recessed
    objs.append(make_box(name + "_core", (wx - 0.05, wy - 0.05, wz - 0.05),
                         loc=(0, 0, wz * 0.5), bevel=0.005, mat=mat_wood))
    # Top/bottom perimeter frame rails
    t = 0.035
    w_rail = 0.065
    for sz in [w_rail * 0.5, wz - w_rail * 0.5]:
        for sy in [-wy * 0.5 + t * 0.5, wy * 0.5 - t * 0.5]:
            objs.append(make_box(name + "_rx", (wx, t, w_rail), loc=(0, sy, sz), bevel=0.004, mat=mat_wood))
        for sx in [-wx * 0.5 + t * 0.5, wx * 0.5 - t * 0.5]:
            objs.append(make_box(name + "_ry", (t, wy, w_rail), loc=(sx, 0, sz), bevel=0.004, mat=mat_wood))
    # 4 vertical corner battens
    for sx in [-1, 1]:
        for sy in [-1, 1]:
            objs.append(make_box(name + "_vc", (w_rail, w_rail, wz),
                                 loc=(sx * (wx * 0.5 - w_rail * 0.5), sy * (wy * 0.5 - w_rail * 0.5), wz * 0.5),
                                 bevel=0.004, mat=mat_wood))
            # Corner steel brackets
            if mat_metal:
                for sz in [0.025, wz - 0.025]:
                    objs.append(make_box(name + "_br", (0.08, 0.08, 0.04),
                                         loc=(sx * (wx * 0.5 - 0.035), sy * (wy * 0.5 - 0.035), sz),
                                         bevel=0.003, mat=mat_metal))
    # Diagonal braces on front/back faces
    diag_len = math.hypot(wx - 0.14, wz - 0.14)
    diag_ang = math.atan2(wz - 0.14, wx - 0.14)
    for sy in [-wy * 0.5 + 0.018, wy * 0.5 - 0.018]:
        objs.append(make_box(name + "_diag", (diag_len, 0.028, 0.055),
                             loc=(0, sy, wz * 0.5), rot=(0, -diag_ang, 0), bevel=0.003, mat=mat_wood))

    # Transform all crate parts into world loc/rot
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_weed_clump(name, loc=(0, 0, 0), scale=1.0, blades=9, seed=1, mat=None):
    """Natural crossed tuft of weed/grass blades (no dodecahedron blobs)."""
    import random
    rng = random.Random(seed)
    bm = bmesh.new()
    for i in range(blades):
        ang = (2.0 * math.pi * i / blades) + rng.uniform(-0.25, 0.25)
        h = rng.uniform(0.14, 0.34) * scale
        w = rng.uniform(0.022, 0.042) * scale
        lean = rng.uniform(0.05, 0.18) * scale
        ca, sa = math.cos(ang), math.sin(ang)
        px, py = -sa * w * 0.5, ca * w * 0.5
        v0 = bm.verts.new((px, py, 0.0))
        v1 = bm.verts.new((-px, -py, 0.0))
        v2 = bm.verts.new((-px * 0.65 + ca * lean * 0.5, -py * 0.65 + sa * lean * 0.5, h * 0.55))
        v3 = bm.verts.new(( px * 0.65 + ca * lean * 0.5,  py * 0.65 + sa * lean * 0.5, h * 0.55))
        v4 = bm.verts.new((ca * lean, sa * lean, h))
        bm.faces.new((v0, v1, v2, v3))
        bm.faces.new((v3, v2, v4))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if mat:
        assign_mat(obj, mat)
    return obj


def remove_coplanar_overlaps(objs):
    """Trim duplicate, same-facing coplanar surfaces before joining and unwrapping."""
    import collections
    import numpy as np

    bpy.context.view_layer.update()
    groups = collections.defaultdict(list)
    bms = {}

    def clean(poly):
        out = []
        for p in poly:
            if not out or np.linalg.norm(p - out[-1]) > 1e-6:
                out.append(p)
        if len(out) > 1 and np.linalg.norm(out[0] - out[-1]) <= 1e-6:
            out.pop()
        return out

    def area3(poly):
        if len(poly) < 3:
            return 0.0
        v = np.zeros(3)
        for i in range(1, len(poly) - 1):
            v += np.cross(poly[i] - poly[0], poly[i + 1] - poly[0])
        return float(np.linalg.norm(v) * 0.5)

    for oi, o in enumerate(objs):
        if o.data.users > 1:
            o.data = o.data.copy()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bms[oi] = bm
        bad = []
        for f in bm.faces:
            if len(f.verts) <= 3:
                continue
            pts = [v.co for v in f.verts]
            f.normal_update()
            n = f.normal
            planar = all(abs((p - pts[0]).dot(n)) < 1e-5 for p in pts)
            convex = all(
                (pts[(i + 1) % len(pts)] - pts[i]).cross(
                    pts[(i + 2) % len(pts)] - pts[(i + 1) % len(pts)]
                ).dot(n) >= -1e-7
                for i in range(len(pts))
            )
            if not planar or not convex:
                bad.append(f)
        if bad:
            bmesh.ops.triangulate(bm, faces=bad)
        bm.faces.ensure_lookup_table()
        bm.faces.index_update()
        bm.normal_update()
        M = o.matrix_world
        N = M.to_3x3().inverted().transposed()
        flip = -1.0 if M.to_3x3().determinant() < 0 else 1.0
        for f in bm.faces:
            if len(f.verts) < 3 or f.calc_area() < 1e-8:
                continue
            n = np.array((N @ f.normal).normalized(), dtype=np.float64) * flip
            vs = np.array([list(M @ v.co) for v in f.verts], dtype=np.float64)
            # Faces resting on the ground are never visible in the game.
            if n[2] < -0.999 and vs[:, 2].max() <= 0.001:
                continue
            d = float(n @ vs[0])
            axis = int(np.argmax(np.abs(n)))
            rec = dict(oi=oi, fi=f.index, n=n, d=d, vs=vs,
                       lo=vs.min(axis=0), hi=vs.max(axis=0))
            groups[(axis, 1 if n[axis] >= 0 else -1)].append(rec)

    cutters = collections.defaultdict(list)

    def split(poly, origin, axis_n):
        inside, outside = [], []
        if not poly:
            return inside, outside
        prev = poly[-1]
        dp = float((prev - origin) @ axis_n)
        for cur in poly:
            dc = float((cur - origin) @ axis_n)
            if (dp >= -1e-8) != (dc >= -1e-8):
                t = dp / (dp - dc)
                hit = prev + t * (cur - prev)
                inside.append(hit)
                outside.append(hit)
            if dc >= -1e-8:
                inside.append(cur)
            if dc < -1e-8:
                outside.append(cur)
            prev, dp = cur, dc
        return clean(inside), clean(outside)

    def edges(B):
        result = []
        vs = B['vs']
        for i in range(len(vs)):
            e = vs[(i + 1) % len(vs)] - vs[i]
            length = np.linalg.norm(e)
            if length < 1e-8:
                continue
            inward = np.cross(B['n'], e / length)
            result.append((vs[i], inward))
        return result

    for ids in groups.values():
        ids.sort(key=lambda r: r['d'])
        for ai, A in enumerate(ids):
            for bi in range(ai + 1, len(ids)):
                B = ids[bi]
                if B['d'] - A['d'] > 0.0008:
                    break
                if A['oi'] == B['oi']:
                    continue
                if float(A['n'] @ B['n']) < 0.9999:
                    continue
                if np.any(A['lo'] >= B['hi'] - 1e-6) or np.any(B['lo'] >= A['hi'] - 1e-6):
                    # Bounding boxes of axis-aligned faces share one flat axis.
                    if np.any(A['lo'] > B['hi'] + 1e-6) or np.any(B['lo'] > A['hi'] + 1e-6):
                        continue
                low, high = (A, B) if A['oi'] < B['oi'] else (B, A)
                if np.max(np.abs((high['vs'] - low['vs'][0]) @ low['n'])) > 0.0005:
                    continue
                inter = [p.copy() for p in low['vs']]
                for origin, inward in edges(high):
                    inter, _ = split(inter, origin, inward)
                    if len(inter) < 3:
                        break
                if area3(inter) > 0.00002:
                    cutters[(low['oi'], low['fi'])].append(high)

    removed = 0.0
    changed = collections.defaultdict(list)
    for (oi, fi), bs in cutters.items():
        changed[oi].append((fi, bs))

    for oi, items in changed.items():
        o = objs[oi]
        bm = bms[oi]
        M = o.matrix_world
        inv = M.inverted()
        tag = bm.faces.layers.int.new('_overlap_source')
        bm.faces.ensure_lookup_table()
        source_faces = [(bm.faces[fi], bs) for fi, bs in items]
        vertex_map = {}

        def key(co):
            return tuple(round(float(c), 6) for c in co)

        for v in bm.verts:
            vertex_map.setdefault(key(v.co), v)

        for source_id, (f, bs) in enumerate(source_faces, 1):
            original = [np.array(list(M @ v.co), dtype=np.float64) for v in f.verts]
            pieces = [original]
            for B in sorted(bs, key=lambda r: -r['oi']):
                next_pieces = []
                be = edges(B)
                for piece in pieces:
                    inter = piece
                    for origin, inward in be:
                        inter, _ = split(inter, origin, inward)
                        if len(inter) < 3:
                            break
                    if area3(inter) < 1e-8:
                        next_pieces.append(piece)
                        continue
                    remaining = piece
                    for origin, inward in be:
                        remaining, outside = split(remaining, origin, inward)
                        if area3(outside) > 1e-9:
                            next_pieces.append(outside)
                        if len(remaining) < 3:
                            break
                pieces = next_pieces
            removed += max(0.0, area3(original) - sum(area3(p) for p in pieces))
            mat_index, smooth = f.material_index, f.smooth
            bm.faces.remove(f)
            for piece in pieces:
                verts = []
                for p in piece:
                    co = inv @ Vector(tuple(float(c) for c in p))
                    k = key(co)
                    v = vertex_map.get(k)
                    if v is None or not v.is_valid:
                        v = bm.verts.new(co)
                        vertex_map[k] = v
                    if not verts or verts[-1] != v:
                        verts.append(v)
                if len(verts) > 1 and verts[0] == verts[-1]:
                    verts.pop()
                if len(verts) < 3 or len(set(verts)) != len(verts):
                    continue
                if bm.faces.get(verts) is not None:
                    continue
                try:
                    nf = bm.faces.new(verts)
                except ValueError:
                    continue
                nf.material_index = mat_index
                nf.smooth = smooth
                nf[tag] = source_id

        # Merge fragments of the same original face where possible to limit triangles.
        internal = [
            e for e in bm.edges
            if len(e.link_faces) == 2
            and e.link_faces[0][tag] != 0
            and e.link_faces[0][tag] == e.link_faces[1][tag]
        ]
        if internal:
            bmesh.ops.dissolve_limit(
                bm, angle_limit=0.001, verts=[], edges=internal,
                delimit={'MATERIAL'}
            )
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context='VERTS')
        bm.faces.layers.int.remove(tag)
        bm.normal_update()
        bm.to_mesh(o.data)
        o.data.update()

    for bm in bms.values():
        bm.free()
    print(f"[kit_common] Removed coplanar overlap: {len(cutters)} faces, {removed:.4f} square units", flush=True)


def join_and_unwrap(objs, name, island_margin=0.004, angle_deg=60.0):
    """Join objects into one mesh, apply transforms, triangulate, and Smart UV Project."""
    bpy.ops.object.select_all(action='DESELECT')
    valid = [o for o in objs if o and o.type == 'MESH']
    for o in valid:
        o.select_set(True)
    bpy.context.view_layer.objects.active = valid[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    remove_coplanar_overlaps(valid)
    if len(valid) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    obj.data.name = name + "_mesh"

    # Weighted normals / clean shading for hard surfaces with auto-smooth angle
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0004)
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(angle_deg),
        island_margin=island_margin,
        area_weight=0.25,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    bpy.ops.object.mode_set(mode='OBJECT')

    tris = len(obj.data.polygons)
    print(f"[kit_common] Joined '{name}': {len(obj.data.vertices)} verts, {tris} tris, {len(obj.data.materials)} mat slots")
    return obj


def _make_bake_img(name, size, is_data=True):
    if name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name, width=size, height=size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    return img


def _set_active_bake_image_on_all_mats(obj, img):
    for slot in obj.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        node = nt.nodes.get('_BAKE_TARGET_')
        if node is None:
            node = nt.nodes.new('ShaderNodeTexImage')
            node.name = '_BAKE_TARGET_'
        node.image = img
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node


def bake_utility_maps(obj, out_dir, tex_size=2048, ao_samples=48):
    """Bake 5 aligned UV maps in Cycles CPU: AO, Curvature, MatID, Object-Pos, Object-Normal."""
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = 'Raw'
    scene.view_settings.look = 'None'
    scene.render.bake.margin = 32
    scene.render.bake.margin_type = 'ADJACENT_FACES'
    scene.render.bake.use_clear = True

    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    # Compute bounding box for normalized position baking
    bbox = [Vector(c) for c in obj.bound_box]
    bmin = Vector((min(v.x for v in bbox), min(v.y for v in bbox), min(v.z for v in bbox)))
    bmax = Vector((max(v.x for v in bbox), max(v.y for v in bbox), max(v.z for v in bbox)))
    bsize = Vector((max(1e-4, bmax.x - bmin.x), max(1e-4, bmax.y - bmin.y), max(1e-4, bmax.z - bmin.z)))
    meta = {
        'bmin': [bmin.x, bmin.y, bmin.z],
        'bmax': [bmax.x, bmax.y, bmax.z],
        'bsize': [bsize.x, bsize.y, bsize.z],
        'tris': len(obj.data.polygons),
    }

    # 1. Bake MatID (using existing flat Emission material slots)
    scene.cycles.samples = 1
    img_matid = _make_bake_img('bake_matid', tex_size, is_data=True)
    _set_active_bake_image_on_all_mats(obj, img_matid)
    bpy.ops.object.bake(type='EMIT')
    p_matid = os.path.join(out_dir, 'bake_matid.png')
    img_matid.filepath_raw = p_matid
    img_matid.file_format = 'PNG'
    img_matid.save()
    print("[kit_common] Baked MatID")

    # Save original material slots, swap temporarily to single utility material for AO/Curv/Pos/Nrm
    orig_mats = [s.material for s in obj.material_slots]
    orig_poly_mats = [p.material_index for p in obj.data.polygons]

    util_mat = bpy.data.materials.new('_UTIL_BAKE_')
    util_mat.use_nodes = True
    obj.data.materials.clear()
    obj.data.materials.append(util_mat)

    def _run_emit_bake(build_graph_fn, img_name, out_name, samples=1, is_data=True):
        scene.cycles.samples = samples
        nt = util_mat.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        em = nt.nodes.new('ShaderNodeEmission')
        nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
        build_graph_fn(nt, em)
        img = _make_bake_img(img_name, tex_size, is_data=is_data)
        tex_node = nt.nodes.new('ShaderNodeTexImage')
        tex_node.image = img
        for n in nt.nodes:
            n.select = False
        tex_node.select = True
        nt.nodes.active = tex_node
        bpy.ops.object.bake(type='EMIT')
        path = os.path.join(out_dir, out_name)
        img.filepath_raw = path
        img.file_format = 'PNG'
        img.save()
        return path

    # 2. Bake Ambient Occlusion (Cycles ShaderNodeAmbientOcclusion, ray distance 0.65m)
    def graph_ao(nt, em):
        ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 16
        ao.inputs['Distance'].default_value = 0.70
        nt.links.new(ao.outputs['AO'], em.inputs['Color'])

    _run_emit_bake(graph_ao, 'bake_ao', 'bake_ao.png', samples=max(16, ao_samples // 2), is_data=True)
    print("[kit_common] Baked AO")

    # 3. Bake Curvature / Edge-Wear mask (dot(Normal, BevelNormal) + Pointiness)
    def graph_curv(nt, em):
        geom = nt.nodes.new('ShaderNodeNewGeometry')
        bev = nt.nodes.new('ShaderNodeBevel')
        bev.samples = 8
        bev.inputs['Radius'].default_value = 0.045
        dot = nt.nodes.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        nt.links.new(geom.outputs['Normal'], dot.inputs[0])
        nt.links.new(bev.outputs['Normal'], dot.inputs[1])
        # edge = clamp((1 - dot) * 6.0)
        sub = nt.nodes.new('ShaderNodeMath')
        sub.operation = 'SUBTRACT'
        sub.inputs[0].default_value = 1.0
        nt.links.new(dot.outputs['Value'], sub.inputs[1])
        mul = nt.nodes.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = 7.0
        mul.use_clamp = True
        nt.links.new(sub.outputs['Value'], mul.inputs[0])
        # Combine with Pointiness into RGB: R = bevel edge mask, G = pointiness, B = 0
        comb = nt.nodes.new('ShaderNodeCombineColor')
        nt.links.new(mul.outputs['Value'], comb.inputs['Red'])
        nt.links.new(geom.outputs['Pointiness'], comb.inputs['Green'])
        nt.links.new(comb.outputs['Color'], em.inputs['Color'])

    _run_emit_bake(graph_curv, 'bake_curv', 'bake_curv.png', samples=8, is_data=True)
    print("[kit_common] Baked Curvature")

    # 4. Bake normalized Object Position (X, Y, Z) -> [0..1]
    def graph_pos(nt, em):
        geom = nt.nodes.new('ShaderNodeNewGeometry')
        sub = nt.nodes.new('ShaderNodeVectorMath')
        sub.operation = 'SUBTRACT'
        sub.inputs[1].default_value = (bmin.x, bmin.y, bmin.z)
        div = nt.nodes.new('ShaderNodeVectorMath')
        div.operation = 'DIVIDE'
        div.inputs[1].default_value = (bsize.x, bsize.y, bsize.z)
        nt.links.new(geom.outputs['Position'], sub.inputs[0])
        nt.links.new(sub.outputs['Vector'], div.inputs[0])
        nt.links.new(div.outputs['Vector'], em.inputs['Color'])

    _run_emit_bake(graph_pos, 'bake_pos', 'bake_pos.png', samples=1, is_data=True)
    print("[kit_common] Baked Position")

    # 5. Bake Object-Space Normal (Nx, Ny, Nz) * 0.5 + 0.5 -> [0..1]
    def graph_nrm(nt, em):
        geom = nt.nodes.new('ShaderNodeNewGeometry')
        mul = nt.nodes.new('ShaderNodeVectorMath')
        mul.operation = 'MULTIPLY_ADD'
        mul.inputs[1].default_value = (0.5, 0.5, 0.5)
        mul.inputs[2].default_value = (0.5, 0.5, 0.5)
        nt.links.new(geom.outputs['Normal'], mul.inputs[0])
        nt.links.new(mul.outputs['Vector'], em.inputs['Color'])

    _run_emit_bake(graph_nrm, 'bake_nrm', 'bake_nrm.png', samples=1, is_data=True)
    print("[kit_common] Baked Normal")

    # Restore original materials just in case
    obj.data.materials.clear()
    for m in orig_mats:
        obj.data.materials.append(m)
    for p, mi in zip(obj.data.polygons, orig_poly_mats):
        p.material_index = mi

    import json
    with open(os.path.join(out_dir, 'bake_meta.json'), 'w') as f:
        json.dump(meta, f, indent=2)
    return meta


def apply_final_pbr_and_export(obj, asset_name, albedo_path, normal_path, orm_path, glb_path, blend_path):
    """Apply final 3-map PBR material (Albedo, Normal, ORM) and export GLB + .blend."""
    mat = bpy.data.materials.new(name=asset_name + "_PBR")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    # Albedo
    img_alb = bpy.data.images.load(albedo_path, check_existing=True)
    img_alb.colorspace_settings.name = 'sRGB'
    tex_alb = nt.nodes.new('ShaderNodeTexImage')
    tex_alb.image = img_alb
    nt.links.new(tex_alb.outputs['Color'], bsdf.inputs['Base Color'])

    # Normal
    img_nrm = bpy.data.images.load(normal_path, check_existing=True)
    img_nrm.colorspace_settings.name = 'Non-Color'
    tex_nrm = nt.nodes.new('ShaderNodeTexImage')
    tex_nrm.image = img_nrm
    nrm_node = nt.nodes.new('ShaderNodeNormalMap')
    nrm_node.inputs['Strength'].default_value = 1.0
    nt.links.new(tex_nrm.outputs['Color'], nrm_node.inputs['Color'])
    nt.links.new(nrm_node.outputs['Normal'], bsdf.inputs['Normal'])

    # ORM (R=AO, G=Roughness, B=Metallic)
    img_orm = bpy.data.images.load(orm_path, check_existing=True)
    img_orm.colorspace_settings.name = 'Non-Color'
    tex_orm = nt.nodes.new('ShaderNodeTexImage')
    tex_orm.image = img_orm
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tex_orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

    # Wire R channel to glTF Material Output Occlusion so GLB exports occlusionTexture!
    gltf_group = bpy.data.node_groups.get('glTF Material Output')
    if gltf_group is None:
        gltf_group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        gltf_group.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gltf_node = nt.nodes.new('ShaderNodeGroup')
    gltf_node.node_tree = gltf_group
    nt.links.new(sep.outputs['Red'], gltf_node.inputs['Occlusion'])

    obj.data.materials.clear()
    obj.data.materials.append(mat)

    # Save .blend source
    os.makedirs(os.path.dirname(blend_path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"[kit_common] Saved blend: {blend_path}")

    # Export GLB with embedded WebP textures
    os.makedirs(os.path.dirname(glb_path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=80,
        export_draco_mesh_compression_enable=False,
    )
    sz = os.path.getsize(glb_path)
    print(f"[kit_common] Exported GLB: {glb_path} ({sz / 1024:.1f} KB, {len(obj.data.polygons)} tris)")
    return mat


def render_beauty_shot(obj, out_png, cam_loc=(5.8, -5.8, 4.4), target=(0.0, 0.0, 1.0), lens=48.0, res=(1280, 960), samples=64):
    """Render a crisp Hyper3D-style studio Cycles beauty shot of the asset."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'

    world = bpy.data.worlds.new('BeautyWorld')
    scene.world = world
    world.use_nodes = True
    wn = world.node_tree.nodes
    wn.clear()
    wout = wn.new('ShaderNodeOutputWorld')
    wbg = wn.new('ShaderNodeBackground')
    wbg.inputs['Color'].default_value = (0.14, 0.16, 0.19, 1.0)
    wbg.inputs['Strength'].default_value = 0.85
    world.node_tree.links.new(wbg.outputs['Background'], wout.inputs['Surface'])

    bpy.ops.mesh.primitive_plane_add(size=30.0, location=(0, 0, -0.002))
    ground = bpy.context.active_object
    gmat = bpy.data.materials.new('StudioGround')
    gmat.use_nodes = True
    bsdf = gmat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.09, 0.10, 0.115, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.62
    ground.data.materials.append(gmat)

    def add_area(name, loc, aim, energy, size, color):
        ld = bpy.data.lights.new(name, type='AREA')
        ld.energy = energy
        ld.size = size
        ld.color = color
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        direction = Vector(aim) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        return lo

    add_area('KeyLight', (7.5, -6.5, 9.0), target, 2400.0, 4.0, (1.0, 0.96, 0.90))
    add_area('FillLight', (-7.0, -5.0, 5.5), target, 900.0, 6.0, (0.76, 0.85, 1.0))
    add_area('RimLight', (-5.0, 7.5, 6.0), target, 1200.0, 3.5, (0.85, 0.92, 1.0))

    cam_data = bpy.data.cameras.new('BeautyCam')
    cam_data.lens = lens
    cam_obj = bpy.data.objects.new('BeautyCam', cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = cam_loc
    direction = Vector(target) - Vector(cam_loc)
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam_obj

    os.makedirs(os.path.dirname(out_png), exist_ok=True)
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"[kit_common] Rendered beauty shot: {out_png}")


def make_pallet(name, loc=(0, 0, 0), rot=(0, 0, 0), mat_wood=None):
    """Authentic 3D timber Euro-pallet with 3 stringers and 5 deck slats."""
    objs = []
    for sy in (-0.44, 0.0, 0.44):
        objs.append(make_box(f"{name}_str_{sy}", (1.16, 0.085, 0.085), loc=(0, sy, 0.0425), bevel=0.005, mat=mat_wood))
    for i in range(-2, 3):
        objs.append(make_box(f"{name}_sl_{i}", (1.20, 0.14, 0.028), loc=(0, i * 0.225, 0.099), bevel=0.004, mat=mat_wood))
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_jerrycan(name, loc=(0, 0, 0), rot=(0, 0, 0), mat_body=None, mat_cap=None):
    """Detailed steel fuel jerrycan with bevelled body, top handle, and spout cap."""
    objs = [
        make_box(name + "_b", (0.32, 0.16, 0.40), loc=(0, 0, 0.20), bevel=0.018, mat=mat_body),
        make_box(name + "_h", (0.20, 0.035, 0.045), loc=(-0.03, 0, 0.42), bevel=0.006, mat=mat_body),
        make_cyl(name + "_c", 0.024, 0.024, 0.055, segs=8, loc=(0.10, 0, 0.42), mat=mat_cap or mat_body),
    ]
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_coiled_rope(name, loc=(0, 0, 0), mat_rope=None):
    """Spiral coil of hemp rope lying on a surface."""
    objs = []
    x0, y0, z0 = loc
    for ring in range(3):
        r = 0.13 + ring * 0.040
        objs.append(make_torus(f"{name}_r{ring}", r, 0.019, 16, 7,
                               loc=(x0, y0, z0 + 0.019 + (ring % 2) * 0.007), mat=mat_rope))
    objs.append(make_torus(f"{name}_top", 0.155, 0.019, 16, 7, loc=(x0 + 0.01, y0 - 0.01, z0 + 0.052), mat=mat_rope))
    return objs


def make_lofted_hull(
    name, length=5.45, beam=2.12, depth=0.96,
    bow_sharpness=1.75, stern_width=0.56, sheer_bow=0.36, sheer_stern=0.16,
    stations=14, profile_steps=4, wall_thick=0.09, open_top=True,
    v_min=0.0, v_max=1.0, draft_offset=0.0, mat=None
):
    """Loft a smooth 3D boat hull along local X (stern -X, bow +X), Y (beam), Z (up)."""
    bm = bmesh.new()

    def sample_station(u):
        x = (u - 0.5) * length
        if u < 0.25:
            t = u / 0.25
            half_b = (stern_width + (1.0 - stern_width) * (t ** 0.72)) * (beam * 0.5)
        elif u < 0.58:
            half_b = beam * 0.5
        else:
            t = max(0.0, 1.0 - (u - 0.58) / 0.42)
            half_b = (t ** (1.0 / bow_sharpness)) * (beam * 0.5)
        sheer = (max(0.0, u - 0.45) / 0.55) ** 2.0 * sheer_bow + (max(0.0, 0.45 - u) / 0.45) ** 2.0 * sheer_stern
        keel_z = draft_offset + (max(0.0, u - 0.65) / 0.35) ** 2.2 * (depth * 0.38)
        gunwale_z = draft_offset + depth + sheer
        return x, half_b, keel_z, gunwale_z

    def hull_pt(st, v, side, inset=0.0):
        x, half_b, keel_z, gunwale_z = st
        flare = max(0.0, v) ** 0.62
        b = max(0.015, half_b * flare - inset * (0.5 + 0.5 * v))
        z = keel_z + (gunwale_z - keel_z) * (max(0.0, v) ** 1.15) + inset * (1.0 - v) * 0.6
        return (x, side * b, z)

    st_list = [sample_station(i / stations) for i in range(stations + 1)]
    vs = [v_min + (v_max - v_min) * (j / profile_steps) for j in range(profile_steps + 1)]

    for side in (-1.0, 1.0):
        out_grid = [[bm.verts.new(hull_pt(st, v, side, 0.0)) for v in vs] for st in st_list]
        for i in range(stations):
            for j in range(profile_steps):
                a, b, c, d = out_grid[i][j], out_grid[i+1][j], out_grid[i+1][j+1], out_grid[i][j+1]
                bm.faces.new((a, b, c, d) if side < 0 else (a, d, c, b))
        if open_top:
            in_grid = [[bm.verts.new(hull_pt(st, v, side, wall_thick)) for v in vs] for st in st_list]
            for i in range(stations):
                for j in range(profile_steps):
                    a, b, c, d = in_grid[i][j], in_grid[i+1][j], in_grid[i+1][j+1], in_grid[i][j+1]
                    bm.faces.new((a, d, c, b) if side < 0 else (a, b, c, d))
            if v_max >= 0.99:
                for i in range(stations):
                    o0, o1 = out_grid[i][-1], out_grid[i+1][-1]
                    i0, i1 = in_grid[i][-1], in_grid[i+1][-1]
                    bm.faces.new((o0, o1, i1, i0) if side < 0 else (o0, i0, i1, o1))

    # Closed deck top if not open_top
    if not open_top and v_max >= 0.99:
        l_top = [bm.verts.new(hull_pt(st, 1.0, -1.0, 0.0)) for st in st_list]
        r_top = [bm.verts.new(hull_pt(st, 1.0,  1.0, 0.0)) for st in st_list]
        for i in range(stations):
            bm.faces.new((l_top[i], l_top[i+1], r_top[i+1], r_top[i]))

    # Stern transom plate
    st0 = st_list[0]
    for j in range(profile_steps):
        p0 = bm.verts.new(hull_pt(st0, vs[j],   -1.0, 0.0))
        p1 = bm.verts.new(hull_pt(st0, vs[j],    1.0, 0.0))
        p2 = bm.verts.new(hull_pt(st0, vs[j+1],  1.0, 0.0))
        p3 = bm.verts.new(hull_pt(st0, vs[j+1], -1.0, 0.0))
        bm.faces.new((p0, p3, p2, p1))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for p in obj.data.polygons:
        p.use_smooth = True
    if mat:
        assign_mat(obj, mat)
    return obj


def make_iso_container_shell(prefix, mat_body, mats, loc=(0, 0, 0), rot=(0, 0, 0), ajar=False, waves=14, logo_panel=True):
    """Reusable Hyper3D-quality 20ft ISO shipping container shell with real corrugations,
    ISO corner castings, forklift pockets, double cargo doors + locking rods, and flat welded logo band."""
    objs = []
    L, W, H = 4.65, 1.92, 2.08
    hl, hw = L * 0.5, W * 0.5

    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * (hl - 0.075), sy * (hw - 0.075)
            objs.append(make_box(f"{prefix}_post_{sx}_{sy}", (0.145, 0.145, H - 0.34),
                                 loc=(cx, cy, H * 0.5), bevel=0.010, mat=mat_body))
            for sz, cz in ((0, 0.095), (1, H - 0.095)):
                objs.append(make_box(f"{prefix}_cast_{sx}_{sy}_{sz}", (0.19, 0.19, 0.19),
                                     loc=(cx, cy, cz), bevel=0.014, mat=mats['GALV_STEEL']))
                objs.append(make_box(f"{prefix}_pkx_{sx}_{sy}_{sz}", (0.02, 0.085, 0.052),
                                     loc=(cx + sx * 0.092, cy, cz), mat=mats['DARK_INT']))
                objs.append(make_box(f"{prefix}_pky_{sx}_{sy}_{sz}", (0.085, 0.02, 0.052),
                                     loc=(cx, cy + sy * 0.092, cz), mat=mats['DARK_INT']))
        objs.append(make_box(f"{prefix}_es_{sx}", (0.145, W - 0.32, 0.16), loc=(sx * (hl - 0.075), 0, 0.08), bevel=0.010, mat=mats['RUST_STEEL']))
        objs.append(make_box(f"{prefix}_eh_{sx}", (0.145, W - 0.32, 0.16), loc=(sx * (hl - 0.075), 0, H - 0.08), bevel=0.010, mat=mats['RUST_STEEL']))

    for sy in (-1, 1):
        objs.append(make_box(f"{prefix}_sb_{sy}", (L - 0.32, 0.135, 0.16), loc=(0, sy * (hw - 0.068), 0.08), bevel=0.010, mat=mats['RUST_STEEL']))
        objs.append(make_box(f"{prefix}_st_{sy}", (L - 0.32, 0.135, 0.14), loc=(0, sy * (hw - 0.068), H - 0.07), bevel=0.010, mat=mats['RUST_STEEL']))
        for fx in (-0.82, 0.82):
            objs.append(make_box(f"{prefix}_fi_{sy}_{fx}", (0.36, 0.04, 0.10), loc=(fx, sy * (hw - 0.005), 0.075), mat=mats['DARK_INT']))
            objs.append(make_box(f"{prefix}_fl_{sy}_{fx}", (0.40, 0.03, 0.025), loc=(fx, sy * (hw + 0.008), 0.13), bevel=0.004, mat=mats['GALV_STEEL']))

    def dent_s(x, z):
        d = math.hypot((x + 0.55) * 1.1, (z - 0.10) * 1.6)
        return -0.032 * math.exp(-d * d * 2.2)

    def dent_r(x, z):
        d = math.hypot((x - 0.35) * 0.9, z * 1.4)
        return -0.028 * math.exp(-d * d * 1.8)

    objs.append(make_corrugated_panel(f"{prefix}_wf", L - 0.30, H - 0.30, depth=0.042, waves=waves, thickness=0.020,
                                      loc=(0, -hw + 0.085, H * 0.5), rot=(0, 0, math.pi), mat=mat_body, dent_fn=dent_s))
    objs.append(make_corrugated_panel(f"{prefix}_wb", L - 0.30, H - 0.30, depth=0.042, waves=waves, thickness=0.020,
                                      loc=(0, hw - 0.085, H * 0.5), rot=(0, 0, 0), mat=mat_body))
    objs.append(make_corrugated_panel(f"{prefix}_we", W - 0.30, H - 0.30, depth=0.038, waves=6, thickness=0.020,
                                      loc=(-hl + 0.085, 0, H * 0.5), rot=(0, 0, math.pi * 0.5), mat=mat_body))
    objs.append(make_corrugated_panel(f"{prefix}_rf", L - 0.30, W - 0.28, depth=0.036, waves=waves - 1, thickness=0.022,
                                      loc=(0, 0, H - 0.045), rot=(math.pi * 0.5, 0, 0), mat=mat_body, dent_fn=dent_r))

    if logo_panel:
        objs.append(make_box(f"{prefix}_logo", (2.72, 0.022, 0.62),
                             loc=(0.28, -hw + 0.035, 1.38), bevel=0.005, mat=mat_body))

    door_w = (W - 0.28) * 0.5 - 0.015
    door_h = H - 0.30

    def door_leaf(dpre, hinge_pos, open_ang):
        d_objs = []
        sign_y = -1.0 if hinge_pos[1] > 0 else 1.0
        mid_y = sign_y * door_w * 0.5
        d_objs.append(make_box(f"{dpre}_p", (0.055, door_w, door_h), loc=(0, mid_y, H * 0.5), bevel=0.008, mat=mat_body))
        for rz in (0.38, 0.78, 1.20, 1.62):
            d_objs.append(make_box(f"{dpre}_r_{rz}", (0.030, door_w - 0.14, 0.11), loc=(0.028, mid_y, rz), bevel=0.005, mat=mat_body))
        d_objs.append(make_box(f"{dpre}_g", (0.062, 0.022, door_h + 0.02), loc=(0, sign_y * (door_w - 0.01), H * 0.5), mat=mats['RUBBER']))
        for frac in (0.30, 0.72):
            ry = sign_y * door_w * frac
            d_objs.append(make_cyl(f"{dpre}_rod_{frac}", 0.018, 0.018, door_h + 0.08, segs=7, loc=(0.056, ry, H * 0.5), mat=mats['GALV_STEEL']))
            for kz in (0.22, 1.02, H - 0.22):
                d_objs.append(make_box(f"{dpre}_kp_{frac}_{kz}", (0.044, 0.052, 0.042), loc=(0.045, ry, kz), bevel=0.004, mat=mats['RUST_STEEL']))
            d_objs.append(make_box(f"{dpre}_hd_{frac}", (0.026, 0.16, 0.030), loc=(0.070, ry + sign_y * 0.065, 0.88), bevel=0.004, mat=mats['GALV_STEEL']))
        for hz in (0.36, 1.02, 1.70):
            d_objs.append(make_box(f"{dpre}_hg_{hz}", (0.052, 0.10, 0.044), loc=(0.034, sign_y * 0.048, hz), bevel=0.004, mat=mats['RUST_STEEL']))
        xf_d = Matrix.Translation(hinge_pos) @ Euler((0, 0, open_ang), 'XYZ').to_matrix().to_4x4()
        for o in d_objs:
            o.matrix_world = xf_d @ o.matrix_world
        return d_objs

    objs.extend(door_leaf(f"{prefix}_dl", (hl - 0.06, hw - 0.14, 0.0), 0.0))
    objs.extend(door_leaf(f"{prefix}_dr", (hl - 0.06, -hw + 0.14, 0.0), -1.96 if ajar else 0.0))

    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs
