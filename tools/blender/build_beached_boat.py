"""Build Asset: Rotting Wooden Fishing Boat on Keel Blocks — beached-fishing-boat (obs_boat_beached, 6x3)."""
import os, sys, math, bpy
from mathutils import Matrix, Euler
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'beached-fishing-boat'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-boat-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    # Heavy weathered driftwood keel blocks & diagonal wooden shore props
    for bx in (-1.45, 0.0, 1.35):
        objs.append(kc.make_box(f"kb_b_{bx}", (0.36, 1.02, 0.34), loc=(bx, 0, 0.17), rot=(0, 0, 0.04 * bx), bevel=0.014, mat=mats['WOOD_PLANK']))
        objs.append(kc.make_box(f"kb_t_{bx}", (0.28, 0.68, 0.22), loc=(bx, 0, 0.44), bevel=0.012, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("prop1", (0.14, 0.14, 0.90), loc=(-0.65, -0.88, 0.44), rot=(0.38, 0, 0), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("prop2", (0.14, 0.14, 0.90), loc=( 0.65, -0.88, 0.44), rot=(0.38, 0, 0), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("prop3", (0.14, 0.14, 0.82), loc=(-0.35,  0.82, 0.40), rot=(-0.34, 0, 0), bevel=0.008, mat=mats['WOOD_PLANK']))

    # Tilted hull assembly
    hull_objs = []
    hull_objs.append(kc.make_lofted_hull(
        "hull_bot", length=5.45, beam=2.12, depth=0.96, bow_sharpness=1.75, stern_width=0.56,
        sheer_bow=0.36, sheer_stern=0.16, stations=16, profile_steps=3, wall_thick=0.09,
        open_top=True, v_min=0.0, v_max=0.48, mat=mats['BOAT_BOTTOM']
    ))
    hull_objs.append(kc.make_lofted_hull(
        "hull_top", length=5.45, beam=2.12, depth=0.96, bow_sharpness=1.75, stern_width=0.56,
        sheer_bow=0.36, sheer_stern=0.16, stations=16, profile_steps=4, wall_thick=0.09,
        open_top=True, v_min=0.48, v_max=1.0, mat=mats['BOAT_UPPER']
    ))

    # Heavy keel spine + curved bow stem post + stern rudder post
    hull_objs.append(kc.make_box("keel", (4.48, 0.15, 0.16), loc=(-0.25, 0, -0.02), bevel=0.010, mat=mats['WOOD_PLANK']))
    hull_objs.append(kc.make_box("stem", (0.16, 0.15, 1.22), loc=(2.60, 0, 0.68), rot=(0, 0.35, 0), bevel=0.010, mat=mats['WOOD_PLANK']))
    hull_objs.append(kc.make_box("rudder", (0.28, 0.07, 0.68), loc=(-2.74, 0, 0.40), rot=(0, 0, 0.14), bevel=0.008, mat=mats['WOOD_PLANK']))

    # Interior oak floorboards, 3 thwart benches, planked foredeck cuddy with hatch
    hull_objs.append(kc.make_box("floor", (3.50, 0.96, 0.06), loc=(-0.25, 0, 0.20), bevel=0.006, mat=mats['WOOD_PLANK']))
    for tx, tw in [(-1.45, 1.38), (-0.20, 1.62), (0.95, 1.24)]:
        hull_objs.append(kc.make_box(f"thw_{tx}", (0.32, tw, 0.07), loc=(tx, 0, 0.68), bevel=0.008, mat=mats['WOOD_PLANK']))
    hull_objs.append(kc.make_box("fdeck", (0.92, 0.78, 0.08), loc=(1.68, 0, 0.96), rot=(0, -0.10, 0), bevel=0.008, mat=mats['WOOD_PLANK']))
    hull_objs.append(kc.make_box("fhatch", (0.42, 0.44, 0.06), loc=(1.64, 0, 1.02), rot=(0, -0.10, 0), bevel=0.008, mat=mats['RUST_STEEL']))

    # 5 pairs of interior wooden ribs tucked cleanly inside the hull beam
    for i, (rx, ry_in) in enumerate([(-1.35, 0.56), (-0.75, 0.68), (-0.15, 0.70), (0.45, 0.64), (1.00, 0.50)]):
        hull_objs.append(kc.make_box(f"ribl_{i}", (0.07, 0.06, 0.56), loc=(rx, -ry_in, 0.52), rot=(0.24, 0, 0), bevel=0.005, mat=mats['WOOD_PLANK']))
        hull_objs.append(kc.make_box(f"ribr_{i}", (0.07, 0.06, 0.56), loc=(rx,  ry_in, 0.52), rot=(-0.24, 0, 0), bevel=0.005, mat=mats['WOOD_PLANK']))

    # Snapped weathered wooden mast stump + rusted iron mast collar + galvanized bow cleat + orange buoy inside
    hull_objs.append(kc.make_cyl("mast", 0.088, 0.064, 1.76, segs=10, loc=(1.05, 0, 0.98), rot=(-0.08, 0.10, 0), mat=mats['WOOD_PLANK']))
    hull_objs.append(kc.make_cyl("mcol", 0.098, 0.098, 0.12, segs=10, loc=(1.05, 0, 0.72), mat=mats['RUST_STEEL']))
    hull_objs.append(kc.make_box("cleat", (0.30, 0.09, 0.07), loc=(2.28, 0, 1.16), bevel=0.008, mat=mats['GALV_STEEL']))
    hull_objs.append(kc.make_cyl("buoy", 0.19, 0.19, 0.34, segs=12, loc=(-1.72, -0.25, 0.42), rot=(0.6, 0.4, 0.2), bevel=0.05, mat=mats['BUOY_ORANGE']))
    # Folded blue tarp draped over stern bench
    hull_objs.append(kc.make_box("btarp", (0.68, 0.72, 0.18), loc=(-1.42, 0.24, 0.78), rot=(0.12, -0.08, 0.25), bevel=0.04, mat=mats['TARP_BLUE']))

    tilt_xf = Matrix.Translation((0, -0.04, 0.48)) @ Euler((-0.18, -0.03, 0), 'XYZ').to_matrix().to_4x4()
    for o in hull_objs:
        o.matrix_world = tilt_xf @ o.matrix_world
    objs.extend(hull_objs)

    # Story clutter beside the keel blocks: wooden fish crate, coiled hemp rope, red fuel jerrycan
    objs.extend(kc.make_wooden_crate("fcrate", size=(0.70, 0.48, 0.44), loc=(-1.85, -0.96, 0.0), rot=(0, 0, -0.35),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))
    objs.extend(kc.make_coiled_rope("brope", loc=(1.55, -0.94, 0.0), mat_rope=mats['ROPE_HEMP']))
    objs.extend(kc.make_jerrycan("bjcan", loc=(-1.10, -1.08, 0.0), rot=(0, 0, 0.32), mat_body=mats['DRUM_OCHRE'], mat_cap=mats['GALV_STEEL']))

    return kc.join_and_unwrap(objs, 'beached_fishing_boat', island_margin=0.0035, angle_deg=60.0)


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
        obj = bpy.data.objects['beached_fishing_boat']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(6.2, -6.2, 4.0), target=(0.0, -0.1, 0.95), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
