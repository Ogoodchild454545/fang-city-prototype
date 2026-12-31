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
RIDGE_L = Vector((-1.22, 1.05, 1.78))
RIDGE_R = Vector((1.16, 1.12, 1.62))
FRONT_L = Vector((-1.30, -0.42, 0.92))
FRONT_R = Vector((1.24, -0.55, 0.78))


def tarp_point(u, v):
    back = RIDGE_L.lerp(RIDGE_R, u)
    front = FRONT_L.lerp(FRONT_R, u)
    p = back.lerp(front, v)
    # Broad sag toward the middle, deeper toward the front half so water pools.
    sag = math.sin(u * math.pi) * math.sin(v * math.pi)
    p.z -= 0.28 * sag
    p.z -= 0.16 * math.sin(u * math.pi) * math.sin(v * math.pi) * (0.4 + v)
    # Small wrinkles
    p.z += 0.018 * math.sin(u * 18.0 + v * 7.0) * math.sin(v * math.pi)
    p.x += 0.012 * math.sin(v * 14.0 + u * 5.0)
    return p


def make_tarp(mat):
    nu, nv = 22, 16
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
            z = c.z + 0.010 + 0.003 * (1.0 - rr)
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

    # Cut a ragged opening in the front so the fire is visible from the game camera.
    # Done by deleting a few front faces and leaving the rim.
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.faces.ensure_lookup_table()
    kill = []
    for f in bm.faces:
        c = f.calc_center_median()
        jag = 0.03 * math.sin(c.z * 28.0) + 0.02 * math.sin(c.x * 19.0)
        if c.y < -0.15 and 0.26 < c.z < 0.74 + jag and abs(c.x) < 0.19 + jag:
            kill.append(f)
    if kill:
        bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(body.data)
    bm.free()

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
    # Strap
    strap = kc.make_box(name + '_strap', (0.045, 0.34, 0.012), loc=(loc[0] + 0.18, loc[1], loc[2] + 0.24),
                        rot=(0, 0, rot_z), bevel=0.003, mat=mat)
    objs.append(strap)
    return objs


def make_pallet_anchor(name, loc, rot, mat):
    return kc.make_pallet(name, loc=loc, rot=rot, mat_wood=mat)


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    objs.append(make_tarp(mats['CAMP_TARP']))
    objs.append(make_pool(mats['POOL_WATER']))

    # Supports: tall pole at back-left, broken fence post at back-right
    objs.extend(make_post('pole', (-1.18, 1.02, 0.0), 1.92, 0.045, mats['WOOD_PLANK'], broken=False, lean=(0.03, -0.02)))
    objs.extend(make_post('fence', (1.12, 1.08, 0.0), 1.68, 0.055, mats['WOOD_PLANK'], broken=True, lean=(-0.05, 0.04)))
    # Short front stake holding the low corner
    objs.extend(make_post('stake', (1.20, -0.52, 0.0), 0.82, 0.032, mats['WOOD_PLANK'], broken=True, lean=(0.06, 0.02)))

    # Pallets used as anchors and a dry floor patch
    objs.extend(make_pallet_anchor('pal_l', (-0.92, -0.78, 0.0), (0, 0, 0.12), mats['WOOD_PLANK']))
    objs.extend(make_pallet_anchor('pal_r', (0.42, 0.55, 0.0), (0, 0, -0.28), mats['WOOD_PLANK']))

    # Fire barrel, slightly toward the open front
    barrel_loc = (0.22, -0.62, 0.0)
    objs.extend(make_fire_barrel('fire_barrel', barrel_loc, mats['RUST_STEEL'], mats['GALV_STEEL']))
    objs.extend(make_kettle('kettle', (barrel_loc[0] - 0.02, barrel_loc[1] + 0.01, 0.86), mats['ENAMEL'], mats['GALV_STEEL']))

    # Bedroll on the left pallet
    objs.extend(make_bedroll('bedroll', (-0.78, -0.62, 0.12), 0.10, mats['SLEEP_BAG']))

    # Crates and jerry can on the right / front
    objs.extend(kc.make_wooden_crate('crate_a', size=(0.52, 0.46, 0.42), loc=(1.02, -0.95, 0.0), rot=(0, 0, -0.22),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))
    objs.extend(kc.make_wooden_crate('crate_b', size=(0.40, 0.36, 0.32), loc=(1.18, -0.42, 0.0), rot=(0, 0, 0.38),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['GALV_STEEL']))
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

    return kc.join_and_unwrap(objs, 'starter_camp', island_margin=0.0035, angle_deg=62.0)


def build_fx():
    """Fire, embers and smoke are separate so they can glow without baking."""
    # Remove previous fx if re-running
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

    bx, by = 0.22, -0.62
    flames = []
    specs = [
        (0.00, 0.00, 0.055, 0.28, core_mat),
        (0.05, -0.02, 0.040, 0.22, flame_mat),
        (-0.05, 0.03, 0.038, 0.20, flame_mat),
        (0.02, 0.05, 0.032, 0.16, flame_mat),
        (-0.03, -0.04, 0.030, 0.15, ember_mat),
    ]
    for i, (ox, oy, r, h, mat) in enumerate(specs):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=r, radius2=0.004, depth=h)
        obj = mesh_obj(f'fx_flame_{i}', bm, mat, smooth=True)
        obj.location = (bx + ox, by + oy, 0.62 + h * 0.45)
        obj.rotation_euler = (0.08 * (i - 2), 0.05 * (i % 3 - 1), i)
        flames.append(obj)

    # Embers in the barrel mouth
    for i in range(7):
        a = i * 0.9
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.018 + 0.006 * (i % 3))
        obj = mesh_obj(f'fx_ember_{i}', bm, ember_mat, smooth=True)
        obj.location = (bx + math.cos(a) * 0.11, by + math.sin(a) * 0.10, 0.58 + 0.02 * (i % 2))
        flames.append(obj)

    # Smoke wisp: thin curved ribbon drifting up and out of the open front.
    smoke_mat = bpy.data.materials.new('FX_Smoke')
    smoke_mat.use_nodes = True
    smoke_mat.blend_method = 'BLEND'
    bsdf = smoke_mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.62, 0.63, 0.64, 1)
    bsdf.inputs['Alpha'].default_value = 0.32
    bsdf.inputs['Roughness'].default_value = 1.0
    bm = bmesh.new()
    n = 14
    left = []
    right = []
    for i in range(n + 1):
        t = i / n
        x = bx + 0.04 * math.sin(t * 5.0) + 0.10 * t
        y = by - 0.02 - 0.55 * t * t
        z = 0.98 + 0.95 * t
        w = 0.008 + 0.022 * t
        left.append(bm.verts.new((x - w, y, z)))
        right.append(bm.verts.new((x + w, y + 0.01, z)))
    for i in range(n):
        bm.faces.new((left[i], right[i], right[i + 1], left[i + 1]))
    obj = mesh_obj('fx_smoke_0', bm, smoke_mat, smooth=True)
    flames.append(obj)
    return flames


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0]
    if stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=1536, ao_samples=36)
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
