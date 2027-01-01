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


def sack(name, loc, size, rot_z, mat, rope_mat):
    sx, sy, sz = size
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=0.5, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    # flatten the underside so it sits on the pallet, and pinch one end
    for v in obj.data.vertices:
        if v.co.z < -sz * 0.18:
            v.co.z = -sz * 0.18 + (v.co.z + sz * 0.18) * 0.25
        if v.co.y > sy * 0.28:
            t = (v.co.y - sy * 0.28) / (sy * 0.22)
            t = max(0.0, min(1.0, t))
            v.co.x *= 1.0 - 0.45 * t
            v.co.z *= 1.0 - 0.25 * t
    for poly in obj.data.polygons:
        poly.use_smooth = True
    kc.assign_mat(obj, mat)
    obj.location = (loc[0], loc[1], loc[2] + sz * 0.22)
    obj.rotation_euler = (0, 0, rot_z)
    tie = kc.make_torus(name + '_tie', min(sx, sy) * 0.10, 0.018, 10, 6,
                        loc=(loc[0], loc[1] + sy * 0.42, loc[2] + sz * 0.42),
                        rot=(math.pi * 0.5, 0, rot_z), mat=rope_mat)
    return [obj, tie]


def crate(name, size, loc, rot_z, wood, iron, courses=3):
    wx, wy, wz = size
    objs = []
    gap = 0.014
    thick = 0.028
    objs.append(kc.make_box(name + '_core', (wx - 0.06, wy - 0.06, wz - 0.05),
                            loc=(0, 0, wz * 0.5), mat=wood))
    plank_h = (wz - 0.05 - gap * (courses - 1)) / courses
    for c in range(courses):
        z = 0.028 + plank_h * 0.5 + c * (plank_h + gap)
        for sy in (-1, 1):
            objs.append(kc.make_box(name + '_fy', (wx - 0.02, thick, plank_h),
                                    loc=(0, sy * (wy * 0.5 - thick * 0.5), z), bevel=0.005, mat=wood))
        for sx in (-1, 1):
            objs.append(kc.make_box(name + '_fx', (thick, wy - 0.02, plank_h),
                                    loc=(sx * (wx * 0.5 - thick * 0.5), 0, z), bevel=0.005, mat=wood))
    lid_n = 4 if wy > 0.55 else 3
    lid_w = (wy - gap * (lid_n - 1)) / lid_n
    for i in range(lid_n):
        y = -wy * 0.5 + lid_w * 0.5 + i * (lid_w + gap)
        objs.append(kc.make_box(name + '_lid', (wx + 0.012, lid_w, 0.032),
                                loc=(0, y, wz + 0.012), bevel=0.005, mat=wood))
    post = 0.055
    for sx in (-1, 1):
        for sy in (-1, 1):
            objs.append(kc.make_box(name + '_post', (post, post, wz + 0.02),
                                    loc=(sx * (wx * 0.5 - post * 0.35), sy * (wy * 0.5 - post * 0.35), wz * 0.5),
                                    bevel=0.004, mat=wood))
            for sz in (0.045, wz - 0.02):
                objs.append(kc.make_box(name + '_br', (0.09, 0.09, 0.036),
                                        loc=(sx * (wx * 0.5 - 0.03), sy * (wy * 0.5 - 0.03), sz),
                                        bevel=0.003, mat=iron))
    xf = Matrix.Translation(loc) @ Euler((0, 0, rot_z), 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def cardboard(name, size, loc, rot, mat, tape):
    wx, wy, wz = size
    objs = []
    objs.append(kc.make_box(name, (wx, wy, wz), loc=(0, 0, wz * 0.5), bevel=0.018, bevel_segs=1, mat=mat))
    objs.append(kc.make_box(name + '_flap', (wx * 0.46, wy * 0.92, 0.018),
                            loc=(-wx * 0.22, 0, wz + 0.004), rot=(0.0, 0.10, 0.0), bevel=0.004, mat=mat))
    objs.append(kc.make_box(name + '_flap2', (wx * 0.42, wy * 0.88, 0.016),
                            loc=(wx * 0.24, 0.01, wz - 0.01), rot=(0.04, -0.16, 0.03), bevel=0.004, mat=mat))
    objs.append(kc.make_box(name + '_tape', (0.045, wy * 0.7, 0.012),
                            loc=(0.0, 0, wz + 0.02), mat=tape))
    xf = Matrix.Translation(loc) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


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
    iron = mats['RUST_STEEL']
    rope = mats['ROPE_HEMP']
    objs = []

    xs = (-1.78, -0.59, 0.60, 1.79)
    ys = (-0.46, 0.46)
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            objs.extend(kc.make_pallet(f'pal_{i}_{j}', loc=(x, y, 0.0), rot=(0, 0, 0.01 * (i - 1.5)), mat_wood=wood))
    deck = 0.125

    # Left end, lower: chunky burlap sacks and a low crate.
    objs.extend(sack('sack_a', (-1.72, -0.40, deck), (0.92, 0.62, 0.40), 0.12, mats['SLEEP_BAG'], rope))
    objs.extend(sack('sack_b', (-1.58, 0.34, deck), (0.88, 0.60, 0.38), -0.22, mats['SLEEP_BAG'], rope))
    objs.extend(sack('sack_c', (-2.05, 0.02, deck), (0.70, 0.56, 0.36), 0.40, mats['SLEEP_BAG'], rope))
    objs.extend(sack('sack_d', (-1.68, -0.04, deck + 0.30), (0.74, 0.52, 0.32), -0.08, mats['SLEEP_BAG'], rope))
    objs.extend(crate('crate_small_l', (0.70, 0.58, 0.46), (-1.05, -0.52, deck), 0.06, wood, iron, courses=2))

    # Centre pile: three levels, stepped, not a narrow chimney.
    objs.extend(crate('crate_big', (1.35, 1.15, 0.70), (-0.15, 0.05, deck), -0.02, wood, iron, courses=3))
    objs.extend(crate('crate_leftmid', (0.78, 0.70, 0.50), (-1.05, 0.28, deck), 0.04, wood, iron, courses=2))
    z2 = deck + 0.73
    objs.extend(crate('crate_mid', (1.08, 0.92, 0.58), (-0.22, 0.02, z2), 0.05, wood, iron, courses=3))
    objs.extend(crate('crate_side', (0.82, 0.70, 0.48), (0.95, -0.28, deck), -0.04, wood, iron, courses=3))
    objs.extend(crate('crate_side2', (0.68, 0.58, 0.38), (0.92, -0.22, deck + 0.55), 0.08, wood, iron, courses=2))
    z3 = z2 + 0.61
    objs.extend(crate('crate_top', (0.74, 0.64, 0.42), (-0.18, 0.00, z3), -0.06, wood, iron, courses=2))

    # Soggy cardboard beside the pile, front and back.
    objs.extend(cardboard('card_a', (0.58, 0.48, 0.36), (0.55, 0.52, deck), (0.0, 0.0, 0.10), mats['POSTER'], mats['CONCRETE']))
    objs.extend(cardboard('card_b', (0.46, 0.40, 0.28), (0.48, 0.48, deck + 0.36), (0.0, 0.05, -0.16), mats['POSTER'], mats['CONCRETE']))
    objs.extend(cardboard('card_c', (0.50, 0.40, 0.30), (-0.55, -0.62, deck), (0.03, 0.0, -0.12), mats['POSTER'], mats['CONCRETE']))

    # Two rusty drums at the right end.
    objs.extend(kc.make_oil_drum('drum_a', loc=(1.78, -0.38, deck), rot=(0, 0, 0.4),
                                 mat_body=iron, mat_rim=mats['GALV_STEEL'], dent=True))
    objs.extend(kc.make_oil_drum('drum_b', loc=(1.88, 0.34, deck), rot=(0, 0, 1.7),
                                 mat_body=iron, mat_rim=mats['GALV_STEEL'], dent=True))

    objs.extend(kc.make_coiled_rope('coil', loc=(0.15, -0.68, deck), mat_rope=rope))

    # Cargo straps wrapped tightly over the centre stack.
    strap_mat = rope
    top_z = z3 + 0.44
    for sx in (-0.40, 0.04):
        objs.append(kc.make_box('strap_top', (0.055, 0.70, 0.022), loc=(sx, 0.00, top_z), mat=strap_mat))
        objs.append(kc.make_box('strap_f', (0.055, 0.022, top_z - z2 + 0.04), loc=(sx, -0.34, (top_z + z2) * 0.5), mat=strap_mat))
        objs.append(kc.make_box('strap_b', (0.055, 0.022, top_z - z2 + 0.04), loc=(sx, 0.34, (top_z + z2) * 0.5), mat=strap_mat))
    objs.append(kc.make_box('strap_cross', (0.95, 0.045, 0.018), loc=(-0.18, 0.0, top_z + 0.012), mat=iron))

    # Rope netting draped over the left-middle crates.
    net_z = deck + 0.52
    for i in range(6):
        x = -1.35 + i * 0.18
        objs.append(kc.make_cyl('net_y', 0.014, 0.014, 1.05, segs=5,
                                loc=(x, 0.18, net_z), rot=(math.pi * 0.5, 0, 0), mat=rope))
    for j in range(5):
        y = -0.22 + j * 0.22
        objs.append(kc.make_cyl('net_x', 0.014, 0.014, 1.05, segs=5,
                                loc=(-0.90, y, net_z + 0.012), rot=(0, math.pi * 0.5, 0), mat=rope))

    # Dark tarp half-draped over the right-hand crates, weighted by a tyre and a brick.
    def tarp_pt(u, v):
        x = 0.62 + u * 1.15
        y = -0.62 + v * 1.28
        # crown over the side stack, then a soft fall toward the drums
        crown = 1.12
        fall = _smooth(u)
        z = crown - 0.48 * fall
        z += 0.035 * math.sin(u * 9.0 + v * 3.0) * math.sin(v * math.pi)
        # front lip hangs down
        if v < 0.22:
            z -= (0.22 - v) * 1.15
        if v > 0.82:
            z -= (v - 0.82) * 0.55
        return (x, y, max(0.28, z))
    objs.append(cloth_grid('tarp', 10, 8, tarp_pt, mats['CAMP_TARP'], thickness=0.02))
    objs.extend(tyre('tyre', (0.98, 0.02, 1.10), (0.0, 0.0, 0.25), mats['RUBBER']))
    objs.append(kc.make_box('brick', (0.22, 0.11, 0.07), loc=(1.22, -0.42, 0.78),
                            rot=(0.18, 0.06, 0.4), bevel=0.006, mat=mats['BRICK']))

    bpy.context.view_layer.update()
    return kc.join_and_unwrap(objs, 'supply_stack', island_margin=0.003, angle_deg=62.0)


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
