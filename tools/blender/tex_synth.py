"""Vectorized numpy + PIL PBR texture synthesizer for Fang City 3D asset kit.
Reads Cycles-baked utility maps (AO, Curvature, MatID, Object-Pos, Object-Normal)
and outputs crisp 2048x2048 Albedo, Normal, and ORM (R=AO, G=Roughness, B=Metalness) maps."""
import os
import json
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

# Shared Material ID RGB palette (must match kit_common / build_*.py)
MAT_IDS = {
    'CONT_RED':     (220,  40,  30),
    'CONT_TEAL':    ( 35, 145, 155),
    'CONT_MUSTARD': (215, 165,  45),
    'CONT_NAVY':    ( 40,  65, 115),
    'RUST_STEEL':   (140,  70,  20),
    'GALV_STEEL':   (180, 195, 210),
    'BRICK':        (180,  60,  40),
    'RENDER_WALL':  (205, 195, 175),
    'CONCRETE':     (160, 160, 155),
    'STONE_TRIM':   (210, 200, 175),
    'WOOD_PLANK':   (190, 140,  80),
    'TARP_BLUE':    ( 45,  95, 160),
    'RUBBER':       ( 35,  35,  40),
    'DRUM_TEAL':    ( 40, 130, 145),
    'DRUM_OCHRE':   (195, 110,  35),
    'SIGN_CREAM':   (235, 225, 195),
    'ROOF_METAL':   (105, 110, 118),
    'BRASS_GOLD':   (220, 180,  50),
    'ROPE_HEMP':    (195, 170, 120),
    'MOSS_WEED':    ( 55, 125,  45),
    'DARK_INT':     ( 18,  20,  24),
    'POSTER':       (240, 200, 150),
    'BOAT_BOTTOM':  (165,  45,  35),
    'BOAT_UPPER':   (225, 228, 215),
    'TUG_HULL':     ( 55,  62,  72),
    'BUOY_ORANGE':  (235, 105,  30),
    'CAMP_TARP':    ( 22,  92,  58),
    'SLEEP_BAG':    ( 72,  58,  96),
    'POOL_WATER':   ( 16,  42,  78),
    'ENAMEL':       ( 92, 108,  98),
}


class Noise3D:
    """Fast deterministic 3D trilinear value noise & FBM using a 64^3 lookup table."""
    def __init__(self, seed=42, grid=64):
        rng = np.random.default_rng(seed)
        self.grid = grid
        self.tbl = rng.random((grid, grid, grid), dtype=np.float32)

    def sample(self, x, y, z):
        g = self.grid
        xi = np.floor(x).astype(np.int32)
        yi = np.floor(y).astype(np.int32)
        zi = np.floor(z).astype(np.int32)
        xf = (x - xi).astype(np.float32)
        yf = (y - yi).astype(np.float32)
        zf = (z - zi).astype(np.float32)
        # Smoothstep
        u = xf * xf * (3.0 - 2.0 * xf)
        v = yf * yf * (3.0 - 2.0 * yf)
        w = zf * zf * (3.0 - 2.0 * zf)

        x0 = xi % g; x1 = (x0 + 1) % g
        y0 = yi % g; y1 = (y0 + 1) % g
        z0 = zi % g; z1 = (z0 + 1) % g

        t = self.tbl
        c000 = t[x0, y0, z0]; c100 = t[x1, y0, z0]
        c010 = t[x0, y1, z0]; c110 = t[x1, y1, z0]
        c001 = t[x0, y0, z1]; c101 = t[x1, y0, z1]
        c011 = t[x0, y1, z1]; c111 = t[x1, y1, z1]

        c00 = c000 + (c100 - c000) * u
        c10 = c010 + (c110 - c010) * u
        c01 = c001 + (c101 - c001) * u
        c11 = c011 + (c111 - c011) * u
        c0 = c00 + (c10 - c00) * v
        c1 = c01 + (c11 - c01) * v
        return c0 + (c1 - c0) * w

    def fbm(self, x, y, z, octaves=3, lacunarity=2.1, gain=0.5):
        val = np.zeros_like(x, dtype=np.float32)
        amp = 1.0
        norm = 0.0
        freq = 1.0
        for _ in range(octaves):
            val += amp * self.sample(x * freq, y * freq, z * freq)
            norm += amp
            amp *= gain
            freq *= lacunarity
        return val / norm


def _load_rgb(path):
    return np.asarray(Image.open(path).convert('RGB'), dtype=np.float32) / 255.0


def _load_gray(path):
    return np.asarray(Image.open(path).convert('L'), dtype=np.float32) / 255.0


