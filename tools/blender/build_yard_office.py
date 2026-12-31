"""Build Asset: Abandoned Harbour Yard Office / Watchbox — yard-office-gatehouse (obs_gatehouse, 3x3)."""
import os, sys, math, bpy
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'yard-office-gatehouse'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-office-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []
    W, D, H = 2.55, 2.45, 2.32
    hw, hd = W * 0.5, D * 0.5
    bz = 0.22

    # Foundation plinth + front entry step (-Y)
    objs.append(kc.make_box("plinth", (W + 0.28, D + 0.28, bz), loc=(0, 0, bz * 0.5), bevel=0.016, mat=mats['CONCRETE']))
    objs.append(kc.make_box("step", (1.02, 0.46, 0.14), loc=(0.55, -hd - 0.26, 0.07), bevel=0.012, mat=mats['STONE_TRIM']))

    # Lower brick dado walls (0.96m high) + bevelled stone sill band
    objs.append(kc.make_box("dado", (W, D, 0.96), loc=(0, 0, bz + 0.48), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("sill_band", (W + 0.10, D + 0.10, 0.09), loc=(0, 0, bz + 0.99), bevel=0.012, mat=mats['STONE_TRIM']))

    # Upper pale weathered render piers, back wall & header
    uz = bz + 1.02
    uh = H - 1.02
    objs.append(kc.make_box("u_head", (W, D, 0.36), loc=(0, 0, bz + H - 0.18), bevel=0.010, mat=mats['RENDER_WALL']))
    objs.append(kc.make_box("u_back", (W, 0.28, uh - 0.36), loc=(0, hd - 0.14, uz + (uh - 0.36) * 0.5), bevel=0.008, mat=mats['RENDER_WALL']))
    for sx in (-1, 1):
        for sy in (-1, 1):
            objs.append(kc.make_box(f"upier_{sx}_{sy}", (0.34, 0.34, uh - 0.36),
                                    loc=(sx * (hw - 0.17), sy * (hd - 0.17), uz + (uh - 0.36) * 0.5), bevel=0.010, mat=mats['RENDER_WALL']))

    # Dark recessed observation room interior + steel window frames & mullions
    objs.append(kc.make_box("win_int", (W - 0.36, D - 0.36, uh - 0.38), loc=(0, 0, uz + (uh - 0.36) * 0.5), mat=mats['DARK_INT']))
    objs.append(kc.make_box("mull_f", (0.06, 0.08, uh - 0.36), loc=(0, -hd + 0.10, uz + (uh - 0.36) * 0.5), mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("mull_r", (0.08, 0.06, uh - 0.36), loc=( hw - 0.10, 0, uz + (uh - 0.36) * 0.5), mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("mull_l", (0.08, 0.06, uh - 0.36), loc=(-hw + 0.10, 0, uz + (uh - 0.36) * 0.5), mat=mats['GALV_STEEL']))

    # Crooked weathered timber boards nailed across broken front (-Y) window + iron nail heads
    for bi, (bw, bz_off, rot_y) in enumerate([(1.92, 0.58, 0.12), (1.88, 0.32, -0.09), (1.72, 0.45, 0.36)]):
        objs.append(kc.make_box(f"brd_{bi}", (bw, 0.055, 0.155),
                                loc=(0.0, -hd - 0.02 - bi * 0.012, uz + bz_off), rot=(0, rot_y, 0), bevel=0.006, mat=mats['WOOD_PLANK']))

    # Weathered fascia signboard mounted prominently on front canopy beam ("HARBOUR GATE 02")
    objs.append(kc.make_box("sign", (2.14, 0.05, 0.34), loc=(0, -hd - 0.72, bz + H + 0.06), bevel=0.006, mat=mats['SIGN_CREAM']))
    objs.append(kc.make_box("sign_t", (2.20, 0.08, 0.04), loc=(0, -hd - 0.73, bz + H + 0.24), mat=mats['RUST_STEEL']))

    # Steel side door (+X) with frame, peep grille & lever handle
    objs.append(kc.make_box("sdoor", (0.09, 0.88, 1.86), loc=(hw + 0.02, 0.32, bz + 0.93), bevel=0.008, mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("sdoor_win", (0.11, 0.34, 0.28), loc=(hw + 0.025, 0.32, bz + 1.48), mat=mats['DARK_INT']))
    objs.append(kc.make_box("sdoor_hdl", (0.06, 0.12, 0.03), loc=(hw + 0.08, 0.64, bz + 0.92), mat=mats['RUST_STEEL']))

    # External electrical fuse box & conduit on -X side
    objs.append(kc.make_box("fuse", (0.18, 0.34, 0.44), loc=(-hw - 0.09, 0.55, 1.38), bevel=0.010, mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl("cond", 0.025, 0.025, 1.38, segs=8, loc=(-hw - 0.06, 0.55, 0.88), mat=mats['RUST_STEEL']))

    # Overhanging sloped real 3D corrugated canopy roof + rusted fascia + 2 steel front posts with base plates
    objs.append(kc.make_corrugated_panel(
        "canopy", W + 0.78, D + 0.96, depth=0.035, waves=14, thickness=0.024,
        loc=(0, -0.22, bz + H + 0.18), rot=(math.pi * 0.5 - 0.09, 0, 0), mat=mats['ROOF_METAL']
    ))
    objs.append(kc.make_box("fascia_f", (W + 0.82, 0.08, 0.12), loc=(0, -hd - 0.68, bz + H + 0.08), bevel=0.006, mat=mats['RUST_STEEL']))
    for sx in (-1, 1):
        px = sx * (hw + 0.18)
        objs.append(kc.make_box(f"post_{sx}", (0.10, 0.10, H + 0.24), loc=(px, -hd - 0.52, (H + 0.24) * 0.5), bevel=0.008, mat=mats['RUST_STEEL']))
        objs.append(kc.make_box(f"pbase_{sx}", (0.20, 0.20, 0.04), loc=(px, -hd - 0.52, 0.02), bevel=0.005, mat=mats['GALV_STEEL']))

    # Rooftop radio/TV aerial mast & vent cowl
    objs.append(kc.make_cyl("mast", 0.028, 0.022, 1.15, segs=8, loc=(-0.72, 0.55, bz + H + 0.72), mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("mast_bar", (0.58, 0.03, 0.03), loc=(-0.72, 0.55, bz + H + 1.16), rot=(0, 0, 0.35), mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl("vent_p", 0.08, 0.08, 0.38, segs=10, loc=(0.62, 0.48, bz + H + 0.36), mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl("vent_c", 0.16, 0.04, 0.09, segs=10, loc=(0.62, 0.48, bz + H + 0.58), mat=mats['RUST_STEEL']))

    # Story clutter: battered traffic cone/drum + small crate + damp weeds
    objs.append(kc.make_cyl("cone", 0.16, 0.04, 0.48, segs=10, loc=(-0.92, -hd - 0.48, 0.24), mat=mats['BUOY_ORANGE']))
    objs.append(kc.make_box("cone_b", (0.34, 0.34, 0.04), loc=(-0.92, -hd - 0.48, 0.02), bevel=0.006, mat=mats['RUBBER']))
    objs.extend(kc.make_wooden_crate("crate_go", size=(0.56, 0.52, 0.46), loc=(hw + 0.36, -0.72, 0.0), rot=(0, 0, 0.25),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))
    for wi, (wx, wy, ws) in enumerate([(-hw - 0.14, -0.55, 0.95), (hw + 0.16, 0.92, 1.05), (-0.75, hd + 0.15, 1.0)]):
        objs.append(kc.make_weed_clump(f"weed_{wi}", loc=(wx, wy, 0.0), scale=ws, blades=9, seed=50 + wi, mat=mats['MOSS_WEED']))

    return kc.join_and_unwrap(objs, 'yard_office_gatehouse', island_margin=0.0035, angle_deg=60.0)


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
        obj = bpy.data.objects['yard_office_gatehouse']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(5.4, -5.4, 4.1), target=(0.0, -0.1, 1.25), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
