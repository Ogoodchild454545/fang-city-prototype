"""Build Hero Asset #2: Derelict Boarded Brick Lock-Up — brick-lockup (obs_garage).
Run via: blender --background --python tools/blender/build_brick_lockup.py -- [stage]
Stages:
  bake   -> build geometry, unwrap, bake 5 Cycles utility maps to /workspace/fc-blend/brick-lockup/bake
  export -> load synthesized PBR textures, export GLB + .blend + render Cycles beauty shot
"""
import os
import sys
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import kit_common as kc
from kit_common import MAT_IDS

BLEND_DIR = '/workspace/fc-blend/brick-lockup'
BAKE_DIR  = os.path.join(BLEND_DIR, 'bake')
TEX_DIR   = os.path.join(BLEND_DIR, 'tex')
GLB_PATH  = '/workspace/fc-ground/assets/kit/brick-lockup/brick-lockup.glb'
BLEND_OUT = os.path.join(BLEND_DIR, 'brick-lockup.blend')
BEAUTY_PNG = '/workspace/shots-day/hero-lockup-render.png'


def make_buckled_shutter(name, width, height, loc, tilt_rad, mat_slats, mat_rust):
    """Real 3D interlocking galvanized steel roller-shutter slats with an organic lower dent/buckle."""
    objs = []
    n_slats = 13
    slat_h = height / n_slats
    nx = 12

    bm = bmesh.new()
    for s in range(n_slats):
        z_bot = -height * 0.5 + s * slat_h
        z_mid = z_bot + slat_h * 0.5
        z_top = z_bot + slat_h * 0.94  # crisp shadow groove between slats!
        v_bot, v_mid, v_top = [], [], []
        for i in range(nx + 1):
            u = i / nx
            x = -width * 0.5 + u * width
            # Buckled dent concentrated in lower-right slats
            d_dent = math.hypot((u - 0.66) * 2.4, (s / n_slats - 0.22) * 3.0)
            buckle = 0.055 * math.exp(-d_dent * d_dent * 2.4)
            # Subtle wave across whole shutter
            buckle += 0.008 * math.sin(u * 9.0 + s * 0.4)
            # Interlocking curved slat profile along Y (facing -Y)
            v_bot.append(bm.verts.new((x, 0.008 + buckle, z_bot)))
            v_mid.append(bm.verts.new((x, -0.018 + buckle, z_mid)))
            v_top.append(bm.verts.new((x, 0.006 + buckle, z_top)))
        for i in range(nx):
            bm.faces.new((v_bot[i], v_bot[i+1], v_mid[i+1], v_mid[i]))
            bm.faces.new((v_mid[i], v_mid[i+1], v_top[i+1], v_top[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_slats")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name + "_slats", mesh)
    bpy.context.collection.objects.link(obj)
    mod = obj.modifiers.new('Solidify', 'SOLIDIFY')
    mod.thickness = 0.018
    mod.offset = 1.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier='Solidify')
    kc.assign_mat(obj, mat_slats)
    objs.append(obj)

    # Heavy rusted steel bottom T-bar & lock handle
    objs.append(kc.make_box(name + "_tbar", (width + 0.04, 0.09, 0.075),
                            loc=(0, -0.01, -height * 0.5 - 0.03), bevel=0.006, mat=mat_rust))
    objs.append(kc.make_box(name + "_hdl", (0.22, 0.04, 0.03),
                            loc=(0.0, -0.055, -height * 0.5 - 0.025), bevel=0.004, mat=mat_rust))

    xf = Matrix.Translation(loc) @ Euler((0, tilt_rad, 0), 'XYZ').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    return objs


def make_torn_poster(name, loc, mat_poster):
    """Torn wheat-pasted paper poster with a curled peeling bottom-right corner on the -Y wall."""
    bm = bmesh.new()
    nx, nz = 6, 7
    w, h = 0.42, 0.52
    grid = []
    for j in range(nz):
        v = j / (nz - 1)
        row = []
        for i in range(nx):
            u = i / (nx - 1)
            x = (u - 0.5) * w
            z = (v - 0.5) * h
            # Curl bottom-right corner outward toward -Y
            curl_d = max(0.0, (u - 0.55) * (0.45 - v) * 4.5)
            y = -0.008 - 0.055 * (curl_d ** 1.4)
            # Irregular torn bottom edge
            if j == 0 and i >= 4:
                z += 0.055 * (i - 3)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    for j in range(nz - 1):
        for i in range(nx - 1):
            bm.faces.new((grid[j][i], grid[j][i+1], grid[j+1][i+1], grid[j+1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    mod = obj.modifiers.new('Solidify', 'SOLIDIFY')
    mod.thickness = 0.005
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier='Solidify')
    kc.assign_mat(obj, mat_poster)
    return obj


def build_geometry():
    mats = {k: kc.get_or_create_mat_id('ID_' + k, tuple(c / 255.0 for c in rgb)) for k, rgb in MAT_IDS.items()}
    objs = []
    rng = random.Random(2026)

    W, D, H = 3.55, 3.55, 2.50
    hw, hd = W * 0.5, D * 0.5
    base_z = 0.22  # top of concrete foundation plinth

    # ---- 1. Concrete Foundation Plinth & Sloped Front Apron Ramp ----
    objs.append(kc.make_box("plinth", (W + 0.28, D + 0.28, base_z),
                            loc=(0, 0, base_z * 0.5), bevel=0.018, mat=mats['CONCRETE']))
    # Front ramp at -Y (in front of roller shutter)
    objs.append(kc.make_box("ramp", (2.32, 0.52, 0.11),
                            loc=(0, -hd - 0.30, 0.055), rot=(0.16, 0, 0), bevel=0.012, mat=mats['CONCRETE']))

    # ---- 2. Brick Structural Walls (Back +Y, Left -X, Right +X with window, Front -Y with shutter bay) ----
    # Back (+Y) & Left (-X)
    objs.append(kc.make_box("wall_back", (W, 0.28, H),
                            loc=(0, hd - 0.14, base_z + H * 0.5), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wall_left", (0.28, D - 0.56, H),
                            loc=(-hw + 0.14, 0, base_z + H * 0.5), bevel=0.010, mat=mats['BRICK']))

    # Right wall (+X) with deep recessed boarded window opening
    objs.append(kc.make_box("wall_r_bot", (0.28, D - 0.56, 0.90),
                            loc=(hw - 0.14, 0, base_z + 0.45), bevel=0.008, mat=mats['BRICK']))
    objs.append(kc.make_box("wall_r_top", (0.28, D - 0.56, 0.64),
                            loc=(hw - 0.14, 0, base_z + H - 0.32), bevel=0.008, mat=mats['BRICK']))
    objs.append(kc.make_box("wall_r_s1", (0.28, 0.98, 0.96),
                            loc=(hw - 0.14, -1.00, base_z + 1.38), bevel=0.008, mat=mats['BRICK']))
    objs.append(kc.make_box("wall_r_s2", (0.28, 0.98, 0.96),
                            loc=(hw - 0.14,  1.00, base_z + 1.38), bevel=0.008, mat=mats['BRICK']))

    # Chunky bevelled stone window sill, lintel, recessed dark window interior & crooked nailed planks!
    objs.append(kc.make_box("win_sill", (0.40, 1.34, 0.12),
                            loc=(hw - 0.08, 0, base_z + 0.90), bevel=0.012, mat=mats['STONE_TRIM']))
    objs.append(kc.make_box("win_lint", (0.38, 1.38, 0.15),
                            loc=(hw - 0.09, 0, base_z + 1.88), bevel=0.012, mat=mats['STONE_TRIM']))
    objs.append(kc.make_box("win_dark", (0.08, 1.06, 0.92),
                            loc=(hw - 0.20, 0, base_z + 1.38), mat=mats['DARK_INT']))
    # Broken window mullion bar inside
    objs.append(kc.make_box("win_mull", (0.04, 0.05, 0.90),
                            loc=(hw - 0.14, 0.02, base_z + 1.38), mat=mats['RUST_STEEL']))

    # 4 rough-sawn timber planks nailed crookedly across window + 3D iron nail heads!
    planks = [
        (0.055, 1.34, 0.175, hw + 0.015,  0.02, base_z + 1.66,  0.07),
        (0.055, 1.36, 0.185, hw + 0.022, -0.02, base_z + 1.38, -0.05),
        (0.055, 1.30, 0.170, hw + 0.015,  0.03, base_z + 1.10,  0.11),
        (0.048, 1.44, 0.150, hw + 0.055,  0.00, base_z + 1.38,  0.55),  # diagonal brace plank
    ]
    for idx, (px, py, pz, lx, ly, lz, rx) in enumerate(planks):
        objs.append(kc.make_box(f"plank_{idx}", (px, py, pz),
                                loc=(lx, ly, lz), rot=(rx, 0, 0), bevel=0.006, mat=mats['WOOD_PLANK']))
        # 2 iron nail heads at each end of plank
        for sy in (-0.52, 0.52):
            ny = ly + sy * math.cos(rx)
            nz = lz + sy * math.sin(rx)
            objs.append(kc.make_cyl(f"nail_{idx}_{sy}", 0.014, 0.014, 0.018, segs=6,
                                    loc=(lx + px * 0.5 + 0.005, ny, nz), rot=(0, math.pi * 0.5, 0), mat=mats['RUST_STEEL']))

    # Front wall (-Y): left/right piers + top header + steel I-beam lintel
    objs.append(kc.make_box("wall_f_l", (0.76, 0.30, H),
                            loc=(-hw + 0.38, -hd + 0.15, base_z + H * 0.5), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wall_f_r", (0.76, 0.30, H),
                            loc=( hw - 0.38, -hd + 0.15, base_z + H * 0.5), bevel=0.010, mat=mats['BRICK']))
    objs.append(kc.make_box("wall_f_h", (W - 1.52, 0.30, 0.54),
                            loc=(0, -hd + 0.15, base_z + H - 0.27), bevel=0.010, mat=mats['BRICK']))

    # Real flanged steel I-beam lintel above shutter bay + end bolt plates
    lint_z = base_z + H - 0.54
    objs.append(kc.make_box("ibeam_web", (2.34, 0.24, 0.14), loc=(0, -hd + 0.12, lint_z), mat=mats['RUST_STEEL']))
    objs.append(kc.make_box("ibeam_top", (2.38, 0.36, 0.032), loc=(0, -hd + 0.10, lint_z + 0.075), bevel=0.004, mat=mats['RUST_STEEL']))
    objs.append(kc.make_box("ibeam_bot", (2.38, 0.36, 0.032), loc=(0, -hd + 0.10, lint_z - 0.075), bevel=0.004, mat=mats['RUST_STEEL']))

    # ---- 3. 4 Corner Brick Pilasters + Cast-Stone Pier Caps ----
    for sx in (-1, 1):
        for sy in (-1, 1):
            px = sx * (hw - 0.08)
            py = sy * (hd - 0.08)
            objs.append(kc.make_box(f"pil_{sx}_{sy}", (0.40, 0.40, H + 0.20),
                                    loc=(px, py, base_z + (H + 0.20) * 0.5), bevel=0.012, mat=mats['BRICK']))
            objs.append(kc.make_box(f"pcap_{sx}_{sy}", (0.48, 0.48, 0.12),
                                    loc=(px, py, base_z + H + 0.26), bevel=0.014, mat=mats['STONE_TRIM']))

    # ---- 4. Parapet Walls + Individual Bevelled Stone Coping Slabs + Roof Deck ----
    par_z = base_z + H
    # Corrugated recessed roof deck
    objs.append(kc.make_corrugated_panel(
        "roof_deck", W - 0.46, D - 0.46, depth=0.028, waves=14, thickness=0.04,
        loc=(0, 0, par_z - 0.06), rot=(math.pi * 0.5, 0, 0), mat=mats['ROOF_METAL']
    ))
    # Brick parapet walls
    objs.append(kc.make_box("par_b", (W, 0.24, 0.28), loc=(0,  hd - 0.12, par_z + 0.14), bevel=0.008, mat=mats['BRICK']))
    objs.append(kc.make_box("par_f", (W, 0.24, 0.28), loc=(0, -hd + 0.12, par_z + 0.14), bevel=0.008, mat=mats['BRICK']))
    objs.append(kc.make_box("par_l", (0.24, D - 0.48, 0.28), loc=(-hw + 0.12, 0, par_z + 0.14), bevel=0.008, mat=mats['BRICK']))
    objs.append(kc.make_box("par_r", (0.24, D - 0.48, 0.28), loc=( hw - 0.12, 0, par_z + 0.14), bevel=0.008, mat=mats['BRICK']))

    # Individual weathered stone coping slabs along all 4 parapet edges (catches specular highlights & AO joints!)
    n_cope = 4
    span = W - 0.52
    slab_l = span / n_cope - 0.025
    for i in range(n_cope):
        c_pos = -span * 0.5 + (i + 0.5) * (span / n_cope)
        dz = rng.uniform(-0.006, 0.006)
        objs.append(kc.make_box(f"cope_f_{i}", (slab_l, 0.34, 0.105),
                                loc=(c_pos, -hd + 0.12, par_z + 0.33 + dz), bevel=0.012, mat=mats['STONE_TRIM']))
        objs.append(kc.make_box(f"cope_b_{i}", (slab_l, 0.34, 0.105),
                                loc=(c_pos,  hd - 0.12, par_z + 0.33 + dz), bevel=0.012, mat=mats['STONE_TRIM']))
        objs.append(kc.make_box(f"cope_l_{i}", (0.34, slab_l, 0.105),
                                loc=(-hw + 0.12, c_pos, par_z + 0.33 + dz), bevel=0.012, mat=mats['STONE_TRIM']))
        objs.append(kc.make_box(f"cope_r_{i}", (0.34, slab_l, 0.105),
                                loc=( hw - 0.12, c_pos, par_z + 0.33 + dz), bevel=0.012, mat=mats['STONE_TRIM']))

    # ---- 5. Front Fascia Signboard, Caged Bulkhead Lamp, Buckled Roller Shutter & Dark Interior ----
    # Weathered fascia signboard ("RIVERGATE STORAGE · UNIT 04")
    objs.append(kc.make_box("sign_panel", (2.28, 0.06, 0.38),
                            loc=(0, -hd - 0.03, base_z + H - 0.25), bevel=0.006, mat=mats['SIGN_CREAM']))
    objs.append(kc.make_box("sign_top", (2.34, 0.095, 0.045),
                            loc=(0, -hd - 0.04, base_z + H - 0.05), bevel=0.005, mat=mats['RUST_STEEL']))
    objs.append(kc.make_box("sign_bot", (2.34, 0.095, 0.045),
                            loc=(0, -hd - 0.04, base_z + H - 0.45), bevel=0.005, mat=mats['RUST_STEEL']))

    # Caged bulkhead wall lamp + conduit pipe + junction box on right front pier
    lamp_x = hw - 0.46
    objs.append(kc.make_box("lamp_back", (0.18, 0.06, 0.26),
                            loc=(lamp_x, -hd - 0.03, base_z + 1.85), bevel=0.008, mat=mats['RUST_STEEL']))
    objs.append(kc.make_box("lamp_dome", (0.14, 0.09, 0.20),
                            loc=(lamp_x, -hd - 0.075, base_z + 1.85), bevel=0.025, mat=mats['SIGN_CREAM']))
    objs.append(kc.make_box("lamp_cage1", (0.16, 0.11, 0.022), loc=(lamp_x, -hd - 0.075, base_z + 1.92), mat=mats['RUST_STEEL']))
    objs.append(kc.make_box("lamp_cage2", (0.16, 0.11, 0.022), loc=(lamp_x, -hd - 0.075, base_z + 1.78), mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl("conduit", 0.016, 0.016, 0.85, segs=8,
                            loc=(lamp_x, -hd - 0.03, base_z + 1.32), mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("jbox", (0.16, 0.09, 0.22),
                            loc=(lamp_x, -hd - 0.045, base_z + 0.88), bevel=0.008, mat=mats['GALV_STEEL']))

    # Dark interior recess + crate & drum tucked inside behind half-open shutter
    objs.append(kc.make_box("int_dark", (2.10, 1.40, 1.95),
                            loc=(0, -hd + 0.88, base_z + 0.98), mat=mats['DARK_INT']))
    objs.extend(kc.make_wooden_crate("int_crate", size=(0.66, 0.60, 0.56),
                                     loc=(-0.44, -hd + 0.58, base_z), rot=(0, 0, 0.22),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))
    objs.extend(kc.make_oil_drum("int_drum", loc=(0.44, -hd + 0.62, base_z),
                                 mat_body=mats['DRUM_OCHRE'], mat_rim=mats['RUST_STEEL'], dent=False))

    # Roller shutter guide tracks + top box hood + buckled half-jammed slats!
    objs.append(kc.make_box("sh_trk_l", (0.09, 0.11, 1.94), loc=(-1.04, -hd + 0.14, base_z + 0.97), bevel=0.005, mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("sh_trk_r", (0.09, 0.11, 1.94), loc=( 1.04, -hd + 0.14, base_z + 0.97), bevel=0.005, mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("sh_hood",  (2.14, 0.24, 0.24), loc=(0, -hd + 0.14, base_z + 1.88), bevel=0.012, mat=mats['GALV_STEEL']))
    objs.extend(make_buckled_shutter("shutter", 2.04, 1.12, loc=(0, -hd + 0.15, base_z + 1.38),
                                     tilt_rad=-0.072, mat_slats=mats['GALV_STEEL'], mat_rust=mats['RUST_STEEL']))

    # ---- 6. Rooftop HVAC Unit, Rusted Flue Pipe, Gutter & Downpipe with Brackets ----
    # Galvanized HVAC box + louvred vent face + top fan shroud + flanged duct elbow
    hx, hy = -0.78, 0.62
    objs.append(kc.make_box("hvac_body", (0.86, 0.68, 0.50),
                            loc=(hx, hy, par_z + 0.25), bevel=0.014, mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("hvac_lid", (0.90, 0.72, 0.06),
                            loc=(hx, hy, par_z + 0.52), bevel=0.010, mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl("hvac_fan", 0.20, 0.21, 0.10, segs=14,
                            loc=(hx + 0.12, hy, par_z + 0.57), bevel=0.008, mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl("hvac_fan_in", 0.16, 0.16, 0.04, segs=12,
                            loc=(hx + 0.12, hy, par_z + 0.605), mat=mats['DARK_INT']))
    # 4 intake louvres on front (-Y) face of HVAC
    for li in range(4):
        objs.append(kc.make_box(f"hvac_l{li}", (0.56, 0.04, 0.04),
                                loc=(hx, hy - 0.35, par_z + 0.14 + li * 0.085), rot=(0.35, 0, 0), mat=mats['DARK_INT']))
    # Flanged sheet-metal duct running from HVAC down into roof
    objs.append(kc.make_box("hvac_duct", (0.30, 0.28, 0.34),
                            loc=(hx + 0.55, hy, par_z + 0.18), bevel=0.010, mat=mats['GALV_STEEL']))

    # Rusted flue pipe + storm collar + conical rain cap
    fx, fy = 0.78, 0.72
    objs.append(kc.make_cyl("flue_base", 0.17, 0.13, 0.14, segs=12, loc=(fx, fy, par_z + 0.06), mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl("flue_pipe", 0.11, 0.115, 0.84, segs=12, loc=(fx, fy, par_z + 0.44), mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl("flue_cap",  0.24, 0.03, 0.12, segs=12, loc=(fx, fy, par_z + 0.92), mat=mats['RUST_STEEL']))
    # Small roof vent mushroom pipe
    objs.append(kc.make_cyl("vent_p", 0.065, 0.065, 0.36, segs=10, loc=(0.68, -0.58, par_z + 0.18), mat=mats['GALV_STEEL']))
    objs.append(kc.make_cyl("vent_c", 0.13, 0.04, 0.08, segs=10, loc=(0.68, -0.58, par_z + 0.38), mat=mats['RUST_STEEL']))

    # Real 3D Gutter along visible +X parapet outer edge + hopper head + downpipe with wall brackets + shoe!
    gx = hw + 0.08
    objs.append(kc.make_box("gutter", (0.11, D + 0.10, 0.09),
                            loc=(gx, 0, par_z + 0.14), bevel=0.012, mat=mats['GALV_STEEL']))
    objs.append(kc.make_box("hopper", (0.17, 0.20, 0.18),
                            loc=(gx + 0.01, hd - 0.34, par_z + 0.04), bevel=0.010, mat=mats['RUST_STEEL']))
    objs.append(kc.make_cyl("downpipe", 0.052, 0.052, H + 0.16, segs=10,
                            loc=(gx + 0.01, hd - 0.34, base_z + H * 0.5 - 0.04), mat=mats['GALV_STEEL']))
    # Bottom curved shoe discharging onto yard
    objs.append(kc.make_cyl("dp_shoe", 0.054, 0.054, 0.22, segs=10,
                            loc=(gx + 0.06, hd - 0.34, 0.14), rot=(0, -0.65, 0), mat=mats['RUST_STEEL']))
    # 3 wall pipe brackets
    for bz in (0.65, 1.45, 2.25):
        objs.append(kc.make_box(f"dp_br_{bz}", (0.14, 0.13, 0.036),
                                loc=(gx - 0.02, hd - 0.34, bz), bevel=0.004, mat=mats['RUST_STEEL']))

    # ---- 7. Story Clutter: Torn Poster, Loose Bricks, Oil Drums, Wooden Crate & Damp Weeds ----
    # Torn wheat-pasted poster on front-left brick pier (-Y face)
    objs.append(make_torn_poster("poster", loc=(-1.41, -hd - 0.005, 1.36), mat_poster=mats['POSTER']))

    # 2 detailed battered oil drums + 1 slatted wooden crate beside +X wall
    objs.extend(kc.make_oil_drum("drum_teal", loc=(hw + 0.36, -hd + 0.50, 0.0), rot=(0, 0, 0.8),
                                 mat_body=mats['DRUM_TEAL'], mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_oil_drum("drum_red",  loc=(hw + 0.34, -hd + 1.12, 0.0), rot=(0, 0, 2.1),
                                 mat_body=mats['DRUM_OCHRE'], mat_rim=mats['RUST_STEEL'], dent=True))
    objs.extend(kc.make_wooden_crate("crate_side", size=(0.60, 0.54, 0.48),
                                     loc=(hw + 0.42, 0.88, 0.0), rot=(0, 0, -0.28),
                                     mat_wood=mats['WOOD_PLANK'], mat_metal=mats['RUST_STEEL']))

    # Scattered loose / fallen bricks at the base of walls
    loose_bricks = [
        (hw + 0.24, -0.15, 0.04, 0.4),
        (hw + 0.36, -0.02, 0.04, 1.1),
        (hw + 0.28, -0.08, 0.11, 0.8),
        (-1.42, -hd - 0.22, 0.04, -0.5),
        (-1.26, -hd - 0.28, 0.04, 0.9),
        (1.38, -hd - 0.20, 0.04, 0.3),
    ]
    for bi, (bx, by, bz, brot) in enumerate(loose_bricks):
        objs.append(kc.make_box(f"lbrick_{bi}", (0.21, 0.10, 0.07),
                                loc=(bx, by, bz), rot=(0, 0, brot), bevel=0.008, mat=mats['BRICK']))

    # Damp clumps of weeds along foundation cracks & damp corners (natural crossed blades!)
    weed_spots = [
        (-hw - 0.16, -hd + 0.55, 1.10, 21),
        (-hw - 0.14,  0.40,      0.95, 22),
        (-hw - 0.12,  1.25,      1.15, 23),
        (-1.55,      -hd - 0.16, 0.90, 24),
        ( 1.52,      -hd - 0.15, 1.05, 25),
        ( hw + 0.16,  0.22,      0.85, 26),
        ( hw + 0.18,  1.42,      1.10, 27),
        (-0.85,       hd + 0.16, 1.00, 28),
    ]
    for wi, (wx, wy, ws, wseed) in enumerate(weed_spots):
        objs.append(kc.make_weed_clump(f"weed_{wi}", loc=(wx, wy, 0.0), scale=ws, blades=10, seed=wseed, mat=mats['MOSS_WEED']))

    return kc.join_and_unwrap(objs, 'brick_lockup', island_margin=0.0035, angle_deg=60.0)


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
        obj = bpy.data.objects['brick_lockup']
        kc.apply_final_pbr_and_export(
            obj, 'brick_lockup',
            os.path.join(TEX_DIR, 'albedo.png'),
            os.path.join(TEX_DIR, 'normal.png'),
            os.path.join(TEX_DIR, 'orm.png'),
            GLB_PATH, BLEND_OUT
        )
        kc.render_beauty_shot(
            obj, BEAUTY_PNG,
            cam_loc=(5.9, -5.9, 4.5), target=(0.05, -0.05, 1.25),
            lens=48.0, res=(1280, 960), samples=48
        )


if __name__ == '__main__':
    main()