def _smoothstep(e0, e1, x):
    t = np.clip((x - e0) / max(1e-6, (e1 - e0)), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _find_font(size, bold=True):
    candidates = [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
        '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf',
    ]
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def _render_decal_canvas(w, h, draw_fn):
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw_fn(draw, w, h)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    return arr  # (H, W, 4)


def _project_planar_decal(albedo, rough, metal, wx, wy, wz, nx, ny, nz,
                          decal_rgba, axis, sign, u_range, v_range,
                          nrm_thresh=0.65, wear_mask=None, opacity=1.0,
                          decal_rough=0.72, decal_metal=0.0, mat_mask=None):
    """Project an RGBA decal onto world-space faces pointing along +/-axis."""
    if axis == 'X':
        n_ok = (nx * sign) > nrm_thresh
        # Looking at +X face from +X: left-to-right is +Y -> -Y (or -Y -> +Y); let's use u along Y, v along Z
        u_coord = wy
        v_coord = wz
    elif axis == 'Y':
        n_ok = (ny * sign) > nrm_thresh
        u_coord = wx
        v_coord = wz
    else:
        n_ok = (nz * sign) > nrm_thresh
        u_coord = wx
        v_coord = wy

    u0, u1 = u_range
    v0, v1 = v_range
    u = (u_coord - u0) / (u1 - u0)
    v = 1.0 - (v_coord - v0) / (v1 - v0)  # top=0 in image coords

    in_box = n_ok & (u >= 0.0) & (u < 1.0) & (v >= 0.0) & (v < 1.0)
    if mat_mask is not None:
        in_box = in_box & mat_mask
    if not np.any(in_box):
        return

    dh, dw, _ = decal_rgba.shape
    iu = np.clip((u[in_box] * (dw - 1)).astype(np.int32), 0, dw - 1)
    iv = np.clip((v[in_box] * (dh - 1)).astype(np.int32), 0, dh - 1)
    sampled = decal_rgba[iv, iu]
    alpha = sampled[:, 3] * opacity
    if wear_mask is not None:
        alpha = alpha * np.clip(1.0 - wear_mask[in_box], 0.0, 1.0)

    a3 = alpha[:, None]
    albedo[in_box] = albedo[in_box] * (1.0 - a3) + sampled[:, :3] * a3
    rough[in_box] = rough[in_box] * (1.0 - alpha) + decal_rough * alpha
    metal[in_box] = metal[in_box] * (1.0 - alpha) + decal_metal * alpha


def _classify_materials(matid_rgb):
    """Map every pixel in baked MatID image to closest material key."""
    keys = list(MAT_IDS.keys())
    palette = np.array([MAT_IDS[k] for k in keys], dtype=np.float32) / 255.0  # (K, 3)
    # Compute squared distance to each palette colour
    # matid_rgb: (H, W, 3) -> reshape (N, 3)
    H, W, _ = matid_rgb.shape
    flat = matid_rgb.reshape(-1, 3)
    best_idx = np.zeros(flat.shape[0], dtype=np.int32)
    best_dist = np.full(flat.shape[0], 1e9, dtype=np.float32)
    for k_idx, col in enumerate(palette):
        d = np.sum((flat - col) ** 2, axis=1)
        better = d < best_dist
        best_dist[better] = d[better]
        best_idx[better] = k_idx
    return best_idx.reshape(H, W), keys


def _height_to_normal(height_map, strength=2.2):
    """Sobel-style normal map from scalar height field -> tangent-space RGB [0..1]."""
    # Use roll-based central differences (fast & clean)
    gx = (np.roll(height_map, -1, axis=1) - np.roll(height_map, 1, axis=1)) * strength
    gy = (np.roll(height_map, -1, axis=0) - np.roll(height_map, 1, axis=0)) * strength
    nx = -gx
    ny = gy  # OpenGL / Three.js +Y up
    nz = np.ones_like(height_map)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nrm = np.stack([nx * inv_len * 0.5 + 0.5, ny * inv_len * 0.5 + 0.5, nz * inv_len * 0.5 + 0.5], axis=-1)
    return np.clip(nrm, 0.0, 1.0)


def _pad_texture(arr, valid, radius=32):
    """Extend valid atlas pixels into unused space without changing covered pixels."""
    from scipy.ndimage import distance_transform_edt
    if not np.any(valid) or np.all(valid):
        return arr
    dist, indices = distance_transform_edt(~valid, return_indices=True)
    fill = (~valid) & (dist <= radius)
    out = arr.copy()
    out[fill] = arr[indices[0][fill], indices[1][fill]]
    return out


def synthesize_asset_textures(bake_dir, out_dir, asset_type, seed=101):
    """Synthesize Albedo, Normal, and ORM (2048x2048) from Cycles-baked utility maps."""
    # supply_stack shares the stash crate's dark weathered palette, but never its LOOT decals.
    is_supply = asset_type == 'supply_stack'
    is_stash = asset_type == 'stash_crate' or is_supply
    if is_stash:
        asset_type = 'starter_camp'
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(bake_dir, 'bake_meta.json')) as f:
        meta = json.load(f)

    ao = _load_gray(os.path.join(bake_dir, 'bake_ao.png'))
    curv_rgb = _load_rgb(os.path.join(bake_dir, 'bake_curv.png'))
    matid_rgb = _load_rgb(os.path.join(bake_dir, 'bake_matid.png'))
    pos_norm = _load_rgb(os.path.join(bake_dir, 'bake_pos.png'))
    nrm_norm = _load_rgb(os.path.join(bake_dir, 'bake_nrm.png'))

    H, W = ao.shape
    bmin = np.array(meta['bmin'], dtype=np.float32)
    bsize = np.array(meta['bsize'], dtype=np.float32)

    # Reconstruct exact object-space coordinates (Blender: X, Y, Z-up)
    wx = pos_norm[:, :, 0] * bsize[0] + bmin[0]
    wy = pos_norm[:, :, 1] * bsize[1] + bmin[1]
    wz = pos_norm[:, :, 2] * bsize[2] + bmin[2]

    nx = nrm_norm[:, :, 0] * 2.0 - 1.0
    ny = nrm_norm[:, :, 1] * 2.0 - 1.0
    nz = nrm_norm[:, :, 2] * 2.0 - 1.0

    # Curvature edge mask: R = bevel edge sharpness, G = pointiness (>0.5 convex)
    edge_bev = curv_rgb[:, :, 0]
    edge_pt = np.clip((curv_rgb[:, :, 1] - 0.505) * 8.0, 0.0, 1.0)
    curv = np.clip(np.maximum(edge_bev, edge_pt * 0.85), 0.0, 1.0)

    # Multi-scale 3D noise fields (zero UV seams!)
    n3 = Noise3D(seed=seed)
    n_coarse = n3.fbm(wx * 0.9, wy * 0.9, wz * 0.9, octaves=3)
    n_med    = n3.fbm(wx * 3.2 + 11.3, wy * 3.2 - 4.7, wz * 3.2 + 2.1, octaves=3)
    n_fine   = n3.fbm(wx * 14.0 - 3.1, wy * 14.0 + 7.9, wz * 14.0 - 5.4, octaves=2)
    # Vertical streak noise (stretched along Z!)
    n_streak = n3.fbm(wx * 6.5 + 2.2, wy * 6.5 - 8.1, wz * 0.75, octaves=3)

    mat_idx, keys = _classify_materials(matid_rgb)
    key_to_i = {k: i for i, k in enumerate(keys)}

    albedo = np.zeros((H, W, 3), dtype=np.float32)
    rough  = np.full((H, W), 0.78, dtype=np.float32)
    metal  = np.zeros((H, W), dtype=np.float32)
    height = np.full((H, W), 0.5, dtype=np.float32)

    # Helper masks
    up_mask = _smoothstep(0.35, 0.82, nz)
    base_grime = (1.0 - _smoothstep(0.02, 0.52, wz)) * (0.55 + 0.45 * n_med)
    # Rich rust colour palette
    rust_dark = np.array([0.16, 0.065, 0.032], dtype=np.float32)
    rust_mid  = np.array([0.34, 0.135, 0.055], dtype=np.float32)
    rust_orange = np.array([0.48, 0.21, 0.075], dtype=np.float32)
    rust_col = rust_dark * (1.0 - n_med[:, :, None]) + rust_mid * n_med[:, :, None]
    rust_col = rust_col * (1.0 - 0.45 * n_fine[:, :, None]) + rust_orange * (0.45 * n_fine[:, :, None])

    bare_steel = np.array([0.52, 0.54, 0.57], dtype=np.float32)
    moss_col = np.array([0.11, 0.18, 0.075], dtype=np.float32) * (0.75 + 0.5 * n_fine[:, :, None])

    # ---- Per-material PBR synthesis ----
    # 1. CONT_RED (Weathered oxide-red shipping container steel)
    m = mat_idx == key_to_i['CONT_RED']
    if np.any(m):
        base = np.array([0.48, 0.105, 0.075], dtype=np.float32)
        faded = np.array([0.60, 0.175, 0.125], dtype=np.float32)
        col = base * (1.0 - 0.5 * n_coarse[m, None]) + faded * (0.5 * n_coarse[m, None])
        # Paint sun-fade on roof (+Z)
        col = col * (1.0 - 0.22 * up_mask[m, None]) + np.array([0.42, 0.16, 0.11]) * (0.22 * up_mask[m, None])
        # Rust patches driven by curvature + noise + vertical streaks + roof pooling
        rust_amt = _smoothstep(0.54, 0.78, n_coarse[m] * 0.65 + n_med[m] * 0.35 + curv[m] * 0.38 + up_mask[m] * 0.12)
        streak_amt = _smoothstep(0.56, 0.80, n_streak[m] * 0.8 + (1.0 - ao[m]) * 0.45) * (1.0 - up_mask[m])
        rust_tot = np.clip(np.maximum(rust_amt, streak_amt * 0.85), 0.0, 1.0)
        # Chipped bare metal right on sharpest high-curvature edges
        chip = _smoothstep(0.58, 0.85, curv[m] * (0.55 + 0.7 * n_fine[m]))
        col = col * (1.0 - rust_tot[:, None]) + rust_col[m] * rust_tot[:, None]
        col = col * (1.0 - chip[:, None] * 0.65) + bare_steel * (chip[:, None] * 0.65)
        albedo[m] = col
        rough[m] = np.clip(0.52 + 0.36 * rust_tot - 0.22 * chip + 0.10 * (n_fine[m] - 0.5), 0.22, 0.94)
        metal[m] = np.clip(0.18 * (1.0 - rust_tot) + 0.78 * chip, 0.0, 0.92)
        height[m] = 0.5 + 0.06 * (n_fine[m] - 0.5) - 0.12 * rust_tot * n_fine[m]


    # 1b. CONT_TEAL, CONT_MUSTARD, CONT_NAVY (Weathered painted ISO shipping containers)
    for ckey, c_base, c_fade in [
        ('CONT_TEAL',    [0.11, 0.29, 0.33], [0.19, 0.39, 0.43]),
        ('CONT_MUSTARD', [0.56, 0.41, 0.12], [0.68, 0.52, 0.20]),
        ('CONT_NAVY',    [0.11, 0.17, 0.27], [0.18, 0.25, 0.36]),
    ]:
        m = mat_idx == key_to_i[ckey]
        if np.any(m):
            cb = np.array(c_base, dtype=np.float32)
            cf = np.array(c_fade, dtype=np.float32)
            col = cb * (1.0 - 0.5 * n_coarse[m, None]) + cf * (0.5 * n_coarse[m, None])
            rust_amt = _smoothstep(0.54, 0.78, n_coarse[m] * 0.65 + n_med[m] * 0.35 + curv[m] * 0.38 + up_mask[m] * 0.14)
            streak_amt = _smoothstep(0.56, 0.80, n_streak[m] * 0.8 + (1.0 - ao[m]) * 0.45) * (1.0 - up_mask[m])
            rust_tot = np.clip(np.maximum(rust_amt, streak_amt * 0.82), 0.0, 1.0)
            chip = _smoothstep(0.58, 0.86, curv[m] * (0.55 + 0.7 * n_fine[m]))
            col = col * (1.0 - rust_tot[:, None]) + rust_col[m] * rust_tot[:, None]
            col = col * (1.0 - chip[:, None] * 0.60) + bare_steel * (chip[:, None] * 0.60)
            albedo[m] = col
            rough[m] = np.clip(0.50 + 0.38 * rust_tot - 0.22 * chip + 0.10 * (n_fine[m] - 0.5), 0.22, 0.94)
            metal[m] = np.clip(0.20 * (1.0 - rust_tot) + 0.76 * chip, 0.0, 0.92)
            height[m] = 0.5 + 0.06 * (n_fine[m] - 0.5) - 0.12 * rust_tot * n_fine[m]

    # 1c. RENDER_WALL (Weathered pale stucco/cement render on yard office upper piers)
    m = mat_idx == key_to_i['RENDER_WALL']
    if np.any(m):
        col = np.array([0.62, 0.59, 0.53], dtype=np.float32) * (0.84 + 0.30 * n_coarse[m, None])
        drip = _smoothstep(0.54, 0.84, n_streak[m]) * 0.22
        col *= (1.0 - drip[:, None])
        # Subtle peeled dark concrete patches
        peel = _smoothstep(0.68, 0.78, n_med[m] * 0.6 + curv[m] * 0.4) * 0.35
        col = col * (1.0 - peel[:, None]) + np.array([0.34, 0.32, 0.29]) * peel[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.84 + 0.10 * (n_fine[m] - 0.5), 0.70, 0.96)
        metal[m] = 0.0
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5) - 0.14 * peel

    # 1d. BOAT_BOTTOM (Faded red-oxide anti-fouling wooden boat lower hull)
    m = mat_idx == key_to_i['BOAT_BOTTOM']
    if np.any(m):
        plank_seam = (np.abs(np.sin(wz[m] * 36.0)) < 0.08).astype(np.float32)
        b1 = np.array([0.44, 0.13, 0.095], dtype=np.float32)
        b2 = np.array([0.28, 0.10, 0.075], dtype=np.float32)
        col = b1 * (1.0 - n_coarse[m, None]) + b2 * n_coarse[m, None]
        # Peeling paint revealing grey weathered wood + green sea-algae stains
        peel = _smoothstep(0.56, 0.76, n_med[m] * 0.7 + curv[m] * 0.45)
        wood_grey = np.array([0.32, 0.27, 0.20], dtype=np.float32)
        col = col * (1.0 - peel[:, None] * 0.75) + wood_grey * (peel[:, None] * 0.75)
        algae = _smoothstep(0.54, 0.80, n_coarse[m] * 0.6 + base_grime[m] * 0.6) * 0.45
        col = col * (1.0 - algae[:, None]) + moss_col[m] * algae[:, None]
        col *= (1.0 - 0.30 * plank_seam[:, None])
        albedo[m] = col
        rough[m] = np.clip(0.82 + 0.12 * peel, 0.65, 0.96)
        metal[m] = 0.0
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5) - 0.22 * plank_seam

    # 1e. BOAT_UPPER (Peeling weathered off-white / seafoam wooden boat topsides)
    m = mat_idx == key_to_i['BOAT_UPPER']
    if np.any(m):
        plank_seam = (np.abs(np.sin(wz[m] * 36.0)) < 0.08).astype(np.float32)
        col = np.array([0.68, 0.71, 0.66], dtype=np.float32) * (0.86 + 0.26 * n_coarse[m, None])
        peel = _smoothstep(0.54, 0.74, n_med[m] * 0.65 + curv[m] * 0.50)
        wood_grey = np.array([0.36, 0.29, 0.20], dtype=np.float32)
        col = col * (1.0 - peel[:, None] * 0.80) + wood_grey * (peel[:, None] * 0.80)
        drip = _smoothstep(0.55, 0.84, n_streak[m]) * 0.20
        col *= (1.0 - drip[:, None]) * (1.0 - 0.26 * plank_seam[:, None])
        albedo[m] = col
        rough[m] = np.clip(0.76 + 0.16 * peel, 0.58, 0.95)
        metal[m] = 0.0
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5) - 0.20 * plank_seam

    # 1f. TUG_HULL (Heavy riveted dark slate-charcoal maritime steel tugboat hull with tide algae & rust)
    m = mat_idx == key_to_i['TUG_HULL']
    if np.any(m):
        col = np.array([0.15, 0.18, 0.22], dtype=np.float32) * (0.82 + 0.34 * n_coarse[m, None])
        rust_amt = _smoothstep(0.46, 0.74, n_med[m] * 0.55 + n_streak[m] * 0.45 + curv[m] * 0.35)
        col = col * (1.0 - rust_amt[:, None]) + rust_col[m] * rust_amt[:, None]
        # Tide-line green algae & salt scum near waterline (wz around -0.25..+0.35)
        tide = _smoothstep(-0.35, 0.0, wz[m]) * (1.0 - _smoothstep(0.05, 0.42, wz[m])) * (0.55 + 0.45 * n_med[m])
        col = col * (1.0 - tide[:, None] * 0.65) + moss_col[m] * (tide[:, None] * 0.65)
        chip = _smoothstep(0.58, 0.86, curv[m]) * 0.45
        col = col * (1.0 - chip[:, None]) + bare_steel * chip[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.52 + 0.34 * rust_amt - 0.20 * tide - 0.15 * chip, 0.22, 0.94)
        metal[m] = np.clip(0.45 * (1.0 - rust_amt) + 0.55 * chip, 0.05, 0.88)
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5)

    # 1g. BUOY_ORANGE (Faded orange marine buoy / lifebuoy / safety cone)
    m = mat_idx == key_to_i['BUOY_ORANGE']
    if np.any(m):
        col = np.array([0.74, 0.27, 0.09], dtype=np.float32) * (0.82 + 0.30 * n_med[m, None])
        scuff = _smoothstep(0.55, 0.82, curv[m] * 0.7 + n_fine[m] * 0.4) * 0.35
        col = col * (1.0 - scuff[:, None]) + np.array([0.82, 0.76, 0.66]) * scuff[:, None]
        albedo[m] = col
        rough[m] = 0.66
        metal[m] = 0.0

    # 2. RUST_STEEL (Heavy structural steel, I-beams, hinges, rails, flue)
    m = mat_idx == key_to_i['RUST_STEEL']
    if np.any(m):
        dark_iron = np.array([0.15, 0.145, 0.155], dtype=np.float32)
        r_amt = _smoothstep(0.28, 0.68, n_med[m] * 0.6 + n_coarse[m] * 0.4 + 0.18)
        chip = _smoothstep(0.52, 0.82, curv[m] * (0.6 + 0.6 * n_fine[m]))
        col = dark_iron * (1.0 - r_amt[:, None]) + rust_col[m] * r_amt[:, None]
        col = col * (1.0 - chip[:, None] * 0.55) + bare_steel * (chip[:, None] * 0.55)
        albedo[m] = col
        rough[m] = np.clip(0.62 + 0.28 * r_amt - 0.28 * chip, 0.26, 0.95)
        metal[m] = np.clip(0.55 * (1.0 - r_amt * 0.75) + 0.45 * chip, 0.08, 0.90)
        height[m] = 0.5 + 0.14 * (n_fine[m] - 0.5)

    # 3. GALV_STEEL (Locking rods, corner castings, roller shutter, HVAC, gutter)
    m = mat_idx == key_to_i['GALV_STEEL']
    if np.any(m):
        galv = np.array([0.46, 0.49, 0.52], dtype=np.float32) * (0.82 + 0.32 * n_med[m, None])
        # Rust creeping into crevices & streaks
        r_amt = _smoothstep(0.56, 0.82, n_streak[m] * 0.55 + (1.0 - ao[m]) * 0.55 + n_coarse[m] * 0.25)
        chip = _smoothstep(0.50, 0.82, curv[m])
        col = galv * (1.0 - r_amt[:, None]) + rust_col[m] * r_amt[:, None]
        col = col * (1.0 - chip[:, None] * 0.35) + np.array([0.66, 0.69, 0.72]) * (chip[:, None] * 0.35)
        albedo[m] = col
        rough[m] = np.clip(0.42 + 0.42 * r_amt - 0.16 * chip + 0.10 * (n_fine[m] - 0.5), 0.20, 0.92)
        metal[m] = np.clip(0.82 * (1.0 - r_amt * 0.85), 0.05, 0.92)
        height[m] = 0.5 + 0.06 * (n_fine[m] - 0.5)

    # 4. BRICK (Running-bond weathered dockside brick + cracked peeling stucco/render patches!)
    m = mat_idx == key_to_i['BRICK']
    if np.any(m):
        # Project brick coordinates horizontally along whichever wall axis (X or Y)
        horiz = np.where(np.abs(nx[m]) > np.abs(ny[m]), wy[m], wx[m])
        vert = wz[m]
        bh = 0.088  # brick course height (~8.8cm)
        bw = 0.235  # brick length (~23.5cm)
        row = np.floor(vert / bh)
        # Stagger odd rows by half brick
        col_coord = horiz / bw + 0.5 * (row % 2.0)
        bcol = np.floor(col_coord)
        fy = (vert / bh) - row
        fx = col_coord - bcol

        # Mortar joints (recessed!)
        mortar_y = (fy < 0.12) | (fy > 0.92)
        mortar_x = (fx < 0.055) | (fx > 0.955)
        is_mortar = (mortar_x | mortar_y).astype(np.float32)

        # Deterministic per-brick colour variation hash
        h_val = np.sin(row * 127.1 + bcol * 311.7) * 43758.5453
        h_val = h_val - np.floor(h_val)
        h_val2 = np.sin(row * 269.5 + bcol * 183.3) * 19341.231
        h_val2 = h_val2 - np.floor(h_val2)

        brick_a = np.array([0.42, 0.16, 0.105], dtype=np.float32)  # rich red-brown
        brick_b = np.array([0.27, 0.12, 0.085], dtype=np.float32)  # dark soot clinker
        brick_c = np.array([0.50, 0.24, 0.145], dtype=np.float32)  # dusty terracotta
        b_rgb = brick_a * (1.0 - h_val[:, None]) + brick_b * h_val[:, None]
        b_rgb = b_rgb * (1.0 - 0.45 * h_val2[:, None]) + brick_c * (0.45 * h_val2[:, None])
        b_rgb *= (0.84 + 0.30 * n_fine[m, None])

        mortar_rgb = np.array([0.38, 0.36, 0.32], dtype=np.float32) * (0.82 + 0.32 * n_fine[m, None])
        wall_rgb = b_rgb * (1.0 - is_mortar[:, None]) + mortar_rgb * is_mortar[:, None]
        wall_h = 0.58 * (1.0 - is_mortar) + 0.22 * is_mortar + 0.08 * (n_fine[m] - 0.5)

        # Cracked peeling grey render/stucco patches on lower/mid wall
        render_field = n_coarse[m] * 0.72 + n_med[m] * 0.28 - 0.15 * _smoothstep(1.8, 2.7, wz[m])
        render_mask = _smoothstep(0.57, 0.62, render_field)
        render_edge = _smoothstep(0.53, 0.58, render_field) * (1.0 - render_mask)
        render_rgb = np.array([0.50, 0.48, 0.44], dtype=np.float32) * (0.82 + 0.32 * n_med[m, None])
        # Darken render edge shadow where stucco peeled away
        edge_strength = 0.38
        if asset_type == 'yard_office':
            # Keep the bricks visible through the weathered plaster instead of
            # covering the base with large, pale, blurred-looking patches.
            edge_strength = 0.12
            render_mask = render_mask * (0.22 + 0.12 * n_fine[m])
            render_rgb = render_rgb * 0.65 + b_rgb * 0.35
        wall_rgb = wall_rgb * (1.0 - edge_strength * render_edge[:, None])
        wall_rgb = wall_rgb * (1.0 - render_mask[:, None]) + render_rgb * render_mask[:, None]
        wall_h = wall_h * (1.0 - render_mask) + (0.76 + 0.06 * (n_fine[m] - 0.5)) * render_mask

        # Vertical rain grime streaks & green moss at damp base
        rain_drip = _smoothstep(0.52, 0.84, n_streak[m]) * 0.24
        wall_rgb *= (1.0 - rain_drip[:, None])
        moss_m = _smoothstep(0.45, 0.78, base_grime[m] * 1.15 + (1.0 - ao[m]) * 0.45 - 0.25)
        wall_rgb = wall_rgb * (1.0 - moss_m[:, None] * 0.65) + moss_col[m] * (moss_m[:, None] * 0.65)
        # Edge chipping on brick corners
        chip = _smoothstep(0.55, 0.85, curv[m]) * 0.25
        wall_rgb = wall_rgb * (1.0 - chip[:, None]) + np.array([0.52, 0.34, 0.24]) * chip[:, None]

        albedo[m] = wall_rgb
        rough[m] = np.clip(0.84 + 0.10 * is_mortar - 0.06 * render_mask + 0.06 * (n_fine[m] - 0.5), 0.70, 0.97)
        metal[m] = 0.0
        height[m] = wall_h

    # 5. CONCRETE (Foundation plinth & apron ramp)
    m = mat_idx == key_to_i['CONCRETE']
    if np.any(m):
        col = np.array([0.36, 0.355, 0.335], dtype=np.float32) * (0.78 + 0.42 * n_med[m, None])
        col *= (0.90 + 0.20 * n_fine[m, None])
        # Subtle hairline cracks
        crack = 1.0 - _smoothstep(0.0, 0.016, np.abs(n_med[m] - 0.5))
        col *= (1.0 - 0.20 * crack[:, None])
        # Edge chip lighter concrete
        chip = _smoothstep(0.55, 0.85, curv[m]) * 0.35
        col = col * (1.0 - chip[:, None]) + np.array([0.52, 0.51, 0.48]) * chip[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.82 + 0.10 * (n_fine[m] - 0.5), 0.68, 0.96)
        metal[m] = 0.0
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5) - 0.25 * crack

    # 6. STONE_TRIM (Parapet coping, window sills, lintels, pier caps)
    m = mat_idx == key_to_i['STONE_TRIM']
    if np.any(m):
        col = np.array([0.55, 0.52, 0.45], dtype=np.float32) * (0.82 + 0.34 * n_med[m, None])
        # Top weathering & dark rain stain + moss in crevices
        moss_top = _smoothstep(0.58, 0.84, n_coarse[m] * 0.6 + n_med[m] * 0.4) * up_mask[m] * 0.55
        col = col * (1.0 - moss_top[:, None]) + moss_col[m] * moss_top[:, None]
        chip = _smoothstep(0.52, 0.84, curv[m]) * 0.32
        col = col * (1.0 - chip[:, None]) + np.array([0.68, 0.65, 0.58]) * chip[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.78 + 0.12 * (n_fine[m] - 0.5), 0.62, 0.95)
        metal[m] = 0.0
        height[m] = 0.5 + 0.11 * (n_fine[m] - 0.5)

    # 7. WOOD_PLANK (Boarded window planks, crates, pallets, container floor)
    m = mat_idx == key_to_i['WOOD_PLANK']
    if np.any(m):
        if asset_type == 'starter_camp':
            grain = n3.fbm(wx[m] * 3.2, wy[m] * 28.0, wz[m] * 28.0, octaves=4)
            fine = n3.fbm(wx[m] * 8.0, wy[m] * 70.0, wz[m] * 70.0, octaves=2)
            lines = 0.5 + 0.5 * np.sin(wy[m] * 86.0 + wz[m] * 64.0 + grain * 9.0)
            w1 = np.array([0.215, 0.118, 0.055], dtype=np.float32)
            w2 = np.array([0.070, 0.038, 0.020], dtype=np.float32)
            col = w2 * (1.0 - grain[:, None]) + w1 * grain[:, None]
            col *= (0.78 + 0.28 * lines)[:, None]
            col *= (0.86 + 0.22 * fine)[:, None]
            # Grey sun-bleached edges, kept cooler than the wet brown body.
            bleach = _smoothstep(0.42, 0.78, curv[m] * 0.75 + n_coarse[m] * 0.25) * 0.55
            col = col * (1.0 - bleach[:, None]) + np.array([0.34, 0.33, 0.31]) * bleach[:, None]
            # Grime settled in gaps and low areas.
            grime = _smoothstep(0.28, 0.72, (1.0 - ao[m]) * 0.75 + base_grime[m] * 0.45) * 0.62
            col = col * (1.0 - grime[:, None]) + np.array([0.035, 0.026, 0.018]) * grime[:, None]
            # Rust streaks running down from nail heads.
            rust = _smoothstep(0.58, 0.84, n_streak[m] * 0.72 + (1.0 - ao[m]) * 0.28) * (0.35 + 0.65 * (1.0 - up_mask[m]))
            col = col * (1.0 - rust[:, None] * 0.72) + np.array([0.28, 0.10, 0.035]) * (rust[:, None] * 0.72)
            albedo[m] = np.clip(col, 0.0, 1.0)
            rough[m] = np.clip(0.58 + 0.16 * (grain - 0.5) + 0.12 * grime - 0.08 * bleach, 0.38, 0.86)
            metal[m] = 0.0
            height[m] = 0.5 + 0.28 * (grain - 0.5) + 0.10 * (lines - 0.5) - 0.08 * grime
        else:
            grain = n3.fbm(wx[m] * 2.5, wy[m] * 22.0, wz[m] * 22.0, octaves=3)
            w1 = np.array([0.44, 0.32, 0.19], dtype=np.float32)
            w2 = np.array([0.27, 0.21, 0.14], dtype=np.float32)
            col = w2 * (1.0 - grain[:, None]) + w1 * grain[:, None]
            # Weathered silver-grey sun bleaching on exposed edges
            bleach = _smoothstep(0.45, 0.80, curv[m] * 0.7 + n_coarse[m] * 0.4) * 0.35
            col = col * (1.0 - bleach[:, None]) + np.array([0.46, 0.44, 0.40]) * bleach[:, None]
            albedo[m] = col
            rough[m] = np.clip(0.82 + 0.12 * (grain - 0.5), 0.68, 0.96)
            metal[m] = 0.0
            height[m] = 0.5 + 0.22 * (grain - 0.5)

    # 8. TARP_BLUE (Torn weathered blue-grey canvas tarp)
    m = mat_idx == key_to_i['TARP_BLUE']
    if np.any(m):
        weave = np.sin(wx[m] * 140.0) * np.sin(wy[m] * 140.0 + wz[m] * 140.0) * 0.5 + 0.5
        t_dark = np.array([0.12, 0.17, 0.22], dtype=np.float32)
        t_light = np.array([0.21, 0.28, 0.34], dtype=np.float32)
        col = t_dark * (1.0 - n_coarse[m, None]) + t_light * n_coarse[m, None]
        # Fold highlights from curvature
        fold_hi = _smoothstep(0.35, 0.78, curv[m]) * 0.30
        col = col * (1.0 - fold_hi[:, None]) + np.array([0.38, 0.48, 0.56]) * fold_hi[:, None]
        # Dirt/mud along lower edge
        mud = _smoothstep(0.55, 0.85, base_grime[m]) * 0.45
        col = col * (1.0 - mud[:, None]) + np.array([0.20, 0.17, 0.13]) * mud[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.86 + 0.08 * (weave - 0.5), 0.74, 0.96)
        metal[m] = 0.0
        height[m] = 0.5 + 0.08 * (weave - 0.5) + 0.06 * (n_fine[m] - 0.5)

    # 9. RUBBER (Worn black tyre)
    m = mat_idx == key_to_i['RUBBER']
    if np.any(m):
        col = np.array([0.09, 0.095, 0.105], dtype=np.float32) * (0.82 + 0.36 * n_fine[m, None])
        dust = _smoothstep(0.45, 0.82, (1.0 - ao[m]) * 0.6 + base_grime[m] * 0.6) * 0.35
        col = col * (1.0 - dust[:, None]) + np.array([0.26, 0.25, 0.22]) * dust[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.84 + 0.08 * (n_fine[m] - 0.5), 0.72, 0.95)
        metal[m] = 0.02
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5)

    # 10 & 11. DRUM_TEAL & DRUM_OCHRE (Battered oil drums)
    for dkey, base_col in [('DRUM_TEAL', [0.14, 0.32, 0.38]), ('DRUM_OCHRE', [0.50, 0.23, 0.10])]:
        m = mat_idx == key_to_i[dkey]
        if np.any(m):
            bc = np.array(base_col, dtype=np.float32) * (0.80 + 0.36 * n_coarse[m, None])
            r_amt = _smoothstep(0.44, 0.74, n_med[m] * 0.55 + curv[m] * 0.45 + n_streak[m] * 0.25)
            chip = _smoothstep(0.58, 0.86, curv[m])
            col = bc * (1.0 - r_amt[:, None]) + rust_col[m] * r_amt[:, None]
            col = col * (1.0 - chip[:, None] * 0.55) + bare_steel * (chip[:, None] * 0.55)
            # Dark oil stain around top lid
            oil = up_mask[m] * _smoothstep(0.45, 0.75, n_med[m]) * 0.55
            col *= (1.0 - oil[:, None])
            albedo[m] = col
            rough[m] = np.clip(0.46 + 0.38 * r_amt - 0.25 * oil - 0.18 * chip, 0.18, 0.93)
            metal[m] = np.clip(0.35 * (1.0 - r_amt) + 0.75 * chip, 0.05, 0.90)
            height[m] = 0.5 + 0.08 * (n_fine[m] - 0.5)

    # 12. SIGN_CREAM (Weathered painted signboard)
    m = mat_idx == key_to_i['SIGN_CREAM']
    if np.any(m):
        col = np.array([0.74, 0.69, 0.58], dtype=np.float32) * (0.86 + 0.24 * n_med[m, None])
        r_edge = _smoothstep(0.68, 0.94, curv[m] * 0.85 + n_streak[m] * 0.28) * 0.55
        col = col * (1.0 - r_edge[:, None]) + rust_col[m] * r_edge[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.66 + 0.22 * r_edge, 0.50, 0.92)
        metal[m] = 0.10 * (1.0 - r_edge)
        height[m] = 0.5 + 0.05 * (n_fine[m] - 0.5)

    # 13. ROOF_METAL (Dark corrugated / tar-felt roof deck)
    m = mat_idx == key_to_i['ROOF_METAL']
    if np.any(m):
        col = np.array([0.22, 0.23, 0.25], dtype=np.float32) * (0.78 + 0.40 * n_coarse[m, None])
        r_amt = _smoothstep(0.52, 0.78, n_med[m] * 0.6 + n_coarse[m] * 0.4) * 0.65
        col = col * (1.0 - r_amt[:, None]) + rust_col[m] * r_amt[:, None]
        moss_r = _smoothstep(0.62, 0.85, (1.0 - ao[m]) * 0.7 + n_med[m] * 0.45) * 0.55
        col = col * (1.0 - moss_r[:, None]) + moss_col[m] * moss_r[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.58 + 0.28 * r_amt, 0.40, 0.94)
        metal[m] = 0.35 * (1.0 - r_amt)
        height[m] = 0.5 + 0.10 * (n_fine[m] - 0.5)

    # 14. BRASS_GOLD (Padlock)
    m = mat_idx == key_to_i['BRASS_GOLD']
    if np.any(m):
        col = np.array([0.72, 0.56, 0.22], dtype=np.float32) * (0.80 + 0.35 * n_fine[m, None])
        albedo[m] = col
        rough[m] = 0.34
        metal[m] = 0.88

    # 15. ROPE_HEMP (Coiled hemp rope)
    m = mat_idx == key_to_i['ROPE_HEMP']
    if np.any(m):
        col = np.array([0.52, 0.44, 0.30], dtype=np.float32) * (0.78 + 0.42 * n_fine[m, None])
        albedo[m] = col
        rough[m] = 0.90
        metal[m] = 0.0
        height[m] = 0.5 + 0.18 * (n_fine[m] - 0.5)

    # 16. MOSS_WEED (Weeds & creeping ivy)
    m = mat_idx == key_to_i['MOSS_WEED']
    if np.any(m):
        g1 = np.array([0.11, 0.21, 0.075], dtype=np.float32)
        g2 = np.array([0.22, 0.31, 0.11], dtype=np.float32)
        col = g1 * (1.0 - n_fine[m, None]) + g2 * n_fine[m, None]
        albedo[m] = col
        rough[m] = 0.78
        metal[m] = 0.0
        height[m] = 0.5 + 0.12 * (n_fine[m] - 0.5)

    # Starter-camp materials
    m = mat_idx == key_to_i['CAMP_TARP']
    if np.any(m):
        canvas = 0.5 + 0.18 * (n_fine[m] - 0.5)
        dark = np.array([0.055, 0.095, 0.078], dtype=np.float32)
        mid = np.array([0.090, 0.140, 0.112], dtype=np.float32)
        blue = np.array([0.060, 0.100, 0.130], dtype=np.float32)
        col = dark * (1.0 - n_coarse[m, None]) + mid * n_coarse[m, None]
        tint = _smoothstep(0.55, 0.80, n_med[m]) * 0.35
        col = col * (1.0 - tint[:, None]) + blue * tint[:, None]
        streak = _smoothstep(0.52, 0.78, n_streak[m]) * (0.35 + 0.4 * (1.0 - up_mask[m]))
        col = col * (1.0 - streak[:, None] * 0.45) + np.array([0.045, 0.055, 0.040]) * (streak[:, None] * 0.45)
        mould = _smoothstep(0.62, 0.86, n_med[m] * 0.5 + (1.0 - ao[m]) * 0.6) * 0.40
        col = col * (1.0 - mould[:, None]) + np.array([0.07, 0.09, 0.05]) * mould[:, None]
        mud = _smoothstep(0.40, 0.85, base_grime[m]) * 0.38
        col = col * (1.0 - mud[:, None]) + np.array([0.11, 0.09, 0.06]) * mud[:, None]
        albedo[m] = col
        wet = _smoothstep(0.45, 0.85, up_mask[m]) * 0.35
        rough[m] = np.clip(0.48 + 0.10 * (canvas - 0.5) + 0.10 * mud - 0.16 * wet, 0.22, 0.86)
        metal[m] = 0.0
        weave = np.sin(wx[m] * 48.0) * np.sin(wy[m] * 48.0 + wz[m] * 36.0) * 0.5 + 0.5
        height[m] = 0.5 + 0.016 * (weave - 0.5) + 0.028 * (n_fine[m] - 0.5) + 0.03 * (curv[m] - 0.3)

    m = mat_idx == key_to_i['SLEEP_BAG']
    if np.any(m):
        quilt = np.sin(wx[m] * 26.0) * np.sin(wy[m] * 18.0) * 0.5 + 0.5
        stitch = np.minimum(
            np.abs(np.sin(wx[m] * 26.0)),
            np.abs(np.sin(wy[m] * 18.0)),
        )
        a = np.array([0.30, 0.32, 0.18], dtype=np.float32)
        b = np.array([0.42, 0.40, 0.22], dtype=np.float32)
        col = a * (1.0 - n_coarse[m, None]) + b * n_coarse[m, None]
        col *= (0.86 + 0.18 * quilt)[:, None]
        seam = _smoothstep(0.0, 0.16, 0.16 - stitch) * 0.45
        col *= (1.0 - seam)[:, None]
        stain = _smoothstep(0.55, 0.86, n_med[m] * 0.6 + base_grime[m] * 0.4) * 0.22
        col = col * (1.0 - stain[:, None]) + np.array([0.16, 0.15, 0.09]) * stain[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.84 + 0.06 * (quilt - 0.5), 0.72, 0.96)
        metal[m] = 0.0
        height[m] = 0.5 + 0.16 * (quilt - 0.5) - 0.10 * seam

    # Camp blanket reuses TARP_BLUE id: muted red/brown wool check.
    m = (mat_idx == key_to_i['TARP_BLUE'])
    if np.any(m) and asset_type == 'starter_camp':
        cx = np.sin(wx[m] * 22.0)
        cy = np.sin(wy[m] * 22.0 + wz[m] * 8.0)
        check = ((cx > 0).astype(np.float32) * 0.65 + (cy > 0).astype(np.float32) * 0.35)
        red = np.array([0.38, 0.14, 0.10], dtype=np.float32)
        brown = np.array([0.22, 0.13, 0.08], dtype=np.float32)
        col = brown * (1.0 - check[:, None]) + red * check[:, None]
        wool = 0.88 + 0.16 * n_fine[m]
        col *= wool[:, None]
        albedo[m] = col
        rough[m] = np.clip(0.90 + 0.05 * (n_fine[m] - 0.5), 0.78, 0.98)
        metal[m] = 0.0
        height[m] = 0.5 + 0.08 * (n_fine[m] - 0.5) + 0.04 * (check - 0.5)

    # Camp pillow / rolled jacket reuses POSTER id.
    m = (mat_idx == key_to_i['POSTER'])
    if np.any(m) and asset_type == 'starter_camp':
        col = np.array([0.46, 0.40, 0.28], dtype=np.float32) * (0.86 + 0.22 * n_med[m, None])
        albedo[m] = col
        rough[m] = 0.88
        metal[m] = 0.0
        height[m] = 0.5 + 0.06 * (n_fine[m] - 0.5)

    m = mat_idx == key_to_i['POOL_WATER']
    if np.any(m):
        albedo[m] = np.array([0.07, 0.11, 0.10], dtype=np.float32) * (0.90 + 0.18 * n_fine[m, None])
        rough[m] = 0.12
        metal[m] = 0.02
        height[m] = 0.5 + 0.02 * (n_fine[m] - 0.5)

    m = mat_idx == key_to_i['ENAMEL']
    if np.any(m):
        base = np.array([0.28, 0.32, 0.30], dtype=np.float32) * (0.82 + 0.30 * n_coarse[m, None])
        chip = _smoothstep(0.55, 0.86, curv[m] * 0.7 + n_fine[m] * 0.4)
        soot = _smoothstep(0.35, 0.75, 1.0 - ao[m]) * 0.45
        col = base * (1.0 - chip[:, None] * 0.7) + np.array([0.42, 0.40, 0.36]) * (chip[:, None] * 0.7)
        col *= (1.0 - soot[:, None] * 0.65)
        albedo[m] = col
        rough[m] = np.clip(0.38 + 0.28 * chip + 0.18 * soot, 0.22, 0.86)
        metal[m] = np.clip(0.08 + 0.45 * chip, 0.0, 0.7)
        height[m] = 0.5 + 0.05 * (n_fine[m] - 0.5) - 0.08 * chip

    # 17. DARK_INT (Deep shadowed interior)
    m = mat_idx == key_to_i['DARK_INT']
    if np.any(m):
        albedo[m] = np.array([0.04, 0.045, 0.052], dtype=np.float32)
        rough[m] = 0.96
        metal[m] = 0.0

    # 18. POSTER (Wheat-pasted torn paper poster)
    m = mat_idx == key_to_i['POSTER']
    if np.any(m):
        albedo[m] = np.array([0.78, 0.72, 0.60], dtype=np.float32) * (0.85 + 0.25 * n_fine[m, None])
        rough[m] = 0.86
        metal[m] = 0.0

    # ---- Asset-specific story decals (stencils, signboards, posters, graffiti) ----
    wear_for_decals = np.clip(n_coarse * 0.45 + n_fine * 0.45 + curv * 0.65 - 0.28, 0.0, 0.75)

    if asset_type == 'container_red':
        # Crisp, legible stencil on the flat welded logo nameplate (-Y face, x in [-1.05, 1.61], z in [1.08, 1.68])
        def draw_red_logo(draw, w, h):
            f_big = _find_font(124, bold=True)
            f_med = _find_font(62, bold=True)
            f_sm  = _find_font(44, bold=True)
            cream = (238, 230, 210, 245)
            draw.rectangle([28, 26, w - 28, 38], fill=cream)
            draw.text((40, 52), "IRONCLAD", font=f_big, fill=cream)
            draw.text((790, 62), "ICF 4082", font=f_med, fill=cream)
            draw.text((790, 134), "22G1 · UK", font=f_sm, fill=(224, 214, 190, 225))
            draw.rectangle([28, 206, w - 28, 216], fill=cream)
            draw.text((44, 230), "FANG PORT FREIGHT", font=f_sm, fill=(224, 214, 190, 225))
            draw.text((790, 230), "MAX 24,000 KG", font=f_sm, fill=(224, 214, 190, 215))

        side_decal = _render_decal_canvas(1240, 300, draw_red_logo)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            side_decal, axis='Y', sign=-1.0,
            u_range=(-1.04, 1.60), v_range=(1.09, 1.67),
            nrm_thresh=0.80, wear_mask=wear_for_decals * 0.32, opacity=0.95, decal_rough=0.66,
            mat_mask=(mat_idx == key_to_i['CONT_RED'])
        )

        # Cargo code on the closed right-end door (+X face)
        def draw_door_stencil(draw, w, h):
            f_med = _find_font(56, bold=True)
            f_sm  = _find_font(36, bold=True)
            cream = (234, 226, 206, 235)
            draw.text((34, 34), "ICF 4082", font=f_med, fill=cream)
            draw.text((34, 106), "22G1", font=f_med, fill=cream)
            draw.text((34, 186), "MAX 24T", font=f_sm, fill=cream)

        door_decal = _render_decal_canvas(420, 280, draw_door_stencil)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            door_decal, axis='X', sign=1.0,
            u_range=(0.06, 0.84), v_range=(1.18, 1.84),
            nrm_thresh=0.70, wear_mask=wear_for_decals * 0.45, opacity=0.90, decal_rough=0.68,
            mat_mask=(mat_idx == key_to_i['CONT_RED'])
        )

    elif asset_type == 'container_stack':
        # Bottom teal container logo nameplate
        def draw_teal_logo(draw, w, h):
            f_big = _find_font(116, bold=True)
            f_med = _find_font(58, bold=True)
            f_sm  = _find_font(42, bold=True)
            cream = (236, 232, 218, 240)
            draw.rectangle([28, 26, w - 28, 36], fill=cream)
            draw.text((40, 52), "NORTHSEA", font=f_big, fill=cream)
            draw.text((810, 62), "NSC 2190", font=f_med, fill=cream)
            draw.text((810, 134), "22G1 · DOCK", font=f_sm, fill=cream)
            draw.rectangle([28, 204, w - 28, 214], fill=cream)
            draw.text((44, 228), "CARGO LINES", font=f_sm, fill=cream)

        teal_decal = _render_decal_canvas(1240, 300, draw_teal_logo)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            teal_decal, axis='Y', sign=-1.0,
            u_range=(-1.04, 1.60), v_range=(1.09, 1.67),
            nrm_thresh=0.78, wear_mask=wear_for_decals * 0.35, opacity=0.94, decal_rough=0.68,
            mat_mask=(mat_idx == key_to_i['CONT_TEAL'])
        )

        # Top mustard container logo nameplate (shifted up by +2.08m!)
        def draw_mustard_logo(draw, w, h):
            f_big = _find_font(112, bold=True)
            f_med = _find_font(56, bold=True)
            f_sm  = _find_font(42, bold=True)
            dark = (32, 28, 24, 235)
            draw.rectangle([28, 26, w - 28, 36], fill=dark)
            draw.text((40, 54), "DOCKLINE", font=f_big, fill=dark)
            draw.text((810, 62), "DSL 8841", font=f_med, fill=dark)
            draw.text((810, 134), "HEAVY CARGO", font=f_sm, fill=dark)
            draw.rectangle([28, 204, w - 28, 214], fill=dark)
            draw.text((44, 228), "FANG HARBOUR", font=f_sm, fill=dark)

        must_decal = _render_decal_canvas(1240, 300, draw_mustard_logo)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            must_decal, axis='Y', sign=-1.0,
            u_range=(-0.96, 1.68), v_range=(3.17, 3.75),
            nrm_thresh=0.72, wear_mask=wear_for_decals * 0.35, opacity=0.92, decal_rough=0.70,
            mat_mask=(mat_idx == key_to_i['CONT_MUSTARD'])
        )

    elif asset_type == 'container_navy':
        def draw_navy_logo(draw, w, h):
            f_big = _find_font(114, bold=True)
            f_med = _find_font(58, bold=True)
            f_sm  = _find_font(42, bold=True)
            cream = (232, 228, 214, 242)
            draw.rectangle([28, 26, w - 28, 36], fill=cream)
            draw.text((40, 52), "THAMESCO", font=f_big, fill=cream)
            draw.text((810, 62), "TMF 6034", font=f_med, fill=cream)
            draw.text((810, 134), "QUAY BERTH 3", font=f_sm, fill=cream)
            draw.rectangle([28, 204, w - 28, 214], fill=cream)
            draw.text((44, 228), "MARINE FREIGHT", font=f_sm, fill=cream)

        navy_decal = _render_decal_canvas(1240, 300, draw_navy_logo)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            navy_decal, axis='Y', sign=-1.0,
            u_range=(-1.04, 1.60), v_range=(1.19, 1.77),
            nrm_thresh=0.78, wear_mask=wear_for_decals * 0.35, opacity=0.94, decal_rough=0.68,
            mat_mask=(mat_idx == key_to_i['CONT_NAVY'])
        )

    elif asset_type == 'yard_office':
        def draw_gate_sign(draw, w, h):
            f_big = _find_font(76, bold=True)
            f_sm  = _find_font(38, bold=True)
            draw.rectangle([14, 14, w - 14, h - 14], outline=(36, 40, 48, 235), width=8)
            draw.text((54, 32), "HARBOUR GATE 02", font=f_big, fill=(30, 34, 42, 242))
            draw.rectangle([54, 122, w - 54, 130], fill=(148, 44, 32, 235))
            draw.text((250, 140), "YARD OFFICE · CHECK-IN", font=f_sm, fill=(148, 44, 32, 235))

        gate_decal = _render_decal_canvas(960, 200, draw_gate_sign)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            gate_decal, axis='Y', sign=-1.0,
            u_range=(-1.05, 1.05), v_range=(2.42, 2.76),
            nrm_thresh=0.75, wear_mask=wear_for_decals * 0.45, opacity=0.94, decal_rough=0.70,
            mat_mask=(mat_idx == key_to_i['SIGN_CREAM'])
        )

    elif asset_type == 'beached_boat':
        def draw_boat_reg(draw, w, h):
            f_big = _find_font(84, bold=True)
            draw.text((24, 24), "FC-114", font=f_big, fill=(34, 42, 54, 230))
        reg_decal = _render_decal_canvas(360, 130, draw_boat_reg)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            reg_decal, axis='Y', sign=-1.0,
            u_range=(0.75, 2.05), v_range=(1.05, 1.48),
            nrm_thresh=0.45, wear_mask=wear_for_decals * 0.45, opacity=0.88, decal_rough=0.76,
            mat_mask=(mat_idx == key_to_i['BOAT_UPPER'])
        )

    elif asset_type == 'sunk_tug':
        def draw_tug_name(draw, w, h):
            f_big = _find_font(78, bold=True)
            draw.text((20, 20), "TUG 07", font=f_big, fill=(232, 224, 202, 230))
        tug_decal = _render_decal_canvas(340, 120, draw_tug_name)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            tug_decal, axis='Y', sign=-1.0,
            u_range=(0.95, 2.35), v_range=(0.25, 0.85),
            nrm_thresh=0.40, wear_mask=wear_for_decals * 0.45, opacity=0.88, decal_rough=0.72,
            mat_mask=(mat_idx == key_to_i['TUG_HULL'])
        )

    elif asset_type == 'brick_lockup':
        # 1. Fascia signboard lettering on front (-Y face, above roller shutter)
        def draw_signboard(draw, w, h):
            f_big = _find_font(74, bold=True)
            f_sm  = _find_font(36, bold=True)
            # Dark navy/charcoal border & industrial text
            draw.rectangle([16, 16, w-16, h-16], outline=(42, 46, 54, 230), width=8)
            draw.text((66, 36), "RIVERGATE STORAGE", font=f_big, fill=(32, 36, 42, 240))
            draw.rectangle([66, 126, w-66, 134], fill=(142, 44, 34, 230))
            draw.text((310, 144), "LOCK-UP  ·  UNIT 04", font=f_sm, fill=(142, 44, 34, 235))

        sign_decal = _render_decal_canvas(1024, 210, draw_signboard)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            sign_decal, axis='Y', sign=-1.0,
            u_range=(-1.12, 1.12), v_range=(2.28, 2.66),
            nrm_thresh=0.75, wear_mask=wear_for_decals * 0.75, opacity=0.94, decal_rough=0.70,
            mat_mask=(mat_idx == key_to_i['SIGN_CREAM'])
        )

        # 2. Original gritty spray-paint graffiti tag on lower right brick wall (+X face)
        def draw_graffiti(draw, w, h):
            f_tag = _find_font(128, bold=True)
            # Subtle spray halo + bold off-white/crimson tag + drips
            draw.text((54, 48), "FANG", font=f_tag, fill=(22, 18, 20, 195))
            draw.text((46, 40), "FANG", font=f_tag, fill=(218, 52, 42, 225))
            draw.text((390, 92), "04", font=_find_font(84, bold=True), fill=(230, 218, 178, 215))
            # Paint drips
            for dx, dlen in [(88, 72), (164, 52), (260, 88), (332, 44), (420, 60)]:
                draw.line([(dx, 155), (dx, 155 + dlen)], fill=(218, 52, 42, 190), width=6)

        graf_decal = _render_decal_canvas(560, 270, draw_graffiti)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            graf_decal, axis='X', sign=1.0,
            u_range=(-0.38, 0.72), v_range=(0.38, 0.98),
            nrm_thresh=0.75, wear_mask=wear_for_decals * 0.50, opacity=0.88, decal_rough=0.76,
            mat_mask=(mat_idx == key_to_i['BRICK'])
        )

        # 3. Torn wheat-pasted poster on front-left brick pier (-Y face)
        def draw_poster(draw, w, h):
            draw.rectangle([0, 0, w, h], fill=(216, 202, 172, 245))
            draw.rectangle([12, 12, w-12, 84], fill=(138, 36, 30, 240))
            draw.text((28, 24), "DOCKS FIGHT", font=_find_font(40, bold=True), fill=(235, 225, 200, 245))
            draw.text((32, 108), "FRIDAY 21:00", font=_find_font(34, bold=True), fill=(32, 30, 28, 240))
            draw.text((32, 156), "PIER 9 YARD", font=_find_font(30, bold=True), fill=(48, 42, 38, 230))
            draw.rectangle([28, 210, w-28, 224], fill=(38, 36, 34, 210))
            draw.text((36, 242), "CASH ENTRY", font=_find_font(28, bold=True), fill=(138, 36, 30, 230))

        post_decal = _render_decal_canvas(320, 340, draw_poster)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz,
            post_decal, axis='Y', sign=-1.0,
            u_range=(-1.62, -1.20), v_range=(1.10, 1.62),
            nrm_thresh=0.75, wear_mask=wear_for_decals * 0.45, opacity=0.94, decal_rough=0.88,
            mat_mask=(mat_idx == key_to_i['POSTER'])
        )

    if is_stash:
        def paint(key):
            return mat_idx == key_to_i[key]

        def put(key, col, ro, me=0.0, ht=None):
            mask = paint(key)
            if not np.any(mask):
                return mask
            albedo[mask] = col[mask] if isinstance(col, np.ndarray) and col.ndim == 3 else col
            for target, value in ((rough, ro), (metal, me), (height, ht)):
                if value is None:
                    continue
                target[mask] = value[mask] if isinstance(value, np.ndarray) else value
            return mask

        def mix(a, b, f):
            a = np.asarray(a, dtype=np.float32)
            b = np.asarray(b, dtype=np.float32)
            return a * (1.0 - f[:, :, None]) + b * f[:, :, None]

        # Dark wet brown wood, matching the camp's base palette.
        # Use the actual plank boundaries for grey weathering so whole faces
        # do not inherit the broad baked curvature mask.
        top_f = nz > 0.65
        end_f = np.abs(nx) > 0.65
        course_h = (0.88 - 0.10 - 0.016 * 4) / 5
        lid_h = (1.04 + 0.06 - 0.016 * 4) / 5
        lid = (wz > 0.91) & top_f
        across = np.where(lid, wy - (0.25 - 0.55), wz - 0.06)
        pitch = np.where(lid, lid_h + 0.016, course_h + 0.016)
        width = np.where(lid, lid_h, course_h)
        local = np.mod(across, pitch)
        edge_dist = np.minimum(np.abs(local), np.abs(local - width))
        rim = 1.0 - _smoothstep(0.010, 0.030, edge_dist)
        end_rim = np.where(top_f, 1.0 - _smoothstep(0.010, 0.035, 0.85 - np.abs(wx)), 0.0)
        rim = np.clip(np.maximum(rim, end_rim), 0, 1)

        along = np.where(end_f, wy, wx)
        grain = n3.fbm(along * 2.6 + 3.1, across * 24.0, np.where(top_f, 1.7, 4.3), octaves=3)
        broad = n3.fbm(along * 1.8 + 8.0, across * 8.0, 2.2, octaves=2)
        g = np.clip((grain - 0.30) / 0.40, 0, 1)
        lines = 0.5 + 0.5 * np.sin(across * 105.0 + grain * 12.0 + broad * 5.0)
        plank = np.floor(across / pitch)
        variation = 0.90 + 0.20 * np.mod(plank * 0.618 + np.where(top_f, 0.2, 0.0), 1.0)
        wc = mix([0.135, 0.064, 0.027], [0.355, 0.185, 0.078], g * 0.65 + np.clip((broad - 0.3) / .4, 0, 1) * 0.35)
        wc *= 0.82 + 0.26 * lines[:, :, None]
        wc *= variation[:, :, None]
        wc *= (0.93 + 0.14 * n_fine)[:, :, None]
        wear = rim * (0.48 + 0.25 * n_med)
        wc = mix(wc, [0.34, 0.325, 0.30], wear)
        wc *= (0.82 + 0.18 * ao)[:, :, None]
        put('WOOD_PLANK', wc, 0.66 + 0.10 * g, 0.0,
            0.50 + 0.20 * (g - 0.5) + 0.10 * (lines - 0.5))

        # Dark forged iron, rust, and narrow worn-metal highlights at band edges.
        rust_patch = _smoothstep(0.35, 0.66, n_med * 0.70 + n_streak * 0.30)
        rust = mix([0.22, 0.085, 0.035], [0.46, 0.21, 0.075], np.clip((n_fine - .25) * 2, 0, 1))
        iron_col = mix([0.20, 0.21, 0.22], rust, rust_patch * 0.82)

        # Distance to the outer edges of the two main wrapping straps.
        strap_dx = np.minimum(np.abs(wx - 0.57), np.abs(wx + 0.57))
        strap_edge = _smoothstep(0.044, 0.063, strap_dx) * (strap_dx < 0.078)
        horiz_edge = np.maximum(
            _smoothstep(0.032, 0.049, np.abs(wz - 0.13)) * (np.abs(wz - 0.13) < 0.065),
            _smoothstep(0.032, 0.049, np.abs(wz - 0.74)) * (np.abs(wz - 0.74) < 0.065))
        bevel_normal = ((np.abs(nx) > 0.20).astype(np.int32) +
                        (np.abs(ny) > 0.20).astype(np.int32) +
                        (np.abs(nz) > 0.20).astype(np.int32)) >= 2
        worn = np.maximum(np.where(strap_dx < .078, strap_edge, 0), horiz_edge * (~top_f))
        worn = np.maximum(worn, bevel_normal.astype(np.float32) * .95)
        # Corner brackets: highlight along the inner boundary of each bracket.
        corner_x = np.abs(wx) - 0.83
        bracket_front = (ny < -0.65) & (np.abs(corner_x + 0.19) < 0.022)
        worn = np.maximum(worn, bracket_front.astype(np.float32) * .8)
        chips = _smoothstep(0.72, 0.80, n_fine) * .35
        shine = np.clip(np.maximum(worn, chips), 0, 1)
        iron_col = mix(iron_col, [0.64, 0.65, 0.62], shine * .90)
        put('RUST_STEEL', iron_col,
            0.53 + 0.24 * rust_patch * (1.0 - shine) - 0.27 * shine,
            np.clip(0.38 + 0.48 * shine - 0.20 * rust_patch * (1.0 - shine), .12, .90),
            0.5 + 0.08 * n_fine + 0.06 * shine)
        steel = mix([0.38, 0.39, 0.39], [0.55, 0.56, 0.54], np.clip((n_fine - .25) * 1.5, 0, 1))
        put('GALV_STEEL', steel, 0.29 + 0.10 * n_fine, 0.82, 0.5 + 0.04 * n_fine)

        brass = mix([0.48, 0.29, 0.075], [0.78, 0.57, 0.22],
                    np.clip(0.30 + 0.30 * n_med + 0.55 * curv, 0, 1))
        put('BRASS_GOLD', brass, 0.32 + 0.12 * n_fine, 0.72, 0.5 + 0.05 * n_fine)

        weave = 0.5 + 0.5 * np.sin(wx * 120.0) * np.sin(wy * 120.0)
        sack = mix([0.39, 0.36, 0.15], [0.62, 0.55, 0.27], np.clip(n_med * 0.75 + weave * 0.25, 0, 1))
        put('SLEEP_BAG', sack, 0.90, 0.0, 0.5 + 0.16 * (weave - 0.5) + 0.08 * (n_fine - 0.5))

        tarp = mix([0.055, 0.15, 0.16], [0.105, 0.25, 0.25], n_med)
        put('CAMP_TARP', tarp, 0.68 + 0.12 * n_fine, 0.0, 0.5 + 0.08 * (weave - 0.5))

        def painted(key, base, light):
            col = mix(base, light, np.clip(0.30 + 0.45 * n_med + 0.45 * curv, 0, 1))
            chips = _smoothstep(0.68, 0.85, n_fine * 0.55 + curv * 0.50)
            col = mix(col, rust_mid, chips * 0.65)
            put(key, col, 0.43 + 0.25 * chips, 0.25, 0.5 + 0.06 * n_fine)

        painted('DRUM_OCHRE', [0.52, 0.20, 0.055], [0.78, 0.38, 0.10])
        painted('DRUM_TEAL', [0.08, 0.34, 0.37], [0.16, 0.51, 0.51])
        painted('CONT_RED', [0.48, 0.10, 0.065], [0.70, 0.20, 0.11])
        put('ENAMEL', mix([0.22, 0.34, 0.20], [0.40, 0.52, 0.30], n_fine), 0.85, 0.0, 0.5 + 0.1 * n_fine)
        hemp = mix([0.40, 0.29, 0.15], [0.65, 0.51, 0.30], np.clip(n_fine * 0.65 + n_med * 0.35, 0, 1))
        put('ROPE_HEMP', hemp, 0.88, 0.0, 0.5 + 0.16 * (n_fine - 0.5))
        put('SIGN_CREAM', [0.86, 0.80, 0.61], 0.76, 0.0, 0.5)

        if is_supply:
            # Dedicated muted, weathered palette for the full-size supply stack.
            sw_along = np.where(np.abs(nx) > np.abs(ny), wy, wx)
            sw_across = np.where(nz > 0.65, wy, wz)
            sw_grain = n3.fbm(sw_along * 2.4 + 4.0, sw_across * 30.0, 3.3, octaves=3)
            sw_g = np.clip((sw_grain - 0.28) / 0.44, 0, 1)
            sw_pitch = np.where(nz > 0.65, 0.30, 0.16)
            sw_local = np.mod(sw_across + 0.013, sw_pitch)
            sw_seam = 1.0 - _smoothstep(0.006, 0.018, np.minimum(sw_local, sw_pitch - sw_local))
            sw_var = n3.fbm(wx * 1.4 + 2.0, wy * 1.4, wz * 1.7 + 7.0, octaves=2)
            sw_col = mix([0.19, 0.125, 0.080], [0.40, 0.275, 0.165], sw_g * 0.65 + sw_var * 0.35)
            sw_grey = np.clip(0.12 + 0.65 * curv + 0.25 * _smoothstep(0.52, 0.78, n_coarse), 0, 0.72)
            sw_col = mix(sw_col, [0.36, 0.345, 0.31], sw_grey * 0.65)
            sw_col *= (1.0 - 0.38 * sw_seam)[:, :, None]
            sw_wood_h = 0.5 + 0.18 * (sw_g - 0.5) - 0.18 * sw_seam
            put('WOOD_PLANK', sw_col, 0.72 + 0.12 * sw_g, 0.0, sw_wood_h)

            grey_wood = mix([0.20, 0.165, 0.125], [0.37, 0.325, 0.265], sw_g * 0.70 + sw_var * 0.30)
            grey_wood = mix(grey_wood, [0.43, 0.41, 0.36], np.clip(curv, 0, 1) * 0.40)
            grey_wood *= (1.0 - 0.38 * sw_seam)[:, :, None]
            put('BOAT_BOTTOM', grey_wood, 0.82, 0.0, sw_wood_h)

            # Soggy cardboard: faded grey-brown with darker damp patches.
            damp = _smoothstep(0.43, 0.76, n_med * 0.55 + n_streak * 0.45)
            card = mix([0.34, 0.285, 0.215], [0.45, 0.385, 0.295], np.clip(n_fine * 0.6 + n_med * 0.4, 0, 1))
            card = mix(card, [0.22, 0.185, 0.14], damp * 0.65)
            put('POSTER', card, 0.93, 0.0, 0.5 + 0.05 * (n_fine - 0.5))
            put('CONCRETE', mix([0.27, 0.235, 0.18], [0.34, 0.295, 0.225], n_fine), 0.84, 0.0, 0.5)

            weave2 = 0.5 + 0.5 * np.sin(wx * 95.0 + wy * 20.0) * np.sin((wy + wz) * 95.0)
            sack2 = mix([0.31, 0.285, 0.205], [0.46, 0.415, 0.305], np.clip(n_med * 0.65 + weave2 * 0.35, 0, 1))
            sack2 = mix(sack2, [0.23, 0.21, 0.16], _smoothstep(0.55, 0.85, n_coarse) * 0.45)
            put('SLEEP_BAG', sack2, 0.94, 0.0, 0.5 + 0.14 * (weave2 - 0.5))
            olive = mix([0.22, 0.235, 0.165], [0.35, 0.355, 0.245], np.clip(n_med * 0.65 + weave2 * 0.35, 0, 1))
            put('ENAMEL', olive, 0.94, 0.0, 0.5 + 0.14 * (weave2 - 0.5))

            put('CAMP_TARP', mix([0.105, 0.155, 0.155], [0.19, 0.25, 0.235],
                                 np.clip(n_med * 0.75 + n_fine * 0.25, 0, 1)),
                0.76 + 0.10 * n_fine, 0.0, 0.5 + 0.08 * (weave2 - 0.5))
            put('RUBBER', mix([0.075, 0.073, 0.070], [0.14, 0.135, 0.125], n_fine), 0.88, 0.0, 0.5 + 0.06 * (n_fine - 0.5))

            # Dark, heavily corroded steel. No saturated orange.
            dark_rust = mix([0.12, 0.095, 0.078], [0.29, 0.185, 0.125],
                            np.clip((n_med - 0.25) * 1.25 + (n_fine - 0.5) * 0.6, 0, 1))
            corrosion = _smoothstep(0.40, 0.66, n_med * 0.45 + n_streak * 0.35 + n_fine * 0.20)
            brown_drum = mix([0.17, 0.145, 0.12], dark_rust, 0.45 + 0.55 * corrosion)
            brown_drum = mix(brown_drum, [0.25, 0.235, 0.21], (1.0 - corrosion) * 0.35)
            put('DRUM_OCHRE', brown_drum, 0.84, 0.12, 0.5 + 0.14 * (n_fine - 0.5) + 0.06 * corrosion)

            blue_base = mix([0.15, 0.19, 0.21], [0.25, 0.29, 0.30], np.clip(n_coarse * 0.6 + n_fine * 0.4, 0, 1))
            blue_drum = mix(blue_base, dark_rust, np.clip(corrosion * 0.90 + 0.08, 0, 1))
            put('DRUM_TEAL', blue_drum, 0.84, 0.12, 0.5 + 0.14 * (n_fine - 0.5) + 0.06 * corrosion)

            bracket = mix([0.13, 0.12, 0.11], [0.27, 0.19, 0.135], corrosion)
            bracket = mix(bracket, [0.40, 0.385, 0.35], np.clip(curv, 0, 1) * 0.65)
            put('RUST_STEEL', bracket, 0.72, 0.25, 0.5 + 0.08 * (n_fine - 0.5))
            put('GALV_STEEL', mix([0.24, 0.22, 0.19], [0.34, 0.31, 0.27], n_fine), 0.70, 0.35, 0.5)

            put('ROPE_HEMP', mix([0.30, 0.26, 0.19], [0.44, 0.385, 0.28],
                                 np.clip(n_fine * 0.65 + n_med * 0.35, 0, 1)),
                0.90, 0.0, 0.5 + 0.16 * (n_fine - 0.5))
            put('CONT_NAVY', mix([0.16, 0.175, 0.13], [0.27, 0.275, 0.20], n_med), 0.90, 0.0, 0.5)
            put('BRICK', mix([0.24, 0.15, 0.12], [0.34, 0.225, 0.175], n_med), 0.90, 0.0, 0.5 + 0.08 * (n_fine - 0.5))

    # ---- Global grounding: subtle base dampness + gentle AO crevice darkening ----
    damp_factor = 1.0 - 0.24 * base_grime
    albedo *= damp_factor[:, :, None]
    # Gentle AO bake into albedo (30%) so crevices read richly even under direct key light,
    # while full 100% AO goes into ORM.R for Three.js aoMap!
    ao_lift = 0.70 + 0.30 * ao
    albedo *= ao_lift[:, :, None]
    albedo = np.clip(albedo, 0.0, 1.0)
    if is_supply:
        # Keep the baked crevices readable in game without bleaching the muted colours.
        lum = albedo @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
        albedo = lum[:, :, None] + (albedo - lum[:, :, None]) * 0.88
        albedo = np.clip(albedo * 1.06, 0.0, 1.0)

    if is_stash and not is_supply:
        def draw_stash(draw, w, h):
            ink = (239, 222, 174, 255)
            size = 190
            font = _find_font(size, bold=True)
            label = 'LOOT'
            box = draw.textbbox((0, 0), label, font=font, stroke_width=3)
            tw, th = box[2] - box[0], box[3] - box[1]
            if tw > w - 40:
                size = int(size * (w - 40) / tw)
                font = _find_font(size, bold=True)
                box = draw.textbbox((0, 0), label, font=font, stroke_width=3)
                tw, th = box[2] - box[0], box[3] - box[1]
            draw.text(((w - tw) / 2 - box[0], (h - th) / 2 - box[1]), label,
                      font=font, fill=ink, stroke_width=3, stroke_fill=ink)
        def draw_arrows(draw, w, h):
            ink = (239, 222, 174, 255)
            for cx in (w * 0.28, w * 0.72):
                draw.polygon([(cx, 18), (cx - 95, 135), (cx - 38, 135), (cx - 38, 245),
                              (cx + 38, 245), (cx + 38, 135), (cx + 95, 135)], fill=ink)
            draw.rectangle([35, h - 55, w - 35, h - 20], fill=ink)

        decal = _render_decal_canvas(760, 240, draw_stash)
        # Fill the projected area with the letters themselves.
        decal_image = Image.fromarray((decal * 255).astype(np.uint8), 'RGBA')
        decal_image = decal_image.crop(decal_image.getbbox())
        decal = np.asarray(decal_image, dtype=np.float32) / 255.0
        wear = _smoothstep(0.70, 0.92, n_fine) * 0.35
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz, decal,
            axis='Y', sign=-1, u_range=(-0.485, 0.005), v_range=(0.285, 0.475),
            wear_mask=wear, opacity=0.97, mat_mask=(mat_idx == key_to_i['WOOD_PLANK']))
        arrows = _render_decal_canvas(560, 330, draw_arrows)
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz, arrows,
            axis='Y', sign=1, u_range=(-0.32, 0.32), v_range=(0.24, 0.62),
            wear_mask=wear, opacity=0.95, mat_mask=(mat_idx == key_to_i['WOOD_PLANK']))
        _project_planar_decal(
            albedo, rough, metal, wx, wy, wz, nx, ny, nz, decal,
            axis='Z', sign=1, u_range=(-0.480, 0.185), v_range=(-0.215, 0.045),
            wear_mask=wear, opacity=0.95, mat_mask=(mat_idx == key_to_i['WOOD_PLANK']))

    # Pad before taking height derivatives to avoid false normal-map edges.
    valid = np.max(matid_rgb, axis=2) > 0.01
    height = _pad_texture(height, valid, radius=2)

    # Generate high-frequency tangent-space normal map from synthesized height field
    normal_rgb = _height_to_normal(height, strength=2.6)

    # 32 pixels at 2048 preserves at least 16 pixels of padding at mobile 1024.
    pad_radius = max(16, int(math.ceil(32 * W / 2048)))
    albedo = _pad_texture(albedo, valid, pad_radius)
    normal_rgb = _pad_texture(normal_rgb, valid, pad_radius)
    ao = _pad_texture(ao, valid, pad_radius)
    rough = _pad_texture(rough, valid, pad_radius)
    metal = _pad_texture(metal, valid, pad_radius)

    # Pack ORM: R = Cycles AO, G = Roughness, B = Metalness
    orm_rgb = np.stack([
        np.clip(ao, 0.0, 1.0),
        np.clip(rough, 0.04, 0.99),
        np.clip(metal, 0.0, 1.0),
    ], axis=-1)

    p_alb = os.path.join(out_dir, 'albedo.png')
    p_nrm = os.path.join(out_dir, 'normal.png')
    p_orm = os.path.join(out_dir, 'orm.png')

    Image.fromarray((albedo * 255).astype(np.uint8), 'RGB').save(p_alb)
    Image.fromarray((normal_rgb * 255).astype(np.uint8), 'RGB').save(p_nrm)
    Image.fromarray((orm_rgb * 255).astype(np.uint8), 'RGB').save(p_orm)
    print(f"[tex_synth] Wrote 2048 PBR maps to {out_dir}")
    return p_alb, p_nrm, p_orm


if __name__ == '__main__':
    import sys
    synthesize_asset_textures(sys.argv[1], sys.argv[2], sys.argv[3],
                              seed=int(sys.argv[4]) if len(sys.argv) > 4 else 101)
