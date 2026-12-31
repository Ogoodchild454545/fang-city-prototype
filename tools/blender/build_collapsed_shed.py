"""Build Asset: Collapsed Brick Yard Shed — collapsed-brick-shed (obs_shed, 3x3)."""
import os, sys, math, random, bpy
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)
import kit_common as kc
from kit_common import MAT_IDS

NAME = 'collapsed-brick-shed'
BLEND_DIR = f'/workspace/fc-blend/{NAME}'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = f'/workspace/fc-ground/assets/kit/{NAME}/{NAME}.glb'
BLEND_OUT = os.path.join(BLEND_DIR, f'{NAME}.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-shed-render.png'


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []
    rng = random.Random(301)
    W, D = 2.75, 2.75
    hw, hd = W * 0.5, D * 0.5
    bz = 0.16

    # Cracked bevelled concrete floor slab
    objs.append(kc.make_box("slab", (W + 0.24, D + 0.24, bz), loc=(0, 0, bz * 0.5), bevel=0.016, mat=mats['CONCRETE']))

    # Stepped jagged broken brick walls (Blender +Y = back -Z, -Y = front +Z)
    # Back wall (+Y) stepped down from left (-X) to right (+X)
    objs.append(kc.make_box("wb1", (1.16, 0.26, 2.30), loc=(-0.80, hd - 0.13, bz + 1.15), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wb2", (0.86, 0.26, 1.72), loc=( 0.16, hd - 0.13, bz + 0.86), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wb3", (0.76, 0.26, 1.02), loc=( 0.98, hd - 0.13, bz + 0.51), bevel=0.010, mat=mats['BRICK']))
    # Left wall (-X) tall standing corner
    objs.append(kc.make_box("wl1", (0.26, 1.60, 2.38), loc=(-hw + 0.13,  0.56, bz + 1.19), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wl2", (0.26, 1.15, 1.80), loc=(-hw + 0.13, -0.78, bz + 0.90), bevel=0.010, mat=mats['BRICK']))
    # Corner pilaster at tall (-X, +Y) corner with stone cap
    objs.append(kc.make_box("pil_tl", (0.36, 0.36, 2.44), loc=(-hw + 0.10, hd - 0.10, bz + 1.22), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("cap_tl", (0.42, 0.42, 0.09), loc=(-hw + 0.10, hd - 0.10, bz + 2.47), bevel=0.010, mat=mats['STONE_TRIM']))
    # Right wall (+X) heavily collapsed low stubs
    objs.append(kc.make_box("wr1", (0.26, 1.15, 0.95), loc=(hw - 0.13,  0.78, bz + 0.475), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wr2", (0.26, 1.28, 0.52), loc=(hw - 0.13, -0.46, bz + 0.26),  bevel=0.010, mat=mats['BRICK']))
    # Front wall (-Y) broken doorway piers
    objs.append(kc.make_box("wf1", (0.98, 0.26, 1.82), loc=(-hw + 0.49, -hd + 0.13, bz + 0.91), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wf2", (0.74, 0.26, 0.68), loc=( hw - 0.37, -hd + 0.13, bz + 0.34), bevel=0.010, mat=mats['BRICK']))
    # Stone threshold step
    objs.append(kc.make_box("thresh", (1.06, 0.36, 0.10), loc=(0.12, -hd - 0.04, 0.05), bevel=0.010, mat=mats['STONE_TRIM']))

    # Staggered broken top brick teeth along jagged edges
    teeth = [
        (-0.18, hd - 0.13, bz + 1.76), (0.64, hd - 0.13, bz + 1.06),
        (-hw + 0.13, -0.26, bz + 1.84), (hw - 0.13, 0.22, bz + 0.99),
        (-0.46, -hd + 0.13, bz + 1.86), (0.72, -hd + 0.13, bz + 0.72),
    ]
    for i, (tx, ty, tz) in enumerate(teeth):
        objs.append(kc.make_box(f"tooth_{i}", (0.22, 0.22, 0.08), loc=(tx, ty, tz), bevel=0.008, mat=mats['BRICK']))

    # Crooked hanging corrugated steel door dangling off lower hinge at front (-Y)
    objs.append(kc.make_box("door_frame", (0.06, 0.80, 1.58), loc=(-0.34, -hd - 0.22, bz + 0.78),
                            rot=(0.06, -0.10, -0.45), bevel=0.008, mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("door_hng", (0.08, 0.12, 0.05), loc=(-0.44, -hd + 0.02, bz + 0.42), mat=mats['RUST_STEEL']))

    # Snapped weathered timber rafters & fallen roof beams
    objs.append(kc.make_box("raf1", (0.12, 2.86, 0.15), loc=(-0.96,  0.04, 2.52), rot=(-0.05, 0.0, 0.0), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("raf2", (0.12, 2.75, 0.15), loc=(-0.24,  0.08, 2.18), rot=(-0.16, -0.22, 0.06), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("raf3", (2.35, 0.13, 0.11), loc=(-0.18,  0.65, 1.88), rot=(0.0, -0.46, 0.05), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("raf4", (2.20, 0.13, 0.11), loc=(-0.05, -0.25, 1.60), rot=(0.08, -0.58, -0.08), bevel=0.008, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("raf5", (1.95, 0.13, 0.11), loc=( 0.25, -0.42, 0.80), rot=(0.12, -0.42, 0.35), bevel=0.008, mat=mats['WOOD_PLANK']))

    # Real 3D corrugated iron roof sheets (1 tilted on standing wall, 1 caved-in inside!)
    objs.append(kc.make_corrugated_panel(
        "roof_top", 1.68, 2.80, depth=0.032, waves=9, thickness=0.018,
        loc=(-0.66, 0.04, 2.38), rot=(math.pi * 0.5 - 0.06, -0.34, 0.02), mat=mats['ROOF_METAL']
    ))
    objs.append(kc.make_corrugated_panel(
        "roof_cave", 1.24, 1.56, depth=0.030, waves=7, thickness=0.018,
        loc=(0.40, 0.34, 0.88), rot=(math.pi * 0.5 - 0.18, -0.58, 0.22), mat=mats['ROOF_METAL']
    ))

    # Angular brick & concrete rubble chunks + scattered loose bricks (NO dodecahedrons!)
    rubble = [
        ( 0.45, -0.32, 0.28, (0.34, 0.26, 0.22), (0.3, 0.4, 0.8)),
        ( 0.82, -0.62, 0.24, (0.28, 0.24, 0.18), (0.2, -0.3, 1.2)),
        ( 0.15, -0.68, 0.25, (0.30, 0.22, 0.20), (-0.4, 0.2, 0.5)),
        ( 0.62,  0.12, 0.32, (0.36, 0.30, 0.24), (0.5, 0.3, 0.2)),
        (-0.12, -0.18, 0.24, (0.26, 0.22, 0.18), (0.1, 0.6, 1.4)),
        ( 1.15, -0.12, 0.21, (0.28, 0.24, 0.16), (-0.2, 0.3, 0.9)),
        ( 0.35, -1.28, 0.12, (0.24, 0.18, 0.14), (0.2, 0.1, 0.6)),
        ( 0.98,  0.76, 0.22, (0.28, 0.24, 0.18), (0.4, -0.2, 1.1)),
    ]
    for i, (rx, ry, rz, sz, rrot) in enumerate(rubble):
        m_key = 'BRICK' if i % 2 == 0 else 'CONCRETE'
        objs.append(kc.make_box(f"rub_{i}", sz, loc=(rx, ry, rz), rot=rrot, bevel=0.025, mat=mats[m_key]))
    for i in range(10):
        bx = rng.uniform(-0.8, 1.25)
        by = rng.uniform(-1.35, 0.95)
        objs.append(kc.make_box(f"lb_{i}", (0.21, 0.10, 0.07), loc=(bx, by, bz + 0.035),
                                rot=(0, 0, rng.uniform(0, 3.14)), bevel=0.008, mat=mats['BRICK']))

    # Story clutter: battered rusty drum tucked in corner + wooden pallet + damp weeds
    objs.extend(kc.make_oil_drum("drum_sh", loc=(-0.82, 0.68, bz), mat_body=mats['DRUM_OCHRE'], mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_pallet("pal_sh", loc=(0.42, -0.82, bz), rot=(0, 0, 0.22), mat_wood=mats['WOOD_PLANK']))
    for wi, (wx, wy, ws) in enumerate([(-hw - 0.10, -hd + 0.35, 1.05), (0.76, -hd - 0.12, 0.95), (hw + 0.12, 0.52, 1.10), (-hw - 0.12, hd - 0.45, 1.15)]):
        objs.append(kc.make_weed_clump(f"weed_{wi}", loc=(wx, wy, 0.0), scale=ws, blades=10, seed=40 + wi, mat=mats['MOSS_WEED']))

    return kc.join_and_unwrap(objs, 'collapsed_brick_shed', island_margin=0.0035, angle_deg=60.0)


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
        obj = bpy.data.objects['collapsed_brick_shed']
        kc.apply_final_pbr_and_export(obj, NAME, os.path.join(TEX_DIR, 'albedo.png'), os.path.join(TEX_DIR, 'normal.png'),
                                      os.path.join(TEX_DIR, 'orm.png'), GLB_PATH, BLEND_OUT)
        kc.render_beauty_shot(obj, BEAUTY_PNG, cam_loc=(5.2, -5.2, 4.0), target=(0.0, 0.0, 0.95), lens=48.0, res=(1280, 960), samples=40)


if __name__ == '__main__':
    main()
