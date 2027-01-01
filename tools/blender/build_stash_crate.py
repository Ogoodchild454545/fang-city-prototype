"""Build Asset: Stash Crate — stash-crate (storage level 1, 2x2 tiles)."""
import os, sys, math, bpy, bmesh
from mathutils import Vector, Matrix, Euler
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'stash-crate'
BLEND_DIR = '/workspace/fc-blend/' + NAME
BAKE_DIR = os.path.join(BLEND_DIR, 'bake')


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


def cloth(name, nu, nv, sx, sy, loc, rot_z, mat, sag=0.03, lift=0.0):
    bm = bmesh.new()
    grid = []
    for j in range(nv + 1):
        row = []
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            x = (u - 0.5) * sx
            y = (v - 0.5) * sy
            z = lift
            z += sag * math.sin(u * math.pi) * math.sin(v * math.pi)
            z += 0.012 * math.sin(u * 9.0 + v * 4.0) * math.sin(v * math.pi)
            z += 0.008 * math.sin(v * 11.0 - u * 3.0)
            edge = min(u, 1 - u, v, 1 - v)
            if edge < 0.12:
                z -= 0.035 * (1.0 - edge / 0.12)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = mesh_obj(name, bm, mat, smooth=True)
    solid = obj.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness = 0.012
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='solid')
    obj.select_set(False)
    obj.location = loc
    obj.rotation_euler = (0, 0, rot_z)
    return obj


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    wood = mats['WOOD_PLANK']
    iron = mats['RUST_STEEL']
    galv = mats['GALV_STEEL']
    rope = mats['ROPE_HEMP']
    objs = []

    wx, wy, wz = 1.28, 0.86, 0.72
    gap = 0.012
    thick = 0.028
    objs.append(kc.make_box('floor', (wx - 0.04, wy - 0.04, 0.03), loc=(0, 0, 0.02), bevel=0.004, mat=wood))
    courses = 4
    plank_h = (wz - 0.08 - gap * (courses - 1)) / courses
    for side in ('front', 'back', 'left', 'right'):
        for c in range(courses):
            z = 0.05 + plank_h * 0.5 + c * (plank_h + gap)
            if side in ('front', 'back'):
                sy = (-wy * 0.5 + thick * 0.5) if side == 'front' else (wy * 0.5 - thick * 0.5)
                objs.append(kc.make_box(side + str(c), (wx - 0.06, thick, plank_h), loc=(0, sy, z), bevel=0.003, mat=wood))
            else:
                sx = (-wx * 0.5 + thick * 0.5) if side == 'left' else (wx * 0.5 - thick * 0.5)
                objs.append(kc.make_box(side + str(c), (thick, wy - 0.06, plank_h), loc=(sx, 0, z), bevel=0.003, mat=wood))
    lid_n = 5
    lid_w = (wy + 0.04 - gap * (lid_n - 1)) / lid_n
    for i in range(lid_n):
        y = -(wy + 0.04) * 0.5 + lid_w * 0.5 + i * (lid_w + gap)
        objs.append(kc.make_box('lid' + str(i), (wx + 0.05, lid_w, 0.045), loc=(0, y, wz + 0.01), bevel=0.004, mat=wood))
    objs.append(kc.make_box('lid_front', (wx + 0.06, 0.03, 0.07), loc=(0, -wy * 0.5 - 0.02, wz - 0.01), bevel=0.003, mat=wood))

    post = 0.07
    for sx in (-1, 1):
        for sy in (-1, 1):
            objs.append(kc.make_box('post', (post, post, wz + 0.02),
                                    loc=(sx * (wx * 0.5 - post * 0.35), sy * (wy * 0.5 - post * 0.35), wz * 0.5),
                                    bevel=0.004, mat=wood))

    for z in (0.18, 0.50):
        objs.append(kc.make_box('band_f', (wx + 0.03, 0.018, 0.055), loc=(0, -wy * 0.5 - 0.012, z), bevel=0.002, mat=iron))
        objs.append(kc.make_box('band_b', (wx + 0.03, 0.018, 0.055), loc=(0, wy * 0.5 + 0.012, z), bevel=0.002, mat=iron))
        objs.append(kc.make_box('band_l', (0.018, wy + 0.03, 0.055), loc=(-wx * 0.5 - 0.012, 0, z), bevel=0.002, mat=iron))
        objs.append(kc.make_box('band_r', (0.018, wy + 0.03, 0.055), loc=(wx * 0.5 + 0.012, 0, z), bevel=0.002, mat=iron))
    for x in (-0.38, 0.38):
        objs.append(kc.make_box('lidband', (0.055, wy + 0.08, 0.016), loc=(x, 0, wz + 0.038), bevel=0.002, mat=iron))

    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (0.06, wz - 0.04):
                objs.append(kc.make_box('bracket', (0.11, 0.11, 0.05),
                                        loc=(sx * (wx * 0.5 - 0.02), sy * (wy * 0.5 - 0.02), sz),
                                        bevel=0.003, mat=iron))
                objs.append(kc.make_cyl('rivet', 0.012, 0.012, 0.012, segs=6,
                                        loc=(sx * (wx * 0.5 + 0.01), sy * (wy * 0.5 - 0.02), sz),
                                        rot=(0, math.pi * 0.5, 0), mat=galv))

    objs.append(kc.make_box('hasp', (0.16, 0.02, 0.10), loc=(0.0, -wy * 0.5 - 0.03, wz - 0.02), bevel=0.003, mat=iron))
    objs.append(kc.make_box('hasp_strap', (0.05, 0.018, 0.16), loc=(0.0, -wy * 0.5 - 0.028, wz + 0.02), bevel=0.002, mat=iron))
    objs.append(kc.make_box('lock_body', (0.09, 0.045, 0.11), loc=(0.0, -wy * 0.5 - 0.07, wz - 0.12), bevel=0.008, mat=iron))
    objs.append(kc.make_torus('lock_shackle', 0.032, 0.008, 12, 6,
                              loc=(0.0, -wy * 0.5 - 0.055, wz - 0.045),
                              rot=(math.pi * 0.5, 0, 0), mat=galv))

    for sx in (-1, 1):
        x = sx * (wx * 0.5 + 0.02)
        objs.append(kc.make_torus('handle', 0.09, 0.016, 12, 6,
                                  loc=(x, 0, 0.40), rot=(0, math.pi * 0.5, 0), mat=rope))
        objs.append(kc.make_box('handle_plate', (0.02, 0.16, 0.05), loc=(sx * (wx * 0.5 + 0.005), 0, 0.46), bevel=0.002, mat=iron))

    fy = -wy * 0.5 - 0.02
    objs.append(kc.make_box('st0', (0.34, 0.006, 0.045), loc=(-0.28, fy, 0.36), bevel=0.001, mat=mats['SIGN_CREAM']))
    objs.append(kc.make_box('st1', (0.05, 0.006, 0.12), loc=(-0.40, fy, 0.34), bevel=0.001, mat=mats['SIGN_CREAM']))
    objs.append(kc.make_box('st2', (0.05, 0.006, 0.12), loc=(-0.16, fy, 0.34), bevel=0.001, mat=mats['SIGN_CREAM']))
    objs.append(kc.make_box('st3', (0.18, 0.006, 0.03), loc=(-0.28, fy, 0.26), bevel=0.001, mat=mats['DARK_INT']))

    objs.append(cloth('tarp', 12, 10, 0.72, 0.62, (0.28, 0.08, wz + 0.05), 0.35, mats['CAMP_TARP'], sag=0.025, lift=0.01))
    objs.append(cloth('sack', 8, 6, 0.42, 0.34, (-0.32, -0.06, wz + 0.055), -0.4, mats['SLEEP_BAG'], sag=0.02, lift=0.008))

    objs.extend(kc.make_jerrycan('jcan', loc=(0.78, -0.42, 0.0), rot=(0, 0, 0.4), mat_body=mats['DRUM_OCHRE'], mat_cap=mats['GALV_STEEL']))
    objs.append(kc.make_cyl('tin', 0.055, 0.055, 0.12, segs=10, loc=(-0.78, -0.38, 0.06), mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl('tin2', 0.048, 0.048, 0.10, segs=10, loc=(-0.70, -0.52, 0.05), rot=(0, 0, 0.3), mat=mats['GALV_STEEL']))
    objs.extend(kc.make_coiled_rope('coil', loc=(-0.72, 0.42, 0.0), mat_rope=rope))
    objs.append(kc.make_box('small_box', (0.22, 0.18, 0.14), loc=(0.72, 0.46, 0.07), rot=(0, 0, 0.3), bevel=0.006, mat=wood))

    bpy.context.view_layer.update()
    return kc.join_and_unwrap(objs, 'stash_crate', island_margin=0.0035, angle_deg=62.0)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0]
    if stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        os.makedirs(BAKE_DIR, exist_ok=True)
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=48)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        print('BAKE DONE', len(obj.data.polygons))


if __name__ == '__main__':
    main()
