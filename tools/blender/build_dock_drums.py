"""Build Asset: Oil Drums & Timber Pallets — dock-drums-pallets (obs_pallets, 2x2)."""
import os, sys, math, bpy
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'dock-drums-pallets'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-drums-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    # 2 stacked slightly skewed Euro-pallets + detailed slatted cargo crate with metal lid on top
    objs.extend(kc.make_pallet("pal1", loc=(-0.30, -0.22, 0.0),  rot=(0, 0, -0.08), mat_wood=mats['WOOD_PLANK']))
    objs.extend(kc.make_pallet("pal2", loc=(-0.28, -0.20, 0.115), rot=(0, 0, -0.16), mat_wood=mats['WOOD_PLANK']))
    objs.extend(kc.make_wooden_crate("crate1", size=(0.76, 0.68, 0.64), loc=(-0.30, -0.18, 0.23), rot=(0, 0, -0.14),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))
    objs.append(kc.make_box("crate_lid", (0.80, 0.72, 0.05), loc=(-0.30, -0.18, 0.89), rot=(0, 0, -0.14), bevel=0.006, mat=mats['GALV_STEEL']))

    # 3 upright battered 55-gallon oil drums + 1 tipped drum on its side!
    objs.extend(kc.make_oil_drum("dr_teal",  loc=(0.56,  0.28, 0.0), rot=(0, 0, 0.5), mat_body=mats['DRUM_TEAL'],  mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_oil_drum("dr_ochre", loc=(0.62, -0.34, 0.0), rot=(0, 0, 1.8), mat_body=mats['DRUM_OCHRE'], mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_oil_drum("dr_rust",  loc=(0.06,  0.58, 0.0), rot=(0, 0, 2.7), mat_body=mats['RUST_STEEL'], mat_rim=mats['GALV_STEEL'], dent=True))
    # Tipped teal drum lying on its side near front (-Y)
    objs.extend(kc.make_oil_drum("dr_tip", loc=(0.24, -0.78, 0.27), rot=(math.pi * 0.5, 0.0, 0.55),
                                 mat_body=mats['DRUM_TEAL'], mat_rim=mats['RUST_STEEL'], dent=True))

    # Story clutter: coiled hemp rope on top of crate + red fuel jerrycan + damp weeds
    objs.extend(kc.make_coiled_rope("rope", loc=(-0.30, -0.18, 0.915), mat_rope=mats['ROPE_HEMP']))
    objs.extend(kc.make_jerrycan("jcan", loc=(-0.74, 0.52, 0.0), rot=(0, 0, 0.42), mat_body=mats['DRUM_OCHRE'], mat_cap=mats['GALV_STEEL']))
    objs.append(kc.make_weed_clump("w1", loc=(-0.92, -0.72, 0.0), scale=0.85, blades=8, seed=71, mat=mats['MOSS_WEED']))
    objs.append(kc.make_weed_clump("w2", loc=( 0.88,  0.55, 0.0), scale=0.75, blades=7, seed=72, mat=mats['MOSS_WEED']))

    return kc.join_and_unwrap(objs, 'dock_drums_pallets', island_margin=0.004, angle_deg=60.0)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0]
    if stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=1536, ao_samples=40)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
    elif stage == 'export':
        bpy.ops.wm.open_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        obj = bpy.data.objects['dock_drums_pallets']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(3.4, -3.4, 2.6), target=(0.0, 0.0, 0.48), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
