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


def cloth(name, nu, nv, sx, sy, loc, rot_z, mat, sag=0.03, lift=0.0, drape=0.0, puffy=False):
    bm = bmesh.new()
    verts = []
    for j in range(nv + 1):
        row = []
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            x = (u - 0.5) * sx
            y = (v - 0.5) * sy
            z = lift
            if puffy:
                z += sag * (math.sin(u * math.pi) ** 0.65) * (math.sin(v * math.pi) ** 0.65)
                x *= 0.86 + 0.14 * math.sin(v * math.pi)
                y *= 0.86 + 0.14 * math.sin(u * math.pi)
            else:
                z += sag * math.sin(u * math.pi) * math.sin(v * math.pi)
            fold = 0.016 if not puffy else 0.008
            z += fold * math.sin(u * 13.0 + v * 4.0) * math.sin(v * math.pi)
            z += 0.009 * math.sin(v * 15.0 - u * 5.0)
            if drape and u > 0.68:
                t = (u - 0.68) / 0.32
                x = (0.68 - 0.5) * sx + 0.055 * t
                z -= drape * t
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    obj = mesh_obj(name, bm, mat, smooth=True)
    solid = obj.modifiers.new('solid', 'SOLIDIFY')
    solid.thickness = 0.025 if puffy else 0.018
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier='solid')
    obj.select_set(False)
    obj.location = loc
    obj.rotation_euler = (0, 0, rot_z)
    return obj


