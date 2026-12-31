"""Build Hero Asset #1: Rusted Red ISO Shipping Container (door ajar) — shipping-container-red.
Run via: blender --background --python tools/blender/build_container_red.py -- [stage]
Stages:
  bake   -> build geometry, unwrap, bake 5 Cycles utility maps to /workspace/fc-blend/shipping-container-red/bake
  export -> load synthesized PBR textures, export GLB + .blend + render Cycles beauty shot
"""
import os
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import kit_common as kc
from kit_common import MAT_IDS

BLEND_DIR = '/workspace/fc-blend/shipping-container-red'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = '/workspace/fc-ground/assets/kit/shipping-container-red/shipping-container-red.glb'
BLEND_OUT = os.path.join(BLEND_DIR, 'shipping-container-red.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-container-render.png'


def make_tarp(name, mat):
    """Build an organic draped & torn blue-grey canvas tarp over the -X/-Y roof corner."""
    bm = bmesh.new()
    # Grid draped across roof corner (x in [-2.35, -0.75]) and hanging down the -Y side
    nx, nv = 14, 14
    grid = []
    for j in range(nv):
        v = j / (nv - 1)  # 0 = on roof (y = +0.15), 0.45 = roof edge (y = -0.97), 1.0 = hanging down side
        row = []
        for i in range(nx):
            u = i / (nx - 1)
            x = -2.32 + u * 1.16
            # Natural asymmetric ragged cloth hem (not regular zig-zag)
            tear = 0.14 * math.sin(u * 4.2 + 0.5) - 0.10 * math.exp(-((u - 0.62) * 5.0) ** 2) + 0.06 * math.cos(u * 9.3)
            if v <= 0.48:
                t = v / 0.48
                y = 0.10 - t * 1.09
                # Subtle billow over roof ribs
                z = 2.115 + 0.022 * math.sin(u * 16.0) * (1.0 - 0.5 * t) + 0.015 * math.sin(t * math.pi)
            else:
                t = (v - 0.48) / 0.52
                drop = t * (0.98 + tear * t)
                # Hanging folds away from container wall
                fold = 0.045 * math.sin(u * 18.0 + t * 2.5) * t + 0.03 * t
                y = -0.995 - fold
                z = 2.10 - drop
                # Slight taper inward at bottom
                x += 0.04 * math.sin(u * 7.0) * t
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for j in range(nv - 1):
        for i in range(nx - 1):
            bm.faces.new((grid[j][i], grid[j][i+1], grid[j+1][i+1], grid[j+1][i]))

    # Give tarp slight real thickness via solidify
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for p in obj.data.polygons:
        p.use_smooth = True
    mod = obj.modifiers.new('Solidify', 'SOLIDIFY')
    mod.thickness = 0.014
    mod.offset = 0.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier='Solidify')
    kc.assign_mat(obj, mat)
    return obj


def make_chain_and_padlock(name, loc, mat_chain, mat_brass, mat_steel):
    """Hanging rusted iron chain links + brass padlock on the closed door locking rod."""
    objs = []
    x0, y0, z0 = loc
    # 7 interlocking chain links draping slightly
    for k in range(7):
        t = k / 6.0
        lx = x0 + 0.035 + 0.015 * math.sin(t * math.pi)
        ly = y0 - 0.04 + t * 0.08
        lz = z0 - k * 0.046
        rot = (math.pi * 0.5, 0.0, (k % 2) * math.pi * 0.5 + 0.2)
        objs.append(kc.make_torus(f"{name}_lnk{k}", 0.026, 0.008, 10, 6, loc=(lx, ly, lz), rot=rot, mat=mat_chain))
    # Brass padlock body + steel shackle
    px, py, pz = x0 + 0.045, y0 + 0.045, z0 - 0.35
    objs.append(kc.make_box(f"{name}_lock", (0.042, 0.072, 0.082), loc=(px, py, pz), bevel=0.006, mat=mat_brass))
    objs.append(kc.make_torus(f"{name}_shackle", 0.028, 0.007, 12, 6, loc=(px, py, pz + 0.052),
                              rot=(math.pi * 0.5, 0.0, 0.0), mat=mat_steel))
    return objs


def make_coiled_rope(name, loc, mat_rope):
    """Spiral coil of hemp rope lying on the ground/crate."""
    objs = []
    x0, y0, z0 = loc
    for ring in range(3):
        r = 0.14 + ring * 0.042
        objs.append(kc.make_torus(f"{name}_r{ring}", r, 0.020, 18, 7,
                                  loc=(x0, y0, z0 + 0.020 + (ring % 2) * 0.008), mat=mat_rope))
    # Second layer coil on top
    objs.append(kc.make_torus(f"{name}_top", 0.165, 0.020, 18, 7, loc=(x0 + 0.01, y0 - 0.01, z0 + 0.054), mat=mat_rope))
    return objs


