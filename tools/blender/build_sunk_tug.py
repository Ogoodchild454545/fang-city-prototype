"""Build Asset: Half-Sunk Rusty Harbour Tug — sunk-harbour-tug (obs_boat_sunk, 7x3, local Z=0 = waterline)."""
import os, sys, math, bpy
from mathutils import Matrix, Euler
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'sunk-harbour-tug'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-tug-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []
    tug_objs = []

    # Heavy riveted steel tugboat hull (closed deck, red-oxide lower band + dark slate topsides)
    tug_objs.append(kc.make_lofted_hull(
        "tug_bot", length=6.55, beam=2.36, depth=1.35, bow_sharpness=1.50, stern_width=0.72,
        sheer_bow=0.38, sheer_stern=0.14, stations=16, profile_steps=3, wall_thick=0.10,
        open_top=False, v_min=0.0, v_max=0.45, draft_offset=-0.22, mat=mats['BOAT_BOTTOM']
    ))
    tug_objs.append(kc.make_lofted_hull(
        "tug_top", length=6.55, beam=2.36, depth=1.35, bow_sharpness=1.50, stern_width=0.72,
        sheer_bow=0.38, sheer_stern=0.14, stations=16, profile_steps=4, wall_thick=0.10,
        open_top=False, v_min=0.45, v_max=1.0, draft_offset=-0.22, mat=mats['TUG_HULL']
    ))

    # Heavy perimeter steel bulwark rails + deck hatch
    tug_objs.append(kc.make_box("bulw_l", (3.95, 0.11, 0.32), loc=(-0.82, -1.02, 1.30), bevel=0.012, mat=mats['TUG_HULL']))
    tug_objs.append(kc.make_box("bulw_r", (3.95, 0.11, 0.32), loc=(-0.82,  1.02, 1.30), bevel=0.012, mat=mats['TUG_HULL']))
    tug_objs.append(kc.make_box("bulw_s", (0.12, 1.98, 0.32), loc=(-2.95, 0.0, 1.30), bevel=0.012, mat=mats['TUG_HULL']))
    tug_objs.append(kc.make_box("deck_h", (0.92, 0.88, 0.18), loc=(-1.78, 0.0, 1.24), bevel=0.012, mat=mats['RUST_STEEL']))

    # Wheelhouse cabin (weathered cream-white upper pilothouse + dark steel lower casing)
    cab_x, cab_z = -0.35, 1.28
    tug_objs.append(kc.make_box("cab_low", (2.18, 1.62, 0.68), loc=(cab_x, 0, cab_z + 0.34), bevel=0.014, mat=mats['TUG_HULL']))
    tug_objs.append(kc.make_box("cab_up",  (2.08, 1.54, 0.84), loc=(cab_x, 0, cab_z + 1.10), bevel=0.014, mat=mats['SIGN_CREAM']))
    # Recessed dark pilothouse windows (front + sides)
    tug_objs.append(kc.make_box("win_f", (0.10, 1.24, 0.42), loc=(cab_x + 1.02, 0, cab_z + 1.14), mat=mats['DARK_INT']))
    tug_objs.append(kc.make_box("win_l", (1.42, 0.10, 0.40), loc=(cab_x + 0.10, -0.75, cab_z + 1.14), mat=mats['DARK_INT']))
    tug_objs.append(kc.make_box("win_r", (1.42, 0.10, 0.40), loc=(cab_x + 0.10,  0.75, cab_z + 1.14), mat=mats['DARK_INT']))
    # Overhanging rusted roof visor
    tug_objs.append(kc.make_box("visor", (2.48, 1.94, 0.13), loc=(cab_x + 0.08, 0, cab_z + 1.58), rot=(0, 0.04, 0), bevel=0.012, mat=mats['ROOF_METAL']))

    # Tilted rusted smokestack funnel with bold faded crimson & cream bands + radar mast
    tug_objs.append(kc.make_cyl("fun_b", 0.29, 0.25, 1.34, segs=14, loc=(cab_x - 0.52, 0, cab_z + 2.22), rot=(0, -0.12, 0), mat=mats['TUG_HULL']))
    tug_objs.append(kc.make_cyl("fun_r", 0.278, 0.268, 0.36, segs=14, loc=(cab_x - 0.54, 0, cab_z + 2.44), rot=(0, -0.12, 0), mat=mats['DRUM_OCHRE']))
    tug_objs.append(kc.make_cyl("fun_w", 0.268, 0.264, 0.10, segs=14, loc=(cab_x - 0.56, 0, cab_z + 2.66), rot=(0, -0.12, 0), mat=mats['SIGN_CREAM']))
    tug_objs.append(kc.make_cyl("radar_m", 0.045, 0.040, 1.48, segs=8, loc=(cab_x + 0.56, 0, cab_z + 2.30), mat=mats['GALV_STEEL']))
    tug_objs.append(kc.make_box("radar_b", (0.58, 0.09, 0.07), loc=(cab_x + 0.56, 0, cab_z + 2.94), rot=(0, 0, 0.4), bevel=0.006, mat=mats['SIGN_CREAM']))

    # Orange lifebuoy ring mounted on camera-facing (-Y) wheelhouse side!
    tug_objs.append(kc.make_torus("lifebuoy", 0.20, 0.055, 16, 8, loc=(cab_x - 0.42, -0.82, cab_z + 0.52), rot=(math.pi * 0.5, 0, 0), mat=mats['BUOY_ORANGE']))

    # Bow towing winch, twin stern bitts & 5 worn black rubber tyre fenders
    tug_objs.append(kc.make_box("winch_b", (0.56, 0.62, 0.36), loc=(1.48, 0, 1.44), bevel=0.014, mat=mats['GALV_STEEL']))
    tug_objs.append(kc.make_cyl("winch_d", 0.18, 0.18, 0.44, segs=12, loc=(1.48, 0, 1.54), rot=(math.pi * 0.5, 0, 0), mat=mats['RUST_STEEL']))
    tug_objs.append(kc.make_cyl("bitt_l", 0.12, 0.11, 0.46, segs=10, loc=(-2.35, -0.50, 1.48), mat=mats['GALV_STEEL']))
    tug_objs.append(kc.make_cyl("bitt_r", 0.12, 0.11, 0.46, segs=10, loc=(-2.35,  0.50, 1.48), mat=mats['GALV_STEEL']))
    for fx in (-1.85, -0.65, 0.55):
        tug_objs.append(kc.make_torus(f"fend_l_{fx}", 0.22, 0.082, 14, 7, loc=(fx, -1.20, 1.00), rot=(math.pi * 0.5, 0, 0), mat=mats['RUBBER']))
    for fx in (-1.65, -0.35):
        tug_objs.append(kc.make_torus(f"fend_r_{fx}", 0.22, 0.082, 14, 7, loc=(fx,  1.20, 1.00), rot=(math.pi * 0.5, 0, 0), mat=mats['RUBBER']))

    # List 11 deg to starboard & pitch 9 deg bow-down into the harbour water (local Z=0 = waterline!)
    list_xf = Matrix.Translation((0, 0, -0.04)) @ Euler((-0.19, 0.16, 0), 'XYZ').to_matrix().to_4x4()
    for o in tug_objs:
        o.matrix_world = list_xf @ o.matrix_world
    objs.extend(tug_objs)

    # Slack hemp mooring line from stern bitt up toward quay wall (+Y in Blender = -Z in Three.js)
    rope_pts = [(-2.35, 0.50, 1.28), (-2.05, 1.48, 0.85), (-1.75, 2.42, 1.05)]
    for ri in range(len(rope_pts) - 1):
        p0, p1 = rope_pts[ri], rope_pts[ri+1]
        mid = ((p0[0]+p1[0])*0.5, (p0[1]+p1[1])*0.5, (p0[2]+p1[2])*0.5)
        dx, dy, dz = p1[0]-p0[0], p1[1]-p0[1], p1[2]-p0[2]
        dist = math.sqrt(dx*dx + dy*dy + dz*dz)
        from mathutils import Vector
        rot = Vector((dx, dy, dz)).to_track_quat('Z', 'Y').to_euler()
        objs.append(kc.make_cyl(f"mrope_{ri}", 0.040, 0.040, dist, segs=8, loc=mid, rot=rot, mat=mats['ROPE_HEMP']))

    return kc.join_and_unwrap(objs, 'sunk_harbour_tug', island_margin=0.0035, angle_deg=60.0)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0]
    if stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=40)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
    elif stage == 'export':
        bpy.ops.wm.open_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        obj = bpy.data.objects['sunk_harbour_tug']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(7.6, -7.6, 5.2), target=(-0.2, 0.0, 1.35), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