def scaled_group(items, loc, scale):
    xf = Matrix.Translation(loc) @ Matrix.Scale(scale, 4) @ Matrix.Translation(-Vector(loc))
    bpy.context.view_layer.update()
    for o in items:
        o.matrix_world = xf @ o.matrix_world
    return items


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    wood = mats['WOOD_PLANK']
    iron = mats['RUST_STEEL']
    galv = mats['GALV_STEEL']
    rope = mats['ROPE_HEMP']
    objs = []

    # 1.70-long footlocker. The body sits toward the back so larger supplies
    # along the camera-facing front remain visible inside the 2x2 footprint.
    wx, wy, wz = 1.66, 1.04, 0.88
    cy = 0.25
    front, back = cy - wy * 0.5, cy + wy * 0.5

    def box(name, size, loc, mat=wood, bevel=0.0, rot=(0, 0, 0), segs=1):
        o = kc.make_box(name, size, loc=loc, rot=rot, bevel=bevel, bevel_segs=segs, mat=mat)
        objs.append(o)
        return o

    box('core', (wx - 0.08, wy - 0.08, wz - 0.08), (0, cy, wz * 0.5), mats['DARK_INT'])
    gap = 0.016
    courses = 5
    plank_h = (wz - 0.10 - gap * (courses - 1)) / courses
    for c in range(courses):
        z = 0.06 + plank_h * 0.5 + c * (plank_h + gap)
        for sy in (-1, 1):
            box('wall_y', (wx - 0.04, 0.045, plank_h), (0, cy + sy * (wy * 0.5 - 0.0225), z), bevel=0.007)
        for sx in (-1, 1):
            box('wall_x', (0.045, wy - 0.04, plank_h), (sx * (wx * 0.5 - 0.0225), cy, z), bevel=0.007)

    lid_n = 5
    lid_w = (wy + 0.06 - gap * (lid_n - 1)) / lid_n
    for i in range(lid_n):
        y = cy - (wy + 0.06) * 0.5 + lid_w * 0.5 + i * (lid_w + gap)
        box('lid', (wx + 0.04, lid_w, 0.065), (0, y, wz + 0.015), bevel=0.009)
    for sy in (-1, 1):
        box('lid_lip', (wx + 0.05, 0.045, 0.085), (0, cy + sy * (wy * 0.5 + 0.015), wz - 0.025), bevel=0.007)

    # Two chunky vertical straps wrapping over the lid and down both faces.
    band_w = 0.135
    for sx in (-1, 1):
        x = sx * 0.57
        box('strap_top', (band_w, wy + 0.13, 0.042), (x, cy, wz + 0.062), iron, 0.012)
        for sy in (-1, 1):
            y = cy + sy * (wy * 0.5 + 0.035)
            box('strap', (band_w, 0.042, wz + 0.025), (x, y, wz * 0.5 + 0.025), iron, 0.012)
            for z in (0.26, 0.66):
                objs.append(kc.make_cyl('rivet', 0.030, 0.024, 0.025, segs=8,
                                        loc=(x, y + sy * 0.030, z), rot=(math.pi * 0.5, 0, 0), mat=galv))

    # Broad lower and upper horizontal bands.
    for z in (0.13, 0.74):
        for sy in (-1, 1):
            box('band_y', (wx + 0.045, 0.038, 0.105), (0, cy + sy * (wy * 0.5 + 0.025), z), iron, 0.010)
        for sx in (-1, 1):
            box('band_x', (0.038, wy + 0.045, 0.105), (sx * (wx * 0.5 + 0.025), cy, z), iron, 0.010)

    # Heavy L-shaped corner brackets and reinforced lid corners.
    for sx in (-1, 1):
        for sy in (-1, 1):
            for top in (False, True):
                h = 0.22 if top else 0.25
                z = wz - 0.035 if top else 0.125
                box('bracket_f', (0.23, 0.050, h),
                    (sx * (wx * 0.5 - 0.075), cy + sy * (wy * 0.5 + 0.039), z), iron, 0.012)
                box('bracket_s', (0.050, 0.23, h),
                    (sx * (wx * 0.5 + 0.039), cy + sy * (wy * 0.5 - 0.075), z), iron, 0.012)
                if top:
                    box('bracket_top_a', (0.23, 0.13, 0.045),
                        (sx * (wx * 0.5 - 0.075), cy + sy * (wy * 0.5 - 0.025), wz + 0.066), iron, 0.011)
                    box('bracket_top_b', (0.13, 0.23, 0.045),
                        (sx * (wx * 0.5 - 0.025), cy + sy * (wy * 0.5 - 0.075), wz + 0.066), iron, 0.011)
            if sy == -1:
                for z in (0.13, wz - 0.035):
                    objs.append(kc.make_cyl('corner_bolt', 0.032, 0.026, 0.025, segs=8,
                                            loc=(sx * (wx * 0.5 - 0.065), front - 0.075, z),
                                            rot=(math.pi * 0.5, 0, 0), mat=galv))

    # Oversized hasp and brass padlock, right of centre.
    lx = 0.27
    box('hasp_top', (0.15, 0.24, 0.040), (lx, front + 0.09, wz + 0.065), iron, 0.009)
    box('hasp', (0.22, 0.045, 0.29), (lx, front - 0.065, wz - 0.075), iron, 0.012)
    objs.append(kc.make_torus('lock_shackle', 0.083, 0.025, 16, 7,
                              loc=(lx, front - 0.125, wz - 0.115),
                              rot=(math.pi * 0.5, 0, 0), mat=galv))
    box('lock_body', (0.25, 0.105, 0.23), (lx, front - 0.135, wz - 0.275), mats['BRASS_GOLD'], 0.025, segs=2)
    objs.append(kc.make_cyl('keyhole', 0.025, 0.025, 0.012, segs=10,
                            loc=(lx, front - 0.192, wz - 0.255), rot=(math.pi * 0.5, 0, 0), mat=mats['DARK_INT']))
    box('keyhole_slot', (0.024, 0.012, 0.055), (lx, front - 0.194, wz - 0.285), mats['DARK_INT'])

    # Thick rope loops on both ends.
    for sx in (-1, 1):
        for sy in (-1, 1):
            box('handle_plate', (0.045, 0.105, 0.15),
                (sx * (wx * 0.5 + 0.025), cy + sy * 0.17, 0.53), iron, 0.009)
        objs.append(kc.make_torus('handle', 0.135, 0.032, 18, 7,
                                  loc=(sx * (wx * 0.5 + 0.025), cy, 0.43),
                                  rot=(0, sx * 0.95, 0), mat=rope))

    top = wz + 0.05
    # Dark tarp folded over the back-right corner.
    # 68% of this sheet ends at the right edge of the lid; the rest hangs down.
    objs.append(cloth('tarp', 12, 10, 0.90, 0.62, (0.708, cy + 0.19, top + 0.025), 0.0,
                      mats['CAMP_TARP'], sag=0.025, lift=0.025, drape=0.22))
    # A folded khaki sack tied with rope, plus a loose flap.
    objs.append(cloth('sack', 10, 8, 0.53, 0.47, (-0.23, cy + 0.23, top + 0.025), -0.16,
                      mats['SLEEP_BAG'], sag=0.115, lift=0.012, puffy=True))
    objs.append(cloth('sack_flap', 8, 4, 0.34, 0.23, (-0.10, cy - 0.015, top + 0.015), -0.30,
                      mats['SLEEP_BAG'], sag=0.012, lift=0.012))
    for i in range(2):
        box('sack_tie', (0.035, 0.39, 0.035), (-0.23 + (i - 0.5) * 0.05, cy + 0.23, top + 0.135),
            rope, 0.008, rot=(0, 0, -0.16))

    # Supplies spread across the front and the two front corners.
    jc = (0.66, -0.66, 0.0)
    parts = kc.make_jerrycan('jcan', loc=jc, rot=(0, 0, -0.18), mat_body=mats['DRUM_OCHRE'], mat_cap=galv)
    scaled_group(parts, jc, 1.30)
    objs.extend(parts)
    box('jcan_rib', (0.30, 0.025, 0.045), (0.65, -0.775, 0.27), mats['DRUM_OCHRE'], 0.005, rot=(0, 0.65, -0.18))
    box('jcan_rib', (0.30, 0.025, 0.045), (0.642, -0.775, 0.27), mats['DRUM_OCHRE'], 0.005, rot=(0, -0.65, -0.18))

    def tin(name, x, y, z, r, h, label):
        objs.append(kc.make_cyl(name, r, r, h, segs=14, loc=(x, y, z + h * 0.5), mat=label))
        for zz in (z + 0.012, z + h - 0.012):
            objs.append(kc.make_cyl(name + '_rim', r + 0.009, r + 0.009, 0.026, segs=14,
                                    loc=(x, y, zz), mat=galv))

    tin('tin_a', -0.52, -0.70, 0.0, 0.115, 0.27, mats['DRUM_TEAL'])
    tin('tin_b', -0.27, -0.77, 0.0, 0.105, 0.22, mats['CONT_RED'])
    tin('tin_c', -0.72, -0.53, 0.0, 0.100, 0.23, mats['CONT_RED'])
    box('cash', (0.28, 0.17, 0.075), (0.12, -0.76, 0.040), mats['ENAMEL'], 0.009, rot=(0, 0, -0.16))
    box('cash2', (0.27, 0.16, 0.070), (0.10, -0.75, 0.113), mats['ENAMEL'], 0.009, rot=(0, 0, 0.10))
    box('cash_band', (0.060, 0.174, 0.078), (0.10, -0.75, 0.114), mats['SIGN_CREAM'], rot=(0, 0, 0.10))


    coil = kc.make_coiled_rope('coil', loc=(0.02, -0.48, 0.0), mat_rope=rope)
    scaled_group(coil, (0.02, -0.48, 0.0), 0.80)
    objs.extend(coil)
    bpy.context.view_layer.update()
    return kc.join_and_unwrap(objs, 'stash_crate', island_margin=0.0035, angle_deg=62.0)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0]
    if stage == 'preview':
        kc.reset_scene()
        obj = build_geometry()
        pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
        print('BOUNDS', [round(min(p[i] for p in pts), 3) for i in range(3)],
              [round(max(p[i] for p in pts), 3) for i in range(3)])
    elif stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        os.makedirs(BAKE_DIR, exist_ok=True)
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=48)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        print('BAKE DONE', len(obj.data.polygons))


if __name__ == '__main__':
    main()
