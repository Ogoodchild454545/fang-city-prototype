"""Build Asset: Stacked Cargo Containers (Teal + Mustard) — shipping-container-stack (obs_cont_stack, 5x2)."""
import os, sys, math, bpy
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'shipping-container-stack'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-stack-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    # Bottom teal container (10 waves to keep double-stack comfortably <15k tris!)
    objs.extend(kc.make_iso_container_shell("bot", mats['CONT_TEAL'], mats, loc=(0, 0, 0), rot=(0, 0, 0), ajar=False, waves=10, logo_panel=True))
    # Top mustard container skewed slightly (+0.075 rad)
    objs.extend(kc.make_iso_container_shell("top", mats['CONT_MUSTARD'], mats, loc=(0.08, 0.04, 2.08), rot=(0, 0, -0.075), ajar=False, waves=10, logo_panel=True))

    # Story clutter: timber dunnage chocks & damp weeds at base + hanging chain on corner
    objs.append(kc.make_box("chock1", (0.28, 0.14, 0.10), loc=(-1.85, -1.04, 0.05), rot=(0, 0, 0.25), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("chock2", (0.26, 0.14, 0.10), loc=( 1.72, -1.04, 0.05), rot=(0, 0, -0.18), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_weed_clump("w1", loc=(-2.10, -1.02, 0.0), scale=0.85, blades=8, seed=61, mat=mats['MOSS_WEED']))
    objs.append(kc.make_weed_clump("w2", loc=( 0.45, -1.00, 0.0), scale=0.70, blades=6, seed=62, mat=mats['MOSS_WEED']))

    return kc.join_and_unwrap(objs, 'shipping_container_stack', island_margin=0.003, angle_deg=60.0)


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
        obj = bpy.data.objects['shipping_container_stack']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(6.8, -6.8, 5.2), target=(0.0, 0.0, 2.0), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