def make_tyre(name, loc, rot, mat_rubber):
    """Worn industrial rubber tyre with sidewall profile."""
    return kc.make_torus(name, 0.245, 0.088, 18, 8, loc=loc, rot=rot, mat=mat_rubber)


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []

    L, W, H = 4.65, 1.92, 2.08
    hl, hw = L * 0.5, W * 0.5

    # ---- 1. Structural frame: corner posts, ISO corner castings, top/bottom rails ----
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx = sx * (hl - 0.075)
            cy = sy * (hw - 0.075)
            # Vertical corner post
            objs.append(kc.make_box(f"post_{sx}_{sy}", (0.145, 0.145, H - 0.34),
                                    loc=(cx, cy, H * 0.5), bevel=0.010, mat=mats['CONT_RED']))
            # Bottom & top ISO corner castings with recessed dark twist-lock pockets
            for sz, cz in ((0, 0.095), (1, H - 0.095)):
                objs.append(kc.make_box(f"cast_{sx}_{sy}_{sz}", (0.19, 0.19, 0.19),
                                        loc=(cx, cy, cz), bevel=0.014, mat=mats['GALV_STEEL']))
                # Twist-lock pocket cutouts (dark inset plates on exposed faces)
                objs.append(kc.make_box(f"pockx_{sx}_{sy}_{sz}", (0.02, 0.09, 0.055),
                                        loc=(cx + sx * 0.092, cy, cz), mat=mats['DARK_INT']))
                objs.append(kc.make_box(f"pocky_{sx}_{sy}_{sz}", (0.09, 0.02, 0.055),
                                        loc=(cx, cy + sy * 0.092, cz), mat=mats['DARK_INT']))

        # End sill & header beams (along Y)
        objs.append(kc.make_box(f"esill_{sx}", (0.145, W - 0.32, 0.16),
                                loc=(sx * (hl - 0.075), 0, 0.08), bevel=0.010, mat=mats['RUST_STEEL']))
        objs.append(kc.make_box(f"ehead_{sx}", (0.145, W - 0.32, 0.16),
                                loc=(sx * (hl - 0.075), 0, H - 0.08), bevel=0.010, mat=mats['RUST_STEEL']))

    for sy in (-1, 1):
        # Bottom & top longitudinal side rails
        objs.append(kc.make_box(f"sbot_{sy}", (L - 0.32, 0.135, 0.16),
                                loc=(0, sy * (hw - 0.068), 0.08), bevel=0.010, mat=mats['RUST_STEEL']))
        objs.append(kc.make_box(f"stop_{sy}", (L - 0.32, 0.135, 0.14),
                                loc=(0, sy * (hw - 0.068), H - 0.07), bevel=0.010, mat=mats['RUST_STEEL']))
        # Recessed forklift pockets with framing lips
        for fx in (-0.82, 0.82):
            objs.append(kc.make_box(f"fork_in_{sy}_{fx}", (0.36, 0.04, 0.10),
                                    loc=(fx, sy * (hw - 0.005), 0.075), mat=mats['DARK_INT']))
            objs.append(kc.make_box(f"fork_lip_{sy}_{fx}", (0.40, 0.03, 0.025),
                                    loc=(fx, sy * (hw + 0.008), 0.13), bevel=0.004, mat=mats['GALV_STEEL']))

    # ---- 2. Real 3D Corrugated Side Walls, Back Wall, and Roof (with organic dents!) ----
    def side_dent(x, z):
        # Subtle battle-scarred dent near mid-left
        d = math.hypot((x + 0.55) * 1.1, (z - 0.10) * 1.6)
        return -0.035 * math.exp(-d * d * 2.2)

    def roof_dent(x, z):
        d = math.hypot((x - 0.35) * 0.9, z * 1.4)
        return -0.032 * math.exp(-d * d * 1.8)

    # Front-left long wall (-Y facing camera)
    objs.append(kc.make_corrugated_panel(
        "wall_front", L - 0.30, H - 0.30, depth=0.044, waves=16, thickness=0.020,
        loc=(0, -hw + 0.085, H * 0.5), rot=(0, 0, math.pi), mat=mats['CONT_RED'], dent_fn=side_dent
    ))
    # Back-right long wall (+Y)
    objs.append(kc.make_corrugated_panel(
        "wall_back", L - 0.30, H - 0.30, depth=0.044, waves=16, thickness=0.020,
        loc=(0, hw - 0.085, H * 0.5), rot=(0, 0, 0), mat=mats['CONT_RED']
    ))
    # Rear end wall (-X)
    objs.append(kc.make_corrugated_panel(
        "wall_end", W - 0.30, H - 0.30, depth=0.040, waves=7, thickness=0.020,
        loc=(-hl + 0.085, 0, H * 0.5), rot=(0, 0, math.pi * 0.5), mat=mats['CONT_RED']
    ))
    # Flat welded steel logo nameplate on -Y camera-facing side for 100% crisp, legible stencil!
    objs.append(kc.make_box("logo_panel", (2.72, 0.024, 0.62),
                            loc=(0.28, -hw + 0.032, 1.38), bevel=0.005, mat=mats['CONT_RED']))
    for rx in (-1.02, 1.58):
        for rz in (1.11, 1.65):
            objs.append(kc.make_cyl(f"lrv_{rx}_{rz}", 0.012, 0.012, 0.016, segs=6,
                                    loc=(rx, -hw + 0.016, rz), rot=(math.pi * 0.5, 0, 0), mat=mats['GALV_STEEL']))

    # Corrugated roof (+Z) — prominent in isometric view!
    objs.append(kc.make_corrugated_panel(
        "roof", L - 0.30, W - 0.28, depth=0.038, waves=15, thickness=0.022,
        loc=(0, 0, H - 0.045), rot=(math.pi * 0.5, 0, 0), mat=mats['CONT_RED'], dent_fn=roof_dent
    ))

    # ---- 3. Interior timber floor, dark interior cavity & interior cargo crates ----
    objs.append(kc.make_box("floor_wood", (L - 0.30, W - 0.26, 0.08),
                            loc=(0, 0, 0.12), bevel=0.006, mat=mats['WOOD_PLANK']))
    objs.append(kc.make_box("interior_dark", (L - 1.10, W - 0.32, H - 0.38),
                            loc=(-0.38, 0, H * 0.5), mat=mats['DARK_INT']))
    # Crates stacked inside near the open door mouth so player sees loot inside!
    objs.extend(kc.make_wooden_crate(
        "crate_in1", size=(0.82, 0.78, 0.72), loc=(hl - 0.92, 0.12, 0.16),
        rot=(0, 0, 0.16), mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']
    ))
    objs.extend(kc.make_wooden_crate(
        "crate_in2", size=(0.56, 0.54, 0.48), loc=(hl - 0.88, 0.16, 0.88),
        rot=(0, 0, -0.22), mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']
    ))

    # ---- 4. Double Cargo Doors (+X end): Left (+Y) closed, Right (-Y) swung ajar! ----
    door_w = (W - 0.28) * 0.5 - 0.015
    door_h = H - 0.30

    def build_door_leaf(prefix, hinge_pos, open_angle):
        """Build a detailed door leaf pivoted around its outer vertical hinge edge."""
        d_objs = []
        # Local coords: hinge at (0, 0, 0), leaf extends along local Y by sign*door_w
        # For +Y closed door: hinge at +hw-0.14, leaf goes toward -Y
        # For -Y ajar door: hinge at -hw+0.14, leaf goes toward +Y
        sign_y = -1.0 if hinge_pos[1] > 0 else 1.0
        mid_y = sign_y * door_w * 0.5

        # Door perimeter frame + corrugated inner panel
        d_objs.append(kc.make_box(f"{prefix}_panel", (0.055, door_w, door_h),
                                  loc=(0, mid_y, H * 0.5), bevel=0.008, mat=mats['CONT_RED']))
        # 5 horizontal embossed door ribs
        for rz in (0.36, 0.68, 1.02, 1.36, 1.68):
            d_objs.append(kc.make_box(f"{prefix}_rib_{rz}", (0.032, door_w - 0.14, 0.11),
                                      loc=(0.030, mid_y, rz), bevel=0.006, mat=mats['CONT_RED']))
        # Rubber weather gasket around door edge
        d_objs.append(kc.make_box(f"{prefix}_gask", (0.062, 0.022, door_h + 0.02),
                                  loc=(0, sign_y * (door_w - 0.01), H * 0.5), mat=mats['RUBBER']))
        # 2 vertical galvanized locking rods + top/bottom cam keepers + handles
        for frac in (0.30, 0.72):
            ry = sign_y * door_w * frac
            d_objs.append(kc.make_cyl(f"{prefix}_rod_{frac}", 0.018, 0.018, door_h + 0.08, segs=8,
                                      loc=(0.058, ry, H * 0.5), mat=mats['GALV_STEEL']))
            for kz in (0.20, 0.72, 1.34, H - 0.20):
                d_objs.append(kc.make_box(f"{prefix}_keep_{frac}_{kz}", (0.045, 0.055, 0.045),
                                          loc=(0.046, ry, kz), bevel=0.004, mat=mats['RUST_STEEL']))
            # Locking lever handle
            d_objs.append(kc.make_box(f"{prefix}_hdl_{frac}", (0.028, 0.17, 0.032),
                                      loc=(0.072, ry + sign_y * 0.07, 0.88), bevel=0.004, mat=mats['GALV_STEEL']))
        # 4 heavy welded hinges at outer hinge edge
        for hz in (0.34, 0.80, 1.28, 1.74):
            d_objs.append(kc.make_box(f"{prefix}_hng_{hz}", (0.055, 0.11, 0.048),
                                      loc=(0.036, sign_y * 0.05, hz), bevel=0.004, mat=mats['RUST_STEEL']))

        xf = Matrix.Translation(hinge_pos) @ Euler((0, 0, open_angle), 'XYZ').to_matrix().to_4x4()
        for o in d_objs:
            o.matrix_world = xf @ o.matrix_world
        return d_objs

    # Closed left door (+Y side)
    objs.extend(build_door_leaf("door_closed", (hl - 0.06, hw - 0.14, 0.0), 0.0))
    # Ajar right door (-Y side), swung outward ~112 deg toward camera (+X, -Y)
    objs.extend(build_door_leaf("door_ajar", (hl - 0.06, -hw + 0.14, 0.0), -1.96))

    # ---- 5. Story Clutter: Tarp, Chain & Padlock, Tyre, Rope, Oil Drum, Wooden Crate ----
    objs.append(make_tarp("tarp", mats['TARP_BLUE']))
    objs.extend(make_chain_and_padlock("chain", (hl + 0.02, 0.25, 0.90),
                                       mats['RUST_STEEL'], mats['BRASS_GOLD'], mats['GALV_STEEL']))
    # Worn rubber tyre leaning against front-left wall (-Y)
    objs.append(make_tyre("tyre", loc=(-1.35, -hw - 0.14, 0.34),
                          rot=(math.radians(74), 0.0, 0.18), mat_rubber=mats['RUBBER']))
    # Battered teal oil drum + slatted wooden crate outside open door (+X)
    objs.extend(kc.make_oil_drum("drum_ext", loc=(hl + 0.44, 0.42, 0.0), rot=(0, 0, 0.6),
                                 mat_body=mats['DRUM_TEAL'], mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_wooden_crate("crate_ext", size=(0.64, 0.56, 0.52),
                                     loc=(hl + 0.42, -0.34, 0.0), rot=(0, 0, -0.32),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))
    # Coiled hemp rope resting on top of external wooden crate
    objs.extend(make_coiled_rope("rope", loc=(hl + 0.42, -0.34, 0.52), mat_rope=mats['ROPE_HEMP']))

    # Small tuft of dock weeds at base of back-left corner
    objs.append(kc.make_weed_clump("weed1", loc=(-hl + 0.18, -hw - 0.06, 0.0), scale=0.85, blades=8, seed=11, mat=mats['MOSS_WEED']))
    objs.append(kc.make_weed_clump("weed2", loc=(0.85, -hw - 0.04, 0.0), scale=0.65, blades=6, seed=12, mat=mats['MOSS_WEED']))

    return kc.join_and_unwrap(objs, 'shipping_container_red', island_margin=0.0035, angle_deg=60.0)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['bake']
    stage = argv[0] if argv else 'bake'

    if stage == 'bake':
        kc.reset_scene()
        obj = build_geometry()
        kc.bake_utility_maps(obj, BAKE_DIR, tex_size=2048, ao_samples=48)
        os.makedirs(BLEND_DIR, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
    elif stage == 'export':
        bpy.ops.wm.open_mainfile(filepath=os.path.join(BLEND_DIR, 'pre_tex.blend'))
        obj = bpy.data.objects['shipping_container_red']
        kc.apply_final_pbr_and_export(
            obj, 'shipping_container_red',
            os.path.join(TEX_DIR, 'albedo.png'),
            os.path.join(TEX_DIR, 'normal.png'),
            os.path.join(TEX_DIR, 'orm.png'),
            GLB_PATH, BLEND_OUT
        )
        kc.render_beauty_shot(
            obj, BEAUTY_PNG,
            cam_loc=(5.6, -5.8, 3.8), target=(0.15, -0.05, 0.98),
            lens=48.0, res=(1280, 960), samples=48
        )


if __name__ == '__main__':
    main()
