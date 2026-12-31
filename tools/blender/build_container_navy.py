"""Build Asset: Weathered Navy Dock Container — shipping-container-navy (obs_cont_quay, 5x2)."""
import os, sys, math, bpy
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'shipping-container-navy'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-navy-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    # Heavy timber dunnage sleeper beams raising container off the wet quay cobbles
    objs.append(kc.make_box("dun_l", (0.24, 2.08, 0.10), loc=(-1.75, 0, 0.05), bevel=0.010, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("dun_r", (0.24, 2.08, 0.10), loc=( 1.75, 0, 0.05), bevel=0.010, mat=mats['WOOD_PLANK']))

    # Navy ISO container shell raised +0.10m
    objs.extend(kc.make_iso_container_shell("navy", mats['CONT_NAVY'], mats, loc=(0, 0, 0.10), rot=(0, 0, 0), ajar=False, waves=14, logo_panel=True))

    # Story clutter: 2 battered oil drums + coiled mooring rope + fuel jerrycan at -X / front end
    objs.extend(kc.make_oil_drum("dr1", loc=(-2.62, -0.42, 0.0), rot=(0, 0, 0.7), mat_body=mats['DRUM_OCHRE'], mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_oil_drum("dr2", loc=(-2.58,  0.22, 0.0), rot=(0, 0, 1.9), mat_body=mats['DRUM_TEAL'],  mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_coiled_rope("rope", loc=(2.58, -0.52, 0.0), mat_rope=mats['ROPE_HEMP']))
    objs.extend(kc.make_jerrycan("jcan", loc=(2.54, 0.35, 0.0), rot=(0, 0, 0.4), mat_body=mats['DRUM_OCHRE'], mat_cap=mats['GALV_STEEL']))

    return kc.join_and_unwrap(objs, 'shipping_container_navy', island_margin=0.0035, angle_deg=60.0)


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
        obj = bpy.data.objects['shipping_container_navy']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(5.8, -5.8, 3.8), target=(-0.1, 0.0, 1.05), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
